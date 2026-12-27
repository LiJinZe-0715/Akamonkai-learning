import type {Progress, WordMark} from "./progress";

export type WordFilter = "all" | keyof WordMark;

export function matchesWordFilter(progress: Progress, id: string, filter: WordFilter): boolean {
    return filter === "all" || !!progress.words[id]?.[filter];
}

export function progressSummary(progress: Progress): { saved: number; mastered: number; tests: number } {
    const words = Object.values(progress.words);
    return {
        saved: words.filter(word => word.saved).length,
        mastered: words.filter(word => word.mastered).length,
        tests: Object.keys(progress.results).length
    };
}

/** 结果 ID 沿用版本 1 的格式，含带冒号的单元 ID。 */
export function assessmentResultId(unitId: string, view: string): string {
    return unitId + ":" + view;
}

/** 这一步走完过没有。改版前没有步骤记录，交过的测验就算走完。 */
export function stepFinished(progress: Progress, unitId: string, view: string): boolean {
    const id = assessmentResultId(unitId, view);
    return !!progress.steps?.[id] || !!progress.results[id];
}

/** 生词本里的词，最近收进来的在前。 */
export function savedWordIds(progress: Progress): string[] {
    const savedAt = (id: string) => Date.parse(progress.wordUpdatedAt?.[id]?.saved ?? "") || 0;
    return Object.keys(progress.words).filter(id => progress.words[id].saved)
        .sort((left, right) => savedAt(right) - savedAt(left));
}

/** 游戏成绩的键：课 id + 关卡号（从 1 开始）。 */
export function gameRecordId(lessonId: string, stage: number): string {
    return lessonId + ":" + stage;
}

/** 全部已记录的结果，新的在前；显示几条由调用方决定。 */
export function resultsByRecency(progress: Progress): {
    unitId: string;
    view: string;
    result: Progress["results"][string]
}[] {
    return Object.entries(progress.results).sort((left, right) => Date.parse(right[1].at) - Date.parse(left[1].at)).map(([key, result]) => {
        // 按最后一个冒号切开：unitId 自己可能带冒号，view 是固定枚举、不含冒号。
        // 将来给 view 加带冒号的取值，这里必须一起改。
        const split = key.lastIndexOf(":");
        return {unitId: key.slice(0, split), view: key.slice(split + 1), result};
    });
}
