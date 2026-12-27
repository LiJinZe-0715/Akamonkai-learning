import {type ReactNode, useEffect, useMemo, useRef, useState} from "react";
import type {TranslationCatalog} from "../../../../shared/kernel/text-types";
import {Akabeko} from "../../../../presentation/components/Akabeko";
import {EmptyState} from "../../../../presentation/components/EmptyState";
import {JapaneseText, TextSegments} from "../../../../presentation/components/JapaneseText";
import {passed} from "../../../../presentation/components/pass-line";
import {Prose} from "../../../../presentation/components/Prose";
import {clampPosition, type StepProps} from "../../../../presentation/components/Stage";
import {useUi} from "../../../../presentation/StudyContext";
import {isCorrect, type Question} from "../../public";
import {QuizRound} from "../components/QuizRound";
import {type QuizGroup, quizGroups, type QuizSection} from "../data/quiz-groups";
import {useAssessment} from "../hooks/use-assessment";

/** 成绩：到线了赤牛点头，没到就鼓励再来。 */
export function Score({correct, total, children}: { correct: number; total: number; children: ReactNode }) {
    const t = useUi();
    const pass = passed(correct, total);
    return <section className={"result" + (pass ? " is-pass" : "")} role="status">
        {pass && <Akabeko mood="happy"/>}
        <h2 lang="ja" translate="no">{pass ? "合格！" : "もう一回！"}</h2>
        <p className="score" aria-label={t("ui.result", {correct, total, percent: Math.round(correct / total * 100)})}><b>{correct}</b> / {total}</p>
        {children}
    </section>;
}

/** 答错的题：题目、正确答案和解析，做完可以从头看一遍。 */
function Mistakes({questions, texts}: { questions: readonly Question[]; texts: TranslationCatalog }) {
    const t = useUi();
    if (!questions.length) return null;
    return <details className="mistakes">
        <summary>{t("ui.mistakes", {count: questions.length})}</summary>
        <ol>{questions.map(question => <li key={question.id}>
            <p><TextSegments segments={question.prompt} catalog={texts}/></p>
            <p className="mistake-answer">{t("ui.answer")}：{question.kind === "choice"
                ? question.answer.map((index, position) => <span key={index}>{position > 0 && " ／ "}<TextSegments segments={question.options[index]} catalog={texts}/></span>)
                : <JapaneseText text={question.answer.join(" ／ ")}/>}</p>
            {question.explanationId && <p className="hint"><Prose id={question.explanationId} catalog={texts}/></p>}
        </li>)}</ol>
    </details>;
}

/**
 * 测验这一步。
 *
 * 十题左右一组，一组做完给一次小成绩；全部做完才记进学习记录，记的是每题第一次的答案。
 * 做到一半离开，答过的题留在草稿里，回来接着做。
 */
export function QuizStep({source, sections, texts, lessonId, position, onMove, onFinish}: StepProps & {
    source: readonly Question[];
    sections: readonly QuizSection[];
}) {
    const t = useUi();
    const {answers, setAnswers, submitted, submitting, wrongOnly, result, questions, restart, submit} = useAssessment(source, lessonId, "quiz");
    const groups = useMemo(() => quizGroups(questions, sections), [questions, sections]);
    const unfinished = (group: QuizGroup) => group.questions.some(question => answers[question.id] === undefined);
    const at = clampPosition(position, groups.length);
    // 重做同一组时换一轮；ended 是「这一组做完了」。
    const [round, setRound] = useState(0);
    const [ended, setEnded] = useState<string | null>(null);
    const here = at + "." + round;
    // 打开这一轮时就已经全答过的组直接看成绩。只在开头判断一次：
    // 做到最后一题时也全答过了，但错题还要重来，不能提前收场。
    const opening = useRef({here: "", complete: false});
    if (opening.current.here !== here) opening.current = {here, complete: groups.length > 0 && !unfinished(groups[at])};
    const finished = ended === here || opening.current.complete;
    // 回来时从没做完的那一组接着，不从第一组重看。
    const resumed = useRef(false);
    useEffect(() => {
        if (resumed.current) return;
        resumed.current = true;
        const open = groups.findIndex(unfinished);
        if (position === 0 && open > 0) onMove(open);
    });
    // 最后一题对完就记成绩，不用再找「提交」。写不进去时停在这里，按钮留着重试。
    const attempted = useRef(false);
    useEffect(() => {
        if (!finished || !result.complete || submitted || attempted.current) return;
        attempted.current = true;
        void submit();
    });
    const again = (wrong: boolean) => {
        attempted.current = false;
        setEnded(null);
        setRound(round + 1);
        restart(wrong);
        onMove(0);
    };
    const pick = (group: number) => {
        setEnded(null);
        setRound(round + 1);
        onMove(group);
    };
    if (!questions.length) return <EmptyState><p>{t("ui.pending")}</p></EmptyState>;

    if (submitted) return <Score correct={result.correct} total={result.total}>
        <p>{t(wrongOnly ? "ui.retryPractice" : "ui.scoreNote")}</p>
        <div className="row">
            <button type="button" className="ghost" onClick={() => again(false)}>{t("ui.retry")}</button>
            {result.wrongIds.length > 0 && <button type="button" className="ghost" onClick={() => again(true)}>{t("ui.retryWrong")}</button>}
            <button type="button" className="main" onClick={onFinish}>{t("ui.stepDone")}</button>
        </div>
        <Mistakes questions={questions.filter(question => result.wrongIds.includes(question.id))} texts={texts}/>
    </Score>;

    // 正在记成绩，别先闪一下这一组的小成绩。
    if (finished && result.complete && (submitting || !attempted.current)) return <p className="wait" role="status">{t("ui.loading")}</p>;
    const group = groups[at];
    if (finished) {
        const correct = group.questions.filter(question => isCorrect(question, answers[question.id])).length;
        const open = groups.findIndex((item, index) => index > at && unfinished(item));
        const next = open >= 0 ? open : groups.findIndex(unfinished);
        return <Score correct={correct} total={group.questions.length}>
            <p>{t("ui.groupNote", {done: result.answered, total: result.total})}</p>
            <div className="row">
                <button type="button" className="ghost" onClick={() => {
                    const ids = new Set(group.questions.map(question => question.id));
                    setAnswers(current => Object.fromEntries(Object.entries(current).filter(([id]) => !ids.has(id))));
                    pick(at);
                }}>{t("ui.groupAgain")}</button>
                {result.complete ? <button type="button" className="main" disabled={submitting} onClick={() => void submit()}>{t("ui.saveScore")}</button>
                    : <button type="button" className="main" onClick={() => pick(next)}>{t("ui.nextGroup", {n: next + 1, total: groups.length})}</button>}
            </div>
            <button type="button" className="link" onClick={onFinish}>{t("ui.stopHere")}</button>
            <Mistakes questions={group.questions.filter(question => !isCorrect(question, answers[question.id]))} texts={texts}/>
        </Score>;
    }
    return <QuizRound key={here} groups={groups} at={at} answers={answers} texts={texts} onPick={pick}
                      onAnswer={(question, value) => setAnswers(current => ({...current, [question.id]: value}))}
                      onEnd={() => setEnded(here)}/>;
}
