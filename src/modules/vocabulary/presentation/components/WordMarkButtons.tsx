import {Icon} from "../../../../presentation/components/Icon";
import {useUi} from "../../../../presentation/StudyContext";
import type {Word} from "../../public";
import {useWordMarks} from "../hooks/use-word-marks";

/** 收进生词本、标成已掌握。 */
export function WordMarkButtons({word}: { word: Pick<Word, "id" | "word"> }) {
    const t = useUi();
    const marks = useWordMarks();
    const saved = marks.saved(word.id), mastered = marks.mastered(word.id);
    return <>
        <button type="button" className="say" aria-pressed={saved}
                aria-label={t(saved ? "ui.unsave" : "ui.save") + " " + word.word}
                title={t(saved ? "ui.unsave" : "ui.save")}
                onClick={() => marks.setSaved(word.id, !saved)}><Icon name="star"/></button>
        <button type="button" className="say is-mastered" aria-pressed={mastered}
                aria-label={t(mastered ? "ui.unmaster" : "ui.master") + " " + word.word}
                title={t(mastered ? "ui.unmaster" : "ui.master")}
                onClick={() => marks.setMastered(word.id, !mastered)}><Icon name="check"/></button>
    </>;
}
