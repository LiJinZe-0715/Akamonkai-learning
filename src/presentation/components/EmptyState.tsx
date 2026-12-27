import type {ReactNode} from "react";
import {Akabeko} from "./Akabeko";

/** 空白页：没有内容、没有搜索结果、找不到课。加载中和出错不用它——那两种情况不该有只牛在笑。 */
export function EmptyState({role, children}: { role?: "status" | "alert"; children: ReactNode }) {
    return <div className="blank" role={role}><Akabeko/>{children}</div>;
}
