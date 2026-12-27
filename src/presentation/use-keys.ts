import {useEffect, useRef} from "react";

type KeyMap = Readonly<Record<string, (() => void) | undefined>>;

/**
 * 页面快捷键。
 *
 * 这几种时候不接管：带修饰键、正在打字、有弹窗开着、别处已经处理过；
 * 空格和回车落在按钮或链接上时，那一下是在按它，不是在按快捷键。
 */
export function useKeys(map: KeyMap): void {
    const latest = useRef(map);
    useEffect(() => {
        latest.current = map;
    });
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
            const target = event.target as HTMLElement | null;
            if (target?.closest?.("input, textarea, select, audio, video, [contenteditable='true']")) return;
            if (document.querySelector("dialog[open]")) return;
            if ((event.key === " " || event.key === "Enter") && target?.closest?.("button, a, summary, label")) return;
            const action = latest.current[event.key];
            if (!action) return;
            event.preventDefault();
            action();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, []);
}
