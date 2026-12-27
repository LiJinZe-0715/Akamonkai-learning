import {type GameRecord, type Progress, validateProgress, type WordMark} from "./progress";

const generationOf = (progress: Progress) => progress.generation ?? 0;

/**
 * 游戏成绩逐键合并：一边有一边没有就取那一边，两边都有则每项取更好的。
 * 两边都没有时返回 undefined，调用方不要把空的 game 键写进结果。
 */
function mergeGame(
    current?: Progress["game"],
    incoming?: Progress["game"],
): Progress["game"] {
    if (!current && !incoming) return undefined;
    const merged: Record<string, GameRecord> = {...current};
    for (const [id, record] of Object.entries(incoming ?? {})) {
        const previous = Object.hasOwn(merged, id) ? merged[id] : undefined;
        merged[id] = previous ? {
            best: Math.max(previous.best, record.best),
            stars: Math.max(previous.stars, record.stars) as GameRecord["stars"],
            at: Date.parse(record.at) > Date.parse(previous.at) ? record.at : previous.at,
        } : record;
    }
    return merged;
}

/** 走完的步骤：两边的都算，同一步取较晚的时间。都没有时返回 undefined，不写空键。 */
function mergeSteps(current?: Progress["steps"], incoming?: Progress["steps"]): Progress["steps"] {
    if (!current && !incoming) return undefined;
    const merged: Record<string, string> = {...current};
    for (const [id, at] of Object.entries(incoming ?? {}))
        if (!Object.hasOwn(merged, id) || Date.parse(at) > Date.parse(merged[id])) merged[id] = at;
    return merged;
}

export class LearningProgress {
    constructor(private readonly state: Progress) {
        if (!validateProgress(state)) throw new Error("Invalid progress");
    }

    mark(id: string, field: keyof WordMark, at: string): Progress {
        if (!id.trim()) throw new Error("Invalid word ID");
        if (!Number.isFinite(Date.parse(at))) throw new Error("Invalid word timestamp");
        const before = this.state.words[id] ?? {saved: false, mastered: false};
        return {
            ...this.state, words: {...this.state.words, [id]: {...before, [field]: !before[field]}},
            wordUpdatedAt: {...this.state.wordUpdatedAt, [id]: {...this.state.wordUpdatedAt?.[id], [field]: at}}
        };
    }

    record(id: string, correct: number, total: number, at: string): Progress {
        if (!id.trim() || !Number.isInteger(total) || total <= 0 || !Number.isInteger(correct) || correct < 0 || correct > total || !Number.isFinite(Date.parse(at)))
            throw new Error("Invalid assessment result");
        return {...this.state, results: {...this.state.results, [id]: {correct, total, at}}};
    }

    /** 记一局游戏成绩：最高分和星级只升不降。 */
    recordGame(id: string, score: number, stars: number, at: string): Progress {
        if (!id.trim() || !Number.isSafeInteger(score) || score < 0 ||
            !Number.isInteger(stars) || stars < 0 || stars > 3 || !Number.isFinite(Date.parse(at)))
            throw new Error("Invalid game record");
        const previous = this.state.game?.[id];
        const record: GameRecord = {
            best: previous ? Math.max(previous.best, score) : score,
            stars: (previous ? Math.max(previous.stars, stars) : stars) as GameRecord["stars"],
            at,
        };
        return {...this.state, game: {...this.state.game, [id]: record}};
    }

    /** 走完一步。 */
    finishStep(id: string, at: string): Progress {
        if (!id.trim() || !Number.isFinite(Date.parse(at))) throw new Error("Invalid lesson step");
        return {...this.state, steps: {...this.state.steps, [id]: at}};
    }

    visit(unitId: string, view: string, at: string): Progress {
        if (!unitId.trim() || !view.trim() || !Number.isFinite(Date.parse(at)))
            throw new Error("Invalid lesson visit");
        return {...this.state, lastVisited: {unitId, view, at}};
    }

    /** 清空：代数 +1，记录全部去掉。 */
    clear(): Progress {
        return {version: 1, words: {}, results: {}, generation: generationOf(this.state) + 1};
    }

    /**
     * 把导入的备份并进当前这一代。
     * 备份可能是清空之前导出的，代数更低；不移植的话，合并会把它整个丢掉，清空后就再也恢复不了。
     */
    adopt(imported: Progress): Progress {
        if (!validateProgress(imported)) throw new Error("Invalid progress file");
        const {generation: _ignored, ...records} = imported;
        return this.merge(generationOf(this.state) ? {...records, generation: generationOf(this.state)} : records);
    }

    merge(next: Progress): Progress {
        if (!validateProgress(next)) throw new Error("Invalid progress file");
        // 代数不同，说明中间清空过：新一代整体胜出，旧一代的记录一条都不留。
        if (generationOf(next) !== generationOf(this.state))
            return generationOf(next) > generationOf(this.state) ? next : this.state;
        const previousVisit = this.state.lastVisited;
        const incomingVisit = next.lastVisited;
        const lastVisited = incomingVisit && (!previousVisit || Date.parse(incomingVisit.at) > Date.parse(previousVisit.at))
            ? incomingVisit : previousVisit;
        const words = {...this.state.words}, wordUpdatedAt = {...this.state.wordUpdatedAt},
            results = {...this.state.results};
        for (const [id, incoming] of Object.entries(next.words)) {
            const previous = Object.hasOwn(words, id) ? words[id] : undefined;
            const mark = {...(previous ?? {saved: false, mastered: false})};
            for (const field of ["saved", "mastered"] as const) {
                const oldTime = this.state.wordUpdatedAt?.[id]?.[field], newTime = next.wordUpdatedAt?.[id]?.[field];
                // 两边都有时间戳才比新旧，incoming 确实更新才覆盖。
                // 任一边缺时间戳就是旧格式数据，判断不了新旧，一律保留当前记录——
                // 否则导入一份老备份会把刚标的收藏取消掉，还会把那个老时间戳写进
                // wordUpdatedAt，让之后的合并都把它当成权威值。
                if (!previous || (newTime && oldTime && Date.parse(newTime) > Date.parse(oldTime))) {
                    mark[field] = incoming[field];
                    if (newTime) wordUpdatedAt[id] = {...wordUpdatedAt[id], [field]: newTime};
                }
            }
            words[id] = mark;
        }
        for (const [id, result] of Object.entries(next.results)) {
            if (!Object.hasOwn(results, id) || Date.parse(result.at) > Date.parse(results[id].at)) results[id] = result;
        }
        const game = mergeGame(this.state.game, next.game);
        const steps = mergeSteps(this.state.steps, next.steps);
        return {
            ...this.state, ...(lastVisited ? {lastVisited} : {}), words, results,
            ...(Object.keys(wordUpdatedAt).length ? {wordUpdatedAt} : {}),
            ...(game ? {game} : {}),
            ...(steps ? {steps} : {})
        };
    }

}
