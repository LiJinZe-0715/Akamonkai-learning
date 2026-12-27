import type {ReactNode} from "react";
import {splitTitle} from "../title";
import {Icon} from "./Icon";

/** 学习、考试、游戏时的顶栏：只留「离开」和眼下这一课，别的导航都收起来。 */
export function FocusHeader({href, leave, title, eyebrow, japanese = true, children}: {
    href: string;
    /** 离开按钮的说明：离开之后会到哪儿。 */
    leave: string;
    title: string;
    eyebrow?: string;
    japanese?: boolean;
    children?: ReactNode;
}) {
    const {number, name} = eyebrow === undefined ? splitTitle(title) : {number: eyebrow, name: title};
    return <header className="focus-head">
        <a className="round" href={href} aria-label={leave} title={leave}><Icon name="close"/></a>
        <h1 {...(japanese ? {lang: "ja", translate: "no"} : {})}>{number && <small>{number}</small>}{name}</h1>
        {children}
    </header>;
}
