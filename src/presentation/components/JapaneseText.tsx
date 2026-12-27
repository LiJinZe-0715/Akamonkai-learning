import {Fragment, type ReactNode} from "react";
import type {Segment, TranslationCatalog} from "../../shared/kernel/text-types";
import {TranslatedText} from "../StudyContext";

const rubyPattern = /(\[[^:\]]+:[^\]]+\])/g;

function withRuby(text: string): ReactNode[] {
    return text.split(rubyPattern).map((piece, index) => {
        const ruby = piece.match(/^\[([^:]+):([^\]]+)\]$/);
        return ruby ? <ruby key={index}>{ruby[1]}<rp>（</rp><rt>{ruby[2]}</rt><rp>）</rp></ruby>
            : <Fragment key={index}>{piece}</Fragment>;
    });
}

/**
 * 日语原文。[漢字:かな] 显示成振假名，真题里的 ＿語句＿ 显示成下划线。
 * 排序题的 ＿＿ ★ ＿＿ 是让人填的空格，原样留着——两种写法不会出现在同一句里。
 */
export function JapaneseText({text, className}: { text: string; className?: string }) {
    const underlined = text.includes("＿") && !/＿＿|★/.test(text);
    return <span lang="ja" translate="no" className={className}>
        {underlined ? text.split(/(＿[^＿]+＿)/).map((piece, index) => /^＿.+＿$/s.test(piece)
            ? <u key={index}>{withRuby(piece.slice(1, -1))}</u>
            : <Fragment key={index}>{withRuby(piece)}</Fragment>) : withRuby(text)}
    </span>;
}

/** 只要字面：下拉框、朗读标签里放不了振假名。 */
export const plainJapanese = (text: string) => text.replace(/\[([^:\]]+):[^\]]+\]/g, "$1").replaceAll("＿", "");

export function TextSegments({segments, catalog, imageAlt = ""}: {
    segments: readonly Segment[];
    catalog: TranslationCatalog;
    /** 配图没有文字说明时，至少说明它是哪一题的图。 */
    imageAlt?: string;
}) {
    return <>
        {segments.map((segment, index) => segment.image
            ? <img key={index} className="figure" src={segment.image} alt={imageAlt}/>
            : segment.textId ? <TranslatedText key={index} id={segment.textId} catalog={catalog}/>
                : <JapaneseText key={index} text={segment.japanese ?? ""}/>)}
    </>;
}
