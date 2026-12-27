import fs from "node:fs";
import {createRequire} from "node:module";
import path from "node:path";

/**
 * 从完整的 Kaisei Tokumin ExtraBold 里裁出站内要用的字，写到 src/presentation/fonts/。
 *
 *   node scripts/build-title-font.mjs <KaiseiTokumin-ExtraBold.ttf>
 *
 * 裁成两份，靠 unicode-range 按需下载：title 是假名、数字和各级标题里的字，每页都可能用到；
 * word 是只在单词里出现的汉字，打开单词页才下载。
 * 加了新教材不重跑也不会坏：缺的字由系统明朝体顶上，只是笔画风格略有不同。
 *
 * 字体源文件在 https://github.com/google/fonts/tree/main/ofl/kaiseitokumin （OFL 许可）。
 * 裁剪工具 subset-font 只有重新生成时才需要，没有写进依赖：装在别处后用 NODE_PATH 指过去即可。
 */

const source = process.argv[2];
if (!source) throw new Error("用法：node scripts/build-title-font.mjs <KaiseiTokumin-ExtraBold.ttf>");
const subsetFont = createRequire(import.meta.url)("subset-font");

const root = path.resolve(import.meta.dirname, "..");
const readJson = file => JSON.parse(fs.readFileSync(file, "utf8"));
const jsonIn = folder => fs.readdirSync(path.join(root, folder), {recursive: true})
    .filter(name => name.endsWith(".json")).map(name => readJson(path.join(root, folder, name)));

const title = new Set("赤門会日本語おかえりはようこんにちばわ合格この調子練習結果。、！？・〜～ー（）「」［］");
const add = (set, text) => {
    for (const char of text ?? "") if (char.codePointAt(0) > 0x20) set.add(char);
};
for (let code = 0x21; code < 0x7f; code++) title.add(String.fromCodePoint(code));
for (let code = 0x3041; code <= 0x30fe; code++) title.add(String.fromCodePoint(code));
for (const book of readJson(path.join(root, "data/content/catalog.json")).books) add(title, book.title);
const word = new Set();
for (const unit of jsonIn("data/content/units")) {
    add(title, unit.title);
    add(title, unit.group);
    for (const item of unit.modules?.words?.items ?? []) add(word, item.word);
}
for (const exam of jsonIn("data/exams")) add(title, exam.title);

const font = fs.readFileSync(source);
const covered = readCharacterMap(font);
const pick = set => [...set].filter(char => covered.has(char.codePointAt(0))).sort();
const parts = {title: pick(title), word: pick([...word].filter(char => !title.has(char)))};

/** 只认 cmap format 4 和 12：原字体里没有的字不能写进 unicode-range，否则会白下载一次。 */
function readCharacterMap(buffer) {
    const tables = buffer.readUInt16BE(4);
    let cmap = 0;
    for (let i = 0; i < tables; i++)
        if (buffer.toString("latin1", 12 + i * 16, 16 + i * 16) === "cmap") cmap = buffer.readUInt32BE(20 + i * 16);
    const codes = new Set();
    for (let i = 0; i < buffer.readUInt16BE(cmap + 2); i++) {
        const table = cmap + buffer.readUInt32BE(cmap + 8 + i * 8), format = buffer.readUInt16BE(table);
        if (format === 12) for (let group = 0; group < buffer.readUInt32BE(table + 12); group++) {
            const at = table + 16 + group * 12;
            for (let code = buffer.readUInt32BE(at); code <= buffer.readUInt32BE(at + 4); code++) codes.add(code);
        }
        if (format === 4) {
            const size = buffer.readUInt16BE(table + 6);
            for (let at = 0; at < size; at += 2)
                for (let code = buffer.readUInt16BE(table + 16 + size + at); code <= buffer.readUInt16BE(table + 14 + at) && code < 0xffff; code++) codes.add(code);
        }
    }
    return codes;
}

function unicodeRange(chars) {
    const ranges = [];
    for (const code of chars.map(char => char.codePointAt(0)).sort((a, b) => a - b)) {
        const last = ranges.at(-1);
        if (last && last[1] === code - 1) last[1] = code;
        else ranges.push([code, code]);
    }
    const hex = code => code.toString(16).toUpperCase();
    return ranges.map(([from, to]) => "U+" + hex(from) + (from === to ? "" : "-" + hex(to)));
}

const folder = path.join(root, "src/presentation/fonts");
fs.mkdirSync(folder, {recursive: true});
let css = "/* 由 scripts/build-title-font.mjs 生成，不要手改。 */\n";
for (const [name, chars] of Object.entries(parts)) {
    const file = `kaisei-tokumin-${name}.woff2`;
    const data = await subsetFont(font, chars.join(""), {targetFormat: "woff2"});
    fs.writeFileSync(path.join(folder, file), data);
    const lines = unicodeRange(chars).reduce((rows, range) => {
        if (rows.at(-1).length + range.length > 100) rows.push("");
        rows[rows.length - 1] += (rows.at(-1) ? ", " : "") + range;
        return rows;
    }, [""]);
    css += `
@font-face {
    font-family: "Kaisei Tokumin";
    font-weight: 700 900;
    font-display: swap;
    src: url("../fonts/${file}") format("woff2");
    unicode-range: ${lines.join(",\n        ")};
}
`;
    console.log(`${file}：${chars.length} 字，${(data.length / 1024).toFixed(0)} KB`);
}
fs.writeFileSync(path.join(root, "src/presentation/styles/fonts.css"), css);
const missing = [...title, ...word].filter(char => !covered.has(char.codePointAt(0)));
if (missing.length) console.log(`原字体没有的字（由系统字体显示）：${[...new Set(missing)].join("")}`);
