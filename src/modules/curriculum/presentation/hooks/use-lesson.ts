import {useEffect, useState} from "react";
import type {Lesson, LessonSummary} from "../../public";
import {useServices} from "../../../../presentation/StudyContext";

/** 读一课的内容。换课时上一课的内容不算数，读到新的之前一直是 null。 */
export function useLesson(summary: LessonSummary) {
    const services = useServices();
    const [lesson, setLesson] = useState<Lesson | null>(null);
    const [failed, setFailed] = useState<string | null>(null);
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        let active = true;
        services.curriculum.lesson(summary.id).then(data => {
            if (active) setLesson(data);
        }).catch(() => {
            if (active) setFailed(summary.id);
        });
        return () => {
            active = false;
        };
    }, [services, summary.id, attempt]);
    return {
        lesson: lesson?.id === summary.id ? lesson : null,
        failed: failed === summary.id,
        retry: () => {
            setFailed(null);
            setAttempt(count => count + 1);
        },
    };
}
