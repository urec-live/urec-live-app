import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { Alert, AppState } from "react-native";
import { isAxiosError } from "axios";

import { ProfileGroup, ProfileRow } from "./ProfilePage";
import { useAuth } from "@/contexts/AuthContext";
import { usePlan } from "@/contexts/PlanContext";
import {
  beginGuestBackup, completeGuestBackup, declineGuestBackup, guestBackupSnapshot, useGuestData,
} from "@/services/guestWorkouts";
import { planAPI } from "@/services/planAPI";
import { isSplitLimit } from "@/services/planErrors";
import { sessionAPI } from "@/services/sessionAPI";
import { cacheKeys } from "@/services/cachedResources";
import { invalidateCached } from "@/services/resourceCache";

type BackupStatus = { owner: string; state: "running" | "paused" | "conflict" } | null;
let status: BackupStatus = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
function setStatus(next: BackupStatus) {
  status = next;
  listeners.forEach(listener => listener());
}
let retry = () => {};

export function GuestBackupWorker() {
  const { user } = useAuth();
  const { refreshActivePlan, refreshTodayPlan } = usePlan();
  const { backup } = useGuestData();
  const account = useRef(user?.username);
  account.current = user?.username;
  const attempt = useRef<Promise<void> | null>(null);
  const failures = useRef(0);
  const nextRetry = useRef(0);
  useEffect(() => {
    account.current = user?.username;
    return () => { account.current = undefined; };
  }, [user?.username]);

  const run = useCallback(() => {
    const owner = account.current;
    const snapshot = guestBackupSnapshot();
    if (!owner || snapshot.backup?.owner !== owner || attempt.current) return;
    const { routine, replacePlanId } = snapshot.backup;
    setStatus({ owner, state: "running" });
    attempt.current = (async () => {
      const acknowledged: string[] = [];
      for (const row of snapshot.sessions) {
        if (account.current !== owner) return;
        if (row.owner !== owner || !row.request.clientSessionId) continue;
        await sessionAPI.postSession({ ...row.request, ownerUsername: owner });
        acknowledged.push(row.request.clientSessionId);
      }
      if (account.current !== owner) return;
      if (routine) await planAPI.importGuestPlan(routine.id, routine.plan, owner, replacePlanId);
      if (account.current !== owner) return;
      invalidateCached(cacheKeys.userPrefix(owner));
      await completeGuestBackup(owner, acknowledged, routine?.id);
      if (routine) void Promise.all([refreshActivePlan(), refreshTodayPlan()]);
      failures.current = 0;
      nextRetry.current = 0;
      setStatus(null);
    })().catch(error => {
      if (account.current !== owner) return;
      // The account already has 10 splits: back up the workouts without the routine, which stays on
      // this device, so it can be imported again once a split is deleted
      if (isSplitLimit(error)) {
        setStatus(null);
        Alert.alert("Routine not imported", "You already have 10 workout splits, so the routine on this device wasn’t added. "
          + "Your workouts are still backed up. To add it, delete a split on the Workout Splits page, then use Import from this device in Profile.");
        void beginGuestBackup(owner, false, undefined, true).catch(() => {});
        return;
      }
      nextRetry.current = Date.now() + Math.min(300_000, 5_000 * 2 ** failures.current++);
      setStatus({ owner, state: isAxiosError(error) && error.response?.status === 409 ? "conflict" : "paused" });
    }).finally(() => { attempt.current = null; });
  }, [refreshActivePlan, refreshTodayPlan]);

  useEffect(() => {
    if (!user || backup?.owner !== user.username) return;
    run();
    retry = run;
    const resume = () => { if (status?.state !== "conflict" && Date.now() >= nextRetry.current) run(); };
    const foreground = AppState.addEventListener("change", state => { if (state === "active") resume(); });
    const timer = setInterval(() => { if (AppState.currentState === "active") resume(); }, 30_000);
    return () => {
      retry = () => {};
      foreground.remove();
      clearInterval(timer);
    };
  }, [backup, run, user]);
  return null;
}

export function GuestBackupStatus({ owner }: { owner: string }) {
  const local = useGuestData();
  const { activePlan } = usePlan();
  const syncing = useSyncExternalStore(subscribe, () => status);
  const job = local.backup?.owner === owner ? local.backup : null;
  const ownerStatus = syncing?.owner === owner ? syncing.state : null;
  const hasUnclaimed = local.sessions.some(row => row.owner === null);

  function reportFailure() {
    Alert.alert("Could not start backup", "Your workouts are still saved on this device.");
  }

  function offerImport() {
    const start = (includeRoutine: boolean, replacePlanId?: number) =>
      void beginGuestBackup(owner, includeRoutine, replacePlanId).catch(reportFailure);
    Alert.alert("Import from this device?", activePlan && local.routine
      ? "You can import the workouts and keep your current routine, or replace it with the routine saved on this device."
      : "Add the workouts and routine saved on this device to your account.", [
      { text: "Keep on this device", style: "cancel", onPress: () => void declineGuestBackup(owner).catch(reportFailure) },
      { text: activePlan && local.routine ? "Keep account routine" : "Import", onPress: () => start(!activePlan) },
      ...(activePlan && local.routine ? [{ text: "Use device routine", onPress: () => start(true, activePlan.id) }] : []),
    ]);
  }

  if (job) {
    if (ownerStatus === "conflict") {
      return <ProfileGroup title="Workout backup">
        <ProfileRow icon="cloud-alert" title="Choose which routine to keep" description="Your account already has an active routine."
          onPress={() => {
            void planAPI.getMyPlan().then(plan => Alert.alert("Choose a workout routine", "Your completed workouts will still be backed up.", [
              { text: "Cancel", style: "cancel" },
              { text: "Keep account routine", onPress: () => void beginGuestBackup(owner, false, undefined, true).catch(reportFailure) },
              { text: "Use device routine", onPress: () => void beginGuestBackup(owner, true, plan?.id).catch(reportFailure) },
            ]), reportFailure);
          }} />
      </ProfileGroup>;
    }
    return <ProfileGroup title="Workout backup">
      <ProfileRow icon="cloud-upload-outline" title={ownerStatus === "paused" ? "Backup paused · Retry" : "Backing up"} description="Your workouts are available while backup runs."
        onPress={ownerStatus === "paused" ? retry : undefined} />
    </ProfileGroup>;
  }
  return (hasUnclaimed || local.routine) && !local.backup
    ? <ProfileGroup title="Workout backup"><ProfileRow icon="cloud-upload-outline" title="Import from this device"
      description={local.declined.includes(owner) ? "Your guest workouts are still on this device." : "Choose whether to add guest workouts to your account."}
      onPress={offerImport} /></ProfileGroup>
    : local.backedUp.includes(owner)
      ? <ProfileGroup title="Workout backup"><ProfileRow icon="cloud-check-outline" title="Backed up" description="Your imported workouts are available on this account." /></ProfileGroup>
      : null;
}
