import {ExampleList} from "../../../../presentation/components/ExampleList";
import {EmptyState} from "../../../../presentation/components/EmptyState";
import {ListenButton} from "../../../../presentation/components/ListenButton";
import {Block, clampPosition, Meter, Stage, StepFoot, type StepProps} from "../../../../presentation/components/Stage";
import {VoiceMenu} from "../../../../presentation/components/VoiceMenu";
import {TranslatedText, useLanguage, useUi} from "../../../../presentation/StudyContext";
import {hasWordDetails, WordDetails, WordMarkButtons} from "../../../vocabulary/presentation/index";
import type {Kanji} from "../../public";

/** 「ひと.つ」显示成「ひと」＋送假名，读音本身不改动。 */
function KunReading({reading}: { reading: string }) {
    const dot = reading.indexOf(".");
    if (dot < 0) return reading;
    return <>{reading.slice(0, dot)}<em className="okurigana">{reading.slice(dot + 1)}</em></>;
}

/** 汉字这一步：一屏一个字，左边是字和全课的字表，右边是读音、例词和例句。 */
export function KanjiStep({items, texts, lessonId, position, onMove, onFinish}: StepProps & { items: readonly Kanji[] }) {
    const t = useUi();
    const {locale} = useLanguage();
    if (!items.length) return <EmptyState><p>{t("ui.empty")}</p></EmptyState>;
    const at = clampPosition(position, items.length);
    const kanji = items[at];
    const move = (delta: 1 | -1) => at + delta >= 0 && at + delta < items.length && onMove(at + delta);
    const kun = kanji.kunReadings.map(reading => reading.replaceAll(".", "")).join("、");
    return <Stage kind="kanji" screen={kanji.id} onSwipe={move} face={<>
        <Meter position={at} total={items.length}/>
        <div className="glyph" lang="ja" translate="no">{kanji.character}</div>
        <nav className="kanji-strip scrolls" aria-label={t("ui.kanjiInLesson")}>
            {items.map((item, index) => <button key={item.id} type="button" lang="ja" translate="no"
                                                aria-current={index === at ? "true" : undefined}
                                                onClick={() => onMove(index)}>{item.character}</button>)}
        </nav>
        <div className="face-tools"><VoiceMenu/></div>
    </>} foot={<StepFoot position={at} total={items.length} onMove={onMove} onFinish={onFinish}/>}>
        <article className="kanji" id={kanji.id}>
            {kanji.meaningId && <h2 className="meaning"><TranslatedText id={kanji.meaningId} catalog={texts}/></h2>}
            <dl className="readings">
                {kanji.onReadings.length > 0 && <div><dt lang="ja" translate="no">音</dt>
                    <dd lang="ja" translate="no">{kanji.onReadings.join("　")}</dd><ListenButton text={kanji.onReadings.join("、")}/></div>}
                {kanji.kunReadings.length > 0 && <div><dt lang="ja" translate="no">訓</dt>
                    <dd lang="ja" translate="no">{kanji.kunReadings.map((reading, index) =>
                        <span key={index}>{index > 0 && "　"}<KunReading reading={reading}/></span>)}</dd><ListenButton text={kun}/></div>}
                {kanji.strokeCount !== undefined && <div><dt lang="ja" translate="no">画</dt><dd>{kanji.strokeCount}</dd></div>}
            </dl>
            {!kanji.onReadings.length && !kanji.kunReadings.length && <p className="hint">{t("ui.kanjiWordReadings")}</p>}
            {(kanji.words.length > 0 || kanji.specialReadings.length > 0) && <Block title={t("ui.kanjiVocabulary")}>
                <ul className="kanji-words">
                    {kanji.words.map(word => <li key={word.id} data-word-id={word.id}>
                        <b lang="ja" translate="no"><ruby>{word.word}<rp>（</rp><rt>{word.reading}</rt><rp>）</rp></ruby></b>
                        <span><TranslatedText id={word.meaningId} catalog={texts}/></span>
                        <span className="word-buttons"><ListenButton text={word.reading}/><WordMarkButtons word={word}/></span>
                        {hasWordDetails(word, texts, locale) && <details className="breakdown">
                            <summary>{t("ui.grammarBreakdown")}</summary><WordDetails word={word} texts={texts} lessonId={lessonId}/>
                        </details>}
                    </li>)}
                    {kanji.specialReadings.map(special => <li key={special.word}>
                        <b lang="ja" translate="no"><ruby>{special.word}<rp>（</rp><rt>{special.reading}</rt><rp>）</rp></ruby></b>
                        <span className="hint">{t("ui.specialReading")}</span>
                        <span className="word-buttons"><ListenButton text={special.reading}/></span>
                    </li>)}
                </ul>
            </Block>}
            {kanji.examples.length > 0 && <Block title={t("ui.kanjiExamples")}>
                <ExampleList examples={kanji.examples} texts={texts} lessonId={lessonId}/>
            </Block>}
        </article>
    </Stage>;
}
