import type {UiTextId} from "../../localization/public";
import type {PlayOptions, SpeechLine, SpeechState, SpeechUseCases} from "../application/contracts";

import {japaneseVoices, taggedJapanese} from "../domain/device-voices";
import {chunkLines, speechChunks, spokenText} from "../domain/dialogue";
import {clampSpeechPause, clampSpeechRate, speechPause, speechRate} from "../domain/rate";
import {roleVoiceKey} from "../domain/roles";
import {loadSpeechSettings, saveSpeechSettings, type SpeechSettings} from "./speech-settings";
import {VoiceDiscovery} from "./voice-discovery";

/* Chrome 会丢掉与 `cancel()` 同一时序入队的语句，给队列留一拍。 */
const cancelSettleMs = 120;
/**
 * 引擎迟迟不开口，就认为这一条的回调丢了。
 *
 * 系统 TTS 引擎（尤其本地神经引擎）偶发整条不回调：speak 返回成功，却既没有 start 也
 * 没有 end。没有超时的话界面会永远停在「播放中」，只能手动停。
 *
 * 浏览器 20 秒：不止要覆盖模型冷加载，本机 VOICEVOX 的 SAPI 引擎冷进程首次合成
 * 实测 12.7–16.1 秒（n0.vvm，75 MB），原来的 15 秒会把正在合成的句子当成卡死撤掉，
 * 表现是「第一次点朗读必报一次失败」。误判的代价（白等 5 秒）比误杀小得多。
 * App 里要先把整句合成成文件才开口，同一引擎被系统冻结过之后一句要 15–25 秒，
 * 所以 App 放宽到 30 秒（appStart）。
 */
/** 导出是为了让用例不必真等这么久。 */
export const watchdogMs = {start: 20000, appStart: 30000, end: 60000};

/**
 * 交替渲染时提前排进引擎几句。
 *
 * 引擎按顺序合成：只提前一句时，短句后面跟着长句就来不及（短句读 2–3 秒，长句合成要
 * 4–6 秒），中间会停。提前两句，长句有两句的播放时间去合成。再多收益很小，停止或换角色
 * 时要扔掉的却更多。
 */
export const speechLookahead = 2;

/** 有些引擎把 `lang` 留空，所以明确指定语言，不能碰运气。 */
const fallbackLang = "ja-JP";

/**
 * Android 壳通过系统 TTS 桥应答，静音唤醒在那里没有意义：
 * 原生引擎自己会报出声音，而一个多余的空格反而会被真正的引擎念出来。
 */
function deviceOnly(): boolean {
    return typeof window !== "undefined" && "AndroidSpeech" in window;
}

/**
 * 用操作系统自带的声音朗读。
 *
 * 不需要启动什么，也不走网络：页面向平台要声音列表，读者挑一个
 * （或按角色各挑一个），剩下的交给浏览器或壳自带的合成器。
 */
export class BrowserSpeech implements SpeechUseCases {
    private state: SpeechState = {
        voices: [], hiddenVoices: 0, deviceStatus: "loading", selectedVoice: "",
        playing: false, notice: "", rate: speechRate.default, pause: speechPause.default,
    };
    private settings: SpeechSettings = {};
    /** 设备原始声音列表，与对外列表分开保存，朗读时可以直接用。 */
    private voices: SpeechSynthesisVoice[] = [];
    /** 引擎报出的声音总数，过滤日语之前的数量。 */
    private reported = 0;
    private listeners = new Set<() => void>();
    private generation = 0;
    /** 已经交给引擎、还没读完的句子（正在读的那句和排在它后面的下一句）。 */
    private utterances: SpeechSynthesisUtterance[] = [];
    private completion?: () => void;
    private settle?: ReturnType<typeof setTimeout>;
    /** 浏览器里句间停顿的计时器。 */
    private gap?: ReturnType<typeof setTimeout>;
    /** 等设备把声音列表交出来（宽限期、轮询、静音唤醒）。 */
    private discovery = new VoiceDiscovery({
        sync: () => this.syncVoices(),
        reported: () => this.reported > 0,
        playing: () => this.state.playing,
        empty: () => this.update({deviceStatus: "empty"}),
        nativeBridge: () => deviceOnly(),
    });
    /**
     * 看门狗按 utterance 归属，不能是单例。
     *
     * 交替渲染下引擎里同时排着好几句，回调也未必按入队顺序到达：第 N+1 句的 onstart 可能
     * 先于第 N 句的 onend（见 next() 里的注释）。单例看门狗会被前一句的 onend 顺手清掉，
     * 那一句若卡死就再没人管，界面永远停在「播放中」。
     */
    private startWatches = new Map<SpeechSynthesisUtterance, ReturnType<typeof setTimeout>>();
    private endWatches = new Map<SpeechSynthesisUtterance, ReturnType<typeof setTimeout>>();
    /** 连续几条引擎都没开口；成功开口就清零。 */
    private silentChunks = 0;
    snapshot = () => this.state;
    subscribe = (listener: () => void) => {
        this.listeners.add(listener);
        return () => {
            this.listeners.delete(listener);
        };
    };

    initialize() {
        if (typeof window === "undefined") return () => {
        };
        this.settings = loadSpeechSettings();
        this.update({rate: this.settings.rate ?? speechRate.default, pause: this.settings.pause ?? speechPause.default});
        const supported = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
        const synthesis = supported ? window.speechSynthesis : undefined;
        const refresh = () => this.syncVoices();
        if (!synthesis) {
            this.update({deviceStatus: "unsupported"});
        } else {
            synthesis.addEventListener("voiceschanged", refresh);
            refresh();
            // 还没有可用声音：唤醒引擎，继续盯着它的列表。列表到齐后绝不再催——
            // 为「提前热引擎」送出的纯空白样本会被真实引擎吞掉，占着队首让第一次
            // 朗读永远排不上（见 design.md 已知坑）。冷启动那点延迟由第一次播放承担。
            if (!this.reported) {
                this.discovery.warmUp();
                this.discovery.watch();
            }
        }
        return () => {
            if (synthesis) synthesis.removeEventListener("voiceschanged", refresh);
            this.discovery.stop();
            this.stop();
        };
    }

    setPause(milliseconds: number) {
        const clamped = clampSpeechPause(milliseconds);
        if (clamped === this.state.pause) return;
        this.settings.pause = clamped;
        this.update({pause: clamped});
        this.save();
    }

    setRate(rate: number) {
        const clamped = clampSpeechRate(rate);
        if (clamped === this.state.rate) return;
        this.settings.rate = clamped;
        this.update({rate: clamped});
        this.save();
    }

    /**
     * 读者在页面开着的时候换了系统 TTS，或者首次查询返回空列表：
     * 重新向浏览器询问，并像加载时一样等待同样的宽限期。
     */
    refreshVoices() {
        if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
        this.update({deviceStatus: "loading", notice: ""});
        this.syncVoices();
        // 只有确实拿不到声音时才催引擎：已有列表时再送静音样本，只会让它挡在
        // 下一次朗读前面。
        if (!this.reported) {
            this.discovery.warmUp();
            this.discovery.watch();
        }
    }

    selectVoice(id: string) {
        if (!this.state.voices.some(voice => voice.id === id)) return;
        this.settings.voiceURI = id;
        this.update({selectedVoice: id});
        this.save();
    }

    roleVoice(lessonId: string, role: string) {
        const id = this.settings.roles?.[roleVoiceKey(lessonId, role)];
        return this.state.voices.some(voice => voice.id === id) ? id! : "";
    }

    setRoleVoice(lessonId: string, role: string, id: string) {
        if (id && !this.state.voices.some(voice => voice.id === id)) return;
        this.settings.roles ??= {};
        this.settings.roles[roleVoiceKey(lessonId, role)] = id;
        this.save();
        this.update({});
    }

    speak(text: string, onEnd: () => void, context?: Omit<SpeechLine, "text">) {
        return this.play([{text, ...context}], onEnd);
    }

    play(lines: SpeechLine[], onEnd: () => void, options?: PlayOptions) {
        // 队列还忙着时先取消再读，紧接着的下一句才不会被吞掉。
        // 空闲时不要取消：Chrome for Android 会把紧跟 cancel() 同一拍里的 speak()
        // 丢掉，原生 TTS 也常吞掉 stop() 之后立刻发声的那一句——表现就是点了没声。
        const busy = this.synthesisBusy();
        if (busy || this.state.playing) this.cancelPlayback();
        if (typeof window === "undefined" || !lines.length) return false;
        // 整篇连读（join）先把行拼成一段：行是排版折断的，不是句子边界；对话不能拼，
        // 每行可能换人。再按句切开，一次交给引擎一句；标点原样保留，停顿仍由引擎自己给。
        const chunks: SpeechLine[] = (options?.join ? chunkLines(lines) : lines)
            .flatMap(line => speechChunks(line.text).map(text => ({...line, text})));
        if (!("speechSynthesis" in window) || !this.voices.length) {
            this.update({
                notice: this.state.deviceStatus === "loading" ? "ui.speechLoading"
                    : this.state.deviceStatus === "unsupported" ? "ui.speechUnsupported"
                        : this.state.deviceStatus === "no-japanese" ? "ui.speechNoJapanese"
                            : "ui.speechNoEngine",
            });
            return false;
        }
        this.completion = onEnd;
        this.silentChunks = 0;
        const token = this.generation;
        this.update({playing: true, notice: ""});
        // 交替渲染：第 N 句一开口，就把后面 speechLookahead 句也排进引擎。读这一句的同时
        // 后面的已经在合成，句与句之间不再空等合成。
        // 句间停顿：App 里交给原生播放器，在上一句播完之后等够了再播下一句，提前合成照旧。
        // 浏览器排进队列的句子会紧接着读，没法在中间插停顿，所以设了停顿就不提前排，
        // 上一句读完、等够停顿再送下一句（桌面引擎合成快，不提前排也不怎么等）。
        const pause = this.state.pause;
        const nativePause = deviceOnly();
        const lookahead = pause > 0 && !nativePause ? 0 : speechLookahead;
        const queued = new Map<number, SpeechSynthesisUtterance | null>();
        const started = new Set<number>();
        /**
         * 跳过卡住的那句前清掉所有还压在引擎里的句子。
         *
         * cancel() 会把提前排好的后几句一起撤掉并给它们发 error：不摘回调，后一句的
         * error 就会被当成故障把整段朗读停掉；不删排队记录，稍后的 next() 又会以为
         * 后一句还排着而不重新送给引擎。清空后从下一句重新排，卡住的那句也就真正跳过了。
         */
        const dropPending = () => {
            for (const pending of this.utterances) {
                pending.onstart = null;
                pending.onend = null;
                pending.onerror = null;
                this.clearStartWatch(pending);
                this.clearEndWatch(pending);
            }
            this.utterances = [];
            queued.clear();
            started.clear();
        };
        const enqueue = (index: number): SpeechSynthesisUtterance | null | undefined => {
            if (index >= chunks.length || queued.has(index)) return queued.get(index);
            const utterance = this.queueLine(chunks[index], token, {
                started: () => {
                    started.add(index);
                    for (let ahead = 1; ahead <= lookahead; ahead++) enqueue(index + ahead);
                },
                ended: () => {
                    if (pause > 0 && !nativePause && index + 1 < chunks.length)
                        this.gap = setTimeout(() => {
                            this.gap = undefined;
                            next(index + 1);
                        }, pause);
                    else next(index + 1);
                },
            }, index > 0 && nativePause ? pause : 0);
            if (utterance !== undefined) queued.set(index, utterance);
            return utterance;
        };
        const next = (index: number) => {
            if (token !== this.generation) return;
            if (index === chunks.length) {
                this.cancelPlayback();
                return;
            }
            const utterance = enqueue(index);
            // null：这一句去掉括号引号后什么都不剩，跳过；undefined：没排进去，fail 已经处理。
            if (utterance === null) next(index + 1);
            // 预先排好的那句可能已经开口了（回调先于上一句的 end 到达），这时不用再等它开口。
            // App 里原生播放器会先等完停顿才开口，看门狗要把这段时间让出来。
            else if (utterance && !started.has(index))
                this.watchStart(token, utterance, () => next(index + 1),
                    nativePause ? watchdogMs.appStart + pause : watchdogMs.start, dropPending);
        };
        // 只有真的 cancel 过才需要等那一拍；空闲时直接在点击回调里开口，
        // 否则 iOS Safari 等手机浏览器会据此判定「没有用户手势」直接不读。
        if (busy) this.settle = setTimeout(() => {
            this.settle = undefined;
            next(0);
        }, cancelSettleMs);
        else next(0);
        return this.state.playing;
    }

    stop() {
        this.cancelPlayback();
    }

    /**
     * 重新读取浏览器的声音列表。
     *
     * 只对外暴露能读日语的声音：由引擎自己的 `lang` 判定，标成其他语言的
     * 一律丢弃。没标注的保留下来，因为 Android 就是这么报的，而且它们往往是
     * 手机上唯一的日语声音；这类声音标成「未标注」而不是「日语」。
     */
    private syncVoices() {
        if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
        const reported = window.speechSynthesis.getVoices();
        this.reported = reported.length;
        this.voices = japaneseVoices(reported);
        const options = this.voices.map(voice => ({
            id: voice.voiceURI,
            name: voice.name,
            lang: voice.lang,
            local: voice.localService,
            japanese: taggedJapanese(voice),
        }));
        const saved = this.voices.find(voice => voice.voiceURI === this.settings.voiceURI);
        // 优先用保存的 URI；否则依次取第一个本地日语声音、任意日语声音，
        // 再取未标注的声音——总比空列表强。
        const selected = saved
            ?? this.voices.find(voice => taggedJapanese(voice) && voice.localService)
            ?? this.voices.find(taggedJapanese)
            ?? this.voices[0];
        // 浏览器还在加载声音列表时，保留已保存的 URI。
        this.update({
            voices: options,
            hiddenVoices: reported.length - options.length,
            selectedVoice: selected?.voiceURI ?? "",
            deviceStatus: options.length ? "ready"
                : reported.length ? "no-japanese"
                    : this.state.deviceStatus === "loading" ? "loading" : "empty",
        });
    }

    /** 浏览器是否还在处理一条我们正准备取消的队列。 */
    private synthesisBusy() {
        if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
        const synthesis = window.speechSynthesis;
        return Boolean(synthesis.speaking || synthesis.pending);
    }

    private update(patch: Partial<SpeechState>) {
        this.state = {...this.state, ...patch};
        this.listeners.forEach(listener => listener());
    }

    private save() {
        if (typeof window === "undefined") return;
        if (!saveSpeechSettings(this.settings)) this.update({notice: "ui.speechStorageError"});
    }

    /**
     * 把一句交给引擎排队，返回排进去的 utterance。
     * null：去掉振假名标记和括号引号后什么都不剩，不必送；undefined：没送出去，已经 fail。
     */
    private queueLine(line: SpeechLine, token: number, events: { started: () => void; ended: () => void }, pauseBefore = 0) {
        const text = spokenText(line.text);
        // 一段只剩括号引号时，去掉之后什么都不剩：跳过，别把空串塞给引擎。
        if (!text.trim()) return null;
        const roleId = line.role ? this.roleVoice(line.lessonId ?? "", line.role) : "";
        const voice = this.voices.find(candidate => candidate.voiceURI === (roleId || this.state.selectedVoice));
        if (!voice) {
            this.fail(token, "ui.speechFailed");
            return undefined;
        }
        try {
            const synthesis = window.speechSynthesis;
            const utterance = new window.SpeechSynthesisUtterance(text);
            this.utterances.push(utterance);
            utterance.voice = voice;
            utterance.lang = voice.lang || fallbackLang;
            utterance.rate = this.state.rate;
            // 非标准字段，只有 App 的桥接层认：开口前先停这么久。浏览器会忽略它。
            if (pauseBefore) Object.assign(utterance, {pauseBefore});
            utterance.onstart = () => {
                if (token !== this.generation) return;
                this.silentChunks = 0;
                // 只撤这一句自己的看门狗：前一句可能还在等收尾，它的不该被这里清掉。
                this.clearStartWatch(utterance);
                this.clearEndWatch(utterance);
                this.endWatches.set(utterance, setTimeout(() => this.fail(token, "ui.speechFailed"), watchdogMs.end));
                events.started();
            };
            utterance.onend = () => {
                this.utterances = this.utterances.filter(item => item !== utterance);
                // 这一句读完了，只撤它自己的。后面已经排进引擎的句子各自还带着看门狗，
                // 不能因为前一句收尾就把它们的保护撤掉。
                this.clearStartWatch(utterance);
                this.clearEndWatch(utterance);
                if (token === this.generation) events.ended();
            };
            utterance.onerror = event => {
                this.clearStartWatch(utterance);
                this.clearEndWatch(utterance);
                // 被别人取消的（App 切到后台时壳会调 cancel，浏览器换页也会）不是故障：
                // 安静地结束，不弹「朗读失败」。我们自己取消时回调早已摘掉，到不了这里。
                if (["canceled", "interrupted"].includes((event as { error?: string } | undefined)?.error ?? "")) {
                    if (token === this.generation) this.cancelPlayback();
                    return;
                }
                this.fail(token, "ui.speechFailed");
            };
            // 被中断的朗读会让合成器停在暂停状态，恢复之前一直是暂停。
            if (typeof synthesis.resume === "function") synthesis.resume();
            synthesis.speak(utterance);
            return utterance;
        } catch {
            this.fail(token, "ui.speechFailed");
            return undefined;
        }
    }

    /** 这一句该开口了：等它开口，太久不开口就交给 onSilent。 */
    private watchStart(token: number, utterance: SpeechSynthesisUtterance, onEnd: () => void, limitMs: number,
                       beforeSkip: () => void) {
        this.clearStartWatch(utterance);
        this.startWatches.set(utterance, setTimeout(() => this.onSilent(token, utterance, onEnd, beforeSkip), limitMs));
    }

    /**
     * 这条 utterance 一直没开口：丢掉它继续下一条。连续两条都不开口，说明引擎卡死了，
     * 继续下去只会一条条等超时，所以整段停下并提示。
     */
    private onSilent(token: number, stuck: SpeechSynthesisUtterance, onEnd: () => void, beforeSkip: () => void) {
        if (token !== this.generation) return;
        this.startWatches.delete(stuck);
        this.silentChunks++;
        if (this.silentChunks >= 2) {
            this.fail(token, "ui.speechFailed");
            return;
        }
        this.update({notice: "ui.speechFailed"});
        // 卡住的那句还占着引擎队首（App 里是一直合成不出来的那个文件），不撤掉的话后面的
        // 句子永远排在它后面，「跳过」就成了空话。cancel() 会把队列里提前排好的后几句也
        // 撤掉，所以先由调用方摘掉它们的回调、清掉排队表，再从下一句重新排。
        stuck.onstart = null;
        stuck.onend = null;
        stuck.onerror = null;
        beforeSkip();
        if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
        // Chrome 会丢掉和 cancel() 同一拍里的 speak()，隔一下再送下一句。
        this.settle = setTimeout(() => {
            this.settle = undefined;
            if (token === this.generation) onEnd();
        }, cancelSettleMs);
    }

    private clearStartWatch(utterance: SpeechSynthesisUtterance) {
        const timer = this.startWatches.get(utterance);
        if (timer !== undefined) clearTimeout(timer);
        this.startWatches.delete(utterance);
    }

    private clearEndWatch(utterance: SpeechSynthesisUtterance) {
        const timer = this.endWatches.get(utterance);
        if (timer !== undefined) clearTimeout(timer);
        this.endWatches.delete(utterance);
    }

    /** 整段停下时才全部撤掉：只有 cancelPlayback 会走到这里。 */
    private clearWatches() {
        for (const timer of this.startWatches.values()) clearTimeout(timer);
        this.startWatches.clear();
        for (const timer of this.endWatches.values()) clearTimeout(timer);
        this.endWatches.clear();
    }

    private fail(token: number, notice: UiTextId) {
        if (token !== this.generation) return;
        this.cancelPlayback();
        this.update({notice});
    }

    private cancelPlayback() {
        this.generation++;
        this.clearWatches();
        clearTimeout(this.settle);
        this.settle = undefined;
        clearTimeout(this.gap);
        this.gap = undefined;
        // 正在读的和预先排好的都要摘掉回调：cancel() 会给它们各发一次 error。
        const queued = this.utterances.splice(0);
        for (const utterance of queued) {
            utterance.onstart = null;
            utterance.onend = null;
            utterance.onerror = null;
        }
        // 只有确实有东西要撤时才碰引擎。队列空、引擎也没出声时 cancel() 没有任何作用，
        // 却会把引擎（包括页面加载时催枚举的那条样本）拖进一次不必要的销毁路径——第三方
        // SAPI 引擎在 Chrome 里初始化期被无谓调用会 fail-fast 崩掉整个浏览器进程
        // （本机 VOICEVOX SAPI 有 0xC0000409 的崩溃转储，见 docs/design.md 已知坑）。
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
            const synthesis = window.speechSynthesis;
            if (queued.length || synthesis.speaking || synthesis.pending) synthesis.cancel();
        }
        const completion = this.completion;
        this.completion = undefined;
        this.update({playing: false});
        completion?.();
    }
}
