let revision = 0;
export function assistantWorkoutRevision() { return revision; }
let current: { owner: string; source: string; data: Record<string, unknown> } | null = null;
export function publishAssistantWorkout(owner: string, source: string, data: Record<string, unknown>) {
  revision += 1;
  current = { owner, source, data };
}
export function clearAssistantWorkout(source: string) {
  if (current?.source === source) { revision += 1; current = null; }
}
export function readAssistantWorkout(owner: string) { return current?.owner === owner ? current.data : undefined; }
