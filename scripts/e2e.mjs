import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

/**
 * 真浏览器端到端检查（零依赖，直接用 Chrome DevTools Protocol）。
 *
 * 静态渲染断言只能证明 HTML 结构，证明不了交互、布局与引擎调用。这里用
 * 本机 Chrome 真实打开页面，注入一份可控的语音引擎，验证：
 *   1. 改版前的旧地址自动跳到新地址；文法页 A/B 对话例句的声优下拉可选、选中后朗读确实换声；
 *   2. 未单独配置的角色回退到整页默认声音；
 *   3. 长句换行时角色名不折行、按钮贴右、译文在行外（之前三次布局 bug）；
 *   4. 首次点击播放直接朗读真句子，队列里没有空白预热样本；
 *   5. 单词没记住会进生词本，复习记住后移出；测验答完有反馈；
 *   6. 真题三大块切换、单个播放器、草稿恢复、漏答确认与交卷。
 *
 * 用法：先 `pnpm dev`，再 `pnpm e2e`。脚本会自己探测 dev server 端口，
 * 可用 E2E_BASE、E2E_CHROME、E2E_CDP_PORT 覆盖。
 *
 * CI 里跑的是构建产物：`pnpm build` 之后 `pnpm preview`（4173），
 * 用 E2E_BASE 指到它；容器里需要 E2E_NO_SANDBOX=1 放行 Chrome 沙箱。
 */

// vite 端口被占用时会自动换一个，所以不能写死。
let BASE = (process.env.E2E_BASE ?? "").replace(/\/$/, "");
const CHROME = process.env.E2E_CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = Number(process.env.E2E_CDP_PORT ?? 9333);
/** 连 CDP 与单条命令都要有上限：端口挂了不能把整轮检查永久卡住。 */
const CONNECT_TIMEOUT = 5000;
const COMMAND_TIMEOUT = 30000;
/**
 * CI 的容器里 Chrome 命名空间沙箱常被 seccomp 拦掉，/dev/shm 也偏小。
 * 只在这两个环境变量显式开启时才放宽；本地保持默认沙箱与 shm 行为。
 */
const CHROME_ISOLATION_FLAGS = process.env.E2E_NO_SANDBOX
    ? ["--no-sandbox", "--disable-dev-shm-usage"]
    : [];
const SHOT = path.resolve("logs/e2e-grammar.png");
const LINE_SHOT = path.resolve("logs/e2e-grammar-lines.png");
const PROFILE = path.join(os.tmpdir(), "akamonkai-e2e-chrome");

const GRAMMAR_LESSON = "chukyu-o-manabo-chukyu-zenki.2";      // 有 A/B 对话例句，且本课没有对话模块
const DIALOGUE_LESSON = "try-nihongo-noryoku-shiken-n2.5-1";   // 有真实对话页
const WORD_LESSON = "minna-no-nihongo-shokyu.12";
/** 故意不用 1.0：只有非默认值才能证明「设置页语速确实传到每条 utterance」。 */
const E2E_RATE = 1.25;

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/** 页面加载前装一个假的语音引擎：两个日语声音，speak 立刻开口并结束。 */
const INJECT = `
(() => {
  // 页面脚本读偏好之前落地：证明语速不是靠默认值碰巧一致。
  try { localStorage.setItem("akamonkai-speech-v1", JSON.stringify({rate: ${E2E_RATE}})); } catch {}
  window.__spoken = [];
  const voices = [
    {voiceURI: "e2e-voice-a", name: "E2E Voice A", lang: "ja-JP", localService: true},
    {voiceURI: "e2e-voice-b", name: "E2E Voice B", lang: "ja-JP", localService: true},
  ];
  const synth = {
    getVoices: () => voices,
    speak(utterance) {
      window.__spoken.push({
        text: utterance.text,
        voice: utterance.voice && utterance.voice.voiceURI,
        lang: utterance.lang,
        rate: utterance.rate,
      });
      setTimeout(() => utterance.onstart && utterance.onstart(), 0);
      setTimeout(() => utterance.onend && utterance.onend(), 0);
    },
    cancel() { window.__spoken.push({cancel: true}); },
    addEventListener() {}, removeEventListener() {},
    pause() {}, resume() {},
    pending: false, speaking: false, paused: false,
  };
  try { delete window.speechSynthesis; } catch {}
  Object.defineProperty(window, "speechSynthesis", {value: synth, configurable: true});
  window.SpeechSynthesisUtterance = class {
    constructor(text) { this.text = text; }
  };
})();
`;

async function waitJson(url, label, timeout = 20000) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
        try {
            const response = await fetch(url, {signal: AbortSignal.timeout(2000)});
            if (response.ok) return await response.json();
        } catch { /* 端口还没起来 */ }
        await sleep(150);
    }
    throw new Error(`${label} 未就绪：${url}`);
}

function connect(url) {
    return new Promise((resolve, reject) => {
        const socket = new WebSocket(url);
        const timer = setTimeout(() => {
            socket.close();
            reject(new Error(`连接 CDP 超时（${CONNECT_TIMEOUT}ms）：${url}`));
        }, CONNECT_TIMEOUT);
        socket.addEventListener("open", () => {
            clearTimeout(timer);
            resolve(socket);
        }, {once: true});
        socket.addEventListener("error", error => {
            clearTimeout(timer);
            reject(error);
        }, {once: true});
    });
}

/** 一个 CDP 会话：按 id 配对请求与响应。 */
function session(socket) {
    let next = 0;
    const pending = new Map();
    socket.addEventListener("message", event => {
        const message = JSON.parse(String(event.data));
        if (!message.id) return;
        const entry = pending.get(message.id);
        if (!entry) return;
        pending.delete(message.id);
        if (message.error) entry.reject(new Error(`${message.error.message} (${message.error.code})`));
        else entry.resolve(message.result);
    });
    return (method, params = {}) => new Promise((resolve, reject) => {
        const id = ++next;
        // 页面卡住时 CDP 不会回包，没有超时就会永久挂起。
        const timer = setTimeout(() => {
            pending.delete(id);
            reject(new Error(`CDP 命令超时（${COMMAND_TIMEOUT}ms）：${method}`));
        }, COMMAND_TIMEOUT);
        pending.set(id, {
            resolve: value => {
                clearTimeout(timer);
                resolve(value);
            },
            reject: error => {
                clearTimeout(timer);
                reject(error);
            },
        });
        socket.send(JSON.stringify({id, method, params}));
    });
}

async function evaluate(send, expression) {
    const result = await send("Runtime.evaluate", {expression, returnByValue: true, awaitPromise: true});
    if (result.exceptionDetails) {
        throw new Error("页面脚本异常：" +
            (result.exceptionDetails.exception?.description ?? result.exceptionDetails.text));
    }
    return result.result.value;
}

async function waitFor(send, expression, label, timeout = 20000) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
        if (await evaluate(send, `!!(${expression})`)) return;
        await sleep(150);
    }
    const state = await evaluate(send, `({
        url: location.href,
        text: document.body.innerText.slice(0, 240),
        selects: document.querySelectorAll("select").length,
        lines: document.querySelectorAll(".example-line, .bubble").length,
    })`);
    throw new Error(`等待「${label}」超时：${JSON.stringify(state)}`);
}

/** 改 select 的值并走 React 的 onChange（必须用原生 setter）。 */
async function selectVoice(send, labelPattern, value) {
    const result = await evaluate(send, `(() => {
        const re = new RegExp(${JSON.stringify(labelPattern)});
        const label = [...document.querySelectorAll(".voice-menu label")]
            .find(item => re.test(item.firstChild?.textContent ?? ""));
        if (!label) return {ok: false, reason: "找不到标签 " + re};
        const select = label.querySelector("select");
        if (!select) return {ok: false, reason: "标签里没有 select"};
        const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set;
        setter.call(select, ${JSON.stringify(value)});
        select.dispatchEvent(new Event("change", {bubbles: true}));
        return {ok: true, value: select.value};
    })()`);
    assert(result.ok, result.reason);
    assert.equal(result.value, value, `下拉没选中 ${value}`);
}

async function playRole(send, role) {
    const clicked = await evaluate(send, `(() => {
        const row = [...document.querySelectorAll(".example-line")].find(item =>
            (item.querySelector(".role")?.textContent ?? "").trim().startsWith(${JSON.stringify(role)}));
        if (!row) return false;
        row.querySelector(".say").click();
        return true;
    })()`);
    assert(clicked, `找不到角色 ${role} 的朗读按钮`);
    await waitFor(send, "window.__spoken.some(entry => entry.text)", `角色 ${role} 的朗读`);
    return evaluate(send, "window.__spoken.filter(entry => entry.text).map(entry => ({text: entry.text, voice: entry.voice, rate: entry.rate}))");
}

async function resolveBase() {
    const candidates = ["http://127.0.0.1:5173", "http://127.0.0.1:4173",
        "http://127.0.0.1:4174", "http://127.0.0.1:4175"];
    for (const candidate of candidates) {
        // 端口上可能是别的本地服务：确认返回的是本项目页面再连。
        const html = await fetch(candidate, {signal: AbortSignal.timeout(2000)})
            .then(response => response.ok ? response.text() : "").catch(() => "");
        if (html.includes("akamonkai.theme")) return candidate;
    }
    throw new Error(`没找到开发服务器（试过 ${candidates.join("、")}），先运行 pnpm dev，或用 E2E_BASE 指定`);
}

async function main() {
    await fs.mkdir(path.dirname(SHOT), {recursive: true});
    BASE ||= await resolveBase();
    console.log("· 开发服务器：", BASE);

    // 上次没退出的 Chrome 会占着调试端口：直接连过去会跑在旧页面上，
    // 断言全打在错的浏览器里。宁可报错，也不要静默假通过。
    const occupied = await fetch(`http://127.0.0.1:${PORT}/json/version`,
        {signal: AbortSignal.timeout(500)}).then(response => response.ok).catch(() => false);
    if (occupied)
        throw new Error(`调试端口 ${PORT} 已被占用（可能是上次没退出的 Chrome）：`
            + "先关掉它，或用 E2E_CDP_PORT 换一个端口。");

    const chrome = spawn(CHROME, [
        "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
        ...CHROME_ISOLATION_FLAGS,
        `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`,
        "--window-size=1280,900", "about:blank",
    ], {stdio: "ignore"});
    // spawn 失败（比如找不到 chrome.exe）时 waitJson 只会干等到超时，把真实原因留住。
    const chromeErrors = [];
    chrome.on("error", error => chromeErrors.push(error));

    let socket;
    let browserSocket;
    try {
        await waitJson(`http://127.0.0.1:${PORT}/json/version`, "Chrome 调试端口").catch(error => {
            if (chromeErrors.length) throw new Error(`Chrome 启动失败：${chromeErrors[0].message}`);
            throw error;
        });
        const targets = await fetch(`http://127.0.0.1:${PORT}/json/list`,
            {signal: AbortSignal.timeout(5000)}).then(response => response.json());
        const page = targets.find(target => target.type === "page");
        assert(page, "没有可用的浏览器页面 target");
        socket = await connect(page.webSocketDebuggerUrl);
        const send = session(socket);
        await send("Page.enable");
        await send("Runtime.enable");
        await send("Emulation.setDeviceMetricsOverride",
            {width: 1280, height: 900, deviceScaleFactor: 1, mobile: false});
        await send("Page.addScriptToEvaluateOnNewDocument", {source: INJECT});

        // 用固定 profile，先清掉上次运行留下的记录和草稿。
        await send("Page.navigate", {url: `${BASE}/`});
        await waitFor(send, "document.querySelector('.rail a')", "线路图");
        await evaluate(send, `(() => {
            for (const key of Object.keys(localStorage)) if (key !== "akamonkai-speech-v1") localStorage.removeItem(key);
            return true;
        })()`);

        /* ── 1. 旧地址跳转；文法页的声音菜单 ───────────────── */
        await send("Page.navigate", {url: `${BASE}/?unit=${GRAMMAR_LESSON}&view=grammar`});
        await waitFor(send, "document.querySelector('.stage.is-grammar')", "文法条目渲染");
        const moved = await evaluate(send, "location.search + location.hash");
        assert.equal(moved, `#/learn/${GRAMMAR_LESSON}/grammar`, `旧地址没有换成新地址：${moved}`);
        console.log("✓ 旧地址跳转：", moved);
        // 一屏一条文法：翻到带 A/B 对话例句的那一条。
        for (let step = 0; step < 40 && !await evaluate(send, "!!document.querySelector('.example-line .role')"); step++) {
            await evaluate(send, "document.querySelector('.foot .main').click(); true");
            await sleep(80);
        }
        await evaluate(send, "document.querySelector('.face-tools .say.is-wide').click(); true");
        await waitFor(send, "document.querySelector('.voice-menu[open] select')", "声音菜单");

        const bar = await evaluate(send, `(() => {
            const section = document.querySelector(".voice-menu[open]");
            return {
                labels: [...section.querySelectorAll("label:has(select)")].map(item => item.firstChild?.textContent?.trim() ?? ""),
                selects: section.querySelectorAll("select").length,
                disabled: [...section.querySelectorAll("select")].some(item => item.disabled),
            };
        })()`);
        assert.equal(bar.selects, 3, `文法页应有「默认声音 + A + B」三个下拉，实际 ${bar.selects}：${bar.labels}`);
        assert(bar.labels.some(label => /默认声音|Default voice/.test(label)), `缺少默认声音下拉：${bar.labels}`);
        assert(bar.labels.some(label => label.startsWith("A")), `缺少 A 的下拉：${bar.labels}`);
        assert(bar.labels.some(label => label.startsWith("B")), `缺少 B 的下拉：${bar.labels}`);
        assert(!bar.disabled, "注入的日语声音没被识别，下拉是禁用的");
        console.log("✓ 文法页声优栏：", bar.labels.join(" / "));

        // 课页要能直接调语速，而不是只能回设置页；滑杆的值还得是保存下来的那个。
        const rateInput = await evaluate(send, `(() => {
            const input = document.querySelector(".voice-menu[open] input[type='range']");
            return input ? {value: Number(input.value), label: input.closest("label")?.firstChild?.textContent?.trim()} : null;
        })()`);
        assert(rateInput, "课页声优栏缺少语速滑杆");
        assert.equal(rateInput.value, E2E_RATE, `课页语速没读到设置里保存的值：${JSON.stringify(rateInput)}`);
        console.log("✓ 课页语速滑杆：", JSON.stringify(rateInput));

        /* ── 2. 选中后朗读真的换声 ─────────────────────────── */
        await selectVoice(send, "默认声音|Default voice", "e2e-voice-b");
        await selectVoice(send, "^A", "e2e-voice-a");
        await evaluate(send, "document.querySelector('.voice-menu[open] .round').click(); true");
        await sleep(100); // 等 React 状态与 localStorage 落地

        const forA = await playRole(send, "A");
        assert.equal(forA.at(-1).voice, "e2e-voice-a", `A 没用专属声音：${JSON.stringify(forA)}`);
        assert(forA.every(entry => entry.rate === E2E_RATE), `A 的例句没带上设置语速：${JSON.stringify(forA)}`);
        console.log("✓ A 用专属声音：", forA.at(-1).voice, "／", forA.at(-1).text.slice(0, 24));

        await evaluate(send, "window.__spoken = []");
        const forB = await playRole(send, "B");
        assert.equal(forB.at(-1).voice, "e2e-voice-b", `B 应回退到默认声音：${JSON.stringify(forB)}`);
        assert(forB.every(entry => entry.rate === E2E_RATE), `B 的例句没带上设置语速：${JSON.stringify(forB)}`);
        console.log("✓ B 回退默认声音：", forB.at(-1).voice, "／", forB.at(-1).text.slice(0, 24));

        /* ── 3. 截图（在改动 DOM 之前） ────────────────────── */
        const shot = await send("Page.captureScreenshot", {format: "png"});
        await fs.writeFile(SHOT, Buffer.from(shot.data, "base64"));
        console.log("✓ 截图：", SHOT);

        /* ── 4. 布局：人为把例句撑到换行 ───────────────────── */
        const layout = await evaluate(send, `(() => {
            const row = [...document.querySelectorAll(".example-line")]
                .find(item => item.querySelector(".role") && item.querySelector("small"));
            if (!row) return null;
            const role = row.querySelector(".role");
            const line = row.querySelector("p");
            const text = line.querySelector("span[lang]");
            const button = row.querySelector(".say");
            const note = row.querySelector("small");
            text.textContent = "これは非常に長い日本語の例文です。".repeat(12);
            row.scrollIntoView({block: "center"});
            const r = row.getBoundingClientRect();
            const p = line.getBoundingClientRect();
            const b = button.getBoundingClientRect();
            const c = role.getBoundingClientRect();
            const n = note.getBoundingClientRect();
            return {
                roleRects: role.getClientRects().length,
                roleHeight: c.height,
                roleLineHeight: parseFloat(getComputedStyle(role).lineHeight),
                buttonGap: r.right - b.right,
                buttonApart: b.left >= p.right - 1,
                noteBelow: n.top >= p.bottom - 1,
                wrapped: p.height > c.height * 2,
            };
        })()`);
        assert(layout, "找不到可检查的对话行");
        const lineShot = await send("Page.captureScreenshot", {format: "png"});
        await fs.writeFile(LINE_SHOT, Buffer.from(lineShot.data, "base64"));
        console.log("✓ 长句截图：", LINE_SHOT);
        assert(layout.wrapped, "测试文本没能把句子撑到换行，布局断言没有意义");
        assert.equal(layout.roleRects, 1, `长句换行时角色名被折行了：${JSON.stringify(layout)}`);
        assert(layout.roleHeight <= layout.roleLineHeight * 1.6, `角色名高度异常：${JSON.stringify(layout)}`);
        assert(Math.abs(layout.buttonGap) <= 2, `朗读按钮没贴在行尾：${JSON.stringify(layout)}`);
        assert(layout.buttonApart, `长句压到了朗读按钮上：${JSON.stringify(layout)}`);
        assert.equal(layout.noteBelow, true, `译文块没有挂在日语行下方：${JSON.stringify(layout)}`);
        console.log("✓ 长句布局：", JSON.stringify(layout));

        /* ── 5. 首次播放：不排空白预热样本 ─────────────────── */
        // 一行日文可能由多个 Sentence 拼成，语音层会按句拆成多条 utterance，
        // 所以这里只断言「每条都非空」，不要求只排一条。
        // 只换 # 后面的部分不会重新加载，先离开一下才是「刚打开页面」。
        await send("Page.navigate", {url: "about:blank"});
        await send("Page.navigate", {url: `${BASE}/#/learn/${DIALOGUE_LESSON}/dialogues`});
        await waitFor(send, "document.querySelector('.bubble')", "对话页渲染");
        const before = await evaluate(send, "window.__spoken");
        console.log("· 加载时引擎调用：", JSON.stringify(before));
        assert.equal(before.filter(entry => entry.text !== undefined).length, 0,
            `页面刚加载就不该有朗读样本：${JSON.stringify(before)}`);
        await evaluate(send, "document.querySelector('.bubble').click(); true");
        await sleep(700);
        const first = await evaluate(send, "window.__spoken");
        console.log("· 首次播放调用：", JSON.stringify(first));
        const spoken = first.filter(entry => entry.text !== undefined);
        assert(spoken.length > 0, `首次点击没有朗读任何句子：${JSON.stringify(first)}`);
        assert(spoken.every(entry => entry.text.trim().length > 0),
            `队列里混进了空白预热样本：${JSON.stringify(first)}`);
        assert(spoken.every(entry => entry.rate === E2E_RATE),
            `对话页单行朗读没带上设置语速：${JSON.stringify(spoken)}`);
        console.log("✓ 首次播放：", JSON.stringify(spoken.map(entry => entry.text.slice(0, 20))));

        /* ── 6. 整段连续朗读：play(lines) 的每条都带语速 ───── */
        await evaluate(send, "window.__spoken = []");
        const continuous = await evaluate(send, `(() => {
            const button = document.querySelector(".face-tools .say.is-wide");
            if (!button) return false;
            button.click();
            return true;
        })()`);
        assert(continuous, "对话页找不到整段连续朗读按钮");
        await sleep(700);
        const all = await evaluate(send, "window.__spoken");
        const lines = all.filter(entry => entry.text !== undefined);
        assert(lines.length > 0, `整段连读没有送出任何句子：${JSON.stringify(all)}`);
        assert(lines.every(entry => entry.rate === E2E_RATE),
            `整段连读有句子漏掉设置语速：${JSON.stringify(lines.map(entry => entry.rate))}`);
        console.log("✓ 整段连读：", lines.length, "句，语速全部", E2E_RATE + "×");

        /* ── 7. 单词：没记住进生词本，复习时记住就移出 ─────── */
        const press = async (key, times = 1) => {
            for (let index = 0; index < times; index++) {
                await evaluate(send, `document.body.dispatchEvent(new KeyboardEvent("keydown", {key: ${JSON.stringify(key)}, bubbles: true, cancelable: true})); true`);
                await sleep(120);
            }
        };
        await send("Page.navigate", {url: `${BASE}/#/learn/${WORD_LESSON}/words`});
        await waitFor(send, "document.querySelector('.stage.is-word .cover')", "单词卡片");
        await press(" ");
        assert(await evaluate(send, "!!document.querySelector('.reveal .meaning')"), "按空格没有翻开卡片");
        await press("1", 2);
        await press("2");
        const meter = await evaluate(send, "document.querySelector('.meter b').textContent + ' ' + location.hash");
        assert.equal(meter, `4 #/learn/${WORD_LESSON}/words/4`, `答完三张应到第四张，地址跟着走：${meter}`);
        await evaluate(send, "location.hash = '#/notebook'; true");
        await waitFor(send, "document.querySelectorAll('.notes li').length === 2", "生词本里的两个词");
        await evaluate(send, "document.querySelector('.notebook header .main').click(); true");
        await waitFor(send, "document.querySelector('.stage.is-word')", "复习");
        await press("2", 2);
        await waitFor(send, "document.querySelector('.notebook .blank')", "复习完的空生词本");
        console.log("✓ 生词本：没记住的 2 个词收进来，复习记住后清空");

        /* ── 8. 测验：答完立刻有反馈 ───────────────────────── */
        await evaluate(send, `location.hash = "#/learn/${WORD_LESSON}/quiz"; true`);
        await waitFor(send, "document.querySelector('.is-quiz .choices button')", "测验题目");
        await press("1");
        const verdict = await evaluate(send, `(() => ({
            shown: !!document.querySelector(".verdict"),
            key: document.querySelectorAll(".choices .is-key").length,
            focus: document.activeElement === document.querySelector(".foot .main"),
        }))()`);
        assert.deepEqual(verdict, {shown: true, key: 1, focus: true}, `答完要标出正确答案并把焦点交给下一题：${JSON.stringify(verdict)}`);
        console.log("✓ 测验反馈：标出正确答案，焦点在下一题");

        /* ── 9. 查找：快捷键打开，结果落到那一条 ───────────── */
        await evaluate(send, `document.body.dispatchEvent(new KeyboardEvent("keydown", {key: "k", ctrlKey: true, bubbles: true, cancelable: true})); true`);
        await waitFor(send, "document.querySelector('.finder[open] input')", "查找");
        await evaluate(send, `(() => {
            const input = document.querySelector(".finder input");
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "ちらし");
            input.dispatchEvent(new Event("input", {bubbles: true}));
            return true;
        })()`);
        await waitFor(send, "document.querySelector('.finder li a')", "查找结果");
        await evaluate(send, "document.querySelector('.finder li a').click(); true");
        await waitFor(send, "!document.querySelector('.finder') && document.querySelector('.stage')", "结果所在的画面");
        assert(await evaluate(send, "document.querySelector('.stage').textContent.includes('ちらし')"), "点开的画面里没有查的那个词");
        console.log("✓ 查找：", await evaluate(send, "decodeURIComponent(location.hash)"));

        /* ── 10. 真题考场：言語知識 / 読解 / 聴解 三大块切换 ── */
        // 考试 id 从编译产物里取，加新卷子不用改这里。
        const catalog = JSON.parse(await fs.readFile(path.resolve("public/content/catalog.json"), "utf8"));
        const exam = catalog.exams[0];
        assert(exam, "目录里没有真题，无法检查真题页");
        await send("Page.navigate", {url: `${BASE}/?exam=${encodeURIComponent(exam.id)}`});
        await waitFor(send, "document.querySelector('.exam .steps button')", "考场");

        const probe = `(() => {
            const parts = [...document.querySelectorAll(".exam .steps button")], box = document.querySelector(".listening");
            return {
                parts: parts.map(button => button.querySelector("span").textContent),
                part: parts.findIndex(button => button.getAttribute("aria-current") === "step"),
                question: document.querySelector(".question > div")?.id,
                cell: document.querySelector(".sheet [aria-current]")?.textContent,
                players: document.querySelectorAll("audio").length,
                heard: box ? !box.hidden : null,
                same: box?.dataset.e2e === "kept",
            };
        })()`;
        const part = async index => {
            await evaluate(send, `document.querySelectorAll(".exam .steps button")[${index}].click(); true`);
            await sleep(200);
            return evaluate(send, probe);
        };
        const forward = async () => {
            await evaluate(send, "document.querySelector('.question .row .main').click(); true");
            await sleep(200);
            return evaluate(send, probe);
        };
        const opening = await evaluate(send, probe);
        assert.deepEqual(opening.parts, ["言語知識", "読解", "聴解"], `三大块顺序不对：${JSON.stringify(opening)}`);
        assert.equal(opening.part, 0, `首屏应在言語知識：${JSON.stringify(opening)}`);
        assert.equal(opening.players, 1, `全卷应只有一个播放器：${JSON.stringify(opening)}`);
        assert.equal(opening.heard, false, `言語知識不该显示播放器：${JSON.stringify(opening)}`);
        await evaluate(send, "document.querySelector('.listening').dataset.e2e = 'kept'; true");

        const reading = await part(1);
        assert(reading.part === 1 && reading.question !== opening.question, `点読解没有过去：${JSON.stringify(reading)}`);
        const turned = await forward();
        assert(turned.part === 1 && turned.question !== reading.question, `下一题应还在読解：${JSON.stringify(turned)}`);
        const listening = await part(2);
        assert(listening.heard && listening.same, `到聴解应露出同一个播放器：${JSON.stringify(listening)}`);
        const later = await forward();
        assert(later.heard && later.same && later.players === 1 && later.question !== listening.question, `换题时播放器被重建：${JSON.stringify(later)}`);
        // 焦点在播放器上时，←→ 属于播放器，不该换题。
        await evaluate(send, `(() => {
            const audio = document.querySelector("audio");
            audio.focus();
            audio.dispatchEvent(new KeyboardEvent("keydown", {key: "ArrowRight", bubbles: true, cancelable: true}));
            return true;
        })()`);
        await sleep(200);
        assert.equal((await evaluate(send, probe)).question, later.question, "焦点在播放器上时 ArrowRight 不该换题");
        console.log("✓ 真题三大块：", [opening, reading, turned, listening, later].map(item => item.cell).join(" → "), "／单个播放器，换题不重建");

        /* 同一场：作答草稿在刷新后仍在（防抖写入真的落了盘）。 */
        await part(0);
        await evaluate(send, "document.querySelector('.question .choices button').click(); true");
        await sleep(500);
        await send("Page.reload", {ignoreCache: true});
        await sleep(300);
        await waitFor(send, "document.querySelector('.question .choices button')", "刷新后的真题题目");
        const restored = await evaluate(send, `[...document.querySelectorAll(".question .choices button")]
            .findIndex(button => button.getAttribute("aria-pressed") === "true")`);
        assert.equal(restored, 0, "刷新后第一题的选择没有恢复");
        console.log("✓ 真题作答草稿：刷新后选中状态仍在");

        /* 同一场：有漏答时先问，能跳到第一道没答的；答满直接交卷。 */
        await evaluate(send, "document.querySelector('.focus-head > .main').click(); true");
        await waitFor(send, "document.querySelector('.ask-box[open]')", "漏答确认");
        await evaluate(send, "document.querySelector('.ask-box .main').click(); true");
        await sleep(200);
        const blank = await evaluate(send, `(() => ({
            asking: !!document.querySelector(".ask-box[open]"),
            cell: [...document.querySelectorAll(".sheet button")].findIndex(button => button.getAttribute("aria-current") === "true"),
            first: [...document.querySelectorAll(".sheet button")].findIndex(button => !button.classList.contains("is-filled")),
        }))()`);
        assert(!blank.asking && blank.cell === blank.first && blank.first === 1, `没有落到第一道未答题：${JSON.stringify(blank)}`);

        const total = await evaluate(send, `(async () => {
            const wait = () => new Promise(resolve => setTimeout(resolve, 15));
            const cells = document.querySelectorAll(".sheet button");
            for (const cell of cells) {
                cell.click();
                await wait();
                document.querySelector(".question .choices button").click();
                await wait();
            }
            return cells.length;
        })()`);
        assert.equal(total, await evaluate(send, "document.querySelectorAll('.sheet .is-filled').length"), "有题没答上");
        await evaluate(send, "document.querySelector('.focus-head > .main').click(); true");
        await waitFor(send, "document.querySelector('.exam-score')", "交卷后的成绩");
        const marked = await evaluate(send, "document.querySelectorAll('.sheet .is-ok, .sheet .is-no').length");
        assert.equal(marked, total, "交卷后答题卡要标出每一题的对错");
        console.log("✓ 真题交卷：", total, "题，", await evaluate(send, "document.querySelector('.exam-score strong').textContent"));

        console.log("\n全部端到端检查通过。");
    } finally {
        // 让浏览器自己退出，比 kill 干净；失败时 kill 兜底。
        try {
            const version = await waitJson(`http://127.0.0.1:${PORT}/json/version`, "关闭 Chrome", 1500);
            browserSocket = await connect(version.webSocketDebuggerUrl);
            session(browserSocket)("Browser.close").catch(() => {});
            await sleep(200);
        } catch { /* 端口已经没了 */ }
        socket?.close();
        browserSocket?.close();
        chrome.kill();
    }
}

main().catch(error => {
    console.error("\n✗ 端到端检查失败：", error.message);
    process.exitCode = 1;
});
