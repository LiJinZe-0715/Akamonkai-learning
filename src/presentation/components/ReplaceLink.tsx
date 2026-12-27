import type {AnchorHTMLAttributes, MouseEvent} from "react";
import {navigate} from "../router";

/** 在同一页里挪动的链接（下一站、换一条线）：不留历史，按返回键直接离开这一页。 */
export function ReplaceLink({href, onClick, ...rest}: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
    return <a href={href} {...rest} onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(event);
        // 想在新标签页打开时，交给浏览器。
        if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return;
        event.preventDefault();
        navigate(href, {replace: true});
    }}/>;
}
