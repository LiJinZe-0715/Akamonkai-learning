import {useState} from "react";
import {useFeedback, useServices} from "../StudyContext";
import type {SpeechLine} from "../../modules/speech/public";
import {pauseMediaOutput} from "../single-audio";

interface SayOptions {
    role?: string;
    lessonId?: string;
    /** 把几行当成一整段连读，而不是每行一句。 */
    join?: boolean;
    /** 翻卡片时顺带读一声：读不了就算了，不弹提示打断。 */
    quiet?: boolean;
}

/**
 * 一处朗读：记住正在读的是哪一条，再点同一条就停。
 * key 由调用方起，同一处里不重复即可。
 */
export function useSpeaker() {
    const services = useServices();
    const {setNotice} = useFeedback();
    const [playing, setPlaying] = useState<string | null>(null);
    const say = (key: string, content: string | SpeechLine[], {role, lessonId, join, quiet}: SayOptions = {}) => {
        // 换了一条以后，上一条的「读完了」不能把新的这条标成停止。
        const done = () => setPlaying(current => current === key ? null : current);
        const started = typeof content === "string"
            ? services.speech.speak(content, done, {role, lessonId})
            : services.speech.play(content, done, {join});
        setPlaying(started ? key : null);
        // 确认能读之后才让录音让位：声音列表还没到齐、引擎不可用时这里什么也没起播，
        // 先把录音掐掉只会留下「录音停了、朗读没响」。
        if (started) pauseMediaOutput();
        else if (!quiet) setNotice("ui.speechUnavailable");
    };
    const stop = () => {
        services.speech.stop();
        setPlaying(null);
    };
    const toggle = (key: string, content: string | SpeechLine[], options?: SayOptions) =>
        playing === key ? stop() : say(key, content, options);
    return {playing, say, stop, toggle};
}
