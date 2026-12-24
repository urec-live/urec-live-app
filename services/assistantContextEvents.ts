// No personal data is retained here. Mutations notify active voice sessions to refresh.
const listeners = new Set<() => void>();
export function assistantContextChanged() { listeners.forEach(listener => listener()); }
export function subscribeAssistantContext(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
