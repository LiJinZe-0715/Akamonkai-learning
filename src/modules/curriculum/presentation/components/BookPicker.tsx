import type {CSSProperties} from "react";
import {assessmentResultId, stepFinished} from "../../../learning-progress/public";
import {Modal, ModalHead} from "../../../../presentation/components/Modal";
import {ReplaceLink} from "../../../../presentation/components/ReplaceLink";
import {lineColor} from "../../../../presentation/line-color";
import {lineHref} from "../../../../presentation/router";
import {useProgress, useUi} from "../../../../presentation/StudyContext";
import {type Book, type Catalog, lessonSteps, libraryLevels} from "../../public";
import {postcardArt} from "../data/home-art";
import {levelTitles} from "../data/view-labels";

/** 换教材：全部线路按级别排开，每条线上走过多少一眼看得到。 */
export function BookPicker({open, catalog, currentId, onClose}: {
    open: boolean;
    catalog: Catalog;
    currentId: string;
    onClose: () => void;
}) {
    const t = useUi();
    const progress = useProgress();
    const views = new Map(catalog.lessons.map(lesson => [lesson.id, lesson.views]));
    const visited = (book: Book) => book.examIds?.length
        ? book.examIds.filter(id => progress.results[assessmentResultId(id, "exam")]).length
        : book.lessonIds.filter(id => lessonSteps(views.get(id) ?? []).some(step => stepFinished(progress, id, step))).length;
    return <Modal open={open} label={t("ui.changeBook")} className="picker" onClose={onClose}>
        <ModalHead title={t("ui.pickLine")} onClose={onClose}/>
        {libraryLevels.map(level => {
            const books = catalog.books.filter(book => book.shelfLevel === level);
            return books.length > 0 && <section key={level} className="picker-level" aria-labelledby={"level-" + level}>
                <h3 id={"level-" + level}>{t(levelTitles[level])}</h3>
                <div className="lines">{books.map(book => {
                    const exam = !!book.examIds?.length;
                    const total = exam ? book.examIds!.length : book.lessonIds.length, done = visited(book);
                    return <ReplaceLink key={book.id} className="line-card" href={lineHref(book.id)}
                                        aria-current={book.id === currentId ? "true" : undefined}
                                        style={{"--line": lineColor(book.id), "--p": total ? done / total : 0} as CSSProperties}>
                        <img src={postcardArt(book.id)} alt="" loading="lazy"/>
                        <span><b lang="ja" translate="no">{book.title}</b>
                            <small>{t(exam ? "ui.examCount" : "ui.unitCount", {count: total})}{done > 0 && " · " + t("ui.visitedCount", {count: done})}</small></span>
                        <i/>
                    </ReplaceLink>;
                })}</div>
            </section>;
        })}
    </Modal>;
}
