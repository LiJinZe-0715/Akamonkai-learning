import {EmptyState} from "../../../../presentation/components/EmptyState";
import {ExampleList} from "../../../../presentation/components/ExampleList";
import {JapaneseText, plainJapanese} from "../../../../presentation/components/JapaneseText";
import {Block, clampPosition, JumpTo, Meter, Stage, StepFoot, type StepProps} from "../../../../presentation/components/Stage";
import {VoiceMenu} from "../../../../presentation/components/VoiceMenu";
import {TranslatedText, useUi} from "../../../../presentation/StudyContext";
import type {SpokenPattern} from "../../public";

/** 说法这一步：同一个场面，对朋友和对客户各怎么说，左右对着看。 */
export function PatternStep({patterns, texts, lessonId, position, onMove, onFinish}: StepProps & { patterns: readonly SpokenPattern[] }) {
    const t = useUi();
    if (!patterns.length) return <EmptyState><p>{t("ui.empty")}</p></EmptyState>;
    const at = clampPosition(position, patterns.length);
    const pattern = patterns[at];
    const move = (delta: 1 | -1) => at + delta >= 0 && at + delta < patterns.length && onMove(at + delta);
    return <Stage kind="pattern" screen={pattern.id} onSwipe={move} face={<>
        <Meter position={at} total={patterns.length}/>
        <h2 className="point"><JapaneseText text={pattern.title}/></h2>
        <p className="gist"><TranslatedText id={pattern.sceneId} catalog={texts}/></p>
        <JumpTo label={t("ui.jumpTo")} position={at} onMove={onMove}
                labels={patterns.map((item, index) => `${index + 1}. ${plainJapanese(item.title)}`)}/>
        <div className="face-tools"><VoiceMenu lessonId={lessonId}/></div>
    </>} foot={<StepFoot position={at} total={patterns.length} onMove={onMove} onFinish={onFinish}/>}>
        {/* 教材里有少数小节（色や形状、自分の行動）两栏不是语体对比，商务栏为空，不渲染。 */}
        <div className="versus" id={pattern.id}>
            {pattern.casual.length > 0 && <Block title={t("ui.patternCasual")}>
                <ExampleList examples={pattern.casual} texts={texts} lessonId={lessonId}/>
            </Block>}
            {pattern.business.length > 0 && <Block title={t("ui.patternBusiness")}>
                <ExampleList examples={pattern.business} texts={texts} lessonId={lessonId}/>
            </Block>}
        </div>
    </Stage>;
}
