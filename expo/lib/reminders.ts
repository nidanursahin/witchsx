// The daily horoscope notification and the member's on/off choice for it.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useSyncExternalStore } from "react";

import { defineNotifications } from "./os/notifications";

export const reminders = defineNotifications({
  burc: { label: "Günlük burç yorumu", interruption: "active" },
});

const KEY = "witch.daily-horoscope";
let enabled = true;
let loaded = false;
const listeners = new Set<() => void>();

export function setDailyReminder(next: boolean): void {
  enabled = next;
  listeners.forEach((l) => l());
  AsyncStorage.setItem(KEY, next ? "1" : "0").catch(() => {});
}

export function useDailyReminder(): boolean {
  const value = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => enabled,
    () => enabled,
  );
  useEffect(() => {
    if (loaded) return;
    loaded = true;
    AsyncStorage.getItem(KEY)
      .then((stored) => {
        if (stored === "0") {
          enabled = false;
          listeners.forEach((l) => l());
        }
      })
      .catch(() => {});
  }, []);
  return value;
}
