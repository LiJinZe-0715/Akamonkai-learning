import {useEffect, useRef, useState} from "react";
import type {TranslationCatalog} from "../../../../shared/kernel/text-types";
import {TextSegments} from "../../../../presentation/components/JapaneseText";
import {JumpTo, Stage} from "../../../../presentation/components/Stage";
import {useUi} from "../../../../presentation/StudyContext";
import {useKeys} from "../../../../presentation/use-keys";
import {type Answers, isCorrect, type Question} from "../../public";
import {type QuizGroup, groupRange} from "../data/quiz-groups";
import {AnswerPanel} from "./AnswerPanel";

interface Turn {
    question: Question;
    /** 刚才答错、在组末再来一次的；再来的不改成绩。 */
    again: boolean;
}

/** 做一组题：一屏一题，答完马上对答案，错的在组末再来一次。换组由调用方换 key。 */
export function QuizRound({groups, at, answers, texts, onAnswer, onPick, onEnd}: {
    groups: readonly QuizGroup[];
    at: number;
    /** 每题第一次给的答案，成绩只看它。 */
    answers: Answers;
    texts: TranslationCatalog;
    onAnswer: (question: Question, value: number | string) => void;
    onPick: (group: number) => void;
    onEnd: () => void;
}) {
    const t = useUi();
    const group = groups[at];
    // 上次做到一半的，从没答过的题接着来。
    const [turns, setTurns] = useState<readonly Turn[]>(() =>
        group.questions.filter(question => answers[question.id] === undefined).map(question => ({question, again: false})));
    const [index, setIndex] = useState(0);
    // 当前这题对不对；还没答是 undefined。
    const [mark, setMark] = useState<boolean>();
    const [retried, setRetried] = useState<Readonly<Record<string, boolean>>>({});
    const next = useRef<HTMLButtonElement>(null);
    const turn = turns[index] as Turn | undefined;
    const last = index + 1 >= turns.length;
    const forward = () => {
        if (mark === undefined) return;
        setMark(undefined);
        if (last) onEnd();
        else setIndex(index + 1);
    };
    useKeys({Enter: forward, ArrowRight: forward});
    // 对完答案把焦点放到「下一题」：填空题敲两下回车就能一路做下去。
    useEffect(() => {
        if (mark !== undefined) next.current?.focus({preventScroll: true});
    }, [mark]);
    if (!turn) return null;
    const {question, again} = turn;
    const firstTick = (item: Question) => answers[item.id] === undefined
        ? item.id === question.id ? "is-now" : undefined
        : isCorrect(item, answers[item.id]) ? "is-ok" : "is-no";
    const retryTick = (item: Question) => retried[item.id] === undefined
        ? again && item.id === question.id ? "is-now" : undefined
        : retried[item.id] ? "is-ok" : "is-no";
    const number = group.from + group.questions.indexOf(question);
    return <Stage kind="quiz" tone={mark ? "right" : undefined} screen={index} face={<>
        <div className="ticks" role="img" aria-label={t("ui.position", {n: Math.min(index + 1, turns.length), total: turns.length})}>
            {group.questions.map(item => <i key={item.id} className={firstTick(item)}/>)}
            {turns.filter(item => item.again).map(item => <i key={"again-" + item.question.id} className={retryTick(item.question)}/>)}
        </div>
        <div className="ask">
            <p className="face-label">{again ? <span className="again">{t("ui.againQuestion")}</span> : <>
                {group.label && <span lang="ja" translate="no">{group.label}</span>} {number}</>}</p>
            <p className="question-text"><TextSegments segments={question.prompt} catalog={texts}/></p>
        </div>
        <JumpTo label={t("ui.quizGroup")} position={at} onMove={onPick}
                labels={groups.map(item => (item.label ? item.label + " " : "") + groupRange(item))}/>
    </>} foot={<>
        <span className="hint keys">{question.kind === "choice" && t("ui.quizKeys")}</span>
        <button ref={next} type="button" className="main" disabled={mark === undefined} onClick={forward}>
            {t(last ? "ui.seeResult" : "ui.nextQuestion")}
        </button>
    </>}>
        <AnswerPanel key={index} question={question} texts={texts} focus onAnswer={(value, right) => {
            setMark(right);
            if (again) {
                setRetried(current => ({...current, [question.id]: right}));
                return;
            }
            onAnswer(question, value);
            if (!right) setTurns(current => [...current, {question, again: true}]);
        }}/>
    </Stage>;
}
