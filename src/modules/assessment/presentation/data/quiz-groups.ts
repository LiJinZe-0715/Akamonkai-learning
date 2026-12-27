import type {Question} from "../../public";

/** 测验的一个分块：标题 + 属于这块的题目 id；题目顺序仍由出题方决定。 */
export interface QuizSection {
    readonly label: string;
    readonly questionIds: readonly string[];
}

/** 一口气做完的一组题。 */
export interface QuizGroup {
    readonly label?: string;
    /** 组里第一题在整份测验里是第几题，从 1 数。 */
    readonly from: number;
    readonly questions: readonly Question[];
}

const groupSize = 10;

/**
 * 十题左右一组。
 *
 * 一组里只有同一块的题，不会做到一半从文法跳到单词；
 * 除不尽时匀开，免得最后剩一两题单独成组。
 */
export function quizGroups(questions: readonly Question[], sections: readonly QuizSection[]): QuizGroup[] {
    const labels = new Map(sections.flatMap(section => section.questionIds.map(id => [id, section.label] as const)));
    const blocks: { label?: string; from: number; questions: Question[] }[] = [];
    questions.forEach((question, index) => {
        const label = labels.get(question.id), last = blocks.at(-1);
        if (last && last.label === label) last.questions.push(question);
        else blocks.push({label, from: index + 1, questions: [question]});
    });
    return blocks.flatMap(block => {
        const count = Math.ceil(block.questions.length / groupSize);
        return Array.from({length: count}, (_, index) => {
            const start = Math.round(index * block.questions.length / count);
            const end = Math.round((index + 1) * block.questions.length / count);
            return {label: block.label, from: block.from + start, questions: block.questions.slice(start, end)};
        });
    });
}

/** 题号区间，如「11–20」；只有一题时就是那一题。 */
export const groupRange = (group: QuizGroup) => group.questions.length === 1
    ? String(group.from) : `${group.from}–${group.from + group.questions.length - 1}`;
