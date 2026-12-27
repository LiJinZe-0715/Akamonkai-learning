import {type ReactNode, useEffect, useRef} from "react";
import {Icon} from "../components/Icon";
import {homeHref, notebookHref, settingsHref} from "../router";
import {useFeedback, useLanguage, useUi} from "../StudyContext";

/** 顶栏上亮着的是哪一项。 */
export type Section = "line" | "notebook" | "settings" | "none";

/** 中 / EN 切换。 */
function LanguageSwitch() {
    const t = useUi();
    const {locale, setLocale} = useLanguage();
    return <div className="language-switch" role="group" aria-label={t("ui.language")}>
        <button type="button" lang="zh-CN" aria-pressed={locale === "zh"} onClick={() => setLocale("zh")}>中文</button>
        <button type="button" lang="en" aria-pressed={locale === "en"} onClick={() => setLocale("en")}>EN</button>
    </div>;
}

/**
 * 外壳：顶栏（手机上导航在屏幕底部）、提示条、正文。
 * 学习、考试、游戏时整条顶栏收起来，那几个画面自己带「离开」。
 */
export function Shell({section, focused, lineHref = homeHref, onFind, children}: {
    section: Section;
    focused: boolean;
    /** 「线路图」回到刚才看的那一站，而不是每次都从头。 */
    lineHref?: string;
    onFind: () => void;
    children: ReactNode;
}) {
    const t = useUi();
    const {notice, setNotice} = useFeedback();
    const main = useRef<HTMLElement>(null);
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.isComposing) return;
            const typing = (event.target as HTMLElement | null)?.closest?.("input, textarea, select");
            const wanted = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k" || event.key === "/" && !typing;
            if (!wanted || document.querySelector("dialog[open]")) return;
            event.preventDefault();
            onFind();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onFind]);
    const current = (item: Section) => section === item ? "page" : undefined;
    return <>
        {/* 地址全写在 # 后面，页内锚点会被当成换页，所以自己移焦点。 */}
        <a className="skip-link" href="#main" onClick={event => {
            event.preventDefault();
            main.current?.focus();
        }}>{t("ui.skipContent")}</a>
        {!focused && <header className={"top" + (section === "line" ? " on-town" : "")}>
            <a className="brand" href={homeHref} lang="ja" translate="no">赤門会日本語</a>
            <nav aria-label={t("ui.mainNavigation")}>
                <a href={lineHref} aria-current={current("line")}><Icon name="home"/>{t("ui.lineMap")}</a>
                <a href={notebookHref} aria-current={current("notebook")}><Icon name="star"/>{t("ui.notebook")}</a>
                <button type="button" onClick={onFind}><Icon name="search"/>{t("ui.searchNav")}<kbd>Ctrl K</kbd></button>
                <a href={settingsHref} aria-current={current("settings")}><Icon name="settings"/>{t("ui.settings")}</a>
            </nav>
            <LanguageSwitch/>
        </header>}
        {notice && <div role="status" className="notice">
            <p>{t(notice)}</p>
            <button type="button" className="round" aria-label={t("ui.close")} onClick={() => setNotice("")}><Icon name="close"/></button>
        </div>}
        <main id="main" ref={main} tabIndex={-1}>{children}</main>
    </>;
}
