import {useMemo, useState} from "react";
import {EmptyState} from "../../../../presentation/components/EmptyState";
import {Icon} from "../../../../presentation/components/Icon";
import type {StepProps} from "../../../../presentation/components/Stage";
import {VoiceMenu} from "../../../../presentation/components/VoiceMenu";
import {gameHref} from "../../../../presentation/router";
import {useUi} from "../../../../presentation/StudyContext";
import type {Word} from "../../public";
import {WordDeck} from "../components/WordDeck";
import {WordTable} from "../components/WordTable";

/** 单词这一步：卡片和一览表两种看法。 */
export function WordStep({words, texts, lessonId, position, landed, onMove, onFinish}: StepProps & { words: readonly Word[] }) {
    const t = useUi();
    const [table, setTable] = useState(false);
    const cards = useMemo(() => words.map(word => ({word, texts, lessonId})), [words, texts, lessonId]);
    if (!words.length) return <EmptyState><p>{t("ui.empty")}</p></EmptyState>;
    if (table) return <WordTable words={words} texts={texts} lessonId={lessonId} onClose={() => setTable(false)}
                                 onOpen={next => {
                                     onMove(next);
                                     setTable(false);
                                 }}/>;
    return <WordDeck cards={cards} position={position} landed={landed} onMove={onMove} onFinish={onFinish} tools={<>
        <button type="button" className="say is-wide" onClick={() => setTable(true)}><Icon name="list"/>{t("ui.wordTable")}</button>
        <a className="say is-wide" href={gameHref(lessonId)}><Icon name="game"/>{t("ui.wordGame")}</a>
        <VoiceMenu/>
    </>}/>;
}
