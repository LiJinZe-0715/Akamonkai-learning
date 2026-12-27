import type {Book, Catalog, LessonSummary} from "../../public";
import type {ExamSummary} from "../../../exam/public";

/** 线路上的一站：教材是一课，真题是一场考试。 */
export type Stop = { kind: "lesson"; id: string; title: string; lesson: LessonSummary }
    | { kind: "exam"; id: string; title: string; exam: ExamSummary };

/** 一本教材的全部站，按教材顺序；真题最新的一场排最前。 */
export function stopsOf(catalog: Catalog, book: Book): Stop[] {
    if (book.examIds?.length) {
        const exams = new Map(catalog.exams.map(exam => [exam.id, exam]));
        return [...book.examIds].reverse().flatMap(id => {
            const exam = exams.get(id);
            return exam ? [{kind: "exam", id, title: exam.title, exam} as const] : [];
        });
    }
    const lessons = new Map(catalog.lessons.map(lesson => [lesson.id, lesson]));
    return book.lessonIds.flatMap(id => {
        const lesson = lessons.get(id);
        return lesson ? [{kind: "lesson", id, title: lesson.title, lesson} as const] : [];
    });
}

/** 第一次来时停在哪条线：第一本既有文法又有单词的教材，比单练汉字或片假名更像「一门课」。 */
export function firstLine(catalog: Catalog): Book {
    const views = new Map(catalog.lessons.map(lesson => [lesson.id, lesson.views]));
    return catalog.books.find(book => {
        const opening = views.get(book.lessonIds[0]);
        return opening?.includes("grammar") && opening.includes("words");
    }) ?? catalog.books[0];
}
