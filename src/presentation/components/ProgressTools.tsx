import {useEffect, useRef, useState} from "react";
import {useUi} from "../StudyContext";
import {useProgressTools} from "../shell/use-progress-tools";

/** 清空学习记录：先说清后果、建议先导出，再点一次「确认清空」才动手。 */
function ClearProgress({onConfirm}: { onConfirm: () => Promise<void> }) {
    const t = useUi();
    const [confirming, setConfirming] = useState(false);
    const [busy, setBusy] = useState(false);
    const panel = useRef<HTMLDivElement>(null);
    // 确认区在页面最底部，展开后滚到看得见的位置，免得按钮落在屏幕外。
    useEffect(() => {
        if (confirming) panel.current?.scrollIntoView({behavior: "smooth", block: "nearest"});
    }, [confirming]);
    if (!confirming)
        return <button type="button" className="ghost is-danger" onClick={() => setConfirming(true)}>{t("ui.clearProgress")}</button>;
    return <div ref={panel} className="clear-progress" role="alertdialog" aria-labelledby="clear-progress-warning">
        <p id="clear-progress-warning">{t("ui.clearProgressWarning")}</p>
        <div className="row">
            <button type="button" className="main" disabled={busy} onClick={async () => {
                setBusy(true);
                try {
                    await onConfirm();
                } finally {
                    setBusy(false);
                    setConfirming(false);
                }
            }}>{t("ui.clearProgressConfirm")}</button>
            <button type="button" className="ghost" disabled={busy} onClick={() => setConfirming(false)}>{t("ui.cancel")}</button>
        </div>
    </div>;
}

/** 学习记录的导出、导入与清空。记录只存在本机，换设备前要自己带走。 */
export function ProgressTools() {
    const t = useUi();
    const {exportProgress, exportRecovery, hasRecovery, importFile, clearAll} = useProgressTools();
    return <div className="progress-tools">
        <p>{t("ui.localOnly")}</p>
        <div className="row">
            <button type="button" className="ghost" onClick={exportProgress}>{t("ui.export")}</button>
            <label className="ghost file-button">{t("ui.import")}<input type="file" accept=".json,application/json"
                                                                  onChange={async e => {
                                                                      const file = e.target.files?.[0];
                                                                      if (!file) return;
                                                                      const input = e.currentTarget;
                                                                      try {
                                                                          await importFile(file);
                                                                      } finally {
                                                                          input.value = "";
                                                                      }
                                                                  }}/></label>
            {hasRecovery && <button type="button" className="ghost" onClick={exportRecovery}>{t("ui.exportRecovery")}</button>}
        </div>
        <ClearProgress onConfirm={clearAll}/>
    </div>;
}
