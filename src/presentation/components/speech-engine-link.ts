import type {UiTextId} from "../../modules/localization/public";
import {speechGuideHref} from "../router";

/**
 * 怎么给设备装上日语声音。
 *
 * 页面不自带、也不启动任何引擎，只读系统已经报出来的声音。各平台缺日语的
 * 原因不同——手机通常根本没有日语 TTS 引擎，Windows 则自带一个听着很机械的
 * ——所以各有各的安装方式。
 *
 * 链接写成空字符串就不会在页面上生成按钮，撤下的链接不会变成死链。
 */
// 两个引擎包都放在自己仓库的 voice release：上游 TTS-Japanese 把 tag 从 1.0 改成 latest，
// 写死别人的 tag 会毫无征兆地变成 404；这里的标签由本项目自己保管，不会再被动到。
// 换安卓引擎包时，要同时改 android/app/build.gradle 的 ENGINE_APK_SHA256 并重新打包 App。
export const androidEngineUrl = "https://github.com/LiJinZe-0715/Akamonkai-learning/releases/download/voice/VoiceVox_TTS.apk";
export const windowsEngineUrl = "https://github.com/LiJinZe-0715/Akamonkai-learning/releases/download/voice/VoicevoxSapiSetup.exe";

/** 把下载变成可用声音的操作指引。 */
export const engineGuideHref = speechGuideHref;

/** 手机端：Android 壳，或在手机浏览器里打开的网站。 */
export function phoneClient(): boolean {
    if (typeof window === "undefined") return false;
    if ("AndroidSpeech" in window) return true;
    return typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

/** Windows 桌面：唯一能把系统声音换成更好一个的平台。 */
export function desktopClient(): boolean {
    if (phoneClient()) return false;
    return typeof navigator !== "undefined" && /Windows/i.test(navigator.userAgent);
}

/** Android 的「文字转语音」设置页：装引擎、选默认、下语音包都在这里。 */
export function openTtsSettings(): void {
    const bridge = (window as { akamonkaiAndroid?: { openTtsSettings(): void } }).akamonkaiAndroid;
    if (bridge?.openTtsSettings) {
        bridge.openTtsSettings();
        return;
    }
    // 手机浏览器没有桥，交给系统：Chrome 认 intent: 协议。
    window.location.href = "intent:#Intent;action=com.android.settings.TTS_SETTINGS;end";
}

/** 只有 Android 才有这一页。 */
export function ttsSettingsAvailable(): boolean {
    if (typeof window === "undefined") return false;
    if ("akamonkaiAndroid" in window) return true;
    return typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);
}

/** 壳暴露的安装入口；没有桥（或老版本壳）时为空。 */
function installBridge(): { installEngine(): void } | null {
    if (typeof window === "undefined") return null;
    const bridge = (window as { akamonkaiAndroid?: { installEngine?: () => void } }).akamonkaiAndroid;
    return typeof bridge?.installEngine === "function" ? bridge as { installEngine(): void } : null;
}

/**
 * 能不能让壳自己下载并安装引擎。
 *
 * 壳里（`akamonkaiAndroid` 由 native-bridge.js 注入）不用把用户送去浏览器：壳自己下、
 * 下完直接拉起系统安装器，手机上也不会留下安装包。手机浏览器里没有桥，只能给链接。
 */
export function engineInstallInAppAvailable(): boolean {
    return installBridge() !== null;
}

/** 请壳开始装引擎；返回 false 表示这里没有桥，调用方应改用链接。 */
export function installEngine(): boolean {
    const bridge = installBridge();
    if (!bridge) return false;
    bridge.installEngine();
    return true;
}

/** 这台设备该给哪种安装方式；没有合适的就什么都不给。 */
export function engineOffer(): { url: string; label: UiTextId } | null {
    if (phoneClient()) return androidEngineUrl ? {url: androidEngineUrl, label: "ui.downloadEngineAndroid"} : null;
    if (desktopClient()) return windowsEngineUrl ? {url: windowsEngineUrl, label: "ui.downloadEngineWindows"} : null;
    return null;
}
