/** 每本教材一条线路、一个颜色。加新教材时在这里挑一个；没挑之前用墨蓝。 */
const colors: Readonly<Record<string, string>> = {
    "ichinichi-jugofun-no-kanji-renshu": "#e07a1f",
    "katakana-renshucho": "#1f8fc4",
    "minna-no-nihongo-shokyu": "#5f9e2f",
    "topic-1-6": "#d9a400",
    "shin-kanzen-master-bunpo-n2": "#b5307a",
    "kanji-no-kyokasho-chukyu-700": "#8a5a2b",
    "chukyu-o-manabo-chukyu-zenki": "#00857c",
    "try-nihongo-noryoku-shiken-n2": "#6a4fb3",
    "sogo-nihongo-n2-goi": "#2f5fc0",
    "nihongo-noryoku-shiken-n2-bunpo": "#c2452d",
    "jlpt-n5-doshi-no-katsuyo": "#4b7f52",
    "nihongo-namachukei": "#d1527c",
    "nihongo-namachukei-2": "#7b6f9c",
    "jlpt-n2-shiken": "#3d6f96",
};

export const lineColor = (bookId: string): string => colors[bookId] ?? "#45617a";
