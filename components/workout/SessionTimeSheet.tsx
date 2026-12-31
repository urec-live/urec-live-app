import { useCallback, useState } from "react";

import TimeWheels from "@/components/workout/TimeWheels";
import { WorkoutSheet, WorkoutSheetButton } from "@/components/workout/WorkoutSheet";
import { MAX_SET_TIME_MS, partsToMs, timeParts, type TimeParts } from "@/utils/sessionTimer";

// Setting the session timer by hand. The wheels open at the time the timer showed when the member
// pressed and held it (in whole seconds, up to 11:59:59). Save sets the timer to the chosen time;
// closing the sheet, or saving the time it opened at, leaves the timer as it is, so a running timer
// doesn't lose the seconds the sheet was open.
export default function SessionTimeSheet({ startMs, onSave, onClose }: {
  startMs: number;
  onSave: (ms: number) => void;
  onClose: () => void;
}) {
  const [start] = useState(() => partsToMs(timeParts(Math.min(MAX_SET_TIME_MS, startMs))));
  const [parts, setParts] = useState(() => timeParts(start));
  const pick = useCallback((part: keyof TimeParts, value: number) =>
    setParts((current) => ({ ...current, [part]: value })), []);
  const chosen = partsToMs(parts);

  return (
    <WorkoutSheet title="Session time" close={onClose}
      subtitle="Scroll to the time the timer should show. Your sets and History stay as they are.">
      <TimeWheels value={parts} maxHours={Math.floor(MAX_SET_TIME_MS / 3_600_000)} onPick={pick} />
      <WorkoutSheetButton label="Save time" onPress={() => (chosen === start ? onClose() : onSave(chosen))} />
    </WorkoutSheet>
  );
}
