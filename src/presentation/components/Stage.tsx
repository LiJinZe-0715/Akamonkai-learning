import {type CSSProperties, type PointerEvent, type ReactNode, useEffect, useRef} from "react";
import type {TranslationCatalog} from "../../shared/kernel/text-types";
import {useUi} from "../StudyContext";
import {useKeys} from "../use-keys";

/** 一课里每一步的页面都收这几样。 */
export interface StepProps {
    lessonId: string;
    texts: TranslationCatalog;
    /** 第几屏，从 0 数；越界由 clampPosition 收回来。 */
    position: number;
    /** 从检索或链接直接落到这一屏：该翻开的先翻开。 */
    landed?: boolean;
    onMove: (position: number) => void;
    /** 这一步走完了，去下一步。 */
    onFinish: () => void;
}

export const clampPosition = (position: number, total: number) => Math.min(Math.max(0, position), Math.max(0, total - 1));

/** 横向滑动才算翻页，竖向的拖动是滚动。鼠标拖动是在选字，不算。 */
function useSwipe(onSwipe?: (delta: 1 | -1) => void) {
    const origin = useRef<{ x: number; y: number; pointer: number } | null>(null);
    if (!onSwipe) return {};
    return {
        onPointerDown: (event: PointerEvent) => {
            // 表格、字表自己能横着滚，在上面滑动不翻页。
            if ((event.target as Element).closest?.("audio, input, select, .scrolls")) return;
            if (event.pointerType !== "mouse") origin.current = {x: event.clientX, y: event.clientY, pointer: event.pointerId};
        },
        onPointerCancel: () => {
            origin.current = null;
        },
        onPointerUp: (event: PointerEvent) => {
            const from = origin.current;
            origin.current = null;
            if (!from || from.pointer !== event.pointerId) return;
            const dx = event.clientX - from.x, dy = event.clientY - from.y;
            if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
            onSwipe(dx < 0 ? 1 : -1);
        },
    };
}

/**
 * 学习画面的骨架：左边深色面板是「它」，右边是讲解或作答，下面是下一步。
 * 手机上自上而下排，下一步固定在屏幕底部。
 */
export function Stage({screen, kind, tone, face, foot, onSwipe, children}: {
    /** 换了这个值就是换了一屏，要从头看起。 */
    screen: string | number;
    kind: string;
    tone?: string;
    face: ReactNode;
    foot?: ReactNode;
    onSwipe?: (delta: 1 | -1) => void;
    children: ReactNode;
}) {
    const box = useRef<HTMLDivElement>(null);
    const shown = useRef(screen);
    useEffect(() => {
        if (shown.current === screen) return;
        shown.current = screen;
        window.scrollTo({top: 0, behavior: "instant"});
        box.current?.querySelectorAll(".face, .side").forEach(part => {
            part.scrollTop = 0;
        });
    }, [screen]);
    return <div ref={box} className={"stage is-" + kind + (tone ? " tone-" + tone : "")} {...useSwipe(onSwipe)}>
        <section className="face">{face}</section>
        <section className="side"><div className="side-in">{children}</div></section>
        {foot && <footer className="foot">{foot}</footer>}
    </div>;
}

/** 第几屏，共几屏。 */
export function Meter({position, total}: { position: number; total: number }) {
    const t = useUi();
    return <div className="meter" role="img" aria-label={t("ui.position", {n: position + 1, total})}>
        <b>{position + 1}</b><span style={{"--p": (position + 1) / total} as CSSProperties}/><em>{total}</em>
    </div>;
}

/** 上一个 / 下一个。到了最后一个，「下一个」变成「学完了」。左右方向键同样能用。 */
export function StepFoot({position, total, onMove, onFinish}: Pick<StepProps, "position" | "onMove" | "onFinish"> & { total: number }) {
    const t = useUi();
    const last = position >= total - 1;
    const back = () => position > 0 && onMove(position - 1);
    const forward = () => last ? onFinish() : onMove(position + 1);
    useKeys({ArrowLeft: back, ArrowRight: forward, Enter: forward});
    return <>
        <button type="button" className="ghost" disabled={position === 0} onClick={back}>{t("ui.previousItem")}</button>
        <button type="button" className="main" onClick={forward}>{t(last ? "ui.stepDone" : "ui.nextItem")}</button>
    </>;
}

/** 面板里的「跳到」：一步里条目多时，不用一条条翻。 */
export function JumpTo({labels, position, onMove, label, japanese = true}: {
    labels: readonly string[];
    position: number;
    onMove: (position: number) => void;
    label: string;
    japanese?: boolean;
}) {
    if (labels.length < 2) return null;
    return <label className="jump"><span>{label}</span>
        <select value={position} onChange={event => onMove(Number(event.currentTarget.value))}
                {...(japanese ? {lang: "ja", translate: "no"} : {})}>
            {labels.map((text, index) => <option key={index} value={index}>{text}</option>)}
        </select>
    </label>;
}

/** 讲解里的一小节。 */
export function Block({title, children}: { title: string; children: ReactNode }) {
    return <section className="block"><h3>{title}</h3>{children}</section>;
}
