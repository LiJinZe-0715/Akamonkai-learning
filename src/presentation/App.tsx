import {Component, Fragment, type ReactNode, useCallback, useEffect, useState} from "react";
import {LearnScreen, LineScreen, Missing, NotebookScreen, useCatalog} from "../modules/curriculum/presentation/index";
import type {Catalog} from "../modules/curriculum/public";
import {ExamScreen} from "../modules/exam/presentation/index";
import {FindDialog} from "../modules/search/presentation/index";
import {WordGameScreen} from "../modules/word-game/presentation/index";
import {LoadState} from "./components/LoadState";
import {SettingsScreen} from "./pages/SettingsScreen";
import {SpeechGuideScreen} from "./pages/SpeechGuideScreen";
import {homeHref, lineHref, navigate, type Route, useRoute} from "./router";
import {type Section, Shell} from "./shell/Shell";
import {useSingleAudio} from "./single-audio";

class ErrorBoundary extends Component<
    { children: ReactNode },
    { failed: boolean; attempt: number }
> {
    state = {failed: false, attempt: 0};

    static getDerivedStateFromError() {
        return {failed: true};
    }

    render() {
        // 重试不只是把 failed 翻回 false：换 key 重新挂载子树，清掉引发错误的那份页面状态；
        // 否则同一个渲染错误会立刻再次抛出，看起来像按钮没反应。
        return this.state.failed ? (
            <LoadState failed onRetry={() => this.setState(state => ({failed: false, attempt: state.attempt + 1}))}/>
        ) : (
            <Fragment key={this.state.attempt}>{this.props.children}</Fragment>
        );
    }
}

const sections: Record<Route["page"], Section> = {
    line: "line", books: "line", find: "line", notebook: "notebook", settings: "settings", speech: "settings",
    learn: "none", exam: "none", game: "none", missing: "none",
};

/** 需要目录才能画的页面。 */
function CatalogPage({route, catalog, line}: { route: Route; catalog: Catalog; line: { bookId?: string; stopId?: string } }) {
    switch (route.page) {
        case "learn":
            return <LearnScreen catalog={catalog} lessonId={route.lessonId} view={route.view} position={route.position} target={route.target}/>;
        case "exam":
            return <ExamScreen examId={route.examId} position={route.position} target={route.target}/>;
        case "game":
            return <WordGameScreen catalog={catalog} lessonId={route.lessonId} stage={route.stage}/>;
        case "notebook":
            return <NotebookScreen catalog={catalog} review={route.review} position={route.position}/>;
        case "missing":
            return <Missing/>;
        case "line":
            return <LineScreen catalog={catalog} bookId={route.bookId} stopId={route.stopId}/>;
        default:
            // 换教材、查找都是浮在线路图上的，底下还是刚才那一站。
            return <LineScreen catalog={catalog} {...line} picking={route.page === "books"}/>;
    }
}

export function App() {
    // 教材录音、真题听力和朗读共用一个扬声器：谁最后起播谁独占，其余暂停。
    useSingleAudio();
    const route = useRoute();
    const {catalog, error, retry} = useCatalog();
    // 刚才在线路图上看的是哪一站。只记在这次打开期间；下次来时回到真正学过的地方。
    const [line, setLine] = useState<{ bookId?: string; stopId?: string }>({});
    useEffect(() => {
        if (route.page === "line" && route.bookId) setLine({bookId: route.bookId, stopId: route.stopId});
    }, [route]);
    const [finding, setFinding] = useState(false);
    const find = useCallback(() => setFinding(true), []);
    const routed = route.page === "find" ? route.query : undefined;
    const closeFind = () => {
        setFinding(false);
        if (routed !== undefined) navigate(homeHref, {replace: true});
    };
    // 换了页面要从头看起；同一页里翻到下一个，由那一页自己决定滚不滚。
    const place = route.page + ("lessonId" in route ? route.lessonId : "examId" in route ? route.examId : "")
        + ("view" in route ? route.view : "") + ("review" in route ? route.review : "");
    useEffect(() => {
        window.scrollTo({top: 0, behavior: "instant"});
    }, [place]);

    const focused = route.page === "learn" || route.page === "exam" || route.page === "game" || route.page === "notebook" && route.review;
    // 设置和语音指南不依赖目录：教材加载失败时仍然能调外观、导出记录。
    const content = route.page === "settings" ? <SettingsScreen/>
        : route.page === "speech" ? <SpeechGuideScreen/>
            : catalog ? <CatalogPage route={route} catalog={catalog} line={line}/>
                : <LoadState failed={error} onRetry={retry}/>;
    return <Shell section={sections[route.page]} focused={focused} onFind={find}
                  lineHref={line.bookId ? lineHref(line.bookId, line.stopId) : homeHref}>
        {/* 换了页面就换一个边界：上一页的错误不能把下一页也挡住。 */}
        <ErrorBoundary key={place}>{content}</ErrorBoundary>
        {(finding || routed !== undefined) && <FindDialog key={routed} initialQuery={routed} onClose={closeFind}/>}
    </Shell>;
}

