import {Component, type ReactNode, StrictMode, useEffect, useState} from "react";
import {createRoot} from "react-dom/client";
import {initializeStudyServices} from "./bootstrap/initialize-study-services";
import type {StudyServices} from "./application/study-services";
import {StudyProvider} from "./presentation/StudyContext";
import {App} from "./presentation/App";
import {legacyHash} from "./presentation/router";
import "./presentation/styles/index.css";

class StartupBoundary extends Component<{ children: ReactNode; retry: () => void }, { failed: boolean }> {
    state = {failed: false};

    static getDerivedStateFromError() {
        return {failed: true};
    }

    render() {
        return this.state.failed ?
            <main className="blank" lang="ja"><h1>赤門会日本語</h1><p role="alert">ページを表示できません。 /
                页面加载失败。 / Unable to display this page.</p>
                <button className="main" onClick={this.props.retry}>再読み込み / 重试 / Retry</button>
            </main> : this.props.children;
    }
}

function Startup() {
    const [services, setServices] = useState<StudyServices | null>(null);
    const [failed, setFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        let active = true;
        initializeStudyServices().then(s => {
            if (active) setServices(s);
        }).catch(() => {
            if (active) setFailed(true);
        });
        return () => {
            active = false;
        };
    }, [attempt]);
    const retry = () => {
        setServices(null);
        setFailed(false);
        setAttempt(n => n + 1);
    };
    if (services) return <StartupBoundary key={attempt} retry={retry}><StudyProvider
        services={services}><App/></StudyProvider></StartupBoundary>;
    return <main className="blank" lang="ja">
        <h1>赤門会日本語</h1>
        <p role={failed ? "alert" : "status"}>{failed ? "教材を読み込めませんでした。" : "読み込み中…"}</p>
        {failed && <button className="main" onClick={retry}>再読み込み / 重试 / Retry</button>}
    </main>;
}

// 改版前的地址（?unit=…、?page=…）换成对应的新地址；收藏过的和发给别人的链接都还能用。
const moved = legacyHash(window.location.search, window.location.hash);
if (moved) window.history.replaceState(null, "", window.location.pathname + moved);

createRoot(document.getElementById("root")!).render(<StrictMode><Startup/></StrictMode>);
