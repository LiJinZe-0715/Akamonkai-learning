import {type KeyboardEvent, useEffect, useMemo, useRef, useState} from "react";
import {EmptyState} from "../../../../presentation/components/EmptyState";
import {Icon} from "../../../../presentation/components/Icon";
import {JapaneseText} from "../../../../presentation/components/JapaneseText";
import {Modal} from "../../../../presentation/components/Modal";
import {learnHref, navigate} from "../../../../presentation/router";
import {useServices, useUi} from "../../../../presentation/StudyContext";
import type {UiTextId} from "../../../localization/public";
import type {SearchHit, SearchIndex, SearchKind} from "../../public";

const kindText: Record<SearchKind, UiTextId> = {
    word: "ui.viewWords",
    kanji: "ui.viewKanji",
    grammar: "ui.viewGrammar",
    pattern: "ui.viewPatterns",
    dialogue: "ui.viewDialogues",
    passage: "ui.viewArticles",
    example: "ui.example",
};

/** 结果直接落到那个词、那条文法：页面按原文去找它在第几屏。 */
const hrefOf = (hit: SearchHit) => learnHref(hit.unit.id, hit.view, undefined, {find: hit.ja});

/** 查找：任何画面都能叫出来，用不着先离开正在学的地方。 */
export function FindDialog({initialQuery = "", onClose}: { initialQuery?: string; onClose: () => void }) {
    const t = useUi();
    const services = useServices();
    const [query, setQuery] = useState(initialQuery);
    const [index, setIndex] = useState<SearchIndex | null>(null);
    const [failed, setFailed] = useState(false);
    const [picked, setPicked] = useState(0);
    const input = useRef<HTMLInputElement>(null);
    const list = useRef<HTMLOListElement>(null);
    useEffect(() => {
        let active = true;
        services.search.load().then(value => {
            if (active) setIndex(value);
        }).catch(() => {
            if (active) setFailed(true);
        });
        return () => {
            active = false;
        };
    }, [services]);
    useEffect(() => input.current?.focus(), []);
    useEffect(() => {
        list.current?.children[picked]?.scrollIntoView({block: "nearest"});
    }, [picked]);
    const hits = useMemo(() => index ? services.search.search(index, query) : [], [index, query, services]);
    const open = (hit: SearchHit | undefined) => {
        if (!hit) return;
        onClose();
        navigate(hrefOf(hit));
    };
    const onKeyDown = (event: KeyboardEvent) => {
        // 输入法选字时的上下和回车是给输入法的。
        if (event.nativeEvent.isComposing) return;
        if (event.key === "ArrowDown") setPicked(Math.min(picked + 1, hits.length - 1));
        else if (event.key === "ArrowUp") setPicked(Math.max(picked - 1, 0));
        else if (event.key === "Enter") open(hits[picked]);
        else return;
        event.preventDefault();
    };
    const asked = query.trim();
    return <Modal label={t("ui.searchNav")} className="finder" onClose={onClose}>
        <div className="finder-box" role="search">
            <Icon name="search"/>
            <input ref={input} type="search" value={query} autoComplete="off" enterKeyHint="search"
                   aria-label={t("ui.searchNav")} placeholder={t("ui.searchPlaceholder")} onKeyDown={onKeyDown}
                   onChange={event => {
                       setQuery(event.target.value);
                       setPicked(0);
                   }}/>
            <button type="button" className="round" aria-label={t("ui.close")} onClick={onClose}><Icon name="close"/></button>
        </div>
        {failed ? <p className="finder-note" role="alert">{t("ui.searchUnavailable")}</p>
            : !index ? <p className="finder-note" role="status">{t("ui.loading")}</p>
                : !asked ? <p className="finder-note">{t("ui.searchHint")}</p>
                    : !hits.length ? <EmptyState role="status"><p>{t("ui.searchEmpty")}</p></EmptyState>
                        : <>
                            <p className="finder-note" role="status">{t("ui.searchCount", {count: hits.length})}</p>
                            <ol ref={list}>{hits.map((hit, position) => <li key={hit.unit.id + hit.kind + hit.ja + hit.zh}>
                                <a href={hrefOf(hit)} aria-current={position === picked ? "true" : undefined} onClick={event => {
                                    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
                                    event.preventDefault();
                                    open(hit);
                                }}>
                                    <em>{t(kindText[hit.kind])}</em>
                                    <span><JapaneseText text={hit.ja}/>{hit.zh && <small lang="zh-CN">{hit.zh}</small>}</span>
                                    <i lang="ja" translate="no">{hit.unit.bookTitle}{" "}<br/>{hit.unit.title}</i>
                                </a>
                            </li>)}</ol>
                        </>}
    </Modal>;
}
