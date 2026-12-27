import assert from "../assertions.mjs";
import {createRequire} from "node:module";
import {test} from "../harness.mjs";

/** 站内地址，和改版前地址的跳转。收藏过的、发给别人的链接都要继续能用。 */

const require = createRequire(import.meta.url);
const React = require("react");
const {renderToStaticMarkup} = require("react-dom/server");

const router = ({load}) => load("src/presentation/router.ts");

function setup({load, fixture}) {
    const services = load("src/bootstrap/create-study-services.ts").createStudyServices(fixture.ui());
    const {StudyProvider} = load("src/presentation/StudyContext.tsx");
    return (component, props, progress) => {
        if (progress) services.progress.load = () => progress;
        return renderToStaticMarkup(React.createElement(StudyProvider, {services}, React.createElement(component, props)));
    };
}

test("每个地址写出来再读回去不变", ["route:valid"], context => {
    const r = router(context);
    const tricky = "a b&c=d/漢字?#%";
    const cases = [
        [r.homeHref, {page: "line"}],
        [r.booksHref, {page: "books"}],
        [r.settingsHref, {page: "settings"}],
        [r.speechGuideHref, {page: "speech"}],
        [r.notebookHref, {page: "notebook", review: false, position: undefined}],
        [r.reviewHref(2), {page: "notebook", review: true, position: 2}],
        [r.lineHref("b"), {page: "line", bookId: "b"}],
        [r.lineHref("b", tricky), {page: "line", bookId: "b", stopId: tricky}],
        [r.learnHref("b.1"), {page: "learn", lessonId: "b.1", view: undefined, position: undefined, target: {}}],
        [r.learnHref("b.1", "words", 4), {page: "learn", lessonId: "b.1", view: "words", position: 4, target: {}}],
        [r.learnHref("b.1", "words", undefined, {item: tricky}), {page: "learn", lessonId: "b.1", view: "words", position: undefined, target: {item: tricky}}],
        [r.learnHref("b.1", "grammar", undefined, {find: tricky}), {page: "learn", lessonId: "b.1", view: "grammar", position: undefined, target: {find: tricky}}],
        [r.gameHref("b.1"), {page: "game", lessonId: "b.1", stage: undefined}],
        [r.gameHref(tricky, 3), {page: "game", lessonId: tricky, stage: 3}],
        [r.examHref("e.1", 0), {page: "exam", examId: "e.1", position: 0, target: {}}],
        [r.findHref(tricky), {page: "find", query: tricky}],
    ];
    for (const [href, route] of cases) assert.deepEqual(r.parseRoute(href), route, href);
    assert.equal(r.learnHref("b.1", "words", 0), "#/learn/b.1/words/1", "地址里从 1 数");
});

test("地址不写全时回到线路图，坏地址不抛错", ["route:missing", "route:invalid"], context => {
    const r = router(context);
    for (const hash of ["", "#", "#/", "#main"]) assert.deepEqual(r.parseRoute(hash), {page: "line"}, `「${hash}」应是线路图`);
    for (const hash of ["#/learn", "#/line", "#/exam", "#/game", "#/nowhere/1"]) assert.equal(r.parseRoute(hash).page, "missing", hash);
    for (const value of ["0", "-1", "1.5", "abc", "99999999999999999999"])
        assert.equal(r.parseRoute("#/learn/b.1/words/" + value).position, undefined, `位置写错当没写：${value}`);
    assert.equal(r.parseRoute("#/learn/%E0%A4%A").lessonId, "%E0%A4%A", "坏掉的 % 编码原样留着，不能抛错");
    const render = setup(context), catalog = context.fixture.catalog();
    const {LearnScreen, LineScreen} = context.load("src/modules/curriculum/presentation/index.ts");
    const missing = context.fixture.ui()["ui.lessonNotFound"].zh;
    for (const html of [
        render(LineScreen, {catalog, bookId: "missing"}),
        render(LearnScreen, {catalog, lessonId: "missing", target: {}}),
        // 更早的单字地址和旧页签名：内容已经没有了，要明说，不能落到别的课。
        render(LearnScreen, {catalog, lessonId: "kanji-new-301", view: "kanji", target: {}}),
        render(LearnScreen, {catalog, lessonId: catalog.lessons[0].id, view: "word-test", target: {}}),
    ]) assert(html.includes(missing) && html.includes('href="#/"'), "要说明这里没有内容，并能回到线路图");
});

test("改版前的地址转到对应的新地址", ["route:legacy"], context => {
    const {legacyHash, parseRoute} = router(context);
    const cases = {
        "?unit=b.1": "#/learn/b.1",
        "?unit=b.1&view=grammar": "#/learn/b.1/grammar",
        "?unit=b.1&view=words&track=words": "#/learn/b.1/words",
        "?unit=b.1&view=words#b.1.word.3": "#/learn/b.1/words?item=b.1.word.3",
        "?unit=b.1&view=kanji#character-b.1.kanji.2": "#/learn/b.1/kanji?item=b.1.kanji.2",
        "?unit=b.1&view=quiz#quiz-block-grammar": "#/learn/b.1/quiz",
        "?book=b": "#/line/b",
        "?book=b&focus=b.7": "#/line/b/b.7",
        "?exam=e.1": "#/exam/e.1",
        "?exam=e.1#e.1.reading.2": "#/exam/e.1?item=e.1.reading.2",
        "?game=b.1": "#/game/b.1",
        "?game=b.1&stage=2": "#/game/b.1/2",
        "?page=library": "#/books",
        "?page=words": "#/",
        "?page=words&focus=b.7": "#/line/b/b.7",
        "?page=words#words-b": "#/line/b",
        "?page=words#words-unit-b.7": "#/line/b/b.7",
        "?page=search&q=%E9%9F%B3%E6%A5%BD": "#/find?q=%E9%9F%B3%E6%A5%BD",
        "?page=settings": "#/settings",
        "?page=speech": "#/speech",
        "#catalog": "#/books",
        "#settings": "#/settings",
        "#search": "#/find",
    };
    for (const [old, expected] of Object.entries(cases)) {
        const url = new URL("https://example.test/" + old);
        assert.equal(legacyHash(url.search, url.hash), expected, old);
        assert.notEqual(parseRoute(expected).page, "missing", `转过去的地址自己要能打开：${expected}`);
    }
    for (const [search, hash] of [["", ""], ["", "#/settings"], ["?utm=1", ""], ["", "#main"]])
        assert.equal(legacyHash(search, hash), null, "不是旧地址就不动它");
});

test("以前能打开的每一课、每个页签，跳转后都还在", ["route:legacy", "route:valid"], context => {
    const {legacyHash, parseRoute} = router(context);
    const {stepFor} = context.load("src/modules/curriculum/public.ts");
    for (const {id, views} of context.fixture.source.catalog.lessons) for (const view of [undefined, ...views]) {
        const route = parseRoute(legacyHash(`?unit=${id}${view ? "&view=" + view : ""}`, ""));
        assert.equal(route.lessonId, id);
        assert(stepFor(route.view, views), `旧链接断了：${id}/${view}`);
    }
});

test("线路图停在地址写的那一站；没写就回到上次学到的地方", ["route:focus", "route:cross-book"], context => {
    const render = setup(context), catalog = context.fixture.catalog();
    const {LineScreen} = context.load("src/modules/curriculum/presentation/index.ts");
    const {emptyProgress} = context.load("src/modules/learning-progress/domain/progress.ts");
    const current = html => html.match(/<a [^>]*aria-current="location"[^>]*>/g)?.map(tag => tag.match(/id="stop-([^"]+)"/)[1]);
    const minna = catalog.books.find(book => book.id === "minna-no-nihongo-shokyu");
    const visited = (unitId, view) => ({...emptyProgress(), lastVisited: {unitId, view, at: "2026-11-10T00:00:00.000Z"}});

    assert.deepEqual(current(render(LineScreen, {catalog, bookId: minna.id, stopId: minna.lessonIds[41]}, emptyProgress())), [minna.lessonIds[41]]);
    assert.deepEqual(current(render(LineScreen, {catalog}, emptyProgress())), [minna.lessonIds[0]], "第一次来从初级的第一课开始");
    const other = catalog.books.find(book => book.id === "sogo-nihongo-n2-goi");
    assert.deepEqual(current(render(LineScreen, {catalog}, visited(other.lessonIds[4], "words"))), [other.lessonIds[4]], "回到上次学到的那条线、那一站");
    const exam = catalog.exams[0];
    assert.deepEqual(current(render(LineScreen, {catalog}, visited(exam.id, "exam"))), [exam.id], "上次考的是真题，就停在那场考试");
    assert.deepEqual(current(render(LineScreen, {catalog}, visited("removed.1", "words"))), [minna.lessonIds[0]], "记录指向的课没了，当作第一次来");

    // 别的教材的课不会混进这条线，也不影响停在哪儿。
    const crossed = render(LineScreen, {catalog, bookId: minna.id, stopId: other.lessonIds[0]}, visited(other.lessonIds[4], "words"));
    assert.deepEqual(current(crossed), [minna.lessonIds[0]]);
    assert(!crossed.includes(`id="stop-${other.lessonIds[0]}"`));
});
