import type {GameWord} from "../../public";
import type {GameRecord} from "../../../learning-progress/public";
import {EmptyState} from "../../../../presentation/components/EmptyState";
import {FocusHeader} from "../../../../presentation/components/FocusHeader";
import {gameHref, learnHref} from "../../../../presentation/router";
import {useUi} from "../../../../presentation/StudyContext";
import {GameStars} from "./GameStars";

/** 关卡列表：纯渲染，数据由 WordGameScreen 取好传进来。 */
export function GameLobby({bookTitle, lessonTitle, lessonId, stages, records}: {
    bookTitle: string;
    lessonTitle: string;
    lessonId: string;
    stages: readonly (readonly GameWord[])[];
    records: readonly (GameRecord | undefined)[];
}) {
    const t = useUi();
    return <>
        <FocusHeader href={learnHref(lessonId, "words")} leave={t("ui.gameBackToWords")} title={lessonTitle}/>
        <div className="game-lobby">
            <header>
                <p lang="ja" translate="no">{bookTitle}</p>
                <h2>{t("ui.wordGame")}</h2>
                <ul className="game-rules">
                    <li>{t("ui.gameRule1")}</li>
                    <li>{t("ui.gameRule2")}</li>
                    <li>{t("ui.gameRule3")}</li>
                </ul>
            </header>
            {stages.length === 0 ? <EmptyState><p>{t("ui.empty")}</p></EmptyState> : <div className="game-stages">
                {stages.map((words, index) => {
                    const n = index + 1;
                    const record = records[index];
                    return <a key={n} className="game-stage" href={gameHref(lessonId, n)}>
                        <b>{t("ui.gameStage", {n})}</b>
                        <span className="game-stage-range" lang="ja" translate="no">{words[0].word}〜{words[words.length - 1].word}</span>
                        <span className="hint">{t("ui.wordCount", {count: words.length})}</span>
                        <GameStars count={record?.stars ?? 0}/>
                        <span className={record ? "game-stage-best" : "hint"}>
                            {record ? t("ui.gameBest", {score: record.best}) : t("ui.gameNotPlayed")}
                        </span>
                    </a>;
                })}
            </div>}
        </div>
    </>;
}
