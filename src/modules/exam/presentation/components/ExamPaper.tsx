import type {TranslationCatalog} from "../../../../shared/kernel/text-types";
import {JapaneseText, TextSegments} from "../../../../presentation/components/JapaneseText";
import {useUi} from "../../../../presentation/StudyContext";
import {type ExamItem, sectionHeading} from "../data/exam-items";

/** 真题卷面全是日语，题干选项里不会引用译文。 */
const noTexts: TranslationCatalog = {};

/** 左边的卷面：大题、指示，読解时还有文章或配图。 */
export function ExamSheetText({item}: { item: ExamItem }) {
    const {section, instruction} = item;
    return <article className="paper-text" id={section.id}>
        <header>
            <h2 lang="ja" translate="no">{sectionHeading(section)}</h2>
            {instruction && <p><JapaneseText text={instruction}/></p>}
        </header>
        {section.body?.map((paragraph, index) => <p className="passage-text" key={index}><JapaneseText text={paragraph}/></p>)}
        {section.image && <img src={section.image} alt={sectionHeading(section)}/>}
    </article>;
}

/** 右边的一道题：题干、选项；对过答案后标出对错。 */
export function ExamQuestionView({item, answer, open, disabled, onAnswer}: {
    item: ExamItem;
    answer: number | undefined;
    /** 已经揭晓答案（单题核对过，或整卷交了）。 */
    open: boolean;
    disabled: boolean;
    onAnswer: (value: number) => void;
}) {
    const t = useUi();
    const {question, section} = item;
    const siblings = section.module === "reading" ? section.questions : [];
    return <div id={question.id}>
        {siblings.length > 1 && <p className="hint">{t("ui.passageQuestions", {total: siblings.length, n: siblings.indexOf(question) + 1})}</p>}
        <h3 className="exam-prompt"><i>{question.number}</i><span>
            {question.prompt.map((segment, index) => <span className="prompt-line" key={index}>
                <TextSegments segments={[segment]} catalog={noTexts} imageAlt={`${question.number}番の図`}/>
            </span>)}
        </span></h3>
        <div className="choices">
            {question.options.map((option, index) => <button key={index} type="button" aria-pressed={answer === index} disabled={disabled || open}
                                                             className={!open ? undefined : question.answer.includes(index) ? "is-key" : answer === index ? "is-miss" : undefined}
                                                             onClick={() => onAnswer(index)}>
                <i>{index + 1}</i><span><TextSegments segments={option} catalog={noTexts} imageAlt={`選択肢${index + 1}`}/></span>
            </button>)}
        </div>
    </div>;
}
