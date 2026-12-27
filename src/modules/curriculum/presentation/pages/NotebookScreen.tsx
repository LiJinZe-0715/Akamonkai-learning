import {useEffect, useState} from "react";
import {JapaneseText} from "../../../../presentation/components/JapaneseText";
import {EmptyState} from "../../../../presentation/components/EmptyState";
import {FocusHeader} from "../../../../presentation/components/FocusHeader";
import {Icon} from "../../../../presentation/components/Icon";
import {ListenButton} from "../../../../presentation/components/ListenButton";
import {LoadState} from "../../../../presentation/components/LoadState";
import {VoiceMenu} from "../../../../presentation/components/VoiceMenu";
import {homeHref, learnHref, navigate, notebookHref, reviewHref} from "../../../../presentation/router";
import {TranslatedText, useProgress, useServices, useUi} from "../../../../presentation/StudyContext";
import {useWordMarks, type WordCard, WordDeck} from "../../../vocabulary/presentation/index";
import type {Catalog} from "../../public";
import {useSavedWords} from "../hooks/use-saved-words";

const recentLimit = 5;

/** 最近的测验成绩和积累，和生词放在一页：都是「我学到哪儿了」。 */
function Record({catalog}: { catalog: Catalog }) {
    const t = useUi();
    const services = useServices();
    const {summary, recentResults} = services.dashboard.overview(catalog, useProgress(), recentLimit);
    return <section className="record" aria-labelledby="record-title">
        <h2 id="record-title">{t("ui.recentPractice")}</h2>
        <p className="hint">{t("ui.masteredCount", {count: summary.mastered})} · {t("ui.testCount", {count: summary.tests})}</p>
        {recentResults.length ? <ul>{recentResults.map(({book, lesson, view, result}) => <li key={lesson.id + view}>
            <a href={learnHref(lesson.id, view)}><span lang="ja" translate="no"><small>{book.title}</small>{lesson.title}</span>
                <b>{result.correct} / {result.total}</b></a>
        </li>)}</ul> : <p>{t("ui.noPracticeNote")}</p>}
    </section>;
}

/** 生词本：没记住的词都在这里，可以从头复习一遍。 */
export function NotebookScreen({catalog, review, position}: { catalog: Catalog; review: boolean; position?: number }) {
    const t = useUi();
    const {cards, loading, failed, retry} = useSavedWords();
    const marks = useWordMarks();
    useEffect(() => {
        document.title = t("ui.notebook") + "｜赤門会日本語";
    });
    if (failed || loading) return <LoadState failed={failed} onRetry={retry}/>;
    if (review) return <Review cards={cards} position={position ?? 0}/>;
    return <div className="notebook">
        {cards.length ? <>
            <header>
                <h1>{t("ui.notebook")}</h1>
                <p>{t("ui.notebookCount", {count: cards.length})}</p>
                <a className="main" href={reviewHref(0)}>{t("ui.reviewAll")}</a>
            </header>
            <ul className="notes">{cards.map(({word, texts, lessonId}) => <li key={word.id} data-word-id={word.id}>
                <a href={learnHref(lessonId, undefined, undefined, {item: word.id})}>
                    <small lang="ja" translate="no">{word.reading !== word.word ? word.reading : "\u00a0"}</small>
                    <b><JapaneseText text={word.word}/></b>
                    <span><TranslatedText id={word.meaningId} catalog={texts}/></span>
                </a>
                <div><ListenButton text={word.reading} lessonId={lessonId}/>
                    <button type="button" className="say" aria-label={t("ui.wordKnown") + " " + word.word} title={t("ui.wordKnown")}
                            onClick={() => marks.remember(word.id)}><Icon name="check"/></button></div>
            </li>)}</ul>
        </> : <EmptyState>
            <h1>{t("ui.notebookEmpty")}</h1>
            <p>{t("ui.notebookEmptyNote")}</p>
            <a className="main" href={homeHref}>{t("ui.chooseLesson")}</a>
        </EmptyState>}
        <Record catalog={catalog}/>
    </div>;
}

/** 复习：开头拿一份名单，途中记住的词从生词本拿走，也不影响这一轮的顺序。 */
function Review({cards, position}: { cards: readonly WordCard[]; position: number }) {
    const t = useUi();
    const [deck] = useState(cards);
    const finish = () => navigate(notebookHref, {replace: true});
    useEffect(() => {
        if (!deck.length) finish();
    }, [deck]);
    return <div className="focus">
        <FocusHeader href={notebookHref} leave={t("ui.backToNotebook")} title={t("ui.reviewTitle")} eyebrow="" japanese={false}/>
        <WordDeck cards={deck} position={position} reviewing onMove={next => navigate(reviewHref(next), {replace: true})}
                  onFinish={finish} tools={<VoiceMenu/>}/>
    </div>;
}
