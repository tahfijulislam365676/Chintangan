import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** true only after hydration; avoids setState-in-effect. */
export function useMounted() {
    return useSyncExternalStore(
        subscribe,
        () => true,
        () => false,
    );
}
