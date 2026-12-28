import { useAppColors, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import { useMemo, useState } from "react";
import { ActivityIndicator, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import Svg, { Circle, Line, Path, Text as SvgText } from "react-native-svg";
import { ProgressButton, ProgressSegments } from "@/components/profile/ProgressControls";

import { useBodyMeasurements } from "@/hooks/useBodyMeasurements";
import { saveWeighIn, type WeightEntry } from "@/services/bodyMeasurements";
import { addDays, calendarDate, dateKey } from "@/utils/historyCalendar";

const periods = [
  { label: "Month", value: 30 },
  { label: "3 months", value: 90 },
  { label: "All time", value: "all" },
] as const;

const shortDate = (date: string) => calendarDate(date).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const fullDate = (date: string) => calendarDate(date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const displayWeight = (kg: number, unit: "kg" | "lb") => (unit === "lb" ? kg / 0.45359237 : kg).toLocaleString("en-US", { maximumFractionDigits: 1 });

export default function WeightProgressCard({ username, hideTitle = false }: {
  username: string;
  hideTitle?: boolean;
}) {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const { data, loading, error, refresh } = useBodyMeasurements(username);
  const [range, setRange] = useState<30 | 90 | "all">(30);
  const [unit, setUnit] = useState<"kg" | "lb">("kg");
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const today = dateKey(new Date());
  const entries = useMemo(() => (data?.weightHistory ?? []).filter(entry =>
    range === "all" || entry.date >= addDays(today, -(range - 1))), [data?.weightHistory, range, today]);
  const first = entries[0];
  const latest = entries.at(-1);
  const selected = entries.find(entry => entry.date === selectedDate);
  const difference = first && latest ? latest.weightKg - first.weightKg : 0;
  const change = displayWeight(Math.abs(difference), unit);
  const hasHistory = !!data?.weightHistory?.length;

  return (
    <View style={styles.content}>
      {!hideTitle && <Text style={styles.title}>Weight progress</Text>}
      <ProgressSegments options={periods} value={range} onChange={value => { setRange(value); setSelectedDate(null); }} />
      <View style={styles.card}>
        <View style={styles.header}>
          <View style={styles.reading}>
            {latest && (
              <>
                <Text style={styles.value}>{displayWeight(latest.weightKg, unit)} <Text style={styles.valueUnit}>{unit}</Text></Text>
                <Text style={styles.detail}>Latest · {fullDate(latest.date)}</Text>
              </>
            )}
          </View>
          <Pressable accessibilityRole="button"
            accessibilityLabel={`Show weight progress in ${unit === "kg" ? "pounds" : "kilograms"}`}
            onPress={() => setUnit(unit === "kg" ? "lb" : "kg")} style={styles.unitButton}>
            <Text style={styles.unitText}>kg / lb</Text>
          </Pressable>
        </View>
        {latest ? (
          <>
            <WeightChart entries={entries} unit={unit} onSelect={setSelectedDate} selectedDate={selected?.date ?? latest.date} />
            {selected && <Text accessibilityLiveRegion="polite" style={styles.selected}>
              {fullDate(selected.date)} · {displayWeight(selected.weightKg, unit)} {unit}
            </Text>}
          </>
        ) : loading && !data ? <ActivityIndicator accessibilityLabel="Loading weight progress" color={themeColors.green} />
          : error && !data ? (
            <>
              <Text accessibilityRole="alert" style={styles.detail}>Couldn’t load weight progress.</Text>
              <ProgressButton label="Try again" onPress={refresh} />
            </>
          ) : (
            <>
              <Text style={styles.title}>{hasHistory ? "No weigh-ins in this period" : "Start your weight timeline"}</Text>
              <Text style={styles.detail}>{hasHistory ? "Choose a longer period to see earlier weigh-ins."
                : "Add a weigh-in to start tracking your weight over time."}</Text>
            </>
          )}
      </View>
      {latest && (
        <>
          {entries.length === 1 && (
            <View style={styles.notice}>
              <Text style={styles.title}>{data?.weightHistory.length === 1 ? "Your first weigh-in is recorded." : "One weigh-in in this period."}</Text>
              <Text style={styles.detail}>{data?.weightHistory.length === 1 ? "A trend appears after your next day’s entry."
                : "Choose a longer period to see previous weigh-ins."}</Text>
            </View>
          )}
          {entries.length > 1 && (
            <View style={styles.notice}>
              <Text style={styles.title}>{change === "0" ? "No change" : `${change} ${unit}`}</Text>
              <Text style={styles.detail}>{change === "0" ? "Your first and latest weigh-ins are the same in this period."
                : difference > 0 ? "Gained in this period" : "Lost in this period"}</Text>
              <Text style={styles.detail}>Starting weight: {displayWeight(first.weightKg, unit)} {unit}</Text>
            </View>
          )}
          <View style={styles.history}>
            <View style={styles.historyHeader}>
              <Text accessibilityRole="header" style={styles.eyebrow}>WEIGH-INS</Text>
              <Text style={styles.count}>{entries.length} {entries.length === 1 ? "entry" : "entries"}</Text>
            </View>
            <View style={styles.historyCard}>
              {[...entries].reverse().map((entry, index) => (
                <Pressable key={entry.date} accessibilityRole="button"
                  accessibilityState={{ selected: selectedDate === entry.date }}
                  accessibilityLabel={`${entry.date}, ${displayWeight(entry.weightKg, unit)} ${unit}`}
                  onPress={() => setSelectedDate(entry.date)}
                  style={[styles.entry, index > 0 && styles.entryDivider, selectedDate === entry.date && styles.entryActive]}>
                  <Text style={styles.entryDate}>{fullDate(entry.date)}</Text>
                  <Text style={styles.entryWeight}>{displayWeight(entry.weightKg, unit)} {unit}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        </>
      )}
      <View style={styles.footer}>
        {data && <WeighInForm username={username} unit={unit} onSaved={() => setSelectedDate(null)} />}
        <Text style={styles.footnote}>One entry per day · Synced to your account</Text>
      </View>
    </View>
  );
}

function WeighInForm({ username, unit, onSaved }: {
  username: string;
  unit: "kg" | "lb";
  onSaved: () => void;
}) {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const [draft, setDraft] = useState<{ value: string; unit: "kg" | "lb" }>();
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean }>();
  const inputUnit = draft?.unit ?? unit;

  async function save() {
    if (!draft?.value.trim() || saving) return;
    setSaving(true);
    setFeedback(undefined);
    try {
      const value = Number(draft.value.trim().replace(",", "."));
      await saveWeighIn(username, draft.unit === "lb" ? value * 0.45359237 : value);
      Keyboard.dismiss();
      setDraft(undefined);
      setFeedback({ text: "Today’s weigh-in saved." });
      onSaved();
    } catch (error) {
      setFeedback({ text: error instanceof RangeError ? "Enter a weight between 20 and 500 kg (44–1,102 lb)."
        : "Couldn’t save today’s weigh-in. Try again.", error: true });
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.weighInForm}>
      <Text style={styles.title}>Today’s weigh-in</Text>
      <View style={styles.weightField}>
        <TextInput accessibilityLabel={`Today’s weight (${inputUnit})`} keyboardType="decimal-pad"
          value={draft?.value ?? ""} editable={!saving} placeholder="Enter weight" placeholderTextColor={themeColors.muted}
          onChangeText={value => {
            setDraft(value ? { value, unit: inputUnit } : undefined);
            setFeedback(undefined);
          }}
          style={styles.weightInput} />
        <Text style={styles.detail} accessible={false}>{inputUnit}</Text>
      </View>
      <ProgressButton label={saving ? "Saving…" : "Save weigh-in"} disabled={saving || !draft?.value.trim()}
        onPress={() => void save()} />
      {feedback && <Text accessibilityLiveRegion="polite" accessibilityRole={feedback.error ? "alert" : undefined}
        style={feedback.error ? styles.saveError : styles.detail}>{feedback.text}</Text>}
    </View>
  );
}

function WeightChart({ entries, unit, onSelect, selectedDate }: { entries: WeightEntry[]; unit: "kg" | "lb"; onSelect: (date: string) => void; selectedDate?: string }) {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const width = 320, height = 170, left = 47, right = 317, top = 17, bottom = 133;
  const weights = entries.map(entry => unit === "lb" ? entry.weightKg / 0.45359237 : entry.weightKg);
  const min = Math.min(...weights), max = Math.max(...weights);
  const padding = Math.max((max - min) * 0.2, unit === "kg" ? 0.5 : 1);
  const low = min - padding, high = max + padding;
  const firstTime = calendarDate(entries[0].date).getTime(), lastTime = calendarDate(entries[entries.length - 1].date).getTime();
  const points = entries.map((entry, i) => ({ ...entry,
    x: firstTime === lastTime ? (left + right) / 2 : left + (calendarDate(entry.date).getTime() - firstTime) / (lastTime - firstTime) * (right - left),
    y: bottom - (weights[i] - low) / (high - low) * (bottom - top),
  }));
  const path = points.map((point, i) => `${i === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" ");
  return (
    <View style={styles.chart}>
      <Svg width="100%" height={height} preserveAspectRatio="none" viewBox={`0 0 ${width} ${height}`}>
        {[0, 0.5, 1].map(fraction => {
          const y = bottom - fraction * (bottom - top);
          return <ViewGrid key={fraction} y={y} value={low + fraction * (high - low)} left={left} right={right} />;
        })}
        {points.length > 1 && <Path d={path} stroke={themeColors.green} strokeWidth={2.5} fill="none" />}
        {points.map(point => <Circle key={`dot-${point.date}`} cx={point.x} cy={point.y} r={point.date === selectedDate ? 5 : 3} fill={themeColors.green} stroke={themeColors.paper} strokeWidth={1.5} />)}
        {points.map(point => <Circle key={point.date} cx={point.x} cy={point.y} r={15} fill="transparent" accessibilityLabel={`${point.date}, ${displayWeight(point.weightKg, unit)} ${unit}`} onPress={() => onSelect(point.date)} />)}
        <SvgText x={points[0].x} y={161} textAnchor={entries.length === 1 ? "middle" : "start"} fontSize={11} fill={themeColors.muted}>{shortDate(entries[0].date)}</SvgText>
        {entries.length > 1 && <SvgText x={right} y={161} textAnchor="end" fontSize={10} fill={themeColors.muted}>{shortDate(entries[entries.length - 1].date)}</SvgText>}
      </Svg>
    </View>
  );
}
function ViewGrid({ y, value, left, right }: { y: number; value: number; left: number; right: number }) {
  const themeColors = useAppColors();

  return <><Line x1={left} x2={right} y1={y} y2={y} stroke={themeColors.line} /><SvgText x={0} y={y + 4} fill={themeColors.muted} fontSize={11}>{value.toFixed(1)}</SvgText></>;
}

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  content: { gap: 16 },
  card: { backgroundColor: themeColors.paper, borderWidth: 1, borderColor: themeColors.line, borderRadius: 21, padding: 17, gap: 10 },
  header: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 },
  reading: { flex: 1, gap: 7 },
  value: { color: themeColors.forest, fontSize: 40, fontWeight: "800", fontVariant: ["tabular-nums"] },
  valueUnit: { color: themeColors.muted, fontSize: 17, fontWeight: "600" },
  unitButton: { backgroundColor: themeColors.pale, borderRadius: 15, minHeight: 44, minWidth: 80, paddingHorizontal: 12,
    alignItems: "center", justifyContent: "center" },
  unitText: { color: themeColors.green, fontWeight: "700", fontSize: 15 },
  chart: { marginTop: 8 },
  selected: { color: themeColors.green, textAlign: "center", fontWeight: "600", fontSize: 13 },
  detail: { color: themeColors.muted, fontSize: 13, lineHeight: 18 },
  title: { color: themeColors.forest, fontSize: 16, fontWeight: "700" },
  notice: { borderWidth: 1, borderColor: themeColors.line, backgroundColor: themeColors.pale, borderRadius: 21, padding: 16, gap: 7 },
  history: { gap: 4, marginTop: 7 },
  historyHeader: { flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", gap: 6, paddingRight: 18 },
  eyebrow: { color: themeColors.muted, fontSize: 11, fontWeight: "700" },
  count: { color: themeColors.muted, fontSize: 12, fontWeight: "600" },
  historyCard: { backgroundColor: themeColors.paper, borderWidth: 1, borderColor: themeColors.line, borderRadius: 21, overflow: "hidden" },
  entry: { minHeight: 53, flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center",
    gap: 8, paddingHorizontal: 16, paddingVertical: 10 },
  entryDivider: { borderTopWidth: 1, borderTopColor: themeColors.line },
  entryActive: { backgroundColor: themeColors.pale },
  entryDate: { color: themeColors.forest, fontSize: 15, fontWeight: "600" },
  entryWeight: { color: themeColors.green, fontSize: 15, fontWeight: "700" },
  weighInForm: { backgroundColor: themeColors.paper, borderWidth: 1, borderColor: themeColors.line, borderRadius: 21, padding: 16, gap: 10 },
  weightField: { flexDirection: "row", alignItems: "center", backgroundColor: themeColors.canvas,
    borderRadius: 12, borderWidth: 1, borderColor: themeColors.line, paddingRight: 14 },
  weightInput: { flex: 1, minHeight: 46, paddingHorizontal: 14, paddingVertical: 8, fontSize: 16, color: themeColors.forest },
  saveError: { color: themeColors.error, fontSize: 13 },
  footer: { gap: 8 },
  footnote: { color: themeColors.muted, fontSize: 11, lineHeight: 16 },
}));
