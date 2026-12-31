import { useEffect } from "react";
import { liveSession, useDaySessionStore } from "@/services/daySessions";
import { clearAssistantWorkout, publishAssistantWorkout } from "@/services/assistantWorkout";

/**
 * Tells the AI tab about the member's live workout from Today's workout (docs/ASSISTANT_CONTEXT.md).
 * It sits in the root layout rather than on that page because a live workout goes on after the
 * member leaves the page or looks at another day.
 */
export default function AssistantWorkoutPublisher({ username }: { username: string }) {
  const live = liveSession(useDaySessionStore(username), Date.now());
  const sessionId = live?.id;
  const startedAt = live?.startedAt;
  // Not the timers: they change without the workout changing, and each publish makes the AI tab
  // ask for a pending question to be sent again
  const blocks = live?.blocks;
  useEffect(() => {
    if (!sessionId || startedAt == null || !blocks) return;
    publishAssistantWorkout(username, sessionId, {
      sessionId, startedAt, phase: "in_progress", source: "plan_logger",
      exercises: blocks.slice(0, 40).map(block => ({
        exerciseId: block.exerciseId, name: block.name, muscle: block.muscle,
        loggingMode: block.mode, rows: block.rows.slice(0, 40),
      })),
      guidance: "Rows are current app state. Only rows with loggedAt are completed; other values are targets.",
    });
    return () => clearAssistantWorkout(sessionId);
  }, [username, sessionId, startedAt, blocks]);
  return null;
}
