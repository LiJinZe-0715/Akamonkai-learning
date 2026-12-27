import type {LibraryLevel, View} from "../../public";
import type {UiTextId} from "../../../localization/public";

/** 测验分块用的日语标题。 */
export const viewTitles: Record<View, string> = {
    articles: "本文",
    dialogues: "会話",
    patterns: "重要表現",
    grammar: "文法",
    words: "単語",
    kanji: "漢字",
    quiz: "テスト",
};

/** 每一步的名字，跟着界面语言走。 */
export const viewText: Record<View, UiTextId> = {
    articles: "ui.viewArticles",
    dialogues: "ui.viewDialogues",
    patterns: "ui.viewPatterns",
    grammar: "ui.viewGrammar",
    words: "ui.viewWords",
    kanji: "ui.viewKanji",
    quiz: "ui.viewQuiz",
};

export const levelTitles: Record<LibraryLevel, UiTextId> = {
    beginner: "ui.levelBeginner",
    "mid-intermediate": "ui.levelMidIntermediate",
    intermediate: "ui.levelIntermediate",
    "jlpt-grammar": "ui.levelJlptGrammar",
    "jlpt-shiken": "ui.levelJlptShiken",
};
