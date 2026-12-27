import type {ReactNode} from "react";
import type {TranslationCatalog} from "../../shared/kernel/text-types";
import {useLanguage, useServices} from "../StudyContext";

/** 句末换行，让拆解内容一条一行。 */
const sentenceEnd = /(?<=[。！？])|(?<=\.)\s+(?=[A-Z「（(])/u;

/**
 * 讲解正文里，「」中的日语要和周围的中文区分开。
 * 只有确实含假名的引号内容才按日语处理；同样的符号也用来括中文释义，
 * 中文套上日式括号会读着别扭，所以那些改用“…”呈现。
 */
function withQuotes(text: string): ReactNode[] {
    const parts = text.split(/(「[^」]+」)/g);
    return parts.flatMap((part, index): ReactNode[] => {
        if (!part.startsWith("「") || !part.endsWith("」")) return part ? [part] : [];
        const inner = part.slice(1, -1);
        const quote = /[\u3040-\u30ff]/.test(inner)
            ? <em className="quote" lang="ja" translate="no" key={index}>{inner}</em> : "“" + inner + "”";
        // 两个引号紧挨着时中间加一道斜线，不然连成一个词。
        const adjoining = index >= 2 && !parts[index - 1].trim() && parts[index - 2].startsWith("「");
        return adjoining ? [<span aria-hidden="true" key={"gap" + index}>／</span>, quote] : [quote];
    });
}

/** 一段讲解。lines 打开时每句单独占一行——拆解都是好几句连着写的，印成一整块会糊在一起。 */
export function Prose({id, catalog, lines = false}: { id: string; catalog: TranslationCatalog; lines?: boolean }) {
    const services = useServices();
    const {locale} = useLanguage();
    const text = services.localization.text(catalog, id, locale);
    const sentences = lines ? text.split(sentenceEnd).map(line => line.trim()).filter(Boolean) : [];
    return <span lang={locale === "zh" ? "zh-CN" : "en"} data-content-id={id}>
        {lines ? sentences.map((line, index) => <span className="prose-line" key={index}>{withQuotes(line)}</span>) : withQuotes(text)}
    </span>;
}
