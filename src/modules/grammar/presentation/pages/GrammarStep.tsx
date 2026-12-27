import {useMemo, useState} from "react";
import {AnswerPanel} from "../../../assessment/presentation/index";
import {EmptyState} from "../../../../presentation/components/EmptyState";
import {ExampleList} from "../../../../presentation/components/ExampleList";
import {JapaneseText, plainJapanese, TextSegments} from "../../../../presentation/components/JapaneseText";
import {Prose} from "../../../../presentation/components/Prose";
import {Block, clampPosition, JumpTo, Meter, Stage, StepFoot, type StepProps} from "../../../../presentation/components/Stage";
import {VoiceMenu} from "../../../../presentation/components/VoiceMenu";
import {useUi} from "../../../../presentation/StudyContext";
import {type Grammar, grammarPoints} from "../../public";

/** 例句里的 A/B 对话有自己的角色名，直接从例句收集，交给声音菜单按角色配。 */
function rolesIn(grammar: Grammar): string[] {
    return [...new Set(grammar.examples.flatMap(example =>
        example.kind === "dialogue" ? example.lines.map(line => line.role).filter(Boolean) : []))];
}

/** 学完这一条当场试一题；有好几题时可以换着做。和测验里是同一批题，这里不记成绩。 */
function TryOne({grammar, texts}: { grammar: Grammar; texts: StepProps["texts"] }) {
    const t = useUi();
    const [index, setIndex] = useState(0);
    const question = grammar.questions[index];
    if (!question) return null;
    return <section className="try">
        <h3>{t("ui.tryOne")}</h3>
        <p className="try-question"><TextSegments segments={question.prompt} catalog={texts}/></p>
        <AnswerPanel key={question.id} question={question} texts={texts}/>
        {grammar.questions.length > 1 && <button type="button" className="link"
                                                onClick={() => setIndex((index + 1) % grammar.questions.length)}>
            {t("ui.tryAnother", {n: index + 1, total: grammar.questions.length})}
        </button>}
    </section>;
}

/** 文法这一步：一屏讲一条，下级条目各自成屏。 */
export function GrammarStep({grammars, texts, lessonId, position, onMove, onFinish}: StepProps & { grammars: readonly Grammar[] }) {
    const t = useUi();
    const points = useMemo(() => grammarPoints(grammars), [grammars]);
    if (!points.length) return <EmptyState><p>{t("ui.empty")}</p></EmptyState>;
    const at = clampPosition(position, points.length);
    const {grammar, parent} = points[at];
    const move = (delta: 1 | -1) => at + delta >= 0 && at + delta < points.length && onMove(at + delta);
    return <Stage kind="grammar" screen={grammar.id} onSwipe={move} face={<>
        <Meter position={at} total={points.length}/>
        <div>
            {parent && <p className="face-label" lang="ja" translate="no">{plainJapanese(parent.title)}</p>}
            <h2 className="point"><JapaneseText text={grammar.title}/></h2>
        </div>
        {grammar.meaningId && <p className="gist"><Prose id={grammar.meaningId} catalog={texts}/></p>}
        <JumpTo label={t("ui.jumpTo")} position={at} onMove={onMove}
                labels={points.map((point, index) => `${index + 1}. ${plainJapanese(point.grammar.title)}`)}/>
        <div className="face-tools"><VoiceMenu roles={rolesIn(grammar)} lessonId={lessonId}/></div>
    </>} foot={<StepFoot position={at} total={points.length} onMove={onMove} onFinish={onFinish}/>}>
        <article className="explain" id={grammar.id}>
            {grammar.formationId && <div className="formation">
                <span>{t("ui.grammarFormation")}</span><b><Prose id={grammar.formationId} catalog={texts}/></b>
            </div>}
            {grammar.examples.length > 0 && <ExampleList examples={grammar.examples} texts={texts} lessonId={lessonId}/>}
            {grammar.usageId && <Block title={t("ui.grammarUsage")}><p><Prose id={grammar.usageId} catalog={texts}/></p></Block>}
            {grammar.pitfallId && <Block title={t("ui.grammarPitfall")}><p><Prose id={grammar.pitfallId} catalog={texts}/></p></Block>}
            {grammar.noteIds.length > 0 && <Block title={t("ui.grammarNote")}>
                {grammar.noteIds.map(id => <p key={id}><Prose id={id} catalog={texts}/></p>)}
            </Block>}
            <TryOne key={grammar.id} grammar={grammar} texts={texts}/>
        </article>
    </Stage>;
}
