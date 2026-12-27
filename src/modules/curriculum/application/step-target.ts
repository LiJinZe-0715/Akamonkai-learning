import type {Dialogue, Example} from "../../../shared/kernel/sentence";
import {grammarPoints} from "../../grammar/public";
import type {LessonModules, View} from "../domain/lesson-modules";
import type {StepPlace, StepTarget} from "./contracts";

/** 一屏能被认出来的东西：它自己和里面的条目的 id、写在上面的日语。 */
interface Screen {
    ids: readonly string[];
    texts: readonly string[];
}

const dialogueTexts = (dialogue: Dialogue) => dialogue.lines.flatMap(line => line.sentences.map(sentence => sentence.text));
const exampleTexts = (example: Example) => example.kind === "dialogue" ? dialogueTexts(example) : [example.text];

/** 这一步的每一屏，顺序与页面相同。 */
function screensOf(modules: LessonModules, step: View): Screen[] {
    switch (step) {
        case "words":
            return (modules.words?.items ?? []).map(word => ({ids: [word.id], texts: [word.word, word.reading]}));
        case "kanji":
            return (modules.kanji?.items ?? []).map(kanji => ({
                ids: [kanji.id, ...kanji.words.map(word => word.id)],
                texts: [kanji.character, ...kanji.words.map(word => word.word), ...kanji.examples.map(sentence => sentence.text)],
            }));
        case "grammar":
            return grammarPoints(modules.grammar?.items ?? []).map(({grammar}) => ({
                ids: [grammar.id], texts: [grammar.title, ...grammar.examples.flatMap(exampleTexts)],
            }));
        case "patterns":
            return (modules.patterns?.items ?? []).map(pattern => ({
                ids: [pattern.id],
                texts: [pattern.title, ...[...pattern.casual, ...pattern.business].map(sentence => sentence.text)],
            }));
        case "dialogues": {
            // 同一课的本文是会话的跟读稿，顺序一一对应；本文的旧链接落到对应的那一段。
            const articles = modules.articles?.items ?? [];
            return (modules.dialogues?.items ?? []).map((dialogue, index) => ({
                ids: [dialogue.id, ...(articles[index] ? [articles[index].id] : [])],
                texts: [dialogue.title ?? "", ...dialogueTexts(dialogue)],
            }));
        }
        case "articles":
            return (modules.articles?.items ?? []).map(article => ({
                ids: [article.id],
                texts: [article.title, ...article.paragraphs.flatMap(paragraph => paragraph.sentences.map(sentence => sentence.text))],
            }));
        case "quiz":
            return [];
    }
}

/** 振假名标记去掉，只比字面。 */
const plain = (text: string) => text.replace(/\[([^:\]]+):[^\]]+\]/g, "$1").trim();

/** 目标在这一步的第几屏；不在这一步时是 undefined。 */
function locateInStep(modules: LessonModules, step: View, target: StepTarget): number | undefined {
    const {item, find} = target;
    if (!item && !find) return undefined;
    const screens = screensOf(modules, step);
    if (item) {
        const found = screens.findIndex(screen => screen.ids.includes(item));
        return found < 0 ? undefined : found;
    }
    // 检索结果里的单词写成「写法（读音）」，比对时去掉读音。
    const wanted = plain(find ?? "").replace(/（[^）]*）$/, "");
    const exact = screens.findIndex(screen => screen.texts.some(text => plain(text) === wanted));
    if (exact >= 0) return exact;
    const partial = screens.findIndex(screen => screen.texts.some(text => plain(text).includes(wanted)));
    return partial < 0 ? undefined : partial;
}

/** 先在指定的步骤里找，没有再按顺序找别的步骤：汉字课的例词在「汉字」里，不在「单词」里。 */
export function locateTarget(modules: LessonModules, steps: readonly View[], preferred: View, target: StepTarget): StepPlace | undefined {
    for (const step of [preferred, ...steps.filter(other => other !== preferred)]) {
        const position = locateInStep(modules, step, target);
        if (position !== undefined) return {step, position};
    }
    return undefined;
}
