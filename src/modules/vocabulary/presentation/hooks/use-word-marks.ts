import {useProgress, useProgressActions, useServices} from "../../../../presentation/StudyContext";

/** 生词本和「已掌握」的读写。都写成「标成想要的样子」，连点两下不会变回去。 */
export function useWordMarks() {
    const services = useServices();
    const {words} = useProgress();
    const {updateProgress} = useProgressActions();
    const mark = (id: string, marks: { saved?: boolean; mastered?: boolean }) =>
        void updateProgress(latest => services.progress.setMark(latest, id, marks));
    return {
        saved: (id: string) => !!words[id]?.saved,
        mastered: (id: string) => !!words[id]?.mastered,
        /** 没记住：收进生词本。 */
        forget: (id: string) => mark(id, {saved: true, mastered: false}),
        /** 记住了，从生词本里拿走。 */
        remember: (id: string) => mark(id, {saved: false, mastered: true}),
        setSaved: (id: string, saved: boolean) => mark(id, saved ? {saved, mastered: false} : {saved}),
        setMastered: (id: string, mastered: boolean) => mark(id, {mastered}),
    };
}
