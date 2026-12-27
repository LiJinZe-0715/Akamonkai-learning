import {type Catalog, findLesson, type StudyDestination} from "../modules/curriculum/public";
import {type Progress, progressSummary, resultsByRecency} from "../modules/learning-progress/public";

export interface Dashboard {
    /** 上次学到的课；那一课已经不在目录里时没有。 */
    last?: StudyDestination;
    summary: ReturnType<typeof progressSummary>;
    recentResults: (StudyDestination & { result: Progress["results"][string] })[];
}

export interface DashboardUseCases {
    overview(catalog: Catalog, progress: Progress, recentLimit: number): Dashboard;
}

/** 跨上下文的读取用例：把学习记录与当前可用的课程目录关联起来。 */
export class DashboardService implements DashboardUseCases {
    overview(catalog: Catalog, progress: Progress, recentLimit: number): Dashboard {
        const visited = progress.lastVisited;
        return {
            last: visited && findLesson(catalog, visited.unitId, visited.view),
            summary: progressSummary(progress),
            recentResults: resultsByRecency(progress).flatMap(({unitId, view, result}) => {
                const destination = findLesson(catalog, unitId, view);
                return destination ? [{...destination, result}] : [];
            }).slice(0, recentLimit),
        };
    }
}
