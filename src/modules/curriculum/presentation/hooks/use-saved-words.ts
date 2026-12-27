import {useEffect, useMemo, useState} from "react";
import {savedWordIds} from "../../../learning-progress/public";
import type {WordCard} from "../../../vocabulary/presentation/index";
import {useProgress, useServices} from "../../../../presentation/StudyContext";
import {type Lesson, lessonIdOfWord, lessonWords} from "../../public";

/**
 * 生词本里的词。学习记录只存词的 id，写法和译文要回到它那一课里取。
 * 教材里已经没有的词直接跳过，记录本身不动。
 */
export function useSavedWords() {
    const services = useServices();
    const progress = useProgress();
    const ids = useMemo(() => savedWordIds(progress), [progress]);
    const [lessons, setLessons] = useState<ReadonlyMap<string, Lesson>>(new Map());
    const [settled, setSettled] = useState<string | null>(null);
    const [failed, setFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const wanted = [...new Set(ids.map(id => lessonIdOfWord(id) ?? ""))].filter(Boolean).sort().join("|");
    useEffect(() => {
        let active = true;
        const lessonIds = wanted ? wanted.split("|") : [];
        void Promise.allSettled(lessonIds.map(id => services.curriculum.lesson(id))).then(outcomes => {
            if (!active) return;
            const loaded = outcomes.flatMap(outcome => outcome.status === "fulfilled" ? [outcome.value] : []);
            setLessons(new Map(loaded.map(lesson => [lesson.id, lesson])));
            // 读到一部分就先用着；一课都没读到才算失败（多半是断网）。
            setFailed(lessonIds.length > 0 && !loaded.length);
            setSettled(wanted);
        });
        return () => {
            active = false;
        };
    }, [services, wanted, attempt]);
    const cards = useMemo<WordCard[]>(() => {
        const found = new Map([...lessons.values()].flatMap(lesson =>
            lessonWords(lesson.modules).map(word => [word.id, {word, texts: lesson.texts, lessonId: lesson.id}] as const)));
        return ids.flatMap(id => found.get(id) ?? []);
    }, [ids, lessons]);
    return {
        cards, failed,
        loading: ids.length > 0 && settled === null,
        retry: () => {
            setFailed(false);
            setSettled(null);
            setAttempt(count => count + 1);
        },
    };
}
