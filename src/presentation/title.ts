/**
 * 把「第1課 ○○」「第1週 2日目 ○○」拆成课号和课名。
 * 站牌和站名上课号要小、课名要大；拆不开的整个当课名。
 */
export function splitTitle(raw: string): { number: string; name: string } {
    const title = raw.replaceAll("~", "～");
    const match = /^(第\S+?課|LESSON \d+|第\S+?週 \S+?日目|Topic \d+)\s*(.*)$/.exec(title);
    return match?.[2] ? {number: match[1], name: match[2]} : {number: "", name: title};
}
