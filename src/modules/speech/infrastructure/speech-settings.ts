import {clampSpeechPause, clampSpeechRate, speechPause, speechRate} from "../domain/rate";

/** 读者所选声音、语速、句间停顿与逐角色声音设置。 */
export interface SpeechSettings {
    voiceURI?: string;
    rate?: number;
    pause?: number;
    roles?: Record<string, string>;
}

const storageKey = "akamonkai-speech-v1";

/** 逐角色配置只留字符串值：存储被别的脚本写坏时不让奇怪的值流进下拉框。 */
function readRoles(value: unknown): Record<string, string> {
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    const roles: Record<string, string> = {};
    for (const [key, id] of Object.entries(value))
        if (typeof id === "string") roles[key] = id;
    return roles;
}

/** 读取本机保存的朗读设置；读不到或结构不对时回落到默认值。 */
export function loadSpeechSettings(): SpeechSettings {
    try {
        const saved = JSON.parse(window.localStorage.getItem(storageKey) || "{}");
        if (saved && typeof saved === "object" && !Array.isArray(saved)) {
            return {
                voiceURI: typeof saved.voiceURI === "string" ? saved.voiceURI : undefined,
                rate: typeof saved.rate === "number" ? clampSpeechRate(saved.rate) : speechRate.default,
                pause: typeof saved.pause === "number" ? clampSpeechPause(saved.pause) : speechPause.default,
                roles: readRoles(saved.roles),
            };
        }
    } catch { /* 偏好设置无效或读不到时用默认值。 */
    }
    return {rate: speechRate.default, pause: speechPause.default};
}

/** 写回朗读设置；失败（隐私模式、配额满）返回 false，由调用方提示。 */
export function saveSpeechSettings(settings: SpeechSettings): boolean {
    try {
        window.localStorage.setItem(storageKey, JSON.stringify(settings));
        return true;
    } catch {
        return false;
    }
}
