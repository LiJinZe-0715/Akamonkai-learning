import {useEffect, useMemo, useState} from "react";
import type {Dialogue, DialogueLine} from "../../../../shared/kernel/sentence";
import {dialogueLines} from "../../../speech/public";
import {EmptyState} from "../../../../presentation/components/EmptyState";
import {Icon} from "../../../../presentation/components/Icon";
import {JapaneseText, plainJapanese} from "../../../../presentation/components/JapaneseText";
import {Prose} from "../../../../presentation/components/Prose";
import {Block, clampPosition, JumpTo, Meter, Stage, StepFoot, type StepProps} from "../../../../presentation/components/Stage";
import {useSpeaker} from "../../../../presentation/components/use-speaker";
import {VoiceMenu} from "../../../../presentation/components/VoiceMenu";
import {TranslatedText, useUi} from "../../../../presentation/StudyContext";
import type {Article} from "../../public";
import {GroupHead} from "../components/GroupHead";
import {Recording} from "../components/Recording";

const lineText = (line: DialogueLine) => line.sentences.map(sentence => sentence.text).join("");

/** 会话这一步：对着气泡听和读，也可以挑一个角色自己演。 */
export function DialogueStep({dialogues, articles = [], texts, lessonId, position, onMove, onFinish}: StepProps & {
    dialogues: readonly Dialogue[];
    /** 同一课的本文就是这些会话的跟读稿，逐篇对应，录音记在本文上。 */
    articles?: readonly Article[];
}) {
    const t = useUi();
    const at = clampPosition(position, dialogues.length);
    const dialogue = dialogues[at] as Dialogue | undefined;
    const {playing, toggle, stop} = useSpeaker();
    const [mine, setMine] = useState("");
    const [spoken, setSpoken] = useState<ReadonlySet<number>>(new Set());
    const [translated, setTranslated] = useState(true);
    const roles = useMemo(() => [...new Set((dialogue?.lines ?? []).map(line => line.role).filter(Boolean))], [dialogue]);
    // 换一段会话，角色名也换了一批。
    useEffect(() => {
        setMine("");
        setSpoken(new Set());
    }, [dialogue]);
    if (!dialogue) return <EmptyState><p>{t("ui.empty")}</p></EmptyState>;
    const act = (role: string) => {
        stop();
        setMine(role);
        setSpoken(new Set());
    };
    const move = (delta: 1 | -1) => at + delta >= 0 && at + delta < dialogues.length && onMove(at + delta);
    const titleOf = (item: Dialogue) => item.title ? plainJapanese(item.title) : t("ui.viewDialogues");
    // 自己演的那个角色不替他读。
    const others = dialogueLines(dialogue, lessonId).filter(line => !mine || line.role !== mine);
    return <Stage kind="dialogue" screen={dialogue.id} onSwipe={move} face={<>
        <Meter position={at} total={dialogues.length}/>
        <h2 className="point" lang="ja" translate="no">{titleOf(dialogue)}</h2>
        {dialogue.introductionId && <p className="gist"><Prose id={dialogue.introductionId} catalog={texts}/></p>}
        <Recording src={articles[at]?.audio}/>
        {roles.length > 1 && <div className="cast" role="group" aria-label={t("ui.castTitle")}>
            <p>{t("ui.castHint")}</p>
            <div>
                <button type="button" aria-pressed={mine === ""} onClick={() => act("")}>{t("ui.castNone")}</button>
                {roles.map(role => <button key={role} type="button" lang="ja" translate="no" aria-pressed={mine === role}
                                           onClick={() => act(role)}>{role}</button>)}
            </div>
        </div>}
        <JumpTo label={t("ui.jumpTo")} position={at} onMove={onMove}
                labels={dialogues.map((item, index) => `${index + 1}. ${titleOf(item)}`)}/>
        <div className="face-tools">
            <button type="button" className="say is-wide" aria-pressed={playing === "all"} disabled={!others.length}
                    onClick={() => toggle("all", others)}>
                <Icon name={playing === "all" ? "stop" : "sound"}/>{t(playing === "all" ? "ui.stop" : "ui.readWhole")}
            </button>
            <button type="button" className="say is-wide" aria-pressed={translated}
                    onClick={() => setTranslated(!translated)}>{t("ui.translation")}</button>
            <VoiceMenu roles={roles} lessonId={lessonId}/>
        </div>
    </>} foot={<StepFoot position={at} total={dialogues.length} onMove={onMove} onFinish={onFinish}/>}>
        <ol className="talk" id={dialogue.id}>
            {dialogue.lines.map((line, index) => {
                const text = lineText(line), key = "line-" + index;
                const covered = !!mine && line.role === mine && !spoken.has(index);
                const translation = line.translationId ?? line.sentences[0]?.translationId;
                return <li key={key} className={roles.indexOf(line.role) % 2 === 1 ? "is-right" : undefined}>
                    <GroupHead section={line.section} group={line.group}/>
                    {line.role && <b className="talk-role" lang="ja" translate="no">{line.role}</b>}
                    <button type="button" className="bubble" aria-pressed={covered ? undefined : playing === key}
                            onClick={() => covered ? setSpoken(new Set([...spoken, index]))
                                : toggle(key, text, {role: line.role, lessonId})}>
                        {covered ? <em>{t("ui.castTurn")}</em> : <JapaneseText text={text}/>}
                        {translated && translation && <small><TranslatedText id={translation} catalog={texts}/></small>}
                    </button>
                </li>;
            })}
        </ol>
        {dialogue.analysisId && <Block title={t("ui.grammarBreakdown")}>
            <p><Prose id={dialogue.analysisId} catalog={texts} lines/></p>
        </Block>}
    </Stage>;
}
