import assert from "../assertions.mjs";
import fs from "node:fs";
import {createRequire} from "node:module";
import {test} from "../harness.mjs";

/**
 * 首页风景、教材明信片和赤牛的出场规则。
 *
 * 图片用相对地址引用，构建不会替我们检查文件在不在，漏一张就是线上一个破图。
 */

const require = createRequire(import.meta.url);
const React = require("react");
const {renderToStaticMarkup} = require("react-dom/server");

const exists = url => fs.existsSync("public/" + url.replace("./", ""));
const hasAkabeko = html => html.includes('class="akabeko ');

function setup({load, fixture}, locale = "zh", theme) {
    const services = load("src/bootstrap/create-study-services.ts").createStudyServices(fixture.ui());
    const {StudyProvider} = load("src/presentation/StudyContext.tsx");
    services.localization.current = () => locale;
    if (theme) services.appearance.current = () => theme;
    return (component, props) =>
        renderToStaticMarkup(React.createElement(StudyProvider, {services}, React.createElement(component, props)));
}

test("首页风景按小时分四个时段，每个时段两种画幅的图都在", [], ({load}) => {
    const {greetings, timeOfDay, townArt} = load("src/modules/curriculum/presentation/data/home-art.ts");
    const expected = {0: "night", 4: "night", 5: "dawn", 9: "dawn", 10: "day", 15: "day", 16: "dusk", 18: "dusk", 19: "night", 23: "night"};
    for (const [hour, time] of Object.entries(expected)) assert.equal(timeOfDay(Number(hour)), time, `${hour} 点`);
    for (const time of Object.keys(greetings)) for (const frame of ["wide", "tall"])
        assert(exists(townArt(time, frame)), `缺少风景图：${time}-${frame}`);
});

test("每本教材都有自己的明信片，新教材退回通用的那张", [], ({load, fixture}) => {
    const {postcardArt} = load("src/modules/curriculum/presentation/data/home-art.ts");
    const fallback = postcardArt("没有这本书");
    assert(exists(fallback), "缺少通用明信片");
    for (const book of fixture.catalog().books) assert(exists(postcardArt(book.id)), `明信片文件不存在：${book.id}`);
});

test("首页铺着这个时段的风景和问候，入夜模式一律用夜景", [], context => {
    const {LineScreen} = context.load("src/modules/curriculum/presentation/index.ts");
    const {greetings, timeOfDay, townArt} = context.load("src/modules/curriculum/presentation/data/home-art.ts");
    const catalog = context.fixture.catalog(), time = timeOfDay(new Date().getHours());
    for (const locale of ["zh", "en"]) {
        const html = setup(context, locale)(LineScreen, {catalog});
        assert(html.includes(greetings[time]), "问候跟着钟点走");
        assert(html.includes(`src="${townArt(time, "wide")}"`) && html.includes(townArt(time, "tall")), "宽屏和手机各有一幅");
    }
    const night = setup(context, "zh", "dark")(LineScreen, {catalog});
    assert(night.includes(townArt("night", "wide")) && night.includes("home is-night"), "夜间模式下白天也是夜景");
});

test("赤牛只在答对、合格和空白页出现", [], context => {
    const {load} = context;
    const render = setup(context);
    const {AnswerPanel} = load("src/modules/assessment/presentation/index.ts");
    const {Verdict} = load("src/modules/assessment/presentation/components/AnswerPanel.tsx");
    const {Score} = load("src/modules/assessment/presentation/pages/QuizStep.tsx");
    const {passed} = load("src/presentation/components/pass-line.ts");
    const {WordStep} = load("src/modules/vocabulary/presentation/index.ts");
    const {LoadState} = load("src/presentation/components/LoadState.tsx");
    const question = {
        kind: "choice", id: "q", prompt: [{japanese: "春"}],
        options: [[{japanese: "はる"}], [{japanese: "なつ"}]], answer: [0],
    };
    assert(!hasAkabeko(render(AnswerPanel, {question, texts: {}})), "没作答时不该出现");
    assert(hasAkabeko(render(Verdict, {question, texts: {}, right: true})), "答对时应出现");
    assert(!hasAkabeko(render(Verdict, {question, texts: {}, right: false})), "答错时不该出现");

    const score = (correct, total) => render(Score, {correct, total, children: null});
    assert(hasAkabeko(score(6, 10)) && score(6, 10).includes("合格！"), "六成算合格");
    assert(!hasAkabeko(score(59, 100)) && !score(59, 100).includes("合格！"), "没到六成不出现");
    assert(!passed(0, 0), "没有题目不算合格");

    assert(hasAkabeko(render(WordStep, {words: [], texts: {}, lessonId: "l", position: 0, onMove() {}, onFinish() {}})), "空词表应出现");
    for (const failed of [true, false]) assert(!hasAkabeko(render(LoadState, {failed, onRetry() {}})), "加载和出错时不该有只牛在笑");
});
