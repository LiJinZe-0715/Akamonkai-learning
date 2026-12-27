import {Fragment, useEffect, useMemo, useState} from "react";
import {EmptyState} from "../../../../presentation/components/EmptyState";
import {JapaneseText, plainJapanese} from "../../../../presentation/components/JapaneseText";
import {ListenButton} from "../../../../presentation/components/ListenButton";
import {Prose} from "../../../../presentation/components/Prose";
import {clampPosition, JumpTo, Meter, Stage, StepFoot, type StepProps} from "../../../../presentation/components/Stage";
import {useSpeaker} from "../../../../presentation/components/use-speaker";
import {VoiceMenu} from "../../../../presentation/components/VoiceMenu";
import {TranslatedText, useServices, useUi} from "../../../../presentation/StudyContext";
import type {Article} from "../../public";
import {GroupHead} from "../components/GroupHead";
import {Recording} from "../components/Recording";

/** 课文这一步：整篇连着读，点哪一句就讲哪一句。 */
export function ArticleStep({articles, texts, lessonId, position, onMove, onFinish}: StepProps & { articles: readonly Article[] }) {
    const t = useUi();
    const services = useServices();
    const at = clampPosition(position, articles.length);
    const article = articles[at] as Article | undefined;
    const {say} = useSpeaker();
    const [picked, setPicked] = useState<number | null>(null);
    useEffect(() => setPicked(null), [article]);
    // 句子跨段落连续编号，点中的是第几句。
    const paragraphs = useMemo(() => {
        let next = 0;
        return (article?.paragraphs ?? []).map(paragraph => ({
            paragraph, sentences: paragraph.sentences.map(sentence => ({sentence, index: next++})),
        }));
    }, [article]);
    if (!article) return <EmptyState><p>{t("ui.readingEmpty")}</p></EmptyState>;
    const sentences = paragraphs.flatMap(entry => entry.sentences.map(item => item.sentence));
    const current = picked === null ? undefined : sentences[picked];
    const pick = (index: number) => {
        setPicked(index);
        say("sentence-" + index, sentences[index].text, {lessonId, quiet: true});
    };
    const move = (delta: 1 | -1) => at + delta >= 0 && at + delta < articles.length && onMove(at + delta);
    const whole = services.reading.articleText(article);
    return <Stage kind="article" screen={article.id} onSwipe={move} face={<>
        <Meter position={at} total={articles.length}/>
        <h2 className="point"><JapaneseText text={article.title}/></h2>
        {article.introductionId && <p className="gist"><Prose id={article.introductionId} catalog={texts}/></p>}
        <Recording src={article.audio}/>
        <div className={"sentence-note" + (current ? " is-picked" : "")} role="status">
            {current ? <>
                <JapaneseText text={current.text}/>
                <p>{current.translationId ? <TranslatedText id={current.translationId} catalog={texts}/> : t("ui.noTranslation")}</p>
                {current.analysisId && <p className="sentence-analysis"><Prose id={current.analysisId} catalog={texts} lines/></p>}
            </> : <p>{t("ui.pickSentence")}</p>}
        </div>
        <JumpTo label={t("ui.jumpTo")} position={at} onMove={onMove}
                labels={articles.map((item, index) => `${index + 1}. ${plainJapanese(item.title)}`)}/>
        <div className="face-tools">
            <ListenButton text={article.title} lines={[{text: whole, lessonId}]} label={t("ui.readWhole")} join/>
            <VoiceMenu/>
        </div>
    </>} foot={<StepFoot position={at} total={articles.length} onMove={onMove} onFinish={onFinish}/>}>
        <article className="passage" id={article.id}>
            {paragraphs.map(({paragraph, sentences: items}) => <Fragment key={paragraph.id}>
                <GroupHead section={paragraph.section} group={paragraph.group}/>
                <p>
                    {paragraph.role && <b className="role" lang="ja" translate="no">{paragraph.role}</b>}
                    {items.map(({sentence, index}) => <span key={index} role="button" tabIndex={0} className="sentence"
                                                            aria-pressed={picked === index} onClick={() => pick(index)}
                                                            onKeyDown={event => {
                                                                if (event.key !== "Enter" && event.key !== " ") return;
                                                                event.preventDefault();
                                                                pick(index);
                                                            }}><JapaneseText text={sentence.text}/></span>)}
                </p>
            </Fragment>)}
        </article>
    </Stage>;
}
