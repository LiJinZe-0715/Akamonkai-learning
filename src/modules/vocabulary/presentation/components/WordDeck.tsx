import {type CSSProperties, type ReactNode, useEffect, useRef, useState} from "react";
import type {TranslationCatalog} from "../../../../shared/kernel/text-types";
import {JapaneseText} from "../../../../presentation/components/JapaneseText";
import {ListenButton} from "../../../../presentation/components/ListenButton";
import {clampPosition, Meter, Stage} from "../../../../presentation/components/Stage";
import {useSpeaker} from "../../../../presentation/components/use-speaker";
import {TranslatedText, useUi} from "../../../../presentation/StudyContext";
import {useKeys} from "../../../../presentation/use-keys";
import type {Word} from "../../public";
import {useWordMarks} from "../hooks/use-word-marks";
import {WordDetails, WordTags} from "./WordDetails";
import {WordMarkButtons} from "./WordMarkButtons";

/** 一张词卡：词、它那一课的译文，和它是哪一课的。 */
export interface WordCard {
    word: Word;
    texts: TranslationCatalog;
    lessonId: string;
}

/**
 * 一张一张过：先看词想意思，再翻开。
 * 没记住的收进生词本，并在最后再来一遍，直到都记住。
 */
export function WordDeck({cards, position, landed = false, reviewing = false, onMove, onFinish, tools}: {
    cards: readonly WordCard[];
    position: number;
    /** 从检索直接落到这张卡：翻开着给他看。 */
    landed?: boolean;
    /** 在生词本里复习：记住了就从生词本拿走。学新课时不拿——刚记住的词，过几天还要再看一眼。 */
    reviewing?: boolean;
    onMove: (position: number) => void;
    onFinish: () => void;
    tools?: ReactNode;
}) {
    const t = useUi();
    const marks = useWordMarks();
    const {say} = useSpeaker();
    // 重来的那一轮只有刚才没记住的词；null 是第一轮。
    const [again, setAgain] = useState<readonly WordCard[] | null>(null);
    const missed = useRef(new Map<string, WordCard>());
    const deck = again ?? cards;
    const at = clampPosition(position, deck.length);
    const card = deck[at];
    const [open, setOpen] = useState(landed);
    useEffect(() => {
        if (landed) setOpen(true);
    }, [landed, position]);
    if (!card) return null;
    const {word, texts, lessonId} = card;

    const flip = () => {
        if (!open) say(word.id, word.reading, {lessonId, quiet: true});
        setOpen(!open);
    };
    const move = (delta: 1 | -1) => {
        const next = at + delta;
        if (next < 0 || next >= deck.length) return;
        setOpen(false);
        onMove(next);
    };
    const answer = (known: boolean) => {
        if (known) {
            missed.current.delete(word.id);
            if (reviewing) marks.remember(word.id);
            else if (!marks.saved(word.id)) marks.setMastered(word.id, true);
        } else {
            missed.current.set(word.id, card);
            marks.forget(word.id);
        }
        setOpen(false);
        if (at + 1 < deck.length) onMove(at + 1);
        else if (missed.current.size) {
            setAgain([...missed.current.values()]);
            missed.current = new Map();
            onMove(0);
        } else onFinish();
    };
    useKeys({
        " ": flip, Enter: flip, ArrowUp: flip, ArrowDown: flip,
        ArrowLeft: () => move(-1), ArrowRight: () => move(1),
        1: () => answer(false), 2: () => answer(true),
    });

    return <Stage kind="word" tone={open ? "open" : undefined} screen={word.id + (again ? ".again" : "")} onSwipe={move} face={<>
        <Meter position={at} total={deck.length}/>
        <button type="button" className="glyph" lang="ja" translate="no" onClick={flip} aria-expanded={open}
                style={{"--len": [...word.word].length} as CSSProperties}>
            <span className="reading">{open && word.reading !== word.word ? word.reading : "\u00a0"}</span>{word.word}
        </button>
        <div className="face-tools">
            {again && <span className="again">{t("ui.againRound")}</span>}
            <ListenButton text={word.reading} lessonId={lessonId}/>
            <WordMarkButtons word={word}/>
            {tools}
        </div>
    </>} foot={<>
        <button type="button" className="ghost" onClick={() => answer(false)}>{t("ui.wordForgot")}</button>
        <span className="hint keys">{t("ui.wordKeys")}</span>
        <button type="button" className="main" onClick={() => answer(true)}>{t("ui.wordKnown")}</button>
    </>}>
        {open ? <div className="reveal" id={word.id} data-word-id={word.id}>
            <div>
                <h2 className="meaning"><TranslatedText id={word.meaningId} catalog={texts}/></h2>
                <WordTags word={word}/>
            </div>
            {word.lemma && <p className="hint">{t("ui.wordLemma")}<JapaneseText text={word.lemma}/></p>}
            <WordDetails word={word} texts={texts} lessonId={lessonId}/>
        </div> : <button type="button" className="cover" onClick={flip}><b>{t("ui.wordThink")}</b><span>{t("ui.wordFlip")}</span></button>}
    </Stage>;
}
