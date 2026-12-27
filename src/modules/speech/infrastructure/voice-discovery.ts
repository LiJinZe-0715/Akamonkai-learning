/**
 * 等浏览器把声音列表交出来。
 *
 * 手机往往在页面已经打开之后才绑定 TTS 引擎：一个 `voiceschanged` 监听器加一个定时器
 * 远远不够。页面先留一小段宽限期，之后才判定列表为空，并继续轮询一段时间；标签页回到
 * 前台或读者点一下页面时，都会重新检查。
 *
 * 空列表时还要唤醒引擎：Chrome for Android 只有在有人要求引擎开口后才枚举声音。
 * 但这条静音探针只能在「一个声音都还没报上来」时发，列表到齐后绝不再发——否则它会被
 * 排进下一次朗读的前面，甚至会卡住队列（见 docs/design.md 已知坑）。
 */
const voiceGraceMs = 2500;
const voicePollMs = 800;
const voiceSearchMs = 20000;
/** 空列表时唤醒引擎的节流：同一段时间里不必反复催。 */
const warmUpIntervalMs = 4000;
/** 有些引擎把 `lang` 留空，所以明确指定语言，不能碰运气。 */
const fallbackLang = "ja-JP";

export interface VoiceDiscoveryHost {
    /** 重新读取引擎的声音列表，并据此更新对外状态。 */
    sync(): void;
    /** 引擎是否已经报出过声音（包括非日语声音）。 */
    reported(): boolean;
    /** 是否正在朗读：朗读期间不发静音探针。 */
    playing(): boolean;
    /** 等待超时仍没有声音时，把设备状态落到「空列表」。 */
    empty(): void;
    /** Android 壳：声音由原生报出，不需要也收不到静音探针的回应。 */
    nativeBridge(): boolean;
}

export class VoiceDiscovery {
    private grace?: ReturnType<typeof setTimeout>;
    private poll?: ReturnType<typeof setInterval>;
    private watchers: Array<() => void> = [];
    /** 上次催引擎报出声音列表的时间。 */
    private warmedAt = 0;

    constructor(private readonly host: VoiceDiscoveryHost) {
    }

    /** 只在「一个声音都还没报上来」时调用；列表到齐后调用方不应再调。 */
    warmUp() {
        if (this.host.nativeBridge()) return;
        if (Date.now() - this.warmedAt < warmUpIntervalMs) return;
        this.nudge();
    }

    /** 开始等待声音列表：宽限期、轮询窗口，以及回前台 / 点页面时的立即重查。 */
    watch() {
        this.stop();
        this.grace = setTimeout(() => {
            this.grace = undefined;
            this.host.sync();
            // 只报出非日语声音，说明引擎已经应答过：继续
            // 盯着只会让读者白等完整个搜索窗口。
            if (this.host.reported()) return;
            // 还没有结果：判定空列表之前再唤醒一次引擎。
            this.warmUp();
            this.host.empty();
        }, voiceGraceMs);
        const deadline = Date.now() + voiceSearchMs;
        this.poll = setInterval(() => {
            if (this.host.reported() || Date.now() > deadline) {
                this.stopPolling();
                return;
            }
            this.host.sync();
            if (this.host.reported()) this.stopPolling();
        }, voicePollMs);
        const wake = () => {
            if (this.host.reported()) return;
            this.host.sync();
            if (!this.host.reported()) this.warmUp();
        };
        this.on(window, "focus", wake);
        this.on(window, "pointerdown", wake);
        if (typeof document !== "undefined") this.on(document, "visibilitychange", wake);
    }

    /** 停止等待并摘掉全部监听；不碰引擎。 */
    stop() {
        clearTimeout(this.grace);
        this.grace = undefined;
        this.stopPolling();
        this.watchers.splice(0).forEach(detach => detach());
    }

    private stopPolling() {
        if (this.poll === undefined) return;
        clearInterval(this.poll);
        this.poll = undefined;
    }

    /** 送一条读不出声的样本，让引擎报出声音列表。 */
    private nudge() {
        if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
        if (this.host.playing()) return;
        this.warmedAt = Date.now();
        try {
            const utterance = new window.SpeechSynthesisUtterance(" ");
            utterance.volume = 0;
            utterance.lang = fallbackLang;
            utterance.onerror = () => {
                // 被浏览器按「没有用户手势」挡下了：这次没催动引擎，允许稍后再试。
                this.warmedAt = 0;
            };
            window.speechSynthesis.speak(utterance);
        } catch {
            this.warmedAt = 0;
        }
    }

    private on(target: EventTarget, name: string, listener: () => void) {
        if (typeof target?.addEventListener !== "function") return;
        target.addEventListener(name, listener, {passive: true});
        this.watchers.push(() => target.removeEventListener(name, listener));
    }
}
