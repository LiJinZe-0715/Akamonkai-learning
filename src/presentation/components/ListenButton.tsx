import type {SpeechLine} from "../../modules/speech/public";
import {useUi} from "../StudyContext";
import {Icon} from "./Icon";
import {plainJapanese} from "./JapaneseText";
import {useSpeaker} from "./use-speaker";

/** 朗读按钮：点一下读，再点一下停。不给 label 时只有一个图标。 */
export function ListenButton({text, lines, role, lessonId, label, join}: {
    text: string;
    lines?: SpeechLine[];
    role?: string;
    lessonId?: string;
    label?: string;
    /** 把 `lines` 当成一整段文本连读，而不是每行一句。 */
    join?: boolean;
}) {
    const t = useUi();
    const {playing, toggle} = useSpeaker();
    const on = playing !== null;
    return <button type="button" className={label ? "say is-wide" : "say"} aria-pressed={on}
                   aria-label={t(on ? "ui.stop" : "ui.speak") + " " + plainJapanese(text)}
                   onClick={() => toggle("this", lines ?? text, {role, lessonId, join})}>
        <Icon name={on ? "stop" : "sound"}/>{label && (on ? t("ui.stop") : label)}
    </button>;
}
