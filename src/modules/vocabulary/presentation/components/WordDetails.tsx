import type {TranslationCatalog} from "../../../../shared/kernel/text-types";
import {JapaneseText} from "../../../../presentation/components/JapaneseText";
import {Prose} from "../../../../presentation/components/Prose";
import {Block} from "../../../../presentation/components/Stage";
import {TranslatedText, useLanguage, useUi} from "../../../../presentation/StudyContext";
import {learnHref} from "../../../../presentation/router";
import {lessonIdOfWord} from "../../../curriculum/public";
import type {Word} from "../../public";
import {partOfSpeechLabels, patternLegend, transitivityLabels} from "../data/word-analysis-labels";

/** 词性、自他。 */
export function WordTags({word}: { word: Word }) {
    const t = useUi();
    if (!word.pos && !word.transitivity) return null;
    return <p className="tags">
        {word.pos && <span>{t(partOfSpeechLabels[word.pos])}</span>}
        {word.transitivity && <span>{t(transitivityLabels[word.transitivity])}</span>}
    </p>;
}

/**
 * 骨架里的 `<w>` 换成本词的基本形，其余原样显示。
 * 解码器保证每条骨架正好一个 `<w>`，所以这里不做容错分支。
 */
function PatternText({pattern, base}: { pattern: string; base: string }) {
    const [before, after] = pattern.split("<w>");
    return <span className="pattern-text" lang="ja" translate="no">{before}<b>{base}</b>{after}</span>;
}

/** 这个词除了词义还有没有可讲的；当前语言没有译文的不算。 */
export function hasWordDetails(word: Word, texts: TranslationCatalog, locale: "zh" | "en"): boolean {
    const written = (id: string | undefined) => !!id && !!texts[id]?.[locale]?.trim();
    return !!word.patterns?.length || !!word.contrasts?.length || written(word.analysisId) || !!word.noteIds?.some(written);
}

/** 用法、搭配、辨析、拆解。 */
export function WordDetails({word, texts, lessonId}: { word: Word; texts: TranslationCatalog; lessonId: string }) {
    const t = useUi();
    const {locale} = useLanguage();
    const written = (id: string) => !!texts[id]?.[locale]?.trim();
    const notes = (word.noteIds ?? []).filter(written);
    const base = word.lemma ?? word.word;
    return <>
        {notes.length > 0 && <Block title={t("ui.grammarUsage")}>
            {notes.map(id => <p className="word-note" key={id}><Prose id={id} catalog={texts}/></p>)}
        </Block>}
        {!!word.patterns?.length && <Block title={t("ui.wordPatterns")}>
            {word.patterns.map(entry => <div className="pair" key={entry.usageId}>
                <PatternText pattern={entry.pattern} base={base}/>
                <p><Prose id={entry.usageId} catalog={texts}/></p>
            </div>)}
            <p className="hint">{t(patternLegend)}</p>
        </Block>}
        {!!word.contrasts?.length && <Block title={t("ui.wordContrasts")}>
            {word.contrasts.map(entry => <div className="pair" key={entry.differenceId}>
                <span className="contrast">
                    {entry.wordId
                        ? <a href={learnHref(lessonIdOfWord(entry.wordId) ?? lessonId, "words", undefined, {item: entry.wordId})}
                             data-word-ref={entry.wordId}><JapaneseText text={entry.word}/></a>
                        : <JapaneseText text={entry.word}/>}
                    <small><TranslatedText id={entry.glossId} catalog={texts}/></small>
                </span>
                <p><Prose id={entry.differenceId} catalog={texts}/></p>
            </div>)}
        </Block>}
        {word.analysisId && written(word.analysisId) && <Block title={t("ui.grammarBreakdown")}>
            <p><Prose id={word.analysisId} catalog={texts} lines/></p>
        </Block>}
    </>;
}
