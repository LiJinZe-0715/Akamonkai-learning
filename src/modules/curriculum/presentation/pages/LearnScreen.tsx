import {type CSSProperties, type ReactNode, useEffect, useMemo} from "react";
import {QuizStep} from "../../../assessment/presentation/index";
import {GrammarStep, PatternStep} from "../../../grammar/presentation/index";
import {assessmentResultId, stepFinished} from "../../../learning-progress/public";
import {ArticleStep, DialogueStep} from "../../../reading/presentation/index";
import {WordStep} from "../../../vocabulary/presentation/index";
import {Akabeko} from "../../../../presentation/components/Akabeko";
import {FocusHeader} from "../../../../presentation/components/FocusHeader";
import {LoadState} from "../../../../presentation/components/LoadState";
import type {StepProps} from "../../../../presentation/components/Stage";
import {lineColor} from "../../../../presentation/line-color";
import {gameHref, learnHref, lineHref, navigate} from "../../../../presentation/router";
import {useProgress, useProgressActions, useServices, useUi} from "../../../../presentation/StudyContext";
import {type Catalog, type Lesson, lessonSteps, type LessonSummary, stepFor, type StepTarget, type View} from "../../public";
import {Missing} from "../components/Missing";
import {viewText, viewTitles} from "../data/view-labels";
import {useLesson} from "../hooks/use-lesson";
import {KanjiStep} from "./KanjiStep";

interface Place {
    position?: number;
    target: StepTarget;
}

/** 学一课：一步一步走，最后到站。view 是 "end" 时是到站画面。 */
export function LearnScreen({catalog, lessonId, view, ...place}: Place & { catalog: Catalog; lessonId: string; view?: string }) {
    const summary = catalog.lessons.find(lesson => lesson.id === lessonId);
    const step = summary && (view === "end" ? view : stepFor(view, summary.views));
    if (!summary || !step) return <Missing/>;
    return <LessonView catalog={catalog} summary={summary} step={step} {...place}/>;
}

function LessonView({catalog, summary, step, position, target}: Place & { catalog: Catalog; summary: LessonSummary; step: View | "end" }) {
    const t = useUi();
    const progress = useProgress();
    const services = useServices();
    const {rememberLesson, updateProgress} = useProgressActions();
    const {lesson, failed, retry} = useLesson(summary);
    const steps = lessonSteps(summary.views);
    const stepName = step === "end" ? t("ui.arrived") : t(viewText[step]);
    useEffect(() => {
        document.title = summary.title + "・" + stepName + "｜赤門会日本語";
    }, [summary.title, stepName]);
    useEffect(() => {
        if (lesson && step !== "end") rememberLesson(summary.id, step);
    }, [lesson, rememberLesson, summary.id, step]);
    // 检索和旧链接只说要找哪一条，落在第几屏要等内容到了才知道。
    const {item, find} = target;
    const found = useMemo(() => lesson && step !== "end" ? services.curriculum.locate(lesson.modules, lessonSteps(summary.views), step, {item, find}) : undefined,
        [services, lesson, summary.views, step, item, find]);
    const elsewhere = position === undefined && found && found.step !== step ? found : undefined;
    useEffect(() => {
        if (elsewhere) navigate(learnHref(summary.id, elsewhere.step, undefined, {item, find}), {replace: true});
    }, [elsewhere, summary.id, item, find]);

    let body: ReactNode;
    if (!lesson || elsewhere) body = <LoadState failed={failed} onRetry={retry}/>;
    else if (step === "end") body = <Arrival catalog={catalog} summary={summary}/>;
    else body = <StepBody key={summary.id + step} step={step} lesson={lesson} position={position ?? found?.position ?? 0}
                          landed={position === undefined && !!found}
                          onMove={next => navigate(learnHref(summary.id, step, next), {replace: true})}
                          onFinish={() => {
                              void updateProgress(latest => services.progress.finishStep(latest, summary.id, step));
                              navigate(learnHref(summary.id, steps[steps.indexOf(step) + 1] ?? "end"));
                          }}/>;
    return <div className="focus" style={{"--line": lineColor(summary.bookId)} as CSSProperties}>
        <FocusHeader href={lineHref(summary.bookId, summary.id)} leave={t("ui.backToLine")} title={summary.title}>
            <nav className="steps" aria-label={t("ui.lessonSteps")}>
                {steps.map(entry => <a key={entry} href={learnHref(summary.id, entry)} aria-current={entry === step ? "step" : undefined}
                                       className={stepFinished(progress, summary.id, entry) ? "is-done" : undefined}>
                    <i/><span>{t(viewText[entry])}</span></a>)}
            </nav>
        </FocusHeader>
        {body}
    </div>;
}

/** 每一步对应一个画面。 */
export function StepBody({step, lesson, ...place}: { step: View; lesson: Lesson } & Omit<StepProps, "lessonId" | "texts">) {
    const services = useServices();
    const {modules} = lesson;
    // 分块是唯一题源：一次生成后既摊平给答题流程，又把标题和题目对应给分组。
    const quiz = useMemo(() => {
        const sections = step === "quiz" ? services.studySession.sections(lesson) : [];
        return {
            source: sections.flatMap(section => section.questions),
            sections: sections.map(section => ({
                label: viewTitles[section.module], questionIds: section.questions.map(question => question.id),
            })),
        };
    }, [services, lesson, step]);
    const props = {...place, lessonId: lesson.id, texts: lesson.texts};
    switch (step) {
        case "words":
            return <WordStep words={modules.words?.items ?? []} {...props}/>;
        case "kanji":
            return <KanjiStep items={modules.kanji?.items ?? []} {...props}/>;
        case "dialogues":
            return <DialogueStep dialogues={modules.dialogues?.items ?? []} articles={modules.articles?.items} {...props}/>;
        case "articles":
            return <ArticleStep articles={modules.articles?.items ?? []} {...props}/>;
        case "patterns":
            return <PatternStep patterns={modules.patterns?.items ?? []} {...props}/>;
        case "grammar":
            return <GrammarStep grammars={modules.grammar?.items ?? []} {...props}/>;
        case "quiz":
            return <QuizStep {...quiz} {...props}/>;
    }
}

/** 到站：这一课走完了，下一站在哪儿。 */
export function Arrival({catalog, summary}: { catalog: Catalog; summary: LessonSummary }) {
    const t = useUi();
    const progress = useProgress();
    const ids = catalog.books.find(book => book.id === summary.bookId)?.lessonIds ?? [];
    const next = ids[ids.indexOf(summary.id) + 1];
    const score = progress.results[assessmentResultId(summary.id, "quiz")];
    return <section className="result is-pass">
        <Akabeko mood="happy"/>
        <h2 lang="ja" translate="no">{next ? "到着！" : "終点！"}</h2>
        <p>{t("ui.arrivedNote")}</p>
        {score && <p className="hint">{t("ui.lastScore", {correct: score.correct, total: score.total})}</p>}
        <div className="row">
            <a className="ghost" href={lineHref(summary.bookId, summary.id)}>{t("ui.backToLine")}</a>
            {summary.views.includes("words") && <a className="ghost" href={gameHref(summary.id)}>{t("ui.wordGame")}</a>}
            {next && <a className="main" href={lineHref(summary.bookId, next)}>{t("ui.nextStop")}</a>}
        </div>
    </section>;
}
