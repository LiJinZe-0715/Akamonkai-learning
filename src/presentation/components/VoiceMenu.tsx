import {useState} from "react";
import {useUi} from "../StudyContext";
import {settingsHref} from "../router";
import {Icon} from "./Icon";
import {Modal, ModalHead} from "./Modal";
import {RateControl} from "./RateControl";
import {VoiceSelect} from "./VoiceSelect";

/**
 * 声音和语速。凡是有朗读按钮的画面都放一个，不用跑去设置页。
 *
 * roles 有值就按角色各配一个声音（会话、带 A/B 对话例句的文法），
 * 同时留着默认声音，给没有角色的单句用。
 */
export function VoiceMenu({roles = [], lessonId}: { roles?: readonly string[]; lessonId?: string }) {
    const t = useUi();
    const [open, setOpen] = useState(false);
    return <>
        <button type="button" className="say is-wide" onClick={() => setOpen(true)}><Icon name="voice"/>{t("ui.voice")}</button>
        <Modal open={open} label={t("ui.speechSettings")} className="voice-menu" onClose={() => setOpen(false)}>
            <ModalHead title={t("ui.speechSettings")} onClose={() => setOpen(false)}/>
            <div className="voice-fields">
                <VoiceSelect/>
                {roles.map(role => <VoiceSelect key={role} role={role} lessonId={lessonId}/>)}
                <RateControl/>
            </div>
            {roles.length > 0 && <p className="hint">{t("ui.speechRoleHint")}</p>}
            <a className="link" href={settingsHref}>{t("ui.moreVoiceSettings")}</a>
        </Modal>
    </>;
}
