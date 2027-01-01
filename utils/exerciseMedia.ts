import type { ExerciseDemo, ExerciseDemoView } from "@/services/exerciseAPI";

/** The view of a 3D demo that shows the movement best. */
export function leadView(demo: ExerciseDemo): ExerciseDemoView {
  return demo.views.find(({ view }) => view === demo.lead) ?? demo.views[0];
}

/** Legacy seed images contain only exercise-name labels, not demonstrations. */
export function exerciseMediaUrl(url: string | null | undefined): string | null {
  if (!url || /(?:via\.placeholder\.com|placehold\.co|dummyimage\.com)/i.test(url)) return null;
  return url;
}
