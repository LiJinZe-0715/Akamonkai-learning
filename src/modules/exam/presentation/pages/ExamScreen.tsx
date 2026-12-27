import {type CSSProperties, useEffect, useMemo, useState} from "react";
import {isCorrect} from "../../../assessment/public";
import {Akabeko} from "../../../../presentation/components/Akabeko";
import {FocusHeader} from "../../../../presentation/components/FocusHeader";
import {LoadState} from "../../../../presentation/components/LoadState";
import {Modal} from "../../../../presentation/components/Modal";
import {passed} from "../../../../presentation/components/pass-line";
import {clampPosition} from "../../../../presentation/components/Stage";
import {lineColor} from "../../../../presentation/line-color";
import {examHref, lineHref, navigate, type Target} from "../../../../presentation/router";
import {useProgressActions, useUi} from "../../../../presentation/StudyContext";
import {useKeys} from "../../../../presentation/use-keys";
import type {Exam, ExamModule} from "../../public";
import {AnswerSheet} from "../components/AnswerSheet";
import {ExamAudio} from "../components/ExamAudio";
import {ExamQuestionView, ExamSheetText} from "../components/ExamPaper";
import {clock, examItems, moduleTitles} from "../data/exam-items";
import {examMediaUrl} from "../data/exam-media-url";
import {useExam} from "../hooks/use-exam";
import {useExamAttempt} from "../hooks/use-exam-attempt";

interface ExamScreenProps {
    examId: string;
    position?: number;
    target: Target;
}

export function ExamScreen({examId, ...place}: ExamScreenProps) {
    const {exam, error, retry} = useExam(examId);
    if (error || !exam || exam.id !== examId) return <LoadState failed={error} onRetry={retry}/>;
    return <ExamRoom key={exam.id} exam={exam} {...place}/>;
}

/** 考场：卷面和题目并排，下面是答题卡。 */
export function ExamRoom({exam, position, target}: { exam: Exam } & Omit<ExamScreenProps, "examId">) {
    const t = useUi();
    const {scoredQuestions, answers, setAnswers, revealed, setRevealed, submitted, submitting, result, seconds, submit, restart} = useExamAttempt(exam);
    const items = useMemo(() => examItems(exam), [exam]);
    const [asking, setAsking] = useState(false);
    // 下次打开线路图时停在这场考试。
    const {rememberLesson} = useProgressActions();
    useEffect(() => rememberLesson(exam.id, "exam"), [rememberLesson, exam.id]);
    // 没有音源的卷子，聴解只是卷面占位：不计分，也不让人盲猜。
    const listeningUnscored = !exam.listening.audio;
    // 旧链接的锚点是小节或题目的 id。
    const landed = target.item ? items.findIndex(item => item.section.id === target.item || item.question.id === target.item) : -1;
    const at = clampPosition(position ?? Math.max(0, landed), items.length);
    const go = (next: number) => {
        if (next >= 0 && next < items.length) navigate(examHref(exam.id, next), {replace: true});
    };
    const item = items[at];
    const {question, section} = item;
    const open = submitted || !!revealed[question.id];
    const answer = (value: number) => {
        if (!open && !submitting && value < question.options.length) setAnswers(current => ({...current, [question.id]: value}));
    };
    useKeys({
        ArrowLeft: () => go(at - 1), ArrowRight: () => go(at + 1), Enter: () => go(at + 1),
        ...Object.fromEntries(question.options.map((_, index) => [String(index + 1), () => answer(index)])),
    });
    const firstUnanswered = submitted ? undefined
        : scoredQuestions.find(candidate => answers[candidate.id] === undefined);
    const inModule = (module: ExamModule) => items.filter(entry => entry.section.module === module);
    const wide = section.module === "knowledge";
    return <div className="focus exam" style={{"--line": lineColor(exam.bookId)} as CSSProperties}>
        <FocusHeader href={lineHref(exam.bookId, exam.id)} leave={t("ui.leaveExam")} title={exam.title} eyebrow={"JLPT " + exam.examLevel}>
            <nav className="steps" aria-label={t("ui.examParts")}>
                {(["knowledge", "reading", "listening"] as const).map(module => {
                    const part = inModule(module);
                    if (!part.length) return null;
                    const right = part.filter(entry => isCorrect(entry.question, answers[entry.question.id])).length;
                    return <button key={module} type="button" aria-current={module === section.module ? "step" : undefined}
                                   onClick={() => go(items.indexOf(part[0]))}>
                        <i/><span lang="ja" translate="no">{moduleTitles[module]}</span>{submitted && <small>{right}/{part.length}</small>}
                    </button>;
                })}
            </nav>
            <time aria-label={t("ui.elapsed", {time: clock(seconds)})}>{clock(seconds)}</time>
            {submitted ? <button type="button" className="ghost" onClick={() => {
                restart();
                go(0);
            }}>{t("ui.examAgain")}</button> : <button type="button" className="main" disabled={submitting}
                                                      onClick={() => result.complete ? void submit() : setAsking(true)}>{t("ui.handIn")}</button>}
        </FocusHeader>
        {submitted && <div className="exam-score" role="status">
            {passed(result.correct, result.total) && <Akabeko mood="happy"/>}
            <strong>{t("ui.result", {correct: result.correct, total: result.total, percent: Math.round(result.correct / result.total * 100)})}</strong>
            {/* 正式考试按换算分和各科及格线判定，这里只算得出正确率，所以不说「合格」。 */}
            {passed(result.correct, result.total) && <span lang="ja" translate="no">この調子！</span>}
            <p>{t("ui.examReview")}</p>
        </div>}
        <div className={wide ? "desk is-single" : "desk"}>
            <section className="paper">
                <ExamSheetText key={section.id} item={item}/>
                {!listeningUnscored && <ExamAudio src={examMediaUrl(exam.listening.audio)} active={section.module === "listening"}/>}
            </section>
            <section className="question" key={question.id}>
                <ExamQuestionView item={item} answer={answers[question.id]} open={open} disabled={submitting} onAnswer={answer}/>
                {!open && answers[question.id] !== undefined && <button type="button" className="link"
                    onClick={() => setRevealed({...revealed, [question.id]: true})}>{t("ui.submitOne")}</button>}
                {open && <p role="status" className={isCorrect(question, answers[question.id]) ? "marked is-right" : "marked is-wrong"}>
                    {t(isCorrect(question, answers[question.id]) ? "ui.correct" : answers[question.id] === undefined ? "ui.unanswered" : "ui.incorrect")}
                </p>}
                <div className="row">
                    <button type="button" className="ghost" disabled={at === 0} onClick={() => go(at - 1)}>{t("ui.previousQuestion")}</button>
                    <button type="button" className="main" disabled={at === items.length - 1} onClick={() => go(at + 1)}>{t("ui.nextQuestion")}</button>
                </div>
            </section>
        </div>
        <AnswerSheet items={items} at={at} answers={answers} submitted={submitted} listeningUnscored={listeningUnscored} onPick={go}/>
        <Modal open={asking} label={t("ui.handIn")} className="ask-box" onClose={() => setAsking(false)}>
            <h2>{t("ui.blanksLeft", {count: result.total - result.answered})}</h2>
            <p>{t("ui.blanksNote")}</p>
            <div className="row">
                {/* 弹窗一开焦点落在第一个按钮上，手快敲了回车也不会就此交卷。 */}
                <button type="button" className="main" onClick={() => {
                    setAsking(false);
                    if (firstUnanswered) go(items.findIndex(entry => entry.question.id === firstUnanswered.id));
                }}>{t("ui.goToBlank")}</button>
                <button type="button" className="ghost" onClick={() => {
                    setAsking(false);
                    void submit(true);
                }}>{t("ui.handInAnyway")}</button>
            </div>
        </Modal>
    </div>;
}
