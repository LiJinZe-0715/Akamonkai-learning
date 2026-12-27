import fs from "node:fs";
import path from "node:path";

/**
 * 站内插画：首页的日暮里风景和教材明信片，生成到 public/art/，生成结果随仓库提交。
 *
 *   node scripts/build-art.mjs
 *
 * 风景按「时间段 × 画幅」各出一张：宽幅给桌面和平板，竖幅给手机。
 * 随机数用固定种子，同一份脚本每次画出来都一样，diff 只反映真正的改动。
 */

const output = path.resolve(import.meta.dirname, "../public/art");

/* ── 风景 ─────────────────────────────────────────────────── */

/** sky 是自上而下四段天空，stops 是各段的位置；layers 由远到近五层房屋。 */
const palettes = {
    dawn: {
        sky: ["#8fc0d6", "#c2e0e3", "#fbe6d6", "#f7b8a6"], stops: [0, 0.34, 0.62, 0.84],
        sun: "#fff8ec", cloud: "#ffffff", fuji: "#8fa9c0", snow: "#ffffff",
        layers: ["#d9b3b0", "#a9a3b5", "#7590aa", "#4c7391", "#2d5270"],
        window: "#ffe7ae", lit: 0.25, gate: "#dc4a37", train: "#ffffff", trainWindow: "#3f6f8b", sunLift: 0.14,
    },
    day: {
        sky: ["#69b6de", "#93cde6", "#c9e8ee", "#f0f8f3"], stops: [0, 0.34, 0.62, 0.84],
        sun: "#ffffff", cloud: "#ffffff", fuji: "#5f94bd", snow: "#ffffff",
        layers: ["#a9cfdb", "#7fb0c4", "#5a8fa8", "#36708c", "#1d4e69"],
        window: "#dff3f6", lit: 0.9, gate: "#e0412f", train: "#ffffff", trainWindow: "#3f6f8b", sunLift: 0.34,
    },
    dusk: {
        sky: ["#1d4a73", "#3f7c92", "#f2cfa4", "#f08a57"], stops: [0, 0.46, 0.66, 0.84],
        sun: "#fff0cf", cloud: "#ffe9cf", fuji: "#8d7f8e", snow: "#f4d3bb",
        layers: ["#d08f78", "#94707c", "#4d5f7c", "#24435f", "#122a40"],
        window: "#ffd583", lit: 0.72, gate: "#d23b2b", train: "#e9e4dc", trainWindow: "#ffd583", sunLift: 0.2,
    },
    night: {
        sky: ["#071525", "#0e2944", "#1d4463", "#3c6478"], stops: [0, 0.34, 0.62, 0.84],
        sun: "#fbf3d4", cloud: "#5f8799", fuji: "#1f3f5a", snow: "#89a7b5",
        layers: ["#2c5068", "#20415a", "#17334b", "#0f263a", "#08182a"],
        window: "#ffc861", lit: 0.62, gate: "#a82f28", train: "#c9d3d6", trainWindow: "#ffc861", sunLift: 0.34,
    },
};

/** 画幅：size 是画布，scale 是景物大小，其余是各景物的横向位置（占宽度的比例）。 */
const frames = {
    wide: {
        width: 1440, height: 648, scale: 0.98, horizon: 0.655,
        sun: 0.66, sunRadius: 88, fuji: 0.5, tower: 0.93, pole: 0.81, gate: 0.63, train: 0.3, cars: 6, cat: 0.9,
        wire: [0.1, 0.12],
    },
    tall: {
        width: 390, height: 600, scale: 0.72, horizon: 0.69,
        sun: 0.86, sunRadius: 54, fuji: 0.42, tower: 0.9, pole: 0.87, gate: 0.52, train: 0.12, cars: 3, cat: 0,
        wire: [0.53, 0.64],
    },
};

/** mulberry32：固定种子的伪随机数。 */
function random(seed) {
    let state = seed;
    return () => {
        state = state + 0x6D2B79F5 | 0;
        let value = Math.imul(state ^ state >>> 15, 1 | state);
        value = value + Math.imul(value ^ value >>> 7, 61 | value) ^ value;
        return ((value ^ value >>> 14) >>> 0) / 4294967296;
    };
}

/** 坐标保留一位小数，文件能小一半。 */
const compact = svg => svg.replace(/-?\d+\.\d{2,}/g, number => String(Number(Number(number).toFixed(1)))).replace(/\n\s*/g, "");

function house(next, palette, {x, base, width, height, wall, roof, ribs}) {
    const rise = width * 0.27, eave = width * 0.11, top = base - height;
    let svg = `<rect x="${x}" y="${top}" width="${width}" height="${height}" fill="${wall}"/>
        <path d="M${x - eave} ${top + 4}Q${x + width * 0.16} ${top - rise * 0.35} ${x + width * 0.24} ${top - rise}H${x + width * 0.76}Q${x + width * 0.84} ${top - rise * 0.35} ${x + width + eave} ${top + 4}Z" fill="${roof}"/>
        <rect x="${x + width * 0.21}" y="${top - rise - width * 0.03}" width="${width * 0.58}" height="${width * 0.045}" rx="${width * 0.02}" fill="${roof}"/>`;
    if (ribs) for (let i = 1; i < 9; i++) {
        const ridge = x + width * 0.24 + width * 0.52 * i / 9, edge = x - eave + (width + 2 * eave) * i / 9;
        svg += `<path d="M${ridge} ${top - rise}Q${ridge * 0.6 + edge * 0.4} ${top - rise * 0.4} ${edge} ${top + 3}" stroke="${wall}" stroke-width="1.6" fill="none" opacity=".75"/>`;
    }
    const columns = Math.max(1, Math.round(width / 42)), pane = width / (columns * 1.75);
    for (let row = 0; row < Math.floor(height / (pane * 1.7)); row++) for (let column = 0; column < columns; column++) {
        if (next() >= palette.lit) continue;
        const left = x + width * (column + 0.5) / columns - pane / 2, y = top + pane * 0.55 + row * pane * 1.75;
        svg += `<rect x="${left}" y="${y}" width="${pane}" height="${pane}" fill="${palette.window}" opacity="${0.65 + next() * 0.35}"/>
            <path d="M${left + pane / 2} ${y}v${pane}M${left} ${y + pane / 2}h${pane}" stroke="${wall}" stroke-width="${ribs ? 2 : 1.2}"/>`;
    }
    return svg;
}

/** 赤门：两侧袖柱、中央双开门，黑瓦屋顶。 */
function gate(palette, x, base, scale) {
    const red = palette.gate, tile = palette.layers[4];
    const post = (left, width) => `<rect x="${left}" y="-92" width="${width}" height="92" fill="${red}"/>`;
    return `<g transform="translate(${x} ${base}) scale(${scale})">
        <rect x="-15" y="-66" width="30" height="66" fill="${palette.layers[3]}"/>
        ${post(-62, 14)}${post(48, 14)}${post(-24, 9)}${post(15, 9)}
        <path d="M-48-66h24V0h-24zM24-66h24V0H24z" fill="${red}" opacity=".78"/>
        <path d="M-72-78H72v10H-72zM-70-98H70v12H-70z" fill="${red}"/>
        <path d="M-104-92Q-74-104-62-134H62Q74-104 104-92l-6 4H-98ZM-70-141H70v9H-70zM-70-141l-6-8h10zM70-141l6-8H66z" fill="${tile}"/>
        ${[-44, -30, -16, -2, 12, 26, 40].map(i => `<path d="M${i}-132Q${i * 1.25}-108 ${i * 1.6}-92" stroke="${palette.layers[2]}" stroke-width="1.6" fill="none"/>`).join("")}
        <path d="M-15-90h30v18h-30z" fill="#f3e4c4"/><path d="M-11-86h22v10h-22z" fill="${tile}" opacity=".85"/></g>`;
}

function cat(palette, x, y, scale) {
    return `<g transform="translate(${x} ${y}) scale(${scale})" fill="${palette.layers[4]}">
        <path d="M-20 0C-26-22-16-40-4-46H18C26-30 28-12 26 0ZM-10-40C-16-58-12-66-12-76l9 7Q5-72 12-69l9-7C21-66 25-56 18-44ZM22-4C44 2 52-16 44-30 40-37 48-40 51-33 60-12 48 10 24 6Z"/>
        <circle cy="-58" r="2.2" fill="${palette.window}"/><circle cx="11" cy="-58" r="2.2" fill="${palette.window}"/></g>`;
}

function town(time, frame) {
    const palette = palettes[time], next = random(7);
    const {width: w, height: h, scale: k} = frame;
    const [far, distant, middle, near, front] = palette.layers;
    const horizon = h * frame.horizon, sunX = w * frame.sun, sunY = horizon - h * palette.sunLift, sunR = frame.sunRadius * k;
    let svg = `<defs><linearGradient id="s" x2="0" y2="1">${palette.sky.map((color, i) => `<stop offset="${palette.stops[i] * 100}%" stop-color="${color}"/>`).join("")}</linearGradient>
        <linearGradient id="f" x2="0" y2="1"><stop stop-color="${palette.fuji}"/><stop offset="1" stop-color="${palette.sky[3]}"/></linearGradient></defs>
        <style>.t{animation:t 9s cubic-bezier(.16,.7,.3,1) both}@keyframes t{from{transform:translateX(-${w}px)}}@media (prefers-reduced-motion:reduce){.t{animation:none}}</style>
        <rect width="${w}" height="${h}" fill="url(#s)"/>`;
    if (time === "night") for (let i = 0; i < 80; i++)
        svg += `<circle cx="${next() * w}" cy="${next() * h * 0.5}" r="${0.6 + next() * 1.1}" fill="#fff" opacity="${0.25 + next() * 0.6}"/>`;
    svg += `<circle cx="${sunX}" cy="${sunY}" r="${sunR * 1.5}" fill="${palette.sun}" opacity=".16"/><circle cx="${sunX}" cy="${sunY}" r="${sunR}" fill="${palette.sun}" opacity=".96"/>`;

    // 富士山
    const fx = w * frame.fuji, fw = 330 * k, fh = 175 * k;
    const at = (dx, up) => `${fx + fw * dx} ${horizon - fh * up}`;
    svg += `<path d="M${fx - fw} ${horizon + 10}Q${at(-0.36, 0.42)} ${at(-0.12, 1)}L${at(-0.04, 0.965)}L${at(0.04, 0.99)}L${at(0.12, 0.975)}Q${at(0.38, 0.4)} ${fx + fw} ${horizon + 10}Z" fill="url(#f)"/>
        <path d="M${[[-0.12, 1], [-0.04, 0.965], [0.04, 0.99], [0.12, 0.975], [0.24, 0.66], [0.17, 0.7], [0.12, 0.58], [0.05, 0.72], [-0.02, 0.55], [-0.08, 0.7], [-0.16, 0.6], [-0.24, 0.64]].map(point => at(...point)).join("L")}Z" fill="${palette.snow}"/>`;

    // 云：画成平行的长条（すやり霞）
    const cloud = (x, y, length, opacity) => {
        const r = 11 * k;
        svg += `<g fill="${palette.cloud}" opacity="${opacity}"><rect x="${x}" y="${y}" width="${length}" height="${r * 2}" rx="${r}"/><rect x="${x + length * 0.22}" y="${y - r * 1.7}" width="${length * 0.5}" height="${r * 2}" rx="${r}"/><rect x="${x + length * 0.35}" y="${y + r * 1.6}" width="${length * 0.52}" height="${r * 1.7}" rx="${r * 0.85}"/></g>`;
    };
    cloud(sunX - 250 * k, sunY + 34 * k, 300 * k, time === "night" ? 0.3 : 0.78);
    cloud(sunX + 30 * k, sunY - 52 * k, 240 * k, time === "night" ? 0.2 : 0.5);
    if (frame.width > 600) cloud(w * 0.84, h * 0.2, 250 * k, 0.34);

    // 晴空塔
    const tx = w * frame.tower, th = 330 * k;
    svg += `<g fill="${distant}"><path d="M${tx - 13 * k} ${horizon + 20}L${tx - 4 * k} ${horizon - th * 0.62}H${tx + 4 * k}L${tx + 13 * k} ${horizon + 20}Z"/>
        <rect x="${tx - 9 * k}" y="${horizon - th * 0.66}" width="${18 * k}" height="${13 * k}" rx="3"/><rect x="${tx - 7 * k}" y="${horizon - th * 0.77}" width="${14 * k}" height="${10 * k}" rx="3"/>
        <rect x="${tx - 2.4 * k}" y="${horizon - th * 0.8}" width="${4.8 * k}" height="${60 * k}"/><rect x="${tx - 1.2 * k}" y="${horizon - th}" width="${2.4 * k}" height="${80 * k}"/></g>`;

    // 远处两层楼群
    for (const [layer, color] of [far, distant].entries()) for (let x = -10; x < w;) {
        const width = (22 + next() * 46) * k, height = (layer ? 26 : 44) * k + next() * (layer ? 58 : 78) * k;
        const top = horizon + (layer ? 26 : 8) * k - height;
        svg += `<path d="M${x} ${top}h${width + 1}v${height + 90}h-${width + 1}z" fill="${color}"/>`;
        if (layer && time !== "day") for (let i = 0; i < 5; i++) if (next() < 0.6)
            svg += `<path d="M${x + 4 * k + next() * (width - 10 * k)} ${top + 8 * k + next() * height * 0.7}h${3 * k}v${4 * k}h-${3 * k}z" fill="${palette.window}" opacity=".8"/>`;
        x += width + (next() < 0.2 ? 12 * k : 0);
    }

    // 中景：一排民居，前面是高架线和进站的电车
    for (let x = -30 * k; x < w;) {
        const width = (74 + next() * 46) * k;
        svg += house(next, palette, {x, base: horizon + 88 * k, width, height: (34 + next() * 40) * k, wall: middle, roof: near});
        x += width * (1.06 + next() * 0.1);
    }
    const rail = horizon + 66 * k, car = 138 * k, carHeight = 33 * k;
    svg += `<rect y="${rail}" width="${w}" height="${h}" fill="${middle}"/><rect y="${rail}" width="${w}" height="${13 * k}" fill="${near}"/>`;
    for (let x = 20; x < w; x += 92 * k)
        svg += `<path d="M${x} ${rail + 12 * k}h${20 * k}l${-4 * k} ${70 * k}h${-12 * k}z" fill="${near}"/>`;
    svg += "<g class=\"t\">";
    for (let i = 0; i < frame.cars; i++) {
        const x = w * frame.train + i * (car + 4 * k), y = rail - carHeight - 3 * k;
        svg += `<rect x="${x}" y="${y}" width="${car}" height="${carHeight}" rx="${3 * k}" fill="${palette.train}"/><rect x="${x}" y="${y + carHeight * 0.68}" width="${car}" height="${4 * k}" fill="#74b63c"/>
            <path d="${Array.from({length: 6}, (_, pane) => `M${x + (9 + pane * 21.4) * k} ${y + 7 * k}h${15 * k}v${12 * k}h-${15 * k}z`).join("")}" fill="${palette.trainWindow}"/>`;
    }
    svg += "</g>";

    // 近景：瓦房、树和赤门。门的两侧留空，不让房子压住它
    const ground = horizon + 178 * k, gx = w * frame.gate, clear = 118 * k;
    for (let x = -60 * k; x < w;) {
        const width = (150 + next() * 70) * k, height = (76 + next() * 34) * k;
        if (x + width > gx - clear && x < gx + clear) {
            x = gx + 124 * k;
            continue;
        }
        svg += house(next, palette, {x, base: ground + 20 * k, width, height, wall: near, roof: front, ribs: true});
        x += width * 1.17;
    }
    for (const [x, r] of [[gx - 112 * k, 34 * k], [gx + 118 * k, 30 * k]]) for (let i = 0; i < 9; i++)
        svg += `<circle cx="${x + (next() - 0.5) * r * 2}" cy="${ground - 6 * k - next() * r * 1.1}" r="${r * (0.42 + next() * 0.3)}" fill="${near}"/>`;
    svg += gate(palette, gx, ground + 20 * k, 1.12 * k) + `<rect y="${ground + 16 * k}" width="${w}" height="${h}" fill="${front}"/>`;

    // 电线杆和电线
    const px = w * frame.pole, top = h * (frame.width > 600 ? 0.25 : 0.53), [end, sag] = frame.wire;
    svg += `<g stroke="${front}" fill="none"><path d="M${px} ${h}V${top - 32 * k}" stroke-width="${9 * k}"/><path d="M${px - 46 * k} ${top}h${92 * k}M${px - 36 * k} ${top + 32 * k}h${72 * k}" stroke-width="${5 * k}"/>
        <g stroke-width="${1.7 * k}"><path d="M${px - 42 * k} ${top}Q${px * 0.5} ${h * sag} -10 ${h * end}M${px - 30 * k} ${top + 32 * k}Q${px * 0.5} ${h * (sag + 0.05)} -10 ${h * (end + 0.05)}"/>
        <path d="M${px + 42 * k} ${top}Q${(px + w) / 2} ${top + 32 * k} ${w + 10} ${top - 32 * k}M${px + 32 * k} ${top + 32 * k}Q${(px + w) / 2} ${top + 70 * k} ${w + 10} ${top + 12 * k}"/></g></g>
        <rect x="${px + 6 * k}" y="${top + 64 * k}" width="${22 * k}" height="${38 * k}" rx="${4 * k}" fill="${front}"/>`;
    if (frame.cat) {
        const x = w * frame.cat, y = h - 56 * k;
        svg += `<path d="M${x - 210 * k} ${h}l${90 * k} ${-58 * k}h${270 * k}l${90 * k} ${58 * k}Z" fill="${front}"/>` + cat(palette, x, y, 1.05 * k);
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${svg}</svg>`;
}

/* ── 明信片：220 × 150，一本教材一张 ──────────────────────── */

const sky = (top, middle, bottom) => `<defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="${top}"/><stop offset=".6" stop-color="${middle}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs><rect width="220" height="150" fill="url(#s)"/>`;
const pine = (x, y, scale, color) => `<path transform="translate(${x} ${y}) scale(${scale})" d="M0-60 14-34H8L20-14H12L25 6H-25L-12-14H-20L-8-34H-14ZM-3 6h6v12h-6z" fill="${color}"/>`;
const repeat = (count, draw) => Array.from({length: count}, (_, i) => draw(i)).join("");
const disc = (x, y, r, color, extra = "") => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" ${extra}/>`;
const shape = (d, color, extra = "") => `<path d="${d}" fill="${color}" ${extra}/>`;
const line = (d, color, width, extra = "") => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" ${extra}/>`;
const skyline = (color, window) => repeat(12, i => {
    const height = 26 + i * 53 % 37;
    return `<rect x="${i * 19 - 4}" y="${150 - height}" width="20" height="${height}" fill="${color}"/>`
        + repeat(3, j => (i + j) % 2 ? "" : `<rect x="${i * 19 + 2 + j * 4}" y="${158 - height + j * 7}" width="3" height="4" fill="${window}"/>`);
});
const umbrella = (x, y, scale, color, rib) => `<g transform="translate(${x} ${y}) scale(${scale})">${shape("M-44 0Q-36-36 0-40 36-36 44 0 33-8 22 0 11-8 0 0-11-8-22 0-33-8-44 0Z", color)}${line("M0-40Q-20-24-22 0M0-40Q20-24 22 0M0-47V5", rib, 1.8)}</g>`;
const firework = (x, y, r, color) => repeat(16, i => {
    const angle = i * Math.PI / 8, dx = Math.cos(angle), dy = Math.sin(angle);
    return line(`M${x + dx * r * 0.3} ${y + dy * r * 0.3}L${x + dx * r * 0.82} ${y + dy * r * 0.82}`, color, 2.2, "stroke-linecap=\"round\"") + disc(x + dx * r, y + dy * r, 1.8, color);
});
const lantern = (x, y) => disc(x, y, 21, "#ffd583", "opacity=\".22\"") + shape(`M${x - 6} ${y - 17}h12v4h-12zM${x - 6} ${y + 13}h12v4h-12z`, "#0b1c2c")
    + `<ellipse cx="${x}" cy="${y}" rx="14" ry="15" fill="#d23b2b"/>` + line(`M${x - 13} ${y - 5}h26M${x - 13} ${y + 5}h26`, "#ffb18f", 1.2);
const carp = (y, scale, color) => `<g transform="translate(58 ${y}) scale(${scale})">${shape("M0 0C60-14 120 6 150 12L196-8Q184 22 198 58L150 40C120 50 60 64 0 50Z", color)}${shape("M0 0C16-4 34-6 48-5Q62 24 48 55 34 56 0 50Z", "#fffdf8")}${disc(24, 21, 11, "#122a40")}${disc(27, 18, 4, "#fffdf8")}${line("M72 6q16 19 0 38M98 7q16 19 0 36M124 10q14 16 0 30", "#fffdf8", 6, "stroke-linecap=\"round\"")}</g>`;

const postcards = {
    // 每天十五分钟：早晨窗边的一杯茶
    "ichinichi-jugofun-no-kanji-renshu": sky("#f3a586", "#fbd3b0", "#fff1d8") + disc(74, 74, 27, "#fff9ea")
        + shape("M0 92Q56 70 110 88T220 80V150H0Z", "#7fae84") + shape("M0 108Q70 92 130 106T220 100V150H0Z", "#4f8a6d")
        + shape("M0 126H220V150H0ZM107 0h7v126h-7zM0 44h220v5H0z", "#7d3b33")
        + shape("M146 96h34l-3 28q-1 6-7 6h-14q-6 0-7-6z", "#1c5b82") + shape("M147 104h32l-1 6h-30z", "#fffdf8")
        + line("M156 88q-6-8 0-15t0-15M170 88q-6-8 0-15t0-15", "#fffdf8", 3, "stroke-linecap=\"round\" opacity=\".9\""),
    // 帆船过青海波
    "katakana-renshucho": sky("#f08a57", "#f7bd84", "#fde4b8") + disc(62, 76, 26, "#fff3d6")
        + repeat(5, row => repeat(10, column => {
            const x = (column - 1) * 30 + row % 2 * 15, y = 112 + row * 11;
            return disc(x, y, 16, "#1c5b82") + disc(x, y, 12.5, "#cfe6ea") + disc(x, y, 9, "#1c5b82") + disc(x, y, 5, "#cfe6ea");
        })) + `<g transform="translate(140 98)">${shape("M-44 0H46L34 18H-32Z", "#7d3b33")}${line("M0-62V0", "#4a2226", 3)}${shape("M4-60Q40-40 36-6H4Z", "#fff")}${shape("M-4-52Q-30-30-28-6H-4Z", "#d23b2b")}</g>`,
    // 新干线和富士山
    "minna-no-nihongo-shokyu": sky("#2f7fae", "#a9d5da", "#f6e2c2") + disc(160, 46, 20, "#fff6df")
        + shape("M-10 116Q40 74 68 48l8 4 8-5 8 5Q124 84 180 116Z", "#5f8fae") + shape("M68 48l8 4 8-5 8 5 12 14-9-2-7 10-8-11-8 10-8-11-10 2Z", "#fff")
        + shape("M0 104h220v46H0z", "#2d6a63") + shape("M0 112Q60 98 120 110T220 106V150H0Z", "#3f8a6a") + shape("M0 122h220v5H0z", "#173f49")
        + shape("M34 98q0-5 5-5H182q5 0 5 5V122H28z", "#fff") + shape("M29 113h158v4H29z", "#d23b2b")
        + repeat(7, i => `<rect x="${42 + i * 20}" y="98" width="14" height="10" rx="1.5" fill="#24435f"/>`),
    // 各种话题：商店街的灯笼
    "topic-1-6": sky("#102a44", "#1d4463", "#3f6c80") + skyline("#0b1c2c", "#ffd583") + line("M-6 34Q110 74 226 30", "#0b1c2c", 2.5)
        + [[22, 62], [66, 72], [112, 75], [158, 69], [200, 58]].map(point => lantern(...point)).join(""),
    // 枫山鸟居
    "shin-kanzen-master-bunpo-n2": sky("#e9a24a", "#f5d08c", "#fdf0cf") + disc(110, 58, 30, "#d23b2b")
        + shape("M0 104 40 70 74 96 112 58 156 98 190 74 220 98V150H0Z", "#b5653b") + shape("M0 124 30 98 70 126 104 96 150 128 186 102 220 124V150H0Z", "#7d3b33")
        + [[18, 146, 0.7], [46, 150, 0.9], [150, 150, 0.85], [178, 146, 0.7], [204, 152, 1]].map(tree => pine(...tree, "#3f2230")).join("")
        + shape("M80 104h6v46h-6zM118 104h6v46h-6zM66 94Q102 104 138 94l-2 9Q102 110 68 103ZM76 114h52v5H76z", "#d23b2b"),
    // 雪中松林
    "kanji-no-kyokasho-chukyu-700": sky("#c5dde6", "#e6f0f2", "#ffffff") + shape("M0 100 50 56 96 96 150 46 220 104V150H0Z", "#9fc0cf") + shape("M0 122Q60 100 120 118T220 114V150H0Z", "#fff")
        + [[30, 130, 0.8], [58, 138, 1.05], [92, 128, 0.7], [150, 132, 0.85], [182, 142, 1.2], [208, 130, 0.7]].map(tree => pine(...tree, "#2d5270")).join("")
        + shape("M0 142Q70 130 140 142T220 138V150H0Z", "#fff") + repeat(50, i => disc(i * 71 % 220, i * 43 % 150, 1 + i % 3 * 0.7, "#fff", "opacity=\".9\"")),
    // 走过红桥
    "chukyu-o-manabo-chukyu-zenki": sky("#8cc3d6", "#cfe6e2", "#f6efd6") + shape("M0 84Q50 44 104 78T220 62V150H0Z", "#7fae84") + shape("M0 100Q70 74 130 96T220 86V150H0Z", "#4f8a6d")
        + shape("M0 116h220v34H0z", "#2f7fae") + line("M14 128h34M70 138h46M150 130h40M176 142h30", "#a9d5da", 2.4, "stroke-linecap=\"round\"")
        + line("M22 124Q110 66 198 124", "#d23b2b", 9) + line("M22 104Q110 46 198 104", "#d23b2b", 4)
        + line("M30 99v20M54 86v20M82 77v20M110 74v20M138 77v20M166 86v20M190 99v20", "#d23b2b", 4),
    // 隅田川花火
    "try-nihongo-noryoku-shiken-n2": sky("#0b1f38", "#14395a", "#2b5f7c") + firework(70, 52, 38, "#ffd583") + firework(152, 40, 29, "#ff8d78") + firework(184, 84, 18, "#cfe6ea")
        + shape("M0 116h220v34H0z", "#0b1c2c") + shape("M0 116Q30 100 62 112T130 106 220 112V122H0Z", "#071525")
        + line("M50 130h42M60 138h24", "#ffd583", 2.4, "stroke-linecap=\"round\" opacity=\".8\"") + line("M138 128h30M144 137h18", "#ff8d78", 2.4, "stroke-linecap=\"round\" opacity=\".8\""),
    // 海边灯塔
    "sogo-nihongo-n2-goi": sky("#4fa3cc", "#b0dbe4", "#f8ecd0") + shape("M0 100h220v50H0z", "#1c5b82") + line("M10 114h30M60 126h40M24 138h26M96 112h22", "#a9d5da", 2.4, "stroke-linecap=\"round\"")
        + shape("M112 150Q122 112 150 108T220 100V150Z", "#4f8a6d") + shape("M154 46h24l6 64h-36z", "#fffdf8") + shape("M152.500 62h27l1.500 15h-30zM150 92h32l1.500 15h-35z", "#d23b2b")
        + shape("M156 30h20v16h-20z", "#ffd583") + shape("M150 46h32v5h-32zM154 30l12-12 12 12z", "#122a40") + shape("M156 34 60 14v34z", "#fff6df", "opacity=\".55\"")
        + line("M36 40q8-8 14 0 6-8 14 0M74 62q6-6 11 0 5-6 11 0", "#122a40", 2.4, "stroke-linecap=\"round\""),
    // 相似表达：山、月与水中倒影
    "nihongo-noryoku-shiken-n2-bunpo": sky("#10304a", "#2f6277", "#8fb9b8") + disc(136, 38, 21, "#fff0cf") + shape("M0 84 46 46 84 78 128 52 176 82 220 58V88H0Z", "#1d4463")
        + shape("M0 86h220v64H0z", "#17394f") + shape("M0 88 46 122 84 94 128 116 176 90 220 110V88Z", "#122a40")
        + repeat(6, i => `<rect x="${136 - 21 + Math.abs(i - 2.5) * 3}" y="${116 + i * 5.500}" width="${42 - Math.abs(i - 2.5) * 6}" height="3" rx="1.5" fill="#fff0cf" opacity="${0.9 - i * 0.08}"/>`),
    // 动词要动起来：鲤鱼旗
    "jlpt-n5-doshi-no-katsuyo": sky("#5fb0d6", "#b9dfe6", "#f1f7ee") + shape("M0 124Q60 104 120 120T220 112V150H0Z", "#4f8a6d") + shape("M50 10h6v140h-6z", "#122a40") + disc(53, 10, 7, "#ffcf7a")
        + carp(20, 0.72, "#d23b2b") + carp(64, 0.6, "#1c5b82") + carp(101, 0.48, "#e9a24a"),
    // 雨伞下的对话
    "nihongo-namachukei": sky("#214b5c", "#3c7583", "#7fb0ac") + line(repeat(46, i => `M${i * 53 % 230} ${i * 37 % 140}l-5 22`), "#dfeef0", 1.2, "opacity=\".6\"")
        + umbrella(78, 96, 1.05, "#d23b2b", "#6e1a14") + umbrella(146, 104, 0.92, "#f3c04b", "#8a5a12") + shape("M66 98q12-8 24 0l6 52H60zM136 105q11-8 21 0l6 45h-32zM0 146h220v8H0z", "#122a40"),
    // 发出信号的东京塔
    "nihongo-namachukei-2": sky("#24506f", "#c98d7c", "#f7c795") + shape("M110 14h4v26h-4z", "#d23b2b")
        + shape("M107 38h10q3 62 34 112h-15Q116 118 112 92 108 118 88 150H73Q104 100 107 38Z", "#d23b2b") + shape("M100 72h24v6h-24zM92 104h40v8H92z", "#fffdf8")
        + line("M94 26q-9-9 0-18M84 32q-15-15 0-30M130 26q9-9 0-18M140 32q15-15 0-30", "#fff0cf", 3, "stroke-linecap=\"round\"") + skyline("#122a40", "#ffd583"),
    // 放榜的季节：校园樱花
    "jlpt-n2-shiken": sky("#8cc3de", "#d3e9ee", "#fdf1ee") + shape("M112 66h108v84H112z", "#fffdf8") + shape("M106 60h114v8H106z", "#24435f") + disc(168, 84, 10, "#cfe0e6") + line("M168 78v6h5", "#122a40", 2)
        + repeat(8, i => `<rect x="${124 + i % 4 * 23}" y="${102 + Math.floor(i / 4) * 20}" width="14" height="12" fill="#5f8fae"/>`)
        + line("M58 150Q62 116 54 92M58 118Q74 104 82 88M57 108Q42 100 34 84", "#6b4038", 8, "stroke-linecap=\"round\"")
        + [[34, 66, 25], [62, 48, 29], [92, 64, 24], [20, 84, 16], [78, 82, 19], [50, 78, 20]].map(([x, y, r], i) => disc(x, y, r, i % 2 ? "#f9c3c7" : "#f4a9b3")).join("")
        + repeat(14, i => `<ellipse cx="${i * 47 % 212 + 4}" cy="${i * 29 % 70 + 74}" rx="3.200" ry="2" fill="#f4a9b3" transform="rotate(${i * 40} ${i * 47 % 212 + 4} ${i * 29 % 70 + 74})"/>`),
    // 新教材还没有画时用这张
    default: sky("#8fc0d6", "#c9e8ee", "#fbe6d6") + disc(156, 48, 20, "#fff8ec") + shape("M0 98Q50 60 104 88T220 74V150H0Z", "#7fb0c4") + shape("M0 118Q70 90 130 112T220 104V150H0Z", "#36708c")
        + shape("M0 136Q60 122 120 134T220 128V150H0Z", "#1d4e69") + line("M46 44q8-8 14 0 6-8 14 0M84 62q6-6 11 0 5-6 11 0", "#122a40", 2.4, "stroke-linecap=\"round\""),
};

/* ── 写文件 ───────────────────────────────────────────────── */

const write = (name, svg) => {
    const file = path.join(output, name);
    fs.mkdirSync(path.dirname(file), {recursive: true});
    fs.writeFileSync(file, compact(svg) + "\n");
};
for (const time of Object.keys(palettes))
    for (const [shapeName, frame] of Object.entries(frames)) write(`town/${time}-${shapeName}.svg`, town(time, frame));
for (const [id, art] of Object.entries(postcards))
    write(`postcards/${id}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="150" viewBox="0 0 220 150">${art}</svg>`);
console.log(`风景 ${Object.keys(palettes).length * Object.keys(frames).length} 张，明信片 ${Object.keys(postcards).length} 张`);
