/**
 * The last few lines of the current (or most recent) Matt session, kept in memory so a member can
 * report what Matt said, during the session and right after it. Nothing is saved or sent unless the
 * member reports it.
 */
export interface MattTurn {
  speaker: "member" | "matt";
  text: string;
}

/** How many turns a report carries. */
export const MATT_REPORT_TURNS = 6;

let turns: MattTurn[] = [];
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

export const mattTranscript = {
  add(speaker: MattTurn["speaker"], text: string) {
    const line = text.trim();
    if (!line) return;
    turns = [...turns, { speaker, text: line }].slice(-MATT_REPORT_TURNS);
    emit();
  },
  clear() {
    if (turns.length === 0) return;
    turns = [];
    emit();
  },
  get(): MattTurn[] {
    return turns;
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

/** The turns as the report's content: "Matt: …" and "Me: …" lines, oldest first. */
export function formatMattTurns(list: MattTurn[]): string {
  return list.map(({ speaker, text }) => `${speaker === "matt" ? "Matt" : "Me"}: ${text}`).join("\n");
}
