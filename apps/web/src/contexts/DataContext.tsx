import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { type ScheduleImport, type Profile } from "@gophersync/shared";
import { useAuth } from "./AuthContext";
import * as api from "../services/data";
import { loadDemo, persistDemo, demoProfiles } from "../services/demo";
import { errorMessage } from "../lib/storage";
type DataState = api.Snapshot & {
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  importSchedule: (s: ScheduleImport, replace: boolean) => Promise<void>;
  search: (q: string) => Promise<Profile[]>;
  request: (id: string) => Promise<void>;
  respond: (id: string, accept: boolean) => Promise<void>;
  cancel: (id: string) => Promise<void>;
  unfriend: (id: string) => Promise<void>;
  saveProfile: (p: {
    display_name: string;
    username: string;
    discoverable: boolean;
  }) => Promise<void>;
  share: (id: string, v: "private" | "friends") => Promise<void>;
  removeSchedule: (id: string) => Promise<void>;
};
const DataContext = createContext<DataState | null>(null);
export function DataProvider({ children }: { children: ReactNode }) {
  const { user, demo } = useAuth();
  const userId = user!.id;
  const [snapshot, setSnapshot] = useState<api.Snapshot>(() =>
      demo ? loadDemo() : api.emptySnapshot,
    ),
    [loading, setLoading] = useState(!demo),
    [error, setError] = useState<string | null>(null);
  const mounted = useRef(true),
    generation = useRef(0);
  const refresh = useCallback(async () => {
    if (demo) return;
    const current = ++generation.current;
    try {
      const next = await api.fetchSnapshot(userId);
      if (mounted.current && current === generation.current) {
        setSnapshot(next);
        setError(null);
      }
    } catch (e) {
      if (mounted.current && current === generation.current) {
        setSnapshot(api.emptySnapshot);
        setError(errorMessage(e));
      }
    } finally {
      if (mounted.current && current === generation.current) setLoading(false);
    }
  }, [demo, userId]);
  useEffect(() => {
    mounted.current = true;
    void refresh();
    const onFocus = () => {
      void refresh();
    };
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 60000);
    window.addEventListener("focus", onFocus);
    return () => {
      mounted.current = false;
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [refresh]);
  useEffect(() => {
    if (demo) persistDemo(snapshot);
  }, [demo, snapshot]);
  async function mutate(
    real: () => Promise<unknown>,
    local: (s: api.Snapshot) => api.Snapshot,
  ) {
    if (demo) {
      setSnapshot(local);
      return;
    }
    await real();
    await refresh();
  }
  const value: DataState = {
    ...snapshot,
    loading,
    error,
    refresh,
    importSchedule: async (s, replace) => {
      const existing = snapshot.schedules.find(
        (x) => x.ownerId === userId && x.semester === s.semester,
      );
      if (existing && !replace)
        throw new Error("Confirm replacement of your existing semester.");
      await mutate(
        () => api.saveImport(s, replace),
        (old) => ({
          ...old,
          schedules: [
            ...old.schedules.filter((x) => x.id !== existing?.id),
            {
              ...s,
              id: existing?.id ?? crypto.randomUUID(),
              ownerId: userId,
              visibility: existing?.visibility ?? "private",
              importedAt: new Date().toISOString(),
            },
          ],
        }),
      );
    },
    search: async (q) =>
      demo
        ? demoProfiles.filter(
            (p) => p.id !== userId && p.username.startsWith(q.toLowerCase()),
          )
        : api.searchProfiles(q),
    request: async (id) => {
      if (
        snapshot.requests.some((r) =>
          [r.sender_id, r.recipient_id].includes(id),
        ) ||
        snapshot.friendships.some((f) => [f.user_low, f.user_high].includes(id))
      )
        throw new Error("You are already connected or have a pending request.");
      await mutate(
        () => api.sendRequest(id),
        (s) => ({
          ...s,
          requests: [
            ...s.requests,
            {
              id: crypto.randomUUID(),
              sender_id: userId,
              recipient_id: id,
              created_at: new Date().toISOString(),
            },
          ],
        }),
      );
    },
    respond: async (id, accept) => {
      const req = snapshot.requests.find(
        (r) => r.id === id && r.recipient_id === userId,
      );
      if (!req) throw new Error("Only the recipient can respond.");
      await mutate(
        () => api.respondRequest(id, accept),
        (s) => ({
          ...s,
          requests: s.requests.filter((r) => r.id !== id),
          friendships: accept
            ? [
                ...s.friendships,
                {
                  user_low: [req.sender_id, userId].sort()[0],
                  user_high: [req.sender_id, userId].sort()[1],
                  created_at: new Date().toISOString(),
                },
              ]
            : s.friendships,
        }),
      );
    },
    cancel: async (id) =>
      mutate(
        () => api.cancelRequest(id),
        (s) => ({ ...s, requests: s.requests.filter((r) => r.id !== id) }),
      ),
    unfriend: async (id) =>
      mutate(
        () => api.removeFriend(userId, id),
        (s) => ({
          ...s,
          friendships: s.friendships.filter(
            (f) => ![f.user_low, f.user_high].includes(id),
          ),
          schedules: s.schedules.filter((x) => x.ownerId !== id),
        }),
      ),
    saveProfile: async (p) =>
      mutate(
        () => api.updateProfile(userId, p),
        (s) => ({
          ...s,
          discoverable: p.discoverable,
          profiles: s.profiles.map((x) =>
            x.id === userId ? { ...x, ...p } : x,
          ),
        }),
      ),
    share: async (id, v) =>
      mutate(
        () => api.updateSharing(id, v),
        (s) => ({
          ...s,
          schedules: s.schedules.map((x) =>
            x.id === id ? { ...x, visibility: v } : x,
          ),
        }),
      ),
    removeSchedule: async (id) =>
      mutate(
        () => api.deleteSchedule(id),
        (s) => ({ ...s, schedules: s.schedules.filter((x) => x.id !== id) }),
      ),
  };
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}
export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error("DataProvider missing");
  return ctx;
}
