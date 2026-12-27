import {useEffect, useRef} from "react";
import {isCorrect} from "../../../assessment/public";
import {useUi} from "../../../../presentation/StudyContext";
import type {ExamAnswers} from "../../public";
import {type ExamItem, moduleTitles} from "../data/exam-items";

/** 答题卡：全卷的题号都在这一条上，涂了的、没涂的、对的、错的一眼看完，点题号就过去。 */
export function AnswerSheet({items, at, answers, submitted, listeningUnscored, onPick}: {
    items: readonly ExamItem[];
    at: number;
    answers: ExamAnswers;
    submitted: boolean;
    /** 没有音源的卷子，聴解只是卷面占位：说明原因，不列题号。 */
    listeningUnscored: boolean;
    onPick: (position: number) => void;
}) {
    const t = useUi();
    const sheet = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const box = sheet.current, cell = box?.querySelector<HTMLElement>("[aria-current]");
        if (!box || !cell) return;
        // 只横着滚答题卡自己，不用 scrollIntoView：手机上它会把整页也带着跳。
        const offset = cell.getBoundingClientRect().left - box.getBoundingClientRect().left;
        box.scrollTo({left: box.scrollLeft + offset - box.clientWidth / 2, behavior: "smooth"});
    }, [at]);
    const cell = ({question}: ExamItem) => {
        const answered = answers[question.id] !== undefined;
        if (submitted) return isCorrect(question, answers[question.id]) ? {className: "is-ok", state: t("ui.correct")} : {className: "is-no", state: t("ui.incorrect")};
        return answered ? {className: "is-filled", state: t("ui.answered")} : {className: undefined, state: t("ui.unanswered")};
    };
    return <nav className="sheet scrolls" ref={sheet} aria-label={t("ui.answerSheet")}>
        {(["knowledge", "reading", "listening"] as const).map(module => {
            const rows = items.map((item, position) => ({item, position})).filter(({item}) => item.section.module === module);
            if (!rows.length) return module === "listening" && listeningUnscored
                ? <div key={module}><b lang="ja" translate="no">{moduleTitles[module]}</b><p role="note">{t("ui.examNoAudio")}</p></div> : null;
            return <div key={module}><b lang="ja" translate="no">{moduleTitles[module]}</b><ol>
                {rows.map(({item, position}) => {
                    const {className, state} = cell(item);
                    return <li key={item.question.id}><button type="button" className={className} onClick={() => onPick(position)}
                                                             aria-current={position === at ? "true" : undefined}
                                                             aria-label={t("ui.questionNumber", {n: item.question.number}) + " " + state}>
                        {item.question.number}</button></li>;
                })}
            </ol></div>;
        })}
    </nav>;
}
