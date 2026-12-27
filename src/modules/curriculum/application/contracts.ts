import type {TranslationCatalog} from "../../../shared/kernel/text-types";
import type {LessonModules} from "../domain/lesson-modules";
import type {Catalog, View} from "../domain/catalog";

/**
 * 课：教材里的一课；汉字书里是固定字数的一组字。
 * 每课单独编译成一个文件，学习进度按课记。
 */
export interface Lesson {
    /** 类型标记，固定为 "lesson"。 */
    readonly kind: "lesson";
    /** id，也是页面地址和产物文件名，比如 "try-nihongo-noryoku-shiken-n2.5-1"。 */
    readonly id: string;
    /** 所属教材的 id，必须和课文件所在的目录名一致。 */
    readonly bookId: string;
    /** 日语标题，比如「第1課」「1~30」「Topic 3 読解：地震」。 */
    readonly title: string;
    /** 这一课有的模块。 */
    readonly modules: LessonModules;
    /** 这一课用到的全部译文，由编译器从 learning.json 里收集，源数据里不写。 */
    readonly texts: TranslationCatalog;
    /**
     * 这一课的测验页要不要现场生成单词题（旧版 word-test 视图）。
     * 单词题不落盘：选项与干扰项每次生成时打乱，「不打乱」只约束教材固定题。
     */
    readonly wordQuiz?: boolean;
}

/** 要落到的那一条：item 是条目 id，find 是条目里的一段原文。 */
export interface StepTarget {
    readonly item?: string;
    readonly find?: string;
}

/** 一课里的第几步、第几屏（从 0 数）。 */
export interface StepPlace {
    step: View;
    position: number;
}

export interface CurriculumQueries {
    catalog(): Promise<Catalog>;

    lesson(id: string): Promise<Lesson>;

    /** 目标在哪一步的第几屏：先在 preferred 里找，没有再按顺序找别的步骤；都没有时是 undefined。 */
    locate(modules: LessonModules, steps: readonly View[], preferred: View, target: StepTarget): StepPlace | undefined;
}
