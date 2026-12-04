import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useRef, useState } from "react";
import { cacheKeys } from "@/services/cachedResources";
import { invalidateCached } from "@/services/resourceCache";
import { sessionAPI } from "@/services/sessionAPI";
import {
  type MattSession,
  type MattAction,
  transition,
} from "@/services/mattWorkout";

export function useMattSession(username: string) {
  const key = "matt:session:" + username;
  const latest = useRef<MattSession | null>(null);
  const chain = useRef(Promise.resolve());
  const active = useRef(true);
  const [session, setSession] = useState<MattSession | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    active.current = true;
    let current = true;
    AsyncStorage.getItem(key)
      .then((raw) => {
        if (current && raw) {
          latest.current = JSON.parse(raw);
          setSession(latest.current);
        }
        if (current) setReady(true);
      })
      .catch(() => {
        if (current)
          setError(
            "Could not restore your saved workout. Reopen Matt to retry.",
          );
      });
    return () => {
      current = false;
      active.current = false;
    };
  }, [key]);

  const update = useCallback(
    (change: (s: MattSession | null) => MattSession | null) => {
      const next = chain.current.then(async () => {
        if (!active.current) throw new Error("Workout closed.");
        const result = change(latest.current);
        if (result) await AsyncStorage.setItem(key, JSON.stringify(result));
        else await AsyncStorage.removeItem(key);
        latest.current = result;
        if (active.current) setSession(result);
        return result;
      });
      chain.current = next.then(
        () => {},
        () => {},
      );
      return next;
    },
    [key],
  );

  const act = useCallback(
    (
      action: MattAction,
      revision: number,
      values?: { reps?: number; weight?: number },
    ) =>
      update((s) => {
        if (!s || s.revision !== revision)
          throw new Error("Workout changed. Check the current set first.");
        return transition(s, action, Date.now(), username, values);
      }),
    [update, username],
  );

  const deadline = session?.restUntil;
  const revision = session?.revision;
  useEffect(() => {
    if (!deadline || revision == null) return;
    const timer = setTimeout(
      () => {
        act("rest_finished", revision).catch(() => {});
      },
      Math.max(0, deadline - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [deadline, revision, act]);

  const pending = session?.pending[0];
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!pending) return;
    let current = true;
    sessionAPI
      .postSession(pending)
      .then(async () => {
        if (!current) return;
        invalidateCached(cacheKeys.userPrefix(username));
        await update(
          (s) =>
            s && {
              ...s,
              pending: s.pending.filter(
                (p) => p.clientSessionId !== pending.clientSessionId,
              ),
            },
        );
        if (current) setError("");
      })
      .catch(() => {
        if (current)
          setError(
            "Workout saved on this device. Retry History sync when connected.",
          );
      });
    return () => {
      current = false;
    };
  }, [pending, retry, update, username]);
  return {
    session,
    ready,
    act,
    update,
    latest,
    error,
    retry: () => setRetry((n) => n + 1),
  };
}
