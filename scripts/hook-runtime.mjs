/**
 * 手写的最小 React hooks 运行时：数组当槽位，手动重放 render。
 *
 * 不引 jsdom，用来在纯 Node 里按真实挂载/重渲染/副作用时序验证 hook 行为。
 * 每个用例自建一份，互不影响；用例结束前登记 `context.cleanup(runtime.cleanup)`。
 */
export function createReactRuntime() {
    const slots = [];
    const effects = [];
    let cursor = 0;
    const changed = (before, after) => !before || after.some((value, index) => !Object.is(value, before[index]));

    const runtime = {
        reset() {
            cursor = 0;
            effects.length = 0;
        },
        flush() {
            effects.splice(0).forEach(effect => effect());
        },
        cleanup() {
            slots.forEach(slot => slot?.cleanup?.());
        },
        slots,
        react: {
            useState(initial) {
                const index = cursor++;
                if (!(index in slots)) slots[index] = typeof initial === "function" ? initial() : initial;
                return [slots[index], value => {
                    slots[index] = typeof value === "function" ? value(slots[index]) : value;
                }];
            },
            useRef(initial) {
                const index = cursor++;
                return (slots[index] ??= {current: initial});
            },
            useMemo(factory, dependencies) {
                const index = cursor++;
                if (changed(slots[index]?.dependencies, dependencies)) slots[index] = {dependencies, value: factory()};
                return slots[index].value;
            },
            useCallback(callback, dependencies) {
                return runtime.react.useMemo(() => callback, dependencies);
            },
            useEffect(effect, dependencies) {
                const index = cursor++;
                if (!changed(slots[index]?.dependencies, dependencies)) return;
                effects.push(() => {
                    slots[index]?.cleanup?.();
                    slots[index] = {dependencies, cleanup: effect()};
                });
            },
        },
    };
    runtime.react.useLayoutEffect = runtime.react.useEffect;
    return runtime;
}
