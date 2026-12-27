import type {Catalog, View} from "../domain/catalog";
import type {LessonModules} from "../domain/lesson-modules";
import type {CurriculumQueries, Lesson, StepPlace, StepTarget} from "./contracts";
import type {CurriculumRepository} from "./ports";
import {locateTarget} from "./step-target";

/**
 * 目录与课的读取用例。
 *
 * 汉字分课、单字链接重定向都在迁移时做进源数据了，运行时只按 id 取一课，
 * 不再拼装条目，也不再把旧链接改写到分组。
 */
export class CurriculumService implements CurriculumQueries {
    constructor(private readonly repository: CurriculumRepository) {
    }

    catalog(): Promise<Catalog> {
        return this.repository.catalog();
    }

    lesson(id: string): Promise<Lesson> {
        return this.repository.lesson(id);
    }

    locate(modules: LessonModules, steps: readonly View[], preferred: View, target: StepTarget): StepPlace | undefined {
        return locateTarget(modules, steps, preferred, target);
    }
}
