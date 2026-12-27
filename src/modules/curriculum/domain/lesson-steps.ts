import type {View} from "./lesson-modules";

/** 一课从头学到尾的先后：先认词，再读，再讲文法，最后测验。 */
export const stepOrder: readonly View[] = ["words", "kanji", "dialogues", "articles", "patterns", "grammar", "quiz"];

/**
 * 这一课要走的几步。
 *
 * 有会话的课，本文是同一篇会话的跟读稿（逐字相同，只多一条录音），合成「会话」一步；
 * 这条前提由 suites/steps.mjs 对着全部内容核对。
 */
export function lessonSteps(views: readonly View[]): View[] {
    return stepOrder.filter(view => views.includes(view) && !(view === "articles" && views.includes("dialogues")));
}

/** 地址里写的页签落到哪一步：没写就从第一步开始，这一课没有的返回 undefined。 */
export function stepFor(view: string | undefined, views: readonly View[]): View | undefined {
    const steps = lessonSteps(views);
    if (view === undefined) return steps[0];
    if (view === "articles" && views.includes("articles") && views.includes("dialogues")) return "dialogues";
    return steps.find(step => step === view);
}

/** 词条 id 是「课 id.word.序号」或「课 id.kanji.字号.word.序号」；认不出来就返回 undefined。 */
export function lessonIdOfWord(wordId: string): string | undefined {
    return /^(.+?)\.(?:word|kanji)\.[^.]+/.exec(wordId)?.[1];
}
