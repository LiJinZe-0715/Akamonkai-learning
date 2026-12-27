import {useUi} from "../StudyContext";
import {homeHref} from "../router";

/** 还没读到内容，或者读失败了。 */
export function LoadState({failed, onRetry}: { failed: boolean; onRetry: () => void }) {
    const t = useUi();
    if (!failed) return <p className="wait" role="status">{t("ui.loading")}</p>;
    return <section className="blank">
        <p role="alert">{t("ui.error")}</p>
        <div className="row">
            <a className="ghost" href={homeHref}>{t("ui.backToLine")}</a>
            <button type="button" className="main" onClick={onRetry}>{t("ui.reload")}</button>
        </div>
    </section>;
}
