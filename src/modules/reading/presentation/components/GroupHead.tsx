/**
 * 教材一条录音轨里用 ■ 小标题和 ①②③④ 分组。两个字段都是「从这里开始」的标记，
 * 只在组的第一条台词或段落上有值；■ 是排版符号，不写进数据。
 */
export function GroupHead({section, group}: { section?: string; group?: string }) {
    if (section === undefined && group === undefined) return null;
    return <h3 className="group-head" lang="ja" translate="no">
        {section !== undefined && <span>■ {section}</span>}{group !== undefined && <b>{group}</b>}
    </h3>;
}
