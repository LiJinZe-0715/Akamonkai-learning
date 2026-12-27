import {type MouseEvent, type ReactNode, useEffect, useRef} from "react";
import {useUi} from "../StudyContext";
import {Icon} from "./Icon";

/**
 * 弹窗。用原生 dialog：焦点关在里面、Esc 能关、关掉后焦点回到原处，都由浏览器负责。
 * 内容一直在文档里，open 决定显不显示。
 */
export function Modal({open = true, label, className, onClose, children}: {
    open?: boolean;
    label: string;
    className: string;
    onClose: () => void;
    children: ReactNode;
}) {
    const dialog = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        const element = dialog.current;
        if (!element) return;
        if (open && !element.open) element.showModal();
        if (!open && element.open) element.close();
    }, [open]);
    // 直接卸载时浏览器不会把焦点还回去，先关再走。
    useEffect(() => {
        const element = dialog.current;
        return () => element?.close();
    }, []);
    return <dialog ref={dialog} className={"modal " + className} aria-label={label}
                   onCancel={event => {
                       event.preventDefault();
                       onClose();
                   }}
                   // 点在弹窗外面：落点是 dialog 自己而不是里面的内容。
                   onClick={(event: MouseEvent) => {
                       if (event.target === dialog.current) onClose();
                   }}>
        <div className="modal-body">{children}</div>
    </dialog>;
}

/** 弹窗的标题行，右边是关闭。 */
export function ModalHead({title, onClose}: { title: string; onClose: () => void }) {
    const t = useUi();
    return <header className="modal-head">
        <h2>{title}</h2>
        <button type="button" className="round" aria-label={t("ui.close")} onClick={onClose}><Icon name="close"/></button>
    </header>;
}
