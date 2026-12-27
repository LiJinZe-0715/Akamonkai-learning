import {siteMediaUrl} from "../../../../presentation/site-media";
import {useUi} from "../../../../presentation/StudyContext";

/** 教材自带的录音。换了一篇就换一个播放器，不会接着放上一篇。 */
export function Recording({src}: { src?: string }) {
    const t = useUi();
    if (!src) return null;
    return <div className="recording"><span>{t("ui.passageAudio")}</span>
        <audio key={src} controls preload="metadata" src={siteMediaUrl(src)} aria-label={t("ui.passageAudio")}/>
    </div>;
}
