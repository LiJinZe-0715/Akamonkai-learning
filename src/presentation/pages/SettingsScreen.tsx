import {type ReactNode, useEffect} from "react";
import {ProgressTools} from "../components/ProgressTools";
import {SpeechControls} from "../components/SpeechControls";
import {TextScaleControl} from "../shell/TextScaleControl";
import {useTheme} from "../shell/use-theme";
import {useUi} from "../StudyContext";

type AndroidShell = { checkUpdates?: () => void };

/** App 壳里才有原生的更新检查；网页版改为给出 APK 下载。 */
function androidShell(): AndroidShell | undefined {
    if (typeof window === "undefined") return undefined;
    return (window as { akamonkaiAndroid?: AndroidShell }).akamonkaiAndroid;
}

function Group({id, title, children, ...rest}: { id: string; title: string; children: ReactNode; "data-android-download"?: boolean }) {
    return <section className="setting-group" aria-labelledby={id} {...rest}>
        <h2 id={id}>{title}</h2>
        <div>{children}</div>
    </section>;
}

/** 一行设置：左边说明，右边控件。 */
function Row({label, labelId, children}: { label: ReactNode; labelId?: string; children: ReactNode }) {
    return <div className="setting-row"><div id={labelId}>{label}</div><div>{children}</div></div>;
}

/** 设置：显示、朗读、学习记录、App。语言在顶栏右上角。 */
export function SettingsScreen() {
    const t = useUi();
    const {theme, selectTheme} = useTheme();
    const shell = androidShell();
    useEffect(() => {
        document.title = t("ui.settings") + "｜赤門会日本語";
    });
    return <div className="settings">
        <h1>{t("ui.settings")}</h1>
        <Group id="display-title" title={t("ui.displaySettings")}>
            <Row label={t("ui.appearance")} labelId="appearance-label">
                <div className="switch" role="group" aria-labelledby="appearance-label">
                    <button type="button" aria-pressed={theme === "light"} onClick={() => selectTheme("light")}>{t("ui.dayMode")}</button>
                    <button type="button" aria-pressed={theme === "dark"} onClick={() => selectTheme("dark")}>{t("ui.nightMode")}</button>
                </div>
            </Row>
            <Row label={t("ui.textScale")} labelId="text-scale-label"><TextScaleControl/></Row>
        </Group>
        <Group id="speech-settings-title" title={t("ui.speechSettings")}><SpeechControls/></Group>
        <Group id="data-tools-title" title={t("ui.dataTools")}><ProgressTools/></Group>
        {shell?.checkUpdates ? <Group id="app-settings-title" title={t("ui.androidApp")}>
            <Row label={<p>{t("ui.checkUpdatesHint")}</p>}>
                <button type="button" className="ghost" onClick={() => shell.checkUpdates?.()}>{t("ui.checkUpdates")}</button>
            </Row>
        </Group> : <Group id="app-settings-title" title={t("ui.androidApp")} data-android-download>
            <Row label={<p>{t("ui.androidAppHint")}</p>}>
                <a className="ghost" href="./downloads/Akamonkai-learning.apk" download="Akamonkai-learning.apk">{t("ui.downloadAndroid")}</a>
            </Row>
        </Group>}
    </div>;
}
