import type {Example} from "../../shared/kernel/sentence";
import type {TranslationCatalog} from "../../shared/kernel/text-types";
import {TranslatedText, useUi} from "../StudyContext";
import {JapaneseText} from "./JapaneseText";
import {ListenButton} from "./ListenButton";
import {Prose} from "./Prose";

/** 一行日语：说话的人、正文、朗读按钮；译文挂在下面。 */
function Line({text, role, lessonId, translationId, texts}: {
    text: string;
    role?: string;
    lessonId: string;
    translationId?: string;
    texts: TranslationCatalog;
}) {
    return <div className="example-line">
        <p>{role && <b className="role" lang="ja" translate="no">{role}</b>}<JapaneseText text={text}/></p>
        <ListenButton text={text} role={role} lessonId={lessonId}/>
        {translationId && <small><TranslatedText id={translationId} catalog={texts}/></small>}
    </div>;
}

/** 例句：单句或一小段对话，带译文、朗读和拆解。 */
export function ExampleList({examples, texts, lessonId}: {
    examples: readonly Example[];
    texts: TranslationCatalog;
    lessonId: string;
}) {
    const t = useUi();
    return <ul className="examples">
        {examples.map((example, index) => <li key={index}>
            {example.kind === "dialogue"
                ? example.lines.map((line, position) => <Line key={position} role={line.role} lessonId={lessonId}
                                                              text={line.sentences.map(sentence => sentence.text).join("")}
                                                              translationId={line.translationId} texts={texts}/>)
                : <Line text={example.text} lessonId={lessonId} translationId={example.translationId} texts={texts}/>}
            {example.analysisId && <details className="breakdown">
                <summary>{t("ui.grammarBreakdown")}</summary>
                <p><Prose id={example.analysisId} catalog={texts} lines/></p>
            </details>}
        </li>)}
    </ul>;
}
