import assert from "../assertions.mjs";
import {createRequire} from "node:module";
import {compileExams} from "../exam-compiler.mjs";
import {test} from "../harness.mjs";

/**
 * 页面渲染。
 *
 * 每个用例自己建服务、自己渲染，不复用任何跨用例对象。
 * 学习画面一屏只有一条内容，所以「内容齐不齐」要一屏一屏渲染过去再看。
 */

const require = createRequire(import.meta.url);
const React = require("react");
const {renderToStaticMarkup} = require("react-dom/server");

const hrefs = html => [...html.matchAll(/href="([^"]+)"/g)].map(match => match[1].replaceAll("&amp;", "&"));
const countOf = (html, className) => (html.match(new RegExp(`class="${className}"`, "g")) || []).length;
/** 某个标签连同里面的全部内容；同名标签不会嵌套时才能用。 */
const part = (html, tag, className) => html.match(new RegExp(`<${tag}[^>]*class="${className}[^"]*"[^>]*>([\\s\\S]*?)</${tag}>`))?.[1] ?? "";

/** 建一套独立服务与渲染器。 */
function setup({load, fixture}) {
    const ui = fixture.ui();
    const services = load("src/bootstrap/create-study-services.ts").createStudyServices(ui);
    const {StudyProvider} = load("src/presentation/StudyContext.tsx");
    const originalLoad = services.progress.load;
    const render = (component, props, locale = "zh", progress) => {
        services.localization.current = () => locale;
        services.progress.load = progress ? () => progress : originalLoad;
        return renderToStaticMarkup(React.createElement(StudyProvider, {services}, React.createElement(component, props)));
    };
    return {ui, services, render};
}

const noop = () => {};
/** 停在一课里的某一屏。 */
const place = (lesson, position = 0) => ({lessonId: lesson.id, texts: lesson.texts, position, onMove: noop, onFinish: noop});
const summariesOf = catalog => new Map(catalog.lessons.map(lesson => [lesson.id, lesson]));

/* ── 线路图 ───────────────────────────────────────────────── */

test("线路图把整本教材的每一站都列出来，站牌上是当前这一站", ["page:line:zh", "page:line:en"], context => {
    const {load, fixture} = context;
    const {ui, render} = setup(context);
    const {LineScreen} = load("src/modules/curriculum/presentation/index.ts");
    const {lessonSteps} = load("src/modules/curriculum/public.ts");
    const {examHref, learnHref, lineHref} = load("src/presentation/router.ts");
    const catalog = fixture.catalog();
    const byId = summariesOf(catalog);
    let stops = 0;
    for (const book of catalog.books) {
        const ids = book.examIds?.length ? [...book.examIds].reverse() : book.lessonIds;
        const at = Math.min(1, ids.length - 1);
        stops += ids.length;
        for (const locale of ["zh", "en"]) {
            const html = render(LineScreen, {catalog, bookId: book.id, stopId: ids[at]}, locale);
            const rail = part(html, "nav", "rail");
            assert.deepEqual(hrefs(rail), ids.map(id => lineHref(book.id, id)), `站点不全或顺序不对：${book.id}`);
            assert.equal((rail.match(/aria-current="location"/g) ?? []).length, 1, `只能停在一站：${book.id}`);
            const sign = part(html, "section", "sign");
            assert(sign.includes(`${at + 1} / ${ids.length}`), `站牌上的站数不对：${book.id}`);
            assert(sign.includes(book.title.replaceAll("&", "&amp;")), `站牌上没有教材名：${book.id}`);
            assert(hrefs(sign).includes("#/books"), `站牌上要能换教材：${book.id}`);
            const lesson = byId.get(ids[at]);
            if (lesson) {
                const steps = lessonSteps(lesson.views);
                assert.deepEqual(hrefs(part(html, "nav", "sign-steps")), steps.map(step => learnHref(lesson.id, step)), `步骤入口不对：${lesson.id}`);
                assert(html.includes(`class="main depart" href="${learnHref(lesson.id, steps[0])}"`), `出发按钮要从第一步开始：${lesson.id}`);
            } else assert(html.includes(`class="main depart" href="${examHref(ids[at])}"`), `真题要能直接进考场：${ids[at]}`);
        }
    }
    assert(stops >= 230, `站数骤减，可能误删：${stops}`);
    assert(ui["ui.changeBook"].en && ui["ui.changeBook"].zh);
});

test("学过的站和步骤有标记，出发按钮接着没学完的那一步", ["page:line:zh"], context => {
    const {load, fixture} = context;
    const {ui, render} = setup(context);
    const {LineScreen} = load("src/modules/curriculum/presentation/index.ts");
    const {learnHref} = load("src/presentation/router.ts");
    const {emptyProgress} = load("src/modules/learning-progress/domain/progress.ts");
    const catalog = fixture.catalog();
    const id = "minna-no-nihongo-shokyu.1", at = "2026-11-10T00:00:00.000Z";
    const show = steps => render(LineScreen, {catalog, bookId: "minna-no-nihongo-shokyu", stopId: id}, "zh",
        {...emptyProgress(), steps: Object.fromEntries(steps.map(step => [id + ":" + step, at]))});
    const half = show(["words"]);
    assert.equal((part(half, "nav", "sign-steps").match(/class="is-done"/g) ?? []).length, 1, "只有学完的那一步打勾");
    assert(half.includes(`class="main depart" href="${learnHref(id, "grammar")}"`), "出发按钮要接着下一步");
    assert(half.includes(ui["ui.continueStep"].zh.replace("{step}", ui["ui.viewGrammar"].zh)), "按钮上写清接着学什么");
    assert(!part(half, "nav", "rail").includes('class="is-done"'), "没学完的站不能算走过");
    const all = show(["words", "grammar", "quiz"]);
    assert.equal((part(all, "nav", "rail").match(/class="is-done"/g) ?? []).length, 1, "三步都走完，这一站才算走过");
    assert(all.includes(ui["ui.walkAgain"].zh), "走完以后按钮改成再走一遍");
});

test("换教材按等级分组，每本书只出现在一个等级下", [
    "page:books:zh", "page:books:en", "level:beginner", "level:mid-intermediate", "level:intermediate", "level:jlpt-grammar", "level:jlpt-shiken",
], context => {
    const {load, fixture} = context;
    const {render} = setup(context);
    const {LineScreen} = load("src/modules/curriculum/presentation/index.ts");
    const {libraryLevels} = load("src/modules/curriculum/public.ts");
    const {lineHref} = load("src/presentation/router.ts");
    const catalog = fixture.catalog();
    for (const locale of ["zh", "en"]) {
        const html = render(LineScreen, {catalog, picking: true}, locale);
        const groups = [...html.matchAll(/<section class="picker-level" aria-labelledby="level-([^"]+)">([\s\S]*?)<\/section>/g)];
        assert.deepEqual(groups.map(match => match[1]), libraryLevels, `等级分组顺序不对：${locale}`);
        for (const [, level, body] of groups)
            assert.deepEqual(hrefs(body), catalog.books.filter(book => book.shelfLevel === level).map(book => lineHref(book.id)),
                `${level} 里的教材不对：${locale}`);
        assert.equal(countOf(html, "line-card"), catalog.books.length, "每本书只出现一次");
        assert(html.includes(`<h3 id="level-mid-intermediate">${locale === "zh" ? "中级（N2）" : "Intermediate (N2)"}</h3>`), "中级分组标题必须标出 N2");
    }
});

test("线路图上的真题显示最近一次成绩", ["exam:book-result"], context => {
    const {load, fixture} = context;
    const {ui, render} = setup(context);
    const {LineScreen} = load("src/modules/curriculum/presentation/index.ts");
    const {emptyProgress} = load("src/modules/learning-progress/domain/progress.ts");
    const {assessmentResultId} = load("src/modules/learning-progress/public.ts");
    const catalog = fixture.catalog();
    const exam = catalog.exams[0];
    assert(exam, "目录里没有真题");
    const book = catalog.books.find(item => (item.examIds ?? []).includes(exam.id));
    assert(book, "真题没有所属教材");
    const progress = emptyProgress();
    progress.results[assessmentResultId(exam.id, "exam")] = {correct: 63, total: exam.questionCount, at: "2026-11-10T00:00:00.000Z"};
    const props = {catalog, bookId: book.id, stopId: exam.id};
    for (const locale of ["zh", "en"]) {
        const label = ui["ui.examLastResult"][locale].replace("{correct}", "63").replace("{total}", String(exam.questionCount));
        const html = render(LineScreen, props, locale, progress);
        assert(html.includes(label), `${locale} 站牌上没显示真题成绩：${label}`);
        assert(html.includes('class="exam-last-result"'), `${locale} 成绩缺少标记`);
    }
    assert(!render(LineScreen, props, "zh", emptyProgress()).includes('class="exam-last-result"'), "没有成绩时不该显示成绩标记");
});

/* ── 学习画面 ─────────────────────────────────────────────── */

test("学习画面的顶栏列出这一课的全部步骤，离开回到这一站", ["page:learn:zh", "page:learn:en"], context => {
    const {load, fixture} = context;
    const {ui, render} = setup(context);
    const {LearnScreen} = load("src/modules/curriculum/presentation/index.ts");
    const {lessonSteps} = load("src/modules/curriculum/public.ts");
    const {learnHref, lineHref} = load("src/presentation/router.ts");
    const catalog = fixture.catalog();
    const byId = summariesOf(catalog);
    // 每本教材抽查前后各一课：步骤组合在整本里是稳定的。
    for (const book of catalog.books.filter(item => item.lessonIds.length))
        for (const id of new Set([book.lessonIds[0], book.lessonIds.at(-1)])) {
            const steps = lessonSteps(byId.get(id).views);
            for (const locale of ["zh", "en"]) for (const [index, step] of steps.entries()) {
                const html = render(LearnScreen, {catalog, lessonId: id, view: step, target: {}}, locale);
                const nav = part(html, "nav", "steps");
                assert.deepEqual(hrefs(nav), steps.map(item => learnHref(id, item)), `[${locale}] 步骤不对：${id}`);
                assert.equal([...nav.matchAll(/<a [^>]*>/g)].findIndex(match => match[0].includes('aria-current="step"')), index, `[${locale}] 当前步骤标错：${id}/${step}`);
                assert(html.includes(`class="round" href="${lineHref(book.id, id)}" aria-label="${ui["ui.backToLine"][locale]}"`), `[${locale}] 离开要回到这一站：${id}`);
            }
        }
});

test("到站画面指向下一站，最后一课是终点", ["page:learn:zh", "page:learn:en"], context => {
    const {load, fixture} = context;
    const {render} = setup(context);
    const {LearnScreen} = load("src/modules/curriculum/presentation/index.ts");
    const source = load("src/modules/curriculum/presentation/pages/LearnScreen.tsx");
    const {gameHref, lineHref} = load("src/presentation/router.ts");
    const catalog = fixture.catalog();
    const book = catalog.books.find(item => item.id === "minna-no-nihongo-shokyu");
    assert(render(LearnScreen, {catalog, lessonId: book.lessonIds[0], view: "end", target: {}}).includes('class="focus"'), "到站是这一课里的一个画面");
    const arrive = (id, locale) => render(source.Arrival, {catalog, summary: catalog.lessons.find(lesson => lesson.id === id)}, locale);
    for (const locale of ["zh", "en"]) {
        const first = arrive(book.lessonIds[0], locale), last = arrive(book.lessonIds.at(-1), locale);
        assert(first.includes("到着！") && hrefs(first).includes(lineHref(book.id, book.lessonIds[1])), `要能去下一站：${locale}`);
        assert(hrefs(first).includes(gameHref(book.lessonIds[0])), "有单词的课给出游戏入口");
        assert(last.includes("終点！") && !last.includes("到着！"), "最后一课没有下一站");
    }
});

/** 这一步一共有几屏。 */
function screensIn(load, services, lesson, step) {
    const {grammarPoints} = load("src/modules/grammar/public.ts");
    const {quizGroups} = load("src/modules/assessment/presentation/index.ts");
    if (step === "grammar") return grammarPoints(lesson.modules.grammar.items).length;
    if (step === "quiz") {
        const sections = services.studySession.sections(lesson);
        return quizGroups(sections.flatMap(section => section.questions),
            sections.map(section => ({label: section.module, questionIds: section.questions.map(question => question.id)}))).length;
    }
    return lesson.modules[step].items.length;
}

for (const step of ["articles", "dialogues", "patterns", "grammar", "words", "kanji", "quiz"]) {
    test(`步骤 ${step} 的每一屏在两种语言下可渲染`, [`view:${step}:zh`, `view:${step}:en`], context => {
        const {load, fixture} = context;
        const {services, render} = setup(context);
        const {StepBody} = load("src/modules/curriculum/presentation/index.ts");
        const byId = new Map(fixture.units().map(lesson => [lesson.id, lesson]));
        const candidates = fixture.catalog().lessons.filter(summary => summary.views.includes(step)).slice(0, 12);
        assert(candidates.length > 0, `没有任何课开放 ${step}，场景清单与内容已脱节`);
        for (const summary of candidates) {
            const lesson = byId.get(summary.id), total = screensIn(load, services, lesson, step);
            assert(total > 0, `开放了却没有内容：${lesson.id} / ${step}`);
            // 前几屏和最后一屏；中间的结构相同。
            for (const position of new Set([0, 1, 2, total - 1].filter(item => item < total))) for (const locale of ["zh", "en"]) {
                const html = render(StepBody, {step, lesson, position, landed: true, onMove: noop, onFinish: noop}, locale);
                assert(html.includes(`class="stage is-${step === "words" ? "word" : step === "articles" ? "article" : step.replace(/s$/, "")}`),
                    `没有画出学习画面：${lesson.id} / ${step} / ${position}`);
                assert(!html.includes('class="blank"'), `不该是空白页：${lesson.id} / ${step}`);
            }
        }
    });
}

test("单词卡：没翻开时不露意思，从检索落下来的直接翻开", ["unit:plain"], context => {
    const {load, fixture} = context;
    const {ui, render} = setup(context);
    const {WordStep} = load("src/modules/vocabulary/presentation/index.ts");
    const {gameHref} = load("src/presentation/router.ts");
    const lesson = fixture.lesson("sogo-nihongo-n2-goi.1-1");
    const words = lesson.modules.words.items;
    for (const locale of ["zh", "en"]) for (const [position, word] of words.slice(0, 6).entries()) {
        const meaning = `<h2 class="meaning">`;
        const closed = render(WordStep, {words, ...place(lesson, position)}, locale);
        assert(closed.includes(word.word) && !closed.includes(meaning), `没翻开就露了意思：${word.id}`);
        assert(!part(closed, "span", "reading").includes(word.reading), `没翻开就露了读音：${word.id}`);
        assert(closed.includes(ui["ui.wordThink"][locale]), "没翻开时提示先想一想");
        const open = render(WordStep, {words, ...place(lesson, position), landed: true}, locale);
        assert(open.includes(meaning) && open.includes(`id="${word.id}"`), `翻开后要有意思和条目 id：${word.id}`);
        for (const id of ["ui.wordForgot", "ui.wordKnown", "ui.wordTable", "ui.wordGame"])
            assert(closed.includes(ui[id][locale]), `缺少 ${id}：${locale}`);
        assert(hrefs(closed).includes(gameHref(lesson.id)), "单词这一步要有游戏入口");
    }
});

test("单词一览表列出全课的词，能筛选也能遮住一列", ["unit:plain"], context => {
    const {load, fixture} = context;
    const {ui, render} = setup(context);
    const {WordTable} = load("src/modules/vocabulary/presentation/components/WordTable.tsx");
    const byId = new Map(fixture.units().map(lesson => [lesson.id, lesson]));
    const plain = fixture.catalog().lessons.filter(summary => shapeOf(summary) === "plain" && summary.views.includes("words")).slice(0, 12);
    assert(plain.length > 0, "没有普通课");
    for (const summary of plain) for (const locale of ["zh", "en"]) {
        const lesson = byId.get(summary.id), words = lesson.modules.words.items;
        const html = render(WordTable, {words, texts: lesson.texts, lessonId: lesson.id, onOpen: noop, onClose: noop}, locale);
        assert.deepEqual([...html.matchAll(/data-word-id="([^"]+)"/g)].map(match => match[1]), words.map(word => word.id), `词条不全：${lesson.id}`);
        assert(html.includes(ui["ui.wordCount"][locale].replace("{count}", String(words.length))), `词数不对：${lesson.id}`);
        for (const id of ["ui.coverNone", "ui.coverReading", "ui.coverMeaning", "ui.backToCards"]) assert(html.includes(ui[id][locale]), `缺少 ${id}：${locale}`);
    }
});

test("词的解析：骨架占位符换成本词，辨析显示对方词义并能跳过去", ["unit:plain"], context => {
    const {load, fixture} = context;
    const {render} = setup(context);
    const {WordDetails} = load("src/modules/vocabulary/presentation/index.ts");
    const lesson = fixture.units().find(item => item.modules.words?.items.some(word => word.patterns?.length && word.contrasts?.length));
    assert(lesson, "夹具里需要有带搭配骨架和辨析的词条");
    for (const word of lesson.modules.words.items) {
        const html = render(WordDetails, {word, texts: lesson.texts, lessonId: lesson.id});
        // 占位符不能漏到页面上（漏了会被转义成 &lt;w&gt;），必须换成本词的基本形。
        assert(!html.includes("&lt;w"), `骨架占位符漏到了页面上：${word.id}`);
        assert.equal(countOf(html, "pattern-text"), word.patterns?.length ?? 0, `搭配骨架条数不对：${word.id}`);
        for (const entry of word.patterns ?? []) {
            const [before, after] = entry.pattern.split("<w>");
            assert(html.includes(`${before}<b>${word.lemma ?? word.word}</b>${after}`), `骨架没有换成本词：${entry.pattern}`);
        }
        for (const entry of word.contrasts ?? [])
            assert(html.includes(lesson.texts[entry.glossId].zh.slice(0, 4)), `辨析没有显示对方词义：${word.id}`);
    }
    // 对方也收在教材里时可以点过去，别的课的词也行。
    const word = structuredClone(lesson.modules.words.items.find(item => item.contrasts?.length));
    word.contrasts[0].wordId = "minna-no-nihongo-shokyu.3.word.5";
    assert(hrefs(render(WordDetails, {word, texts: lesson.texts, lessonId: lesson.id}))
        .includes("#/learn/minna-no-nihongo-shokyu.3/words?item=minna-no-nihongo-shokyu.3.word.5"), "辨析没有链到对方那一课");
});

test("词条用法与拆解按界面语言显示，空译文不占位", ["unit:plain"], context => {
    const {load, fixture} = context;
    const {render, ui} = setup(context);
    const {WordDetails, hasWordDetails} = load("src/modules/vocabulary/presentation/index.ts");
    const lesson = fixture.units().find(item => item.modules.words?.items.some(word => word.analysisId));
    assert(lesson, "夹具里需要有带拆解的词条");
    const word = lesson.modules.words.items.find(item => item.analysisId);
    for (const locale of ["zh", "en"]) {
        const html = render(WordDetails, {word, texts: lesson.texts, lessonId: lesson.id}, locale);
        const analysis = lesson.texts[word.analysisId][locale];
        assert(html.includes(ui["ui.grammarBreakdown"][locale]), `${locale} 词卡缺拆解标签`);
        // 引号里的日语会单独标色，所以拿引号之间最长的一截来比。
        const [excerpt] = analysis.split(/[^\p{Script=Han}a-zA-Z ]+/u).sort((left, right) => right.length - left.length);
        assert(html.includes(excerpt), `${locale} 词卡缺拆解内容`);
        // 标签以前是硬编码中文，英文界面也照印。这里按另一语言反查，防止再退化。
        for (const id of ["ui.grammarUsage", "ui.grammarBreakdown"])
            assert(!html.includes(`>${ui[id][locale === "zh" ? "en" : "zh"]}<`), `${locale} 词卡混进了另一种语言的标签：${id}`);
        const blank = structuredClone(lesson.texts);
        blank[word.analysisId][locale] = " ";
        assert(!render(WordDetails, {word, texts: blank, lessonId: lesson.id}, locale).includes(ui["ui.grammarBreakdown"][locale]), `${locale} 空译文不应显示解析`);
        const bare = {id: "w", word: "春", reading: "はる", meaningId: "m", noteIds: [word.analysisId]};
        assert(!hasWordDetails(bare, blank, locale), "只有空译文的词不算有解析");
        assert(hasWordDetails(bare, lesson.texts, locale));
    }
});

test("测验十题左右一组，只含同一块的题，题号连续", ["view:quiz:zh", "view:quiz:en"], context => {
    const {load, fixture} = context;
    const {services, render} = setup(context);
    const {StepBody} = load("src/modules/curriculum/presentation/index.ts");
    const {quizGroups} = load("src/modules/assessment/presentation/index.ts");
    const {moduleOrder} = load("src/modules/curriculum/public.ts");
    const {viewTitles} = load("src/modules/curriculum/presentation/data/view-labels.ts");
    const lesson = fixture.units().find(unit => services.studySession.sections(unit).length > 1);
    assert(lesson, "需要一课有至少两个带题模块");
    const quiz = services.studySession.sections(lesson);
    assert.deepEqual(quiz.map(section => section.module),
        moduleOrder.filter(key => quiz.some(section => section.module === key)), "测验分块必须按模块顺序");
    const source = quiz.flatMap(section => section.questions);
    const groups = quizGroups(source, quiz.map(section => ({label: viewTitles[section.module], questionIds: section.questions.map(question => question.id)})));
    assert.deepEqual(groups.flatMap(group => group.questions), source, "分组不能漏题、重题或换顺序");
    const blockOf = new Map(quiz.flatMap(section => section.questions.map(question => [question.id, viewTitles[section.module]])));
    let from = 1;
    for (const group of groups) {
        assert.equal(group.from, from, "题号必须连续");
        from += group.questions.length;
        assert(group.questions.length <= 10, "一组最多十题");
        assert(group.questions.every(question => blockOf.get(question.id) === group.label), "一组里只能有同一块的题");
    }
    assert.deepEqual(quizGroups(source.slice(0, 11), []).map(group => group.questions.length), [6, 5], "除不尽时匀开，不留一两题单独成组");
    assert.deepEqual(quizGroups([], []), []);
    for (const locale of ["zh", "en"]) {
        const html = render(StepBody, {step: "quiz", lesson, position: 0, onMove: noop, onFinish: noop}, locale);
        assert.equal((part(html, "div", "ticks").match(/<i/g) ?? []).length, groups[0].questions.length, "进度格和题数一致");
        assert.equal((part(html, "label", "jump").match(/<option/g) ?? []).length, groups.length, "要能直接跳到任何一组");
        assert(html.includes(groups[0].label), "写清这组是哪一块的题");
    }
});

test("跟读文章按角色分段，角色名只在段落头出现一次", ["view:articles:zh", "view:articles:en"], context => {
    const {load, fixture} = context;
    const {render} = setup(context);
    const {ArticleStep} = load("src/modules/reading/presentation/index.ts");
    const shadow = fixture.lesson("nihongo-namachukei.1"), plain = fixture.lesson("chukyu-o-manabo-chukyu-zenki.1");
    const [article] = shadow.modules.articles.items;
    for (const locale of ["zh", "en"]) {
        const html = render(ArticleStep, {articles: shadow.modules.articles.items, ...place(shadow)}, locale);
        assert.equal(countOf(html, "role"), article.paragraphs.filter(paragraph => paragraph.role).length, `每段只标一次角色：${locale}`);
        assert(html.includes(article.paragraphs[0].role), `没有显示第一个角色：${locale}`);
        assert.equal(countOf(html, "sentence"), article.paragraphs.flatMap(paragraph => paragraph.sentences).length, "每一句都要能点");
        assert(!render(ArticleStep, {articles: plain.modules.articles.items, ...place(plain)}, locale).includes('class="role"'), `普通叙述文不该出现角色标签：${locale}`);
    }
});

test("每条重要表現录音各自成篇后仍显示 ■ 小标题和 ①②③④ 组号", [
    "view:dialogues:zh", "view:dialogues:en", "view:articles:zh", "view:articles:en",
], context => {
    const {load, fixture} = context;
    const {render} = setup(context);
    const {ArticleStep, DialogueStep} = load("src/modules/reading/presentation/index.ts");
    const lesson = fixture.lesson("nihongo-namachukei.1");
    const dialogues = lesson.modules.dialogues.items, articles = lesson.modules.articles.items;
    // 重要表現按 CD 轨拆开：L1 等 8 课 2 篇，L5/L8 各 3 篇；前 4 篇是不带分组标记的独立会话。
    assert(dialogues.length > 4 && dialogues.length === articles.length, "会话／本文篇数应一致");
    const heads = dialogue => dialogue.lines.filter(line => line.section !== undefined || line.group !== undefined);
    for (const [position, dialogue] of dialogues.entries()) for (const locale of ["zh", "en"])
        for (const [name, html] of [
            ["会话", render(DialogueStep, {dialogues, articles, ...place(lesson, position)}, locale)],
            ["本文", render(ArticleStep, {articles, ...place(lesson, position)}, locale)],
        ]) {
            assert.equal(countOf(html, "group-head"), heads(dialogue).length, `${locale} ${name} 第 ${position + 1} 篇的分组标题数不对`);
            for (const line of heads(dialogue)) {
                if (line.section !== undefined) assert(html.includes(`■ ${line.section}`), `${locale} ${name} 缺小标题 ${line.section}`);
                if (line.group !== undefined) assert(html.includes(`<b>${line.group}</b>`), `${locale} ${name} 缺组号 ${line.group}`);
            }
            assert(html.includes(dialogue.title), `${locale} ${name} 缺篇名 ${dialogue.title}`);
            if (position < 4) assert(!html.includes('class="group-head"'), `${locale} ${name} 独立一篇不该有分组标题`);
        }
});

test("带录音的课文和会话给出原生播放器，没有录音的不给", ["view:articles:zh", "view:dialogues:en"], context => {
    const {load, fixture} = context;
    const {render} = setup(context);
    const {ArticleStep, DialogueStep} = load("src/modules/reading/presentation/index.ts");
    const {siteMediaUrl} = load("src/presentation/site-media.ts");
    const articlesOf = unit => unit.modules.articles?.items ?? [];
    // 录音是逐课补进来的，夹具按特征找而不是写死书名。
    const withAudio = fixture.units().find(unit => articlesOf(unit)[0]?.audio && !unit.modules.dialogues);
    const without = fixture.units().find(unit => articlesOf(unit).length > 0 && articlesOf(unit).every(article => !article.audio));
    const spoken = fixture.units().find(unit => unit.modules.dialogues && articlesOf(unit)[0]?.audio);
    assert(withAudio && without && spoken, "缺少带录音／不带录音的夹具");
    const player = (html, audio) => html.includes('class="recording"') && html.includes(`src="${siteMediaUrl(audio)}"`)
        && html.includes('preload="metadata"');
    for (const locale of ["zh", "en"]) {
        assert(player(render(ArticleStep, {articles: articlesOf(withAudio), ...place(withAudio)}, locale), articlesOf(withAudio)[0].audio), `课文缺播放器：${locale}`);
        assert(player(render(DialogueStep, {dialogues: spoken.modules.dialogues.items, articles: articlesOf(spoken), ...place(spoken)}, locale), articlesOf(spoken)[0].audio), `会话缺播放器：${locale}`);
        assert(!render(ArticleStep, {articles: articlesOf(without), ...place(without)}, locale).includes("<audio"), `不带录音的不该有播放器：${locale}`);
        assert(!render(DialogueStep, {dialogues: spoken.modules.dialogues.items, ...place(spoken)}, locale).includes("<audio"), `没有对应本文时不该有播放器：${locale}`);
    }
});

test("例句的角色、正文和按钮在同一行，译文挂在下面", ["view:grammar:zh", "view:grammar:en"], context => {
    const {load, fixture} = context;
    const {render} = setup(context);
    const {ExampleList} = load("src/presentation/components/ExampleList.tsx");
    const lesson = fixture.units().find(unit => (unit.modules.grammar?.items ?? []).some(grammar =>
        grammar.examples.some(example => example.kind === "dialogue" && example.lines.some(line => line.translationId))));
    assert(lesson, "教材里要有带译文的对话例句，否则这个布局无从验证");
    const examples = lesson.modules.grammar.items.flatMap(grammar => grammar.examples);
    const lines = examples.flatMap(example => example.kind === "dialogue" ? example.lines : [example]);
    for (const locale of ["zh", "en"]) {
        const html = render(ExampleList, {examples, texts: lesson.texts, lessonId: lesson.id}, locale);
        const rows = html.split('<div class="example-line">').slice(1).map(row => row.split("</div>")[0]);
        assert.equal(rows.length, lines.length, "一句一行");
        rows.forEach((row, index) => {
            assert.equal(row.includes('<p><b class="role"'), !!lines[index].role, "有说话人时标在句首");
            assert(row.indexOf("</p>") < row.indexOf('class="say"'), "朗读按钮在正文后面、不在正文里");
            assert.equal(row.includes("<small>"), !!lines[index].translationId, "译文单独一段");
        });
    }
});

/** 一条文法的例句里出现的对话角色，声音菜单必须照这个清单配置。 */
const rolesIn = grammar => [...new Set(grammar.examples.flatMap(example =>
    example.kind === "dialogue" ? example.lines.map(line => line.role).filter(Boolean) : []))];

test("有朗读按钮的步骤都能就地选声音、调语速", [
    "view:articles:zh", "view:dialogues:zh", "view:patterns:zh", "view:grammar:zh", "view:words:zh", "view:kanji:zh",
], context => {
    const {load, fixture} = context;
    const {render} = setup(context);
    const {StepBody} = load("src/modules/curriculum/presentation/index.ts");
    // 遍历全部步骤：以后哪一步加了朗读按钮却忘了声音菜单，这里会直接失败。
    for (const step of ["articles", "dialogues", "patterns", "grammar", "words", "kanji"]) {
        const lesson = fixture.units().find(unit => unit.modules[step]?.items.length);
        const html = render(StepBody, {step, lesson, position: 0, onMove: noop, onFinish: noop});
        assert(/class="say( is-wide)?"/.test(html), `${step} 应该有朗读按钮`);
        const menu = part(html, "dialog", "modal voice-menu");
        assert(menu.includes("<select") && menu.includes('type="range"'), `${step} 的声音菜单缺少声音或语速`);
        const roles = step === "dialogues" ? new Set(lesson.modules.dialogues.items[0].lines.map(line => line.role).filter(Boolean)).size : 0;
        if (step !== "grammar") assert.equal((menu.match(/<select/g) ?? []).length, 1 + roles, `${step} 的声音下拉数不对`);
    }
});

test("文法例句里的 A/B 对话按角色配音，单句例句仍用默认声音", ["view:grammar:zh", "view:grammar:en"], context => {
    const {load, fixture} = context;
    const {ui, render} = setup(context);
    const {GrammarStep} = load("src/modules/grammar/presentation/index.ts");
    const {grammarPoints} = load("src/modules/grammar/public.ts");
    const find = wanted => {
        for (const lesson of fixture.units()) {
            const position = grammarPoints(lesson.modules.grammar?.items ?? []).findIndex(({grammar}) => wanted(rolesIn(grammar).length, grammar));
            if (position >= 0) return {lesson, position};
        }
    };
    const spoken = find(count => count >= 2), plain = find((count, grammar) => count === 0 && grammar.examples.length > 0);
    assert(spoken && plain, "教材里要有带双人对话例句和只有单句例句的文法");
    for (const locale of ["zh", "en"]) {
        const labels = ({lesson, position}) => [...part(render(GrammarStep, {grammars: lesson.modules.grammar.items, ...place(lesson, position)}, locale),
            "dialog", "modal voice-menu").matchAll(/<label>([^<]*)<select/g)].map(match => match[1]);
        const {grammar} = grammarPoints(spoken.lesson.modules.grammar.items)[spoken.position];
        assert.deepEqual(labels(spoken), [ui["ui.speechVoice"][locale], ...rolesIn(grammar)], `默认声音加每个角色各一个下拉：${locale}`);
        assert.deepEqual(labels(plain), [ui["ui.speechVoice"][locale]], `纯单句文法只有默认声音：${locale}`);
    }
});

/* ── 课的模块组合 ─────────────────────────────────────────── */

const shapeOf = summary => summary.views.includes("kanji")
    ? summary.views.includes("words") ? "absorbed-kanji" : "kanji-group"
    : "plain";

for (const [shape, expected] of [["kanji-group", ["kanji", "quiz"]], ["absorbed-kanji", ["words", "kanji"]]])
    test(shape === "kanji-group" ? "纯汉字课只有汉字与测验两步" : "汉字与词表并存的课两步都保留", [`unit:${shape}`], context => {
        const {load, fixture} = context;
        const {render} = setup(context);
        const {LearnScreen} = load("src/modules/curriculum/presentation/index.ts");
        const {learnHref} = load("src/presentation/router.ts");
        const catalog = fixture.catalog();
        const lessons = catalog.lessons.filter(summary => shapeOf(summary) === shape).slice(0, 6);
        assert(lessons.length > 0, `没有这种课：${shape}`);
        for (const {id} of lessons) {
            const steps = hrefs(part(render(LearnScreen, {catalog, lessonId: id, target: {}}), "nav", "steps"));
            for (const step of expected) assert(steps.includes(learnHref(id, step)), `缺少步骤 ${step}：${id}`);
            if (shape === "kanji-group") assert.equal(steps.length, 2, `纯汉字课恰好两步：${id}`);
        }
    });

/* ── 生词本、找不到、外壳 ─────────────────────────────────── */

test("生词本空着时说清词从哪儿来；成绩记录在同一页", ["page:notebook:zh", "page:notebook:en"], context => {
    const {load, fixture} = context;
    const {ui, render} = setup(context);
    const {NotebookScreen} = load("src/modules/curriculum/presentation/index.ts");
    const {learnHref} = load("src/presentation/router.ts");
    const {emptyProgress} = load("src/modules/learning-progress/domain/progress.ts");
    const catalog = fixture.catalog(), at = "2026-11-10T00:00:00.000Z";
    for (const locale of ["zh", "en"]) {
        const empty = render(NotebookScreen, {catalog, review: false}, locale, emptyProgress());
        assert(empty.includes(ui["ui.notebookEmpty"][locale]) && empty.includes(ui["ui.noPracticeNote"][locale]), `空生词本的说明不对：${locale}`);
        const id = "minna-no-nihongo-shokyu.1";
        const scored = render(NotebookScreen, {catalog, review: false}, locale, {...emptyProgress(), results: {[id + ":quiz"]: {correct: 7, total: 9, at}}});
        assert(scored.includes(`href="${learnHref(id, "quiz")}"`) && scored.includes("7 / 9"), `最近的测验没有列出来：${locale}`);
        const waiting = render(NotebookScreen, {catalog, review: false}, locale, {...emptyProgress(), words: {[id + ".word.1"]: {saved: true, mastered: false}}});
        assert(waiting.includes(ui["ui.loading"][locale]) && !waiting.includes(ui["ui.notebookEmpty"][locale]), "词还没读出来时不能说生词本是空的");
    }
});

test("顶栏：线路图、生词本、查找、设置，语言切换在最右", ["page:line:zh", "page:line:en"], context => {
    const {load} = context;
    const {ui, render} = setup(context);
    const {Shell} = load("src/presentation/shell/Shell.tsx");
    for (const locale of ["zh", "en"]) {
        const html = render(Shell, {section: "notebook", focused: false, lineHref: "#/line/a/b", onFind: noop, children: null}, locale);
        const nav = part(html, "header", "top").match(/<nav[^>]*>([\s\S]*?)<\/nav>/)[1];
        assert.deepEqual(hrefs(nav), ["#/line/a/b", "#/notebook", "#/settings"], `导航目的地不对：${locale}`);
        for (const id of ["ui.lineMap", "ui.notebook", "ui.searchNav", "ui.settings"]) assert(nav.includes(ui[id][locale]), `导航缺少 ${id}：${locale}`);
        assert.equal((nav.match(/aria-current="page"/g) ?? []).length, 1, "只亮当前这一项");
        assert(html.indexOf("</nav>") < html.indexOf('class="language-switch"'), "语言切换在导航右边");
        const focused = render(Shell, {section: "none", focused: true, onFind: noop, children: null}, locale);
        assert(!focused.includes("<header") && focused.includes('id="main"'), "学习、考试、游戏时收起顶栏");
    }
});

test("设置页有显示、朗读、学习记录和 App 四组，清空记录要再确认一次", ["page:settings:zh", "page:settings:en"], context => {
    const {load} = context;
    const {ui, render} = setup(context);
    const {SettingsScreen} = load("src/presentation/pages/SettingsScreen.tsx");
    for (const locale of ["zh", "en"]) {
        const html = render(SettingsScreen, {}, locale);
        const text = id => ui[id][locale].replaceAll("&", "&amp;");
        const groups = [...html.matchAll(/<section class="setting-group"[^>]*><h2[^>]*>([^<]+)<\/h2>/g)].map(match => match[1]);
        assert.deepEqual(groups, ["ui.displaySettings", "ui.speechSettings", "ui.dataTools", "ui.androidApp"].map(text), `分组不对：${locale}`);
        for (const id of ["ui.dayMode", "ui.nightMode", "ui.textScale", "ui.export", "ui.import", "ui.clearProgress", "ui.downloadAndroid"])
            assert(html.includes(text(id)), `设置页缺少 ${id}：${locale}`);
        assert(html.includes('id="text-scale-range"'), "放大倍率滑杆在显示设置里");
        assert(!html.includes(text("ui.clearProgressConfirm")), `确认按钮不应直接出现：${locale}`);
    }
    context.globals({window: {location: {hash: "#/settings"}, akamonkaiAndroid: {checkUpdates() {}}}});
    const app = render(SettingsScreen, {}, "zh");
    assert(app.includes(ui["ui.checkUpdates"].zh), "App 壳里要有检查更新按钮");
    assert(!app.includes("data-android-download"), "App 里不再给 APK 下载");
});

test("界面文案没有多余的：每一条都有地方用", [], ({fixture}) => {
    const fs = require("node:fs"), path = require("node:path");
    const files = directory => fs.readdirSync(directory, {withFileTypes: true}).flatMap(entry =>
        entry.isDirectory() ? files(path.join(directory, entry.name)) : [path.join(directory, entry.name)]);
    const source = files("src").filter(file => /\.tsx?$/.test(file) && !file.endsWith("ui-text-ids.ts"))
        .map(file => fs.readFileSync(file, "utf8")).join("\n");
    assert.deepEqual(Object.keys(fixture.ui()).filter(id => !source.includes(`"${id}"`)), [], "这些文案已经没有页面在用");
});

/* ── 真题考场 ─────────────────────────────────────────────── */

const exams = () => compileExams().map(({questionCount: _ignored, ...exam}) => exam);

test("読解正文一段一个段落，同组第二篇起也看得到大题指示", ["exam:passage-render"], context => {
    const {load} = context;
    const {render} = setup(context);
    const {ExamSheetText, examItems} = load("src/modules/exam/presentation/index.ts");
    const items = exams().flatMap(exam => examItems(exam));
    const long = items.find(item => (item.section.body?.length ?? 0) > 1);
    assert(long, "真题里没有多段文章，这个用例失去意义");
    assert.equal(countOf(render(ExamSheetText, {item: long}), "passage-text"), long.section.body.length, "正文段落数不对");
    const later = items.filter(item => item.section.module === "reading" && !item.section.instruction);
    assert(later.length > 0 && later.every(item => item.instruction), "同组后面几篇要沿用第一篇的指示");
    assert(render(ExamSheetText, {item: later[0]}).includes(later[0].instruction.slice(0, 8)));
});

test("考场一屏一题：答题卡列出全部计分题，按题落点", ["exam:passage-render", "exam:no-audio"], context => {
    const {load} = context;
    const {ui, render} = setup(context);
    const {ExamRoom, examItems} = load("src/modules/exam/presentation/index.ts");
    const {examScoredQuestions} = load("src/modules/exam/public.ts");
    const all = exams();
    const withAudio = all.find(exam => exam.listening.audio), without = all.find(exam => !exam.listening.audio);
    assert(withAudio && without, "需要有音源和没有音源的卷子各一份");
    for (const exam of [withAudio, without]) for (const locale of ["zh", "en"]) {
        const items = examItems(exam);
        assert.deepEqual(items.map(item => item.question.id), examScoredQuestions(exam).map(question => question.id), "一格对一道计分题");
        const html = render(ExamRoom, {exam, target: {}}, locale), sheet = part(html, "nav", "sheet");
        assert.equal((sheet.match(/<button/g) ?? []).length, items.length, `答题卡格数不对：${exam.id}`);
        assert.equal(sheet.includes(ui["ui.examNoAudio"][locale]), exam === without, "没有音源的聴解要说明原因");
        assert.equal((html.match(/<audio/g) ?? []).length, exam === withAudio ? 1 : 0, "全卷只有一个播放器");
        assert(html.includes(`id="${items[0].question.id}"`), "从第一题开始");
        if (exam === without) continue;
        assert(html.includes('class="listening" hidden=""'), "不在聴解时收起播放器");
        const listening = items.findIndex(item => item.section.module === "listening");
        const heard = render(ExamRoom, {exam, position: listening, target: {}}, locale);
        assert(heard.includes('<div class="listening"><audio'), "到了聴解才露出播放器");
        const reading = items.find(item => item.section.module === "reading");
        for (const item of [reading.section.id, reading.question.id])
            assert(render(ExamRoom, {exam, target: {item}}, locale).includes(`id="${reading.question.id}"`), "旧链接的小节、题目锚点要落到那一题");
    }
});

/* ── 语音设置与教程（与内容模型无关，保留原有断言） ─────────── */

test("朗读设置显示引擎检测面板", ["speech:loading"], context => {
    const {load} = context;
    const {render} = setup(context);
    const {SpeechControls} = load("src/presentation/components/SpeechControls.tsx");
    const zh = render(SpeechControls, {}, "zh");
    const en = render(SpeechControls, {}, "en");

    for (const html of [zh, en]) {
        assert(html.includes('class="speech-diagnostics"'), "必须渲染引擎检测面板");
        assert(html.includes("Web Speech API"), "支持时必须说明实际引擎");
    }
    assert(zh.includes("朗读引擎") && zh.includes("系统声音"), "检测面板缺少中文标签");
    assert(en.includes("Speech engine") && en.includes("System voices"), "检测面板缺少英文标签");
    assert(zh.includes("正在等待设备日语声音加载"), "声音未到位时必须提示加载中");
    assert(en.includes("Waiting for Japanese device voices"));
    assert(!zh.includes('class="speech-voice-tag"'), "没有声音时不得显示本地/在线标记");
});

test("引擎检测面板列出日语声音并标注本地/在线", ["speech:ready"], context => {
    const {load} = context;
    const {services, render} = setup(context);
    const {SpeechControls} = load("src/presentation/components/SpeechControls.tsx");
    const voices = [
        {voiceURI: "local-ja", name: "Microsoft Nanami", lang: "ja-JP", localService: true},
        {voiceURI: "cloud-ja", name: "Cloud Japanese", lang: "ja", localService: false},
        {voiceURI: "zh-tts", name: "Chinese TTS", lang: "zh-CN", localService: true},
    ];
    context.globals({
        window: {
            SpeechSynthesisUtterance: class {
                constructor(text) {
                    this.text = text;
                }
            },
            localStorage: {getItem: () => null, setItem() {
            }},
            speechSynthesis: {
                getVoices: () => voices,
                speak() {
                },
                cancel() {
                },
                addEventListener() {
                },
                removeEventListener() {
                },
            },
        },
    });
    context.cleanup(services.speech.initialize());

    const zh = render(SpeechControls, {}, "zh");
    assert(zh.includes("Microsoft Nanami") && zh.includes("Cloud Japanese"), "每个日语声音都要列出");
    assert(zh.includes('<span class="speech-voice-tag">本地</span>'), "本地声音必须标注");
    assert(zh.includes('<span class="speech-voice-tag">在线（非本地）</span>'), "在线声音必须标注");
    assert(zh.includes('<code>ja-JP</code>') && zh.includes('<code>ja</code>'), "必须显示声音语言");
    assert(zh.includes('<span class="speech-count">2</span>'), "必须显示日语声音数量");
    assert(!zh.includes("Chinese TTS"), "非日语声音不得出现在列表里");
    assert(zh.includes("已隐藏 1 个非日语声音。"), "隐藏数量必须交代");
    const selected = zh.match(/<li aria-current="true">([\s\S]*?)<\/li>/)?.[1] ?? "";
    assert(selected.includes("Microsoft Nanami"), "默认选中本地声音，且要在列表里标出来");
    assert(!zh.includes("正在等待设备日语声音加载"), "声音到位后不得再提示加载中");
});

test("除手机与 Windows 外的桌面不给下载入口", ["speech:ready"], context => {
    const {load} = context;
    const {services, render} = setup(context);
    const {SpeechControls} = load("src/presentation/components/SpeechControls.tsx");
    context.globals({
        window: {
            SpeechSynthesisUtterance: class {
                constructor(text) {
                    this.text = text;
                }
            },
            localStorage: {getItem: () => null, setItem() {
            }},
            speechSynthesis: {
                getVoices: () => [{voiceURI: "local-ja", name: "Microsoft Nanami", lang: "ja-JP", localService: true}],
                speak() {
                },
                cancel() {
                },
                addEventListener() {
                },
                removeEventListener() {
                },
            },
        },
    });
    context.cleanup(services.speech.initialize());

    const desktop = render(SpeechControls, {}, "zh");
    assert(desktop.includes('class="speech-diagnostics"'), "检测面板照旧");
    assert(!desktop.includes('class="engine-download"'), "没有安装包的平台不该出现下载入口");
});

test("Windows 给出本地语音引擎的下载入口", ["speech:ready", "speech:windows-engine"], context => {
    const {load} = context;
    const {services, render} = setup(context);
    const {SpeechControls} = load("src/presentation/components/SpeechControls.tsx");
    const {windowsEngineUrl} = load("src/presentation/components/speech-engine-link.ts");
    context.globals({
        navigator: {userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36"},
        window: {
            SpeechSynthesisUtterance: class {
                constructor(text) {
                    this.text = text;
                }
            },
            localStorage: {getItem: () => null, setItem() {
            }},
            speechSynthesis: {
                getVoices: () => [{voiceURI: "en-us", name: "Microsoft David", lang: "en-US", localService: true}],
                speak() {
                },
                cancel() {
                },
                addEventListener() {
                },
                removeEventListener() {
                },
            },
        },
    });
    context.cleanup(services.speech.initialize());

    const html = render(SpeechControls, {}, "zh");
    assert(html.includes('class="engine-download"'), "Windows 必须给出下载入口");
    assert(html.includes(`href="${windowsEngineUrl}"`), "指向 Windows 语音引擎安装包");
    assert(html.includes("下载 Windows 语音引擎"), "按钮文案要说清装的是什么");
    assert(!html.includes("VoiceVox_TTS.apk"), "Windows 不该看到安卓的安装包");
    assert(html.includes("时间和语言"), "Windows 的提示要指向系统语音设置");
    assert(!html.includes("语言和输入法"), "不得把手机的设置路径搬到这里");
});

test("安卓壳给出手机端 TTS 的下载入口", ["speech:android-device"], context => {
    const {load} = context;
    const {services, render} = setup(context);
    const {SpeechControls} = load("src/presentation/components/SpeechControls.tsx");
    const {androidEngineUrl} = load("src/presentation/components/speech-engine-link.ts");
    context.globals({
        window: {
            AndroidSpeech: {},
            SpeechSynthesisUtterance: class {
                constructor(text) {
                    this.text = text;
                }
            },
            localStorage: {getItem: () => null, setItem() {
            }},
            speechSynthesis: {
                getVoices: () => [],
                speak() {
                },
                cancel() {
                },
                addEventListener() {
                },
                removeEventListener() {
                },
            },
        },
    });
    context.cleanup(services.speech.initialize());

    const phone = render(SpeechControls, {}, "zh");
    assert(phone.includes('class="engine-download"'), "手机上也必须有下载入口");
    assert(phone.includes(`href="${androidEngineUrl}"`), "没有原生桥时手机上指向 TTS 引擎安装包");
    assert(phone.includes("下载手机端 TTS"), "手机上的按钮文案");
    assert(!phone.includes("VoicevoxSapiSetup"), "手机上不该看到 Windows 的安装包");

    // 壳里（有 installEngine 桥）不再把用户送去浏览器：同样的位置换成按钮，下完自己装。
    context.globals({window: {AndroidSpeech: {}, akamonkaiAndroid: {installEngine() {
    }}}});
    const shell = render(SpeechControls, {}, "zh");
    assert(shell.includes('<button type="button" class="main engine-download-get"'), "壳里应换成按钮");
    assert(!shell.includes(`href="${androidEngineUrl}"`), "壳里不该再给浏览器下载链接");
    assert(!shell.includes('target="_blank"'), "壳里点下载不该跳出 App");
});

test("语音教程分手机与 Windows 两套步骤", ["page:guide:zh", "page:guide:en"], context => {
    const {load} = context;
    const {render} = setup(context);
    const {SpeechGuideScreen} = load("src/presentation/pages/SpeechGuideScreen.tsx");
    const {androidEngineUrl, windowsEngineUrl} = load("src/presentation/components/speech-engine-link.ts");
    const zh = render(SpeechGuideScreen, {}, "zh");
    const en = render(SpeechGuideScreen, {}, "en");

    for (const html of [zh, en]) {
        assert(html.includes('class="guide"'), "必须渲染教程页");
        assert(html.includes(androidEngineUrl), "必须链到手机端 TTS 安装包");
        assert(html.includes(windowsEngineUrl), "必须链到 Windows 语音引擎安装包");
        assert.equal((html.match(/<li>/g) || []).length, 8, "手机四步 + Windows 四步");
        assert(html.includes('href="#/settings"'), "要能回到朗读设置");
    }
    assert(zh.includes("常见问题") && en.includes("Questions"), "常见问题必须双语");
    assert(zh.includes("日语语音") && en.includes("Japanese voice"), "标题要说明只装日语语音");
    assert(zh.includes("VoicevoxSapiSetup.exe") && en.includes("VoicevoxSapiSetup.exe"), "要点名装的是哪个程序");
    const windowsPart = zh.slice(zh.indexOf('id="guide-steps-windows"'), zh.indexOf('id="guide-faq"'));
    assert(windowsPart.includes("时间和语言"), "Windows 的设置路径要写对");
    assert(!windowsPart.includes("语言和输入法"), "不得把手机的设置路径搬进 Windows 一节");
    assert(!windowsPart.includes("VoiceVox_TTS.apk"), "Windows 一节不得塞安卓的安装包");

    // 壳里第一步是「点一下，剩下的壳自己做」：不再给下载链接。
    context.globals({window: {akamonkaiAndroid: {installEngine() {
    }}}});
    const shell = render(SpeechGuideScreen, {}, "zh");
    assert(shell.includes('<button type="button" class="main guide-action"'), "壳里第一步应换成按钮");
    assert(!shell.includes(`href="${androidEngineUrl}"`), "壳里不该再给安卓安装包的下载链接");
    assert(shell.includes("下载和安装都由 App 自己完成"), "壳里要说明不用自己去装");
});
