import {EmptyState} from "../../../../presentation/components/EmptyState";
import {homeHref} from "../../../../presentation/router";
import {useUi} from "../../../../presentation/StudyContext";

/** 地址指向的课或教材不存在。 */
export function Missing() {
    const t = useUi();
    return <EmptyState>
        <h2 role="alert">{t("ui.lessonNotFound")}</h2>
        <a className="main" href={homeHref}>{t("ui.backToLine")}</a>
    </EmptyState>;
}
