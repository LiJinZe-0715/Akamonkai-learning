import type {Progress} from "../domain/progress";
import type {ImportOutcome, ProgressTransferUseCases, ProgressUseCases} from "./contracts";
import type {ProgressFileStore} from "./ports";

/**
 * 导入体积上限。
 *
 * 进度文件正常只有几十 KB，这个上限只是为了挡住「选错了文件」。它必须高于导出可能产生的
 * 最大体积，否则用户会拿到一份自己导不回来的备份：全部 7516 个词都收藏且掌握、236 课都有
 * 测验成绩、每课 6 关游戏都打过时，紧凑序列化约 1.5 MB。留出近 5 倍余量，内容再翻一倍也够。
 * 与 Android 壳的 10 MB 上限（MainActivity / native-bridge）也留有距离，网页端导出的文件在壳里同样能导。
 */
const maxImportBytes = 8_000_000;

export class ProgressTransferService implements ProgressTransferUseCases {
    constructor(private readonly progress: ProgressUseCases, private readonly files: ProgressFileStore) {
    }

    export(progress: Progress): void {
        this.files.download(this.progress.export(progress));
    }

    exportRecovery(): void {
        const original = this.progress.recovery();
        if (original !== undefined) this.files.download(original, "akamonkai-progress-recovery.json");
    }

    async import(file: unknown, existing: Progress | (() => Progress)): Promise<ImportOutcome> {
        let serialized: string;
        try {
            if (this.files.size(file) > maxImportBytes) return {status: "invalid-file", reason: "too-large"};
            serialized = await this.files.read(file);
        } catch {
            // 选中的不是文件，或者读的过程中断了：对用户都是「这份文件打不开」。
            return {status: "invalid-file", reason: "unreadable"};
        }
        try {
            return {
                status: "imported",
                progress: this.progress.import(serialized, typeof existing === "function" ? existing() : existing)
            };
        } catch {
            // 能打开但不是本应用的备份：JSON 语法坏了，或者字段校验没过。
            // 这里不退化成抛异常——导入是用户操作，失败只该换一句提示，不该炸页面。
            return {status: "invalid-file", reason: "not-progress"};
        }
    }
}
