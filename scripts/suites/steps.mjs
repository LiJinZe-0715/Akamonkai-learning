import assert from "../assertions.mjs";
import {test} from "../harness.mjs";

/**
 * 一课拆成一步一步的规则，和「落到哪一屏」的查找。
 *
 * 这些规则依赖内容的写法（本文与会话同文、id 的层级、检索条目的原文），
 * 所以对着全部教材核对，不只查几个样例。
 */

const curriculum = ({load}) => load("src/modules/curriculum/public.ts");
/** 课程服务里的查找，不碰网络。 */
function locator({load}) {
    const {CurriculumService} = load("src/modules/curriculum/application/curriculum-service.ts");
    const service = new CurriculumService({catalog: async () => null, lesson: async () => null});
    const {lessonSteps} = load("src/modules/curriculum/public.ts");
    return (lesson, views, step, target) => service.locate(lesson.modules, lessonSteps(views), step, target);
}
const plain = text => text.replace(/\[([^:\]]+):[^\]]+\]/g, "$1");

test("步骤先认词再读再讲文法，有会话时本文并进会话", ["step:order"], context => {
    const {lessonSteps, stepFor, stepOrder, moduleOrder} = curriculum(context);
    assert.deepEqual([...stepOrder].sort(), [...moduleOrder, "quiz"].sort(), "每种模块都要有自己的一步");
    assert.deepEqual(lessonSteps(["quiz", "grammar", "words"]), ["words", "grammar", "quiz"]);
    assert.deepEqual(lessonSteps(["articles", "dialogues", "quiz"]), ["dialogues", "quiz"]);
    assert.deepEqual(lessonSteps(["articles", "quiz"]), ["articles", "quiz"], "没有会话时本文自己是一步");
    assert.equal(stepFor(undefined, ["grammar", "words"]), "words", "没写页签从第一步开始");
    assert.equal(stepFor("articles", ["articles", "dialogues"]), "dialogues", "本文的旧地址落到会话");
    for (const view of ["articles", "word-test", ""]) assert.equal(stepFor(view, ["words", "quiz"]), undefined, `这一课没有的页签：${view}`);
    for (const lesson of context.fixture.source.catalog.lessons) {
        assert(lessonSteps(lesson.views).length > 0, `没有任何步骤：${lesson.id}`);
        for (const view of lesson.views) assert(stepFor(view, lesson.views), `目录里的页签没有对应的步骤：${lesson.id}/${view}`);
    }
});

test("同时有本文和会话的课，两者逐篇逐字相同", ["step:twin"], ({fixture}) => {
    const lessons = fixture.source.units.filter(unit => unit.modules.articles && unit.modules.dialogues);
    assert(lessons.length >= 10, "会话课骤减，可能误删");
    for (const {id, modules} of lessons) {
        const articles = modules.articles.items, dialogues = modules.dialogues.items;
        assert.equal(articles.length, dialogues.length, `篇数不同，合成一步会丢内容：${id}`);
        articles.forEach((article, index) => {
            const dialogue = dialogues[index];
            assert.equal(article.title, dialogue.title, `第 ${index + 1} 篇标题不同：${id}`);
            assert.equal(article.paragraphs.flatMap(paragraph => paragraph.sentences.map(sentence => sentence.text)).join(""),
                dialogue.lines.flatMap(line => line.sentences.map(sentence => sentence.text)).join(""), `第 ${index + 1} 篇原文不同：${id}`);
            // 会话画面不显示本文自带的导语、译文和拆解，有了就要改合并的做法。
            assert(!article.introductionId && article.questions.length === 0
                && article.paragraphs.every(paragraph => paragraph.sentences.every(sentence => !sentence.translationId && !sentence.analysisId)),
            `本文里有会话画面不会显示的内容：${id}`);
        });
    }
});

test("文法的下级条目跟在上级后面，各自成屏，不重不漏", ["step:points"], ({load, fixture}) => {
    const {grammarPoints} = load("src/modules/grammar/public.ts");
    let nested = 0;
    for (const unit of fixture.source.units) {
        const ids = [];
        const walk = items => items.forEach(item => {
            ids.push(item.id);
            walk(item.children ?? []);
        });
        walk(unit.modules.grammar?.items ?? []);
        const points = grammarPoints(unit.modules.grammar?.items ?? []);
        assert.deepEqual(points.map(point => point.grammar.id), ids, `条目不全：${unit.id}`);
        nested += points.filter(point => point.parent).length;
    }
    assert(nested > 0, "教材里要有带下级的文法，否则这条规则没人用");
});

test("词条 id 里能认出它是哪一课的", ["step:order"], context => {
    const {lessonIdOfWord, lessonWords} = curriculum(context);
    let checked = 0;
    for (const unit of context.fixture.source.units) for (const word of lessonWords(unit.modules)) {
        assert.equal(lessonIdOfWord(word.id), unit.id, `认错了课：${word.id}`);
        checked++;
    }
    assert(checked > 5000, "词条骤减");
    for (const id of ["", "word", "removed"]) assert.equal(lessonIdOfWord(id), undefined);
});

test("按 id 落到条目所在的那一屏；不在这一步时换到它所在的步骤", ["route:target"], context => {
    const locate = locator(context);
    const {grammarPoints} = context.load("src/modules/grammar/public.ts");
    const views = new Map(context.fixture.source.catalog.lessons.map(lesson => [lesson.id, lesson.views]));
    for (const unit of context.fixture.source.units) {
        const go = (step, item) => locate(unit, views.get(unit.id), step, {item});
        const {words, kanji, grammar, articles, dialogues} = unit.modules;
        words?.items.forEach((word, position) => assert.deepEqual(go("words", word.id), {step: "words", position}, word.id));
        // 汉字课的例词在「汉字」那一步，生词本里点它要能过去。
        kanji?.items.forEach((item, position) => [item.id, ...item.words.map(word => word.id)].forEach(id =>
            assert.deepEqual(go("words", id), {step: "kanji", position}, id)));
        grammarPoints(grammar?.items ?? []).forEach((point, position) =>
            assert.deepEqual(go("grammar", point.grammar.id), {step: "grammar", position}, point.grammar.id));
        articles?.items.forEach((article, position) =>
            assert.deepEqual(go("dialogues", article.id), {step: dialogues ? "dialogues" : "articles", position}, article.id));
        assert.equal(go("words", unit.id + ".word.gone"), undefined, "已经删掉的条目不乱落");
    }
});

test("每一条检索结果都能落到写着它的那一屏", ["route:target", "search:index"], context => {
    const locate = locator(context);
    const {decodeSearchIndex, viewForEntry} = context.load("src/modules/search/domain/search-index.ts");
    const {stepFor} = curriculum(context);
    const {units, entries} = decodeSearchIndex(context.fixture.searchIndex());
    const lessons = new Map(context.fixture.source.units.map(unit => [unit.id, unit]));
    const lost = [];
    // 同一课同一句只查一次；全量有上万条。
    const seen = new Set();
    for (const entry of entries) {
        const unit = units[entry.unit], key = unit.id + entry.kind + entry.ja;
        if (seen.has(key)) continue;
        seen.add(key);
        const found = locate(lessons.get(unit.id), unit.views, stepFor(viewForEntry(entry, unit), unit.views), {find: entry.ja});
        if (!found) lost.push(`${unit.id} ${entry.kind} ${plain(entry.ja).slice(0, 24)}`);
    }
    assert.deepEqual(lost.slice(0, 8), [], `${lost.length} 条检索结果点开后找不到位置`);
});
