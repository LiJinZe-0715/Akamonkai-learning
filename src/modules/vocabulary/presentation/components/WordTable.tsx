import {useState} from "react";
import type {TranslationCatalog} from "../../../../shared/kernel/text-types";
import {EmptyState} from "../../../../presentation/components/EmptyState";
import {Icon} from "../../../../presentation/components/Icon";
import {ListenButton} from "../../../../presentation/components/ListenButton";
import {TranslatedText, useUi} from "../../../../presentation/StudyContext";
import type {Word} from "../../public";
import {wordFilterLabels, wordFilters} from "../data/word-filters";
import {useVocabulary} from "../hooks/use-vocabulary";
import {WordMarkButtons} from "./WordMarkButtons";

const covers = [["none", "ui.coverNone"], ["reading", "ui.coverReading"], ["meaning", "ui.coverMeaning"]] as const;

/** 一览表：全课的词排在一起，可以遮住读音或意思自测。点词打开它的卡片。 */
export function WordTable({words: source, texts, lessonId, onOpen, onClose}: {
    words: readonly Word[];
    texts: TranslationCatalog;
    lessonId: string;
    onOpen: (position: number) => void;
    onClose: () => void;
}) {
    const t = useUi();
    const {words, query, setQuery, filter, setFilter} = useVocabulary(source, texts);
    const [cover, setCover] = useState<(typeof covers)[number][0]>("none");
    // 遮住的格子可以用键盘聚焦来揭开，没遮的不该多占一个停靠点。
    const stop = (column: "reading" | "meaning") => cover === column ? 0 : undefined;
    return <div className="word-table">
        <header>
            <button type="button" className="ghost" onClick={onClose}><Icon name="card"/>{t("ui.backToCards")}</button>
            <input type="search" value={query} onChange={event => setQuery(event.target.value)}
                   placeholder={t("ui.wordSearch")} aria-label={t("ui.wordSearch")}/>
            <div className="switch" role="group" aria-label={t("ui.wordFilter")}>
                {wordFilters.map(entry => <button key={entry} type="button" aria-pressed={filter === entry}
                                                  onClick={() => setFilter(entry)}>{t(wordFilterLabels[entry])}</button>)}
            </div>
            <div className="switch" role="group" aria-label={t("ui.coverColumn")}>
                {covers.map(([id, label]) => <button key={id} type="button" aria-pressed={cover === id}
                                                     onClick={() => setCover(id)}>{t(label)}</button>)}
            </div>
        </header>
        <p className="hint">{t("ui.wordCount", {count: words.length})}</p>
        {words.length ? <ol className={"cover-" + cover}>
            {words.map(word => <li key={word.id} data-word-id={word.id}>
                <button type="button" className="word-open" lang="ja" translate="no"
                        onClick={() => onOpen(source.indexOf(word))}>{word.word}</button>
                <span className="word-reading" lang="ja" translate="no" tabIndex={stop("reading")}>{word.reading}</span>
                <span className="word-meaning" tabIndex={stop("meaning")}><TranslatedText id={word.meaningId} catalog={texts}/></span>
                <span className="word-buttons"><ListenButton text={word.reading} lessonId={lessonId}/><WordMarkButtons word={word}/></span>
            </li>)}
        </ol> : <EmptyState><p>{t("ui.empty")}</p></EmptyState>}
    </div>;
}
