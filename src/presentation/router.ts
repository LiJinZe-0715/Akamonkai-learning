import {useMemo, useSyncExternalStore} from "react";

/**
 * 站内地址。
 *
 * 全部写在 # 后面：GitHub Pages 和 App 壳都只认得一个 index.html，# 后面的部分不发给
 * 服务器，换页也不用整页重载。以前的 ?unit= 等地址由 legacyHash 转过来。
 */
export type Route =
    /** 线路图。不带教材时停在上次学到的那一站。 */
    | { page: "line"; bookId?: string; stopId?: string }
    /** 线路图上打开「换教材」。 */
    | { page: "books" }
    | { page: "learn"; lessonId: string; view?: string; position?: number; target: Target }
    | { page: "game"; lessonId: string; stage?: number }
    | { page: "exam"; examId: string; position?: number; target: Target }
    | { page: "notebook"; review: boolean; position?: number }
    | { page: "find"; query: string }
    | { page: "settings" }
    | { page: "speech" }
    | { page: "missing" };

/** 直接落到某一条：item 是条目 id，find 是条目里的一段原文（检索结果只有原文）。 */
export interface Target {
    readonly item?: string;
    readonly find?: string;
}

const encode = encodeURIComponent;
const path = (...parts: (string | number | undefined)[]) =>
    "#/" + parts.filter(part => part !== undefined).map(part => encode(String(part))).join("/");
const withTarget = (href: string, target?: Target) =>
    href + (target?.item ? "?item=" + encode(target.item) : target?.find ? "?find=" + encode(target.find) : "");

export const homeHref = "#/";
export const booksHref = "#/books";
export const settingsHref = "#/settings";
export const speechGuideHref = "#/speech";
export const lineHref = (bookId: string, stopId?: string) => path("line", bookId, stopId);
/** position 从 0 数，地址里从 1 数。 */
export const learnHref = (lessonId: string, view?: string, position?: number, target?: Target) =>
    withTarget(path("learn", lessonId, view, view === undefined || position === undefined ? undefined : position + 1), target);
export const gameHref = (lessonId: string, stage?: number) => path("game", lessonId, stage);
export const examHref = (examId: string, position?: number, target?: Target) =>
    withTarget(path("exam", examId, position === undefined ? undefined : position + 1), target);
export const notebookHref = "#/notebook";
export const reviewHref = (position?: number) => path("notebook", "review", position === undefined ? undefined : position + 1);
export const findHref = (query: string) => "#/find" + (query ? "?q=" + encode(query) : "");

/** 坏掉的 % 编码会让 decodeURIComponent 抛错；那种地址按原样留着，查不到就是「找不到」。 */
function decode(part: string): string {
    try {
        return decodeURIComponent(part);
    } catch {
        return part;
    }
}

/** 地址里的第几个，从 1 数；不是正整数就当没写。 */
function counted(value: string | undefined): number | undefined {
    const number = Number(value);
    return value !== undefined && Number.isSafeInteger(number) && number >= 1 ? number : undefined;
}

const positionOf = (value: string | undefined) => {
    const number = counted(value);
    return number === undefined ? undefined : number - 1;
};

export function parseRoute(hash: string): Route {
    const [pathname, query = ""] = hash.replace(/^#\/?/, "").split("?");
    // 页内锚点（#main 之类）不是地址，停在线路图。
    if (hash && !hash.startsWith("#/")) return {page: "line"};
    const [page, first, second, third] = pathname.split("/").filter(Boolean).map(decode);
    const params = new URLSearchParams(query);
    const target: Target = {
        ...(params.get("item") ? {item: params.get("item")!} : {}),
        ...(params.get("find") ? {find: params.get("find")!} : {}),
    };
    if (!page) return {page: "line"};
    if (page === "line" && first) return {page, bookId: first, ...(second ? {stopId: second} : {})};
    if (page === "learn" && first) return {page, lessonId: first, view: second, position: positionOf(third), target};
    if (page === "game" && first) return {page, lessonId: first, stage: counted(second)};
    if (page === "exam" && first) return {page, examId: first, position: positionOf(second), target};
    if (page === "notebook") return {page, review: first === "review", position: positionOf(second)};
    if (page === "find") return {page, query: params.get("q") ?? ""};
    if (page === "books" || page === "settings" || page === "speech") return {page};
    return {page: "missing"};
}

/** 课 id 是「教材 id.课号」，教材 id 里没有点。 */
const bookOf = (lessonId: string) => lessonId.split(".")[0];

/**
 * 改版前的地址（?unit= / ?book= / ?exam= / ?game= / ?page=，以及更早的 #catalog）对应的新地址。
 * 已经是新地址时返回 null。同学收藏过的链接、发在群里的链接都靠它继续能用。
 */
export function legacyHash(search: string, hash: string): string | null {
    const params = new URLSearchParams(search);
    const anchor = hash.startsWith("#") && !hash.startsWith("#/") ? decode(hash.slice(1)) : "";
    const unit = params.get("unit");
    const exam = params.get("exam");
    const game = params.get("game");
    const book = params.get("book");
    // 顺序与改版前的 App 一致：真题 > 游戏 > 课 > 教材 > 页面。
    if (exam) return examHref(exam, undefined, anchor ? {item: anchor} : undefined);
    if (game) return gameHref(game, counted(params.get("stage") ?? undefined));
    if (unit) return learnHref(unit, params.get("view") ?? undefined, undefined,
        // 汉字的锚点以前多一个 character- 前缀；测验分块的锚点没有对应的条目。
        anchor && !anchor.startsWith("quiz-block-") ? {item: anchor.replace(/^character-/, "")} : undefined);
    if (book) return lineHref(book, params.get("focus") ?? undefined);
    switch (params.get("page")) {
        case "words": {
            const focus = params.get("focus") ?? /^words-unit-(.+)$/.exec(anchor)?.[1];
            const shelf = /^words-(.+)$/.exec(anchor)?.[1];
            return focus ? lineHref(bookOf(focus), focus) : shelf ? lineHref(shelf) : homeHref;
        }
        case "library":
            return booksHref;
        case "search":
            return findHref(params.get("q") ?? "");
        case "settings":
            return settingsHref;
        case "speech":
            return speechGuideHref;
    }
    if (anchor === "catalog") return booksHref;
    if (anchor === "settings") return settingsHref;
    if (anchor === "search") return findHref("");
    return null;
}

/* ── 与浏览器相连的部分 ─────────────────────────────────── */

const listeners = new Set<() => void>();
const currentHash = () => typeof window === "undefined" ? "" : window.location?.hash ?? "";

function subscribe(listener: () => void) {
    listeners.add(listener);
    window.addEventListener("hashchange", listener);
    return () => {
        listeners.delete(listener);
        window.removeEventListener("hashchange", listener);
    };
}

export function useRoute(): Route {
    const hash = useSyncExternalStore(subscribe, currentHash, currentHash);
    return useMemo(() => parseRoute(hash), [hash]);
}

/** 换页。replace 用在「同一页里翻到下一个」：不留历史，按返回键直接离开这一页。 */
export function navigate(href: string, {replace = false}: { replace?: boolean } = {}): void {
    if (!replace) {
        window.location.hash = href;
        return;
    }
    window.history.replaceState(null, "", href);
    // replaceState 不触发 hashchange，要自己通知。
    listeners.forEach(listener => listener());
}
