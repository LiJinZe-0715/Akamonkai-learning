export type TimeOfDay = "dawn" | "day" | "dusk" | "night";

/** 首页风景跟着当地时间走：早上 5 点起是清晨，10 点起是白天，16 点起是傍晚，19 点起是夜里。 */
export function timeOfDay(hour: number): TimeOfDay {
    if (hour < 5 || hour >= 19) return "night";
    if (hour < 10) return "dawn";
    return hour < 16 ? "day" : "dusk";
}

export const greetings: Record<TimeOfDay, string> = {
    dawn: "おはよう。",
    day: "こんにちは。",
    dusk: "おかえり。",
    night: "こんばんは。",
};

/** 所有页面都在站点根目录、只有 query 不同，相对地址在网页和 App 里都成立。 */
export const townArt = (time: TimeOfDay, frame: "wide" | "tall") => `./art/town/${time}-${frame}.svg`;

/** 画好了明信片的教材。加新教材时在 scripts/build-art.mjs 里画一张，再把 id 加到这里；没画之前用通用的那张。 */
const illustrated: ReadonlySet<string> = new Set([
    "ichinichi-jugofun-no-kanji-renshu",
    "katakana-renshucho",
    "minna-no-nihongo-shokyu",
    "topic-1-6",
    "shin-kanzen-master-bunpo-n2",
    "kanji-no-kyokasho-chukyu-700",
    "chukyu-o-manabo-chukyu-zenki",
    "try-nihongo-noryoku-shiken-n2",
    "sogo-nihongo-n2-goi",
    "nihongo-noryoku-shiken-n2-bunpo",
    "jlpt-n5-doshi-no-katsuyo",
    "nihongo-namachukei",
    "nihongo-namachukei-2",
    "jlpt-n2-shiken",
]);

export const postcardArt = (bookId: string) => `./art/postcards/${illustrated.has(bookId) ? bookId : "default"}.svg`;
