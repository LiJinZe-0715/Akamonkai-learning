import {type Exam, type ExamModule, type ExamQuestion, type ExamSection, examScoredQuestions, examSections} from "../../public";

/** 三大块的卷面名。 */
export const moduleTitles: Readonly<Record<ExamModule, string>> = {
    knowledge: "言語知識",
    reading: "読解",
    listening: "聴解",
};

/** 答题卡上的一格：一道计分题，和它所在的那一节。 */
export interface ExamItem {
    readonly question: ExamQuestion;
    readonly section: ExamSection;
    /** 大题指示。卷面只印在同组第一篇上，一屏一题时每题都要看得到。 */
    readonly instruction: string;
}

export function examItems(exam: Exam): ExamItem[] {
    const scored = new Set(examScoredQuestions(exam).map(question => question.id));
    const instructions = new Map<string, string>();
    return examSections(exam).flatMap(section => {
        const group = section.module + section.label;
        if (section.instruction) instructions.set(group, section.instruction);
        return section.questions.filter(question => scored.has(question.id))
            .map(question => ({question, section, instruction: instructions.get(group) ?? ""}));
    });
}

/** 大题号 + 可选的小节名。読解 問題12/13/14 卷面没有独立的文章标题，不追加空格。 */
export const sectionHeading = ({label, title}: Pick<ExamSection, "label" | "title">) => title ? `${label}　${title}` : label;

/** 1:05:09 这样的用时。 */
export const clock = (seconds: number) =>
    [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
        .map((part, index) => index ? String(part).padStart(2, "0") : String(part)).join(":");
