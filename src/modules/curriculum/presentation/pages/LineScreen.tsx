import {type CSSProperties, useEffect, useMemo, useState} from "react";
import {assessmentResultId, stepFinished} from "../../../learning-progress/public";
import {Icon} from "../../../../presentation/components/Icon";
import {ReplaceLink} from "../../../../presentation/components/ReplaceLink";
import {lineColor} from "../../../../presentation/line-color";
import {booksHref, examHref, learnHref, lineHref, navigate} from "../../../../presentation/router";
import {useTheme} from "../../../../presentation/shell/use-theme";
import {useProgress, useServices, useUi} from "../../../../presentation/StudyContext";
import {splitTitle} from "../../../../presentation/title";
import {useKeys} from "../../../../presentation/use-keys";
import {type Catalog, lessonSteps} from "../../public";
import {BookPicker} from "../components/BookPicker";
import {LineRail, shortNames} from "../components/LineRail";
import {Missing} from "../components/Missing";
import {greetings, timeOfDay, townArt} from "../data/home-art";
import {firstLine, type Stop, stopsOf} from "../data/line-stops";
import {viewText} from "../data/view-labels";

/**
 * 首页，也是整条线路：风景、站牌、站点都在一屏里。
 * 选课就是挪到那一站，换教材就是换乘。
 */
export function LineScreen({catalog, bookId, stopId, picking = false}: {
    catalog: Catalog;
    /** 不写就回到上次学到的那条线、那一站。 */
    bookId?: string;
    stopId?: string;
    picking?: boolean;
}) {
    const t = useUi();
    const services = useServices();
    const progress = useProgress();
    const {theme} = useTheme();
    const [now] = useState(() => timeOfDay(new Date().getHours()));
    const visited = progress.lastVisited;
    const lastBook = useMemo(() => {
        const {last} = services.dashboard.overview(catalog, progress, 0);
        return last?.book ?? catalog.books.find(book => visited && book.examIds?.includes(visited.unitId));
    }, [services, catalog, progress, visited]);
    const book = bookId === undefined ? lastBook ?? firstLine(catalog) : catalog.books.find(item => item.id === bookId);
    const stops = useMemo(() => book ? stopsOf(catalog, book) : [], [catalog, book]);
    const at = Math.max(0, stops.findIndex(stop => stop.id === (stopId ?? visited?.unitId)));
    const stop = stops[at] as Stop | undefined;
    const move = (delta: number) => {
        const next = stops[at + delta];
        if (book && next) navigate(lineHref(book.id, next.id), {replace: true});
    };
    const steps = stop?.kind === "lesson" ? lessonSteps(stop.lesson.views) : [];
    const done = (step: (typeof steps)[number]) => !!stop && stepFinished(progress, stop.id, step);
    // 出发按钮接着没走完的那一步；都走完了就从头再走。
    const next = steps.find(step => !done(step)) ?? steps[0];
    const departHref = !stop ? "" : stop.kind === "exam" ? examHref(stop.id) : learnHref(stop.id, next);
    useKeys({
        ArrowLeft: () => move(-1), ArrowRight: () => move(1),
        Enter: () => departHref && navigate(departHref),
    });
    useEffect(() => {
        if (book) document.title = (stop ? stop.title + "・" : "") + book.title + "｜赤門会日本語";
    }, [book, stop]);
    if (!book || !stop) return <Missing/>;

    const finished = (item: Stop) => item.kind === "exam"
        ? !!progress.results[assessmentResultId(item.id, "exam")]
        : lessonSteps(item.lesson.views).every(step => stepFinished(progress, item.id, step));
    const examResult = stop.kind === "exam" ? progress.results[assessmentResultId(stop.id, "exam")] : undefined;
    const {number, name} = splitTitle(stop.title);
    const scene = theme === "dark" ? "night" : now;
    const before = stops[at - 1] as Stop | undefined, after = stops[at + 1] as Stop | undefined;
    const departText = stop.kind === "exam" ? t("ui.enterExam")
        : steps.every(done) ? t("ui.walkAgain")
            : t(steps.some(done) ? "ui.continueStep" : "ui.startStep", {step: t(viewText[next])});
    return <div className={"home is-" + scene + (shortNames(stops) ? " has-short" : "")} style={{
        "--line": lineColor(book.id), "--shift": stops.length > 1 ? at / (stops.length - 1) : 0,
    } as CSSProperties}>
        <picture className="town">
            <source media="(max-width: 700px)" srcSet={townArt(scene, "tall")}/>
            <img src={townArt(scene, "wide")} alt=""/>
        </picture>
        <p className="hello" lang="ja" translate="no">{greetings[now]}</p>

        <section className="sign" aria-label={t("ui.currentStop")}>
            <div className="sign-top">
                <a className="transfer" href={booksHref}><i/><span lang="ja" translate="no">{book.title}</span><b>{t("ui.changeBook")}</b></a>
                <span className="sign-count">{at + 1} / {stops.length}</span>
            </div>
            <h1 lang="ja" translate="no" className={name.length > 16 ? "is-long" : undefined}>{number && <small>{number}</small>}{name}</h1>
            {stop.kind === "exam" ? <p className="sign-note">
                {stop.exam.examLevel} · {t("ui.questionCount", {count: stop.exam.questionCount})}
                {examResult && <strong className="exam-last-result">{t("ui.examLastResult", {correct: examResult.correct, total: examResult.total})}</strong>}
            </p> : <nav className="sign-steps" aria-label={t("ui.lessonSteps")}>
                {steps.map(step => <a key={step} href={learnHref(stop.id, step)} className={done(step) ? "is-done" : undefined}>
                    {done(step) && <Icon name="check"/>}{t(viewText[step])}</a>)}
            </nav>}
            <a className="main depart" href={departHref}>{departText}</a>
            <div className="band"><span/></div>
            <div className="sign-foot" lang="ja" translate="no">
                {before ? <ReplaceLink href={lineHref(book.id, before.id)} rel="prev"><Icon name="prev"/><span>{before.title}</span></ReplaceLink> : <span className="terminus">始発</span>}
                {after ? <ReplaceLink href={lineHref(book.id, after.id)} rel="next"><span>{after.title}</span><Icon name="next"/></ReplaceLink> : <span className="terminus">終点</span>}
            </div>
        </section>

        <LineRail bookId={book.id} stops={stops} at={at} finished={finished} label={t("ui.allStops", {book: book.title})}/>
        <BookPicker open={picking} catalog={catalog} currentId={book.id}
                    onClose={() => navigate(lineHref(book.id, stop.id), {replace: true})}/>
    </div>;
}
