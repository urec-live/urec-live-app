import type { SessionResponse } from "@/services/sessionAPI";

export function previousWorkoutSets(history: SessionResponse[], weekday: number, today: Date) {
  const previousDay = new Date(today);
  previousDay.setHours(0, 0, 0, 0);
  const byExercise = new Map<number, SessionResponse>();
  for (const session of history) {
    if (session.exerciseId == null || !session.endedAt || !session.setDetails?.length) continue;
    const date = new Date(session.startedAt);
    if (!Number.isFinite(+date) || date >= previousDay || (date.getDay() || 7) !== weekday) continue;
    const current = byExercise.get(session.exerciseId);
    if (!current || date.getTime() > Date.parse(current.startedAt)) byExercise.set(session.exerciseId, session);
  }
  return byExercise;
}
