import type {ProgressUseCases} from "./contracts";
import {emptyProgress, type Progress, recoverProgress, validateProgress, type WordMark} from "../domain/progress";
import {LearningProgress} from "../domain/learning-progress";
import type {ProgressRepository} from "./ports";
import {assessmentResultId} from "../domain/progress-queries";
import type {Clock} from "../../../shared/kernel/clock";

export class ProgressService implements ProgressUseCases {
    private pending: Promise<unknown> = Promise.resolve();
    private unsaved?: Progress;
    private issue?: "corrupt" | "unavailable";

    constructor(private readonly repository: ProgressRepository, private readonly clock: Clock) {
    }

    load() {
        const value = this.repository.read();
        this.issue = this.diagnose(value);
        return this.decode(value);
    }

    /**
     * 别的标签页写进来了：取回最新值合并进内存，但不重新诊断。
     *
     * 诊断结论只反映启动那一刻的存储状况。一次写入不该悄悄清掉启动时的告警——
     * commit 路径同样只读不诊断，这里只是把同一个约定补到跨标签页这一侧。
     */
    reload() {
        return this.decode(this.repository.read());
    }

    mark(progress: Progress, id: string, field: "saved" | "mastered") {
        return new LearningProgress(progress).mark(id, field, this.time(progress.wordUpdatedAt?.[id]?.[field]));
    }

    record(progress: Progress, id: string, correct: number, total: number) {
        return new LearningProgress(progress).record(id, correct, total, this.time(progress.results[id]?.at));
    }

    recordGame(progress: Progress, id: string, score: number, stars: number) {
        return new LearningProgress(progress).recordGame(id, score, stars, this.time(progress.game?.[id]?.at));
    }

    visit(progress: Progress, unitId: string, view: string) {
        return new LearningProgress(progress).visit(unitId, view, this.time(progress.lastVisited?.at));
    }

    finishStep(progress: Progress, unitId: string, view: string) {
        const id = assessmentResultId(unitId, view);
        return new LearningProgress(progress).finishStep(id, this.time(progress.steps?.[id]));
    }

    setMark(progress: Progress, id: string, marks: Partial<WordMark>) {
        let next = progress;
        for (const field of ["saved", "mastered"] as const)
            if (marks[field] !== undefined && marks[field] !== !!next.words[id]?.[field]) next = this.mark(next, id, field);
        return next;
    }

    save(progress: Progress) {
        if (!validateProgress(progress)) throw new Error("Invalid progress");
        return this.repository.write(progress);
    }

    export(progress: Progress) {
        if (!validateProgress(progress)) throw new Error("Invalid progress");
        // 紧凑序列化：备份是给导入读的，不是给人读的。美化会让体积接近翻倍，
        // 满负荷时正好把文件顶出导入上限——用户会拿到一份自己导不回来的备份。
        return JSON.stringify(progress);
    }

    import(serialized: string, existing: Progress) {
        const next: unknown = JSON.parse(serialized);
        if (!validateProgress(next)) throw new Error("Invalid progress file");
        return new LearningProgress(existing).adopt(next);
    }

    clear(progress: Progress) {
        return new LearningProgress(progress).clear();
    }

    merge(existing: Progress, incoming: Progress) {
        return new LearningProgress(existing).merge(incoming);
    }

    commit(existing: Progress, change: (latest: Progress) => Progress) {
        const task = () => {
            const work = (writable: boolean) => {
                // 只读不重新诊断：一次写入不能悄悄清掉启动时的警告。
                let latest = this.merge(this.decode(this.repository.read()), existing);
                if (this.unsaved) latest = this.merge(latest, this.unsaved);
                const progress = change(latest);
                const persisted = writable && this.save(progress);
                this.unsaved = persisted ? undefined : progress;
                return {progress, persisted};
            };
            return this.repository.exclusive ? this.repository.exclusive(work) : Promise.resolve(work(true));
        };
        const result = this.pending.then(task);
        this.pending = result.catch(() => {
        });
        return result;
    }

    subscribe(listener: () => void) {
        return this.repository.subscribe?.(listener) ?? (() => {
        });
    }

    recovery() {
        return this.repository.recovery?.();
    }

    problem() {
        return this.issue;
    }

    private diagnose(value: unknown): "corrupt" | "unavailable" | undefined {
        return value === undefined ? "unavailable" : value !== null && !validateProgress(value) ? "corrupt" : undefined;
    }

    private decode(value: unknown): Progress {
        return value === null || value === undefined ? emptyProgress() : validateProgress(value) ? value : recoverProgress(value);
    }

    private time(previous?: string) {
        return new Date(Math.max(Date.parse(this.clock.now()), previous ? Date.parse(previous) + 1 : 0)).toISOString();
    }
}
