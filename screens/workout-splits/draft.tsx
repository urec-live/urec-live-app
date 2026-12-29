import WeeklyDraft from "@/components/workout/WeeklyDraft";

// The weekly draft of the split picked on the Workout Splits page. Finalize adds it to the list.
export default function SplitDraft() {
  return <WeeklyDraft source="splits" />;
}
