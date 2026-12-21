// The signed-in member, their memberships and what each reading costs them; one copy shared by every screen.
import { useEffect, useSyncExternalStore } from "react";

import { getMe, type GetMeOutput } from "./api.gen";

interface MeState {
  me: GetMeOutput | null;
  loading: boolean;
  failed: boolean;
}

let state: MeState = { me: null, loading: false, failed: false };
const listeners = new Set<() => void>();

function set(next: Partial<MeState>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

export async function refreshMe(): Promise<void> {
  set({ loading: true, failed: false });
  try {
    set({ me: await getMe(), loading: false });
  } catch {
    set({ loading: false, failed: true });
  }
}

export function clearMe(): void {
  set({ me: null, loading: false, failed: false });
}

export function useMe(): MeState {
  const snapshot = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
  useEffect(() => {
    if (!state.me && !state.loading && !state.failed) void refreshMe();
  }, []);
  return snapshot;
}
