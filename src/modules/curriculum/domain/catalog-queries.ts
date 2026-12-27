import {type Book, type Catalog, isView, type LessonSummary, type View} from "./catalog";

export interface StudyDestination {
    book: Book;
    lesson: LessonSummary;
    view: View;
}

/** 学习记录指向的课与页签；课必须还在某本教材里，页签必须真的在这一课开放。 */
export function findLesson(catalog: Catalog, lessonId: string, view: string): StudyDestination | undefined {
    // 先确认是合法页签，再去找课：不这么做就得把字符串断言成 View。
    if (!isView(view)) return undefined;
    const book = catalog.books.find(item => item.lessonIds.includes(lessonId));
    const lesson = catalog.lessons.find(item => item.id === lessonId && item.views.includes(view));
    return book && lesson ? {book, lesson, view} : undefined;
}
