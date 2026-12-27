import {type CSSProperties, Fragment, useLayoutEffect, useRef} from "react";
import {ReplaceLink} from "../../../../presentation/components/ReplaceLink";
import {lineHref} from "../../../../presentation/router";
import {splitTitle} from "../../../../presentation/title";
import type {Stop} from "../data/line-stops";

/** 竖排的站名里，一两位数字横着放在一格里。 */
const upright = (text: string) => text.split(/(\d{1,2}(?!\d))/).map((piece, index) =>
    /^\d{1,2}$/.test(piece) ? <span key={index} className="tcy">{piece}</span> : <Fragment key={index}>{piece}</Fragment>);

/** 站名差不多都短的线路（第1課、第2課……）不用留那么高；偶尔一个长的截断，全名在站牌上。 */
export const shortNames = (stops: readonly Stop[]) => stops.filter(stop => stop.title.length >= 9).length * 10 < stops.length;

/** 整条线路：每课一站，小电车停在当前这一站。 */
export function LineRail({bookId, stops, at, finished, label}: {
    bookId: string;
    stops: readonly Stop[];
    at: number;
    finished: (stop: Stop) => boolean;
    label: string;
}) {
    const rail = useRef<HTMLElement>(null);
    const shownBook = useRef<string | null>(null);
    useLayoutEffect(() => {
        const box = rail.current, current = box?.querySelector<HTMLElement>("[aria-current]");
        if (!box || !current) return;
        // 刚换到这条线时直接停好，同一条线上挪动才滑过去。
        const behavior = shownBook.current === bookId ? "smooth" : "instant";
        shownBook.current = bookId;
        box.scrollTo({left: current.offsetLeft - box.clientWidth / 2 + current.clientWidth / 2, behavior});
    }, [at, bookId]);
    return <nav ref={rail} className={"rail scrolls" + (shortNames(stops) ? " is-short" : "")} aria-label={label}>
        <ol style={{"--at": at} as CSSProperties}>
            {stops.map((stop, index) => {
                // 真题的站名是「2025年12月」：年份横着写在上面，竖排只留月份。
                const exam = /^(\d{4})年(.+)$/.exec(stop.title);
                const {number, name} = exam ? {number: exam[1], name: exam[2]} : splitTitle(stop.title);
                return <li key={stop.id}><ReplaceLink href={lineHref(bookId, stop.id)} id={"stop-" + stop.id} title={stop.title}
                                                      aria-label={stop.title} aria-current={index === at ? "location" : undefined}
                                                      className={finished(stop) ? "is-done" : undefined} lang="ja" translate="no">
                    <i/>{number && <em>{number.match(/\d+/g)?.join("-") ?? number}</em>}<span>{upright(name)}</span>
                </ReplaceLink></li>;
            })}
            <li className="train" aria-hidden="true"><svg viewBox="0 0 54 26">
                <rect x="1" y="1" width="52" height="20" rx="5"/><path d="M1 14h52"/>
                <path className="window" d="M7 5h8v6H7zM19 5h8v6h-8zM31 5h8v6h-8zM43 5h6v6h-6z"/>
                <circle cx="13" cy="22" r="3"/><circle cx="41" cy="22" r="3"/>
            </svg></li>
        </ol>
    </nav>;
}
