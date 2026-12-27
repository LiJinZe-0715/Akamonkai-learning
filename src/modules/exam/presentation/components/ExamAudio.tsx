import {useEffect, useRef} from "react";

/** 全卷一条音轨、一个播放器：聴解里换题不断，离开聴解就暂停。 */
export function ExamAudio({src, active}: { src: string; active: boolean }) {
    const player = useRef<HTMLAudioElement>(null);
    useEffect(() => {
        if (!active) player.current?.pause();
    }, [active]);
    return <div className="listening" hidden={!active}>
        <audio ref={player} controls preload="metadata" src={src} aria-label="聴解"/>
    </div>;
}
