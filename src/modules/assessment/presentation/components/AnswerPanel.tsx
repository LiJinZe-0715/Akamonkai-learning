import {type FormEvent, useEffect, useRef, useState} from "react";
import type {TranslationCatalog} from "../../../../shared/kernel/text-types";
import {Akabeko} from "../../../../presentation/components/Akabeko";
import {JapaneseText, TextSegments} from "../../../../presentation/components/JapaneseText";
import {Prose} from "../../../../presentation/components/Prose";
import {TranslatedText, useUi} from "../../../../presentation/StudyContext";
import {useKeys} from "../../../../presentation/use-keys";
import {isCorrect, type Question} from "../../public";

/** 对完答案的说明：对不对、正确答案、解析。 */
export function Verdict({question, texts, right}: { question: Question; texts: TranslationCatalog; right: boolean }) {
    const t = useUi();
    const box = useRef<HTMLDivElement>(null);
    // 解析可能落在屏幕外，刚好露出来就行，不整页跳。
    // 花括号不能省：新版浏览器的 scrollIntoView 返回 Promise，漏给 React 会被当成清理函数，整页报错。
    useEffect(() => {
        box.current?.scrollIntoView({block: "nearest"});
    }, []);
    return <div className="verdict" role="status" ref={box}>
        {right && <Akabeko mood="happy"/>}
        <div>
            <strong>{t(right ? "ui.correct" : "ui.incorrect")}</strong>
            {!right && question.kind === "fill-in" && <p>{t("ui.answer")}：<JapaneseText text={question.answer.join(" ／ ")}/></p>}
            {question.explanationId && <p><Prose id={question.explanationId} catalog={texts}/></p>}
        </div>
    </div>;
}

/** 一道题的作答：选或填，马上对答案。换题时由调用方换 key。 */
export function AnswerPanel({question, texts, focus = false, onAnswer}: {
    question: Question;
    texts: TranslationCatalog;
    /** 填空题一出来就把光标放进去。讲解页里顺带出现的题不抢光标。 */
    focus?: boolean;
    onAnswer?: (value: number | string, right: boolean) => void;
}) {
    const t = useUi();
    const [given, setGiven] = useState<number | string>();
    const [text, setText] = useState("");
    const input = useRef<HTMLInputElement>(null);
    useEffect(() => {
        if (focus) input.current?.focus({preventScroll: true});
    }, [focus]);
    const done = given !== undefined;
    const right = done && isCorrect(question, given);
    const answer = (value: number | string) => {
        if (done) return;
        setGiven(value);
        onAnswer?.(value, isCorrect(question, value));
    };
    useKeys(question.kind === "choice"
        ? Object.fromEntries(question.options.map((_, index) => [String(index + 1), () => answer(index)])) : {});
    const submit = (event: FormEvent) => {
        event.preventDefault();
        if (text.trim()) answer(text);
    };
    return <div className={"answer" + (done ? right ? " is-right" : " is-wrong" : "")} id={question.id}>
        {question.instructionId && <p className="hint"><TranslatedText id={question.instructionId} catalog={texts}/></p>}
        {question.kind === "choice" ? <div className="choices">
            {question.options.map((option, index) => <button key={index} type="button" disabled={done} onClick={() => answer(index)}
                                                             className={!done ? undefined : question.answer.includes(index) ? "is-key" : index === given ? "is-miss" : undefined}>
                <i>{index + 1}</i><span><TextSegments segments={option} catalog={texts}/></span>
            </button>)}
        </div> : <form className="fill" onSubmit={submit}>
            <input ref={input} lang="ja" autoComplete="off" autoCapitalize="none" spellCheck={false} value={text} readOnly={done}
                   aria-label={t("ui.inputAnswer")} onChange={event => setText(event.target.value)}
                   placeholder={t(question.requiredScript === "katakana" ? "ui.inputKatakana" : "ui.inputAnswer")}/>
            {!done && <button className="main" disabled={!text.trim()}>{t("ui.checkAnswer")}</button>}
        </form>}
        {done && <Verdict question={question} texts={texts} right={right}/>}
    </div>;
}
