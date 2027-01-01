import { useAppColors, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import EquipmentActionSheet from "@/components/equipment/EquipmentActionSheet";
import { useMachineActionPathnames } from "@/components/navigation/exercise-navigation-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { closedMessage, HELP_STATUS_DISPLAY } from "@/constants/helpRequests";
import { useHelpRequest } from "@/contexts/HelpRequestContext";
import { HelpRequest, isOpenHelpRequest } from "@/services/helpRequestAPI";
import { confirmAsync } from "@/utils/confirm";
import { demoPlayerHref } from "@/utils/demoPlayer";
import { toHelpRequestError } from "@/utils/helpRequestErrors";

/** Request received → On the way / Too busy → Helped */
function Steps({ request }: { request: HelpRequest }) {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const staffStep =
    request.status === "ON_THE_WAY" || request.status === "TOO_BUSY"
      ? HELP_STATUS_DISPLAY[request.status]
      : null;
  const helped = request.status === "RESOLVED";
  const steps = [
    { key: "received", label: "Request received", done: true, color: HELP_STATUS_DISPLAY.REQUEST_RECEIVED.color },
    {
      key: "staff",
      label: staffStep ? staffStep.label : "Waiting for staff",
      done: staffStep !== null || helped,
      color: staffStep ? staffStep.color : themeColors.muted,
    },
    { key: "helped", label: "Helped", done: helped, color: HELP_STATUS_DISPLAY.RESOLVED.color },
  ];
  return (
    <View style={styles.steps}>
      {steps.map((step) => (
        <View key={step.key} style={styles.step} testID={`step-${step.key}`}>
          <View style={[styles.stepDot, { backgroundColor: step.done ? step.color : themeColors.line }]} />
          <Text style={[styles.stepLabel, step.done && { color: step.color, fontWeight: "800" }]}>{step.label}</Text>
        </View>
      ))}
    </View>
  );
}

function HelpRequestContent() {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const router = useRouter();
  const actionPaths = useMachineActionPathnames();
  const params = useLocalSearchParams<{ equipmentId?: string; equipmentCode?: string; exerciseName?: string }>();
  const [created, setCreated] = useState<HelpRequest | null>(null);
  const { activeRequest, lastClosed, callStaff, confirmReceived, cancel, dismissClosed } = useHelpRequest();
  // A request this member just closed here, so the screen can say thanks before they leave
  const [finished, setFinished] = useState<HelpRequest | null>(null);
  const [busy, setBusy] = useState<"received" | "cancel" | "call" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const request = activeRequest ?? finished ?? created ?? lastClosed;

  const goBack = () => {
    if (lastClosed) dismissClosed();
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)");
  };

  const closeRequest = async (kind: "received" | "cancel") => {
    const confirmed = await confirmAsync(
      kind === "received"
        ? {
            title: "Are you sure?",
            message: "This tells staff you no longer need help and closes your request.",
            confirmText: "Yes, I got help",
            cancelText: "Not yet",
          }
        : {
            title: "Cancel your help request?",
            message: "Staff will no longer come over for this request.",
            confirmText: "Cancel request",
            cancelText: "Keep waiting",
            destructive: true,
          },
    );
    if (!confirmed) return;

    setBusy(kind);
    setError(null);
    try {
      const closed = kind === "received" ? await confirmReceived() : await cancel();
      if (closed) setFinished(closed);
    } catch (e) {
      setError(toHelpRequestError(e, kind).message);
    } finally {
      setBusy(null);
    }
  };

  if (!activeRequest && !created && !finished && (params.equipmentId || params.equipmentCode)) {
    const sendRequest = async () => {
      if (busy) return;
      setBusy("call");
      setError(null);
      try {
        const sent = await callStaff({
          ...(params.equipmentId ? { equipmentId: Number(params.equipmentId) } : { equipmentCode: params.equipmentCode }),
          exerciseName: params.exerciseName,
        });
        setCreated(sent);
      } catch (e) {
        setError(toHelpRequestError(e, "call").message);
      } finally { setBusy(null); }
    };
    return (
      <View style={styles.container}>
        <Text accessibilityRole="header" style={styles.title}>Call staff?</Text>
        <Text style={styles.subtitle}>Send a request for a staff member to help you at this machine?</Text>
        {error && <Text style={styles.errorText} accessibilityRole="alert">{error}</Text>}
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" disabled={busy !== null} style={[styles.primaryButton, busy !== null && styles.disabled]} onPress={sendRequest}>
            {busy === "call" ? <ActivityIndicator color={themeColors.onInfo} /> : <Text style={styles.primaryButtonText}>Call staff</Text>}
          </Pressable>
          <Pressable accessibilityRole="button" disabled={busy !== null} style={styles.secondaryButton} onPress={goBack}>
            <Text style={styles.secondaryButtonText}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (!request) {
    return (
      <View style={[styles.container, styles.centered]}>
        <MaterialCommunityIcons name="face-agent" size={48} color={themeColors.muted} />
        <Text style={styles.emptyTitle}>No open help request</Text>
        <Text style={styles.emptyText}>{"Open a machine's page and tap Call staff if you need a hand."}</Text>
        <Pressable accessibilityRole="button" style={styles.primaryButton} onPress={goBack}>
          <Text style={styles.primaryButtonText}>Go back</Text>
        </Pressable>
      </View>
    );
  }

  const open = isOpenHelpRequest(request);
  const display = HELP_STATUS_DISPLAY[request.status];
  // Only real demos: placeholders aren't worth a tap
  const demos = open ? request.demos.filter(({ demo }) => demo) : [];

  return (
    <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} style={styles.screen} contentContainerStyle={styles.container}>


      <Text accessibilityRole="header" style={styles.title}>{open ? "Help is on its way" : "Help request"}</Text>
      <Text style={styles.subtitle}>
        {request.equipmentName}
        {request.equipmentCode ? ` · ${request.equipmentCode}` : ""}
      </Text>

      <Steps request={request} />

      <View
        style={[styles.statusCard, { borderColor: display.color }]}
        accessibilityRole="summary"
        testID="help-status"
      >
        <MaterialCommunityIcons name={display.icon} size={28} color={display.color} />
        <View style={styles.statusTextWrap}>
          <Text style={[styles.statusLabel, { color: display.color }]}>{display.label}</Text>
          <Text style={styles.statusMessage}>{open ? display.message : closedMessage(request)}</Text>
        </View>
      </View>

      {error && (
        <View style={styles.errorBox} accessibilityRole="alert">
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      {open ? (
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: busy !== null }}
            disabled={busy !== null}
            style={[styles.primaryButton, busy !== null && styles.disabled]}
            onPress={() => closeRequest("received")}
          >
            {busy === "received" ? (
              <ActivityIndicator color={themeColors.onInfo} />
            ) : (
              <Text style={styles.primaryButtonText}>I received help</Text>
            )}
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: busy !== null }}
            disabled={busy !== null}
            style={[styles.secondaryButton, busy !== null && styles.disabled]}
            onPress={() => closeRequest("cancel")}
          >
            {busy === "cancel" ? (
              <ActivityIndicator color={themeColors.error} />
            ) : (
              <Text style={styles.secondaryButtonText}>Cancel request</Text>
            )}
          </Pressable>
        </View>
      ) : (
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" style={styles.primaryButton} onPress={goBack}>
            <Text style={styles.primaryButtonText}>Done</Text>
          </Pressable>
        </View>
      )}

      {demos.length > 0 && (
        <View style={styles.demos}>
          <Text style={styles.demosTitle}>While you wait, watch how it’s done</Text>
          {demos.map(demo => (
            <Pressable
              key={demo.exerciseName}
              accessibilityRole="link"
              accessibilityLabel={`Watch ${demo.exerciseName}`}
              style={styles.demoLink}
              onPress={() => router.push(demoPlayerHref(demo, "gif", actionPaths.demo))}
            >
              <MaterialCommunityIcons name="play-circle-outline" size={22} color={themeColors.green} />
              <Text style={styles.demoText}>{demo.exerciseName}</Text>
              <MaterialCommunityIcons name="chevron-right" size={18} color={themeColors.green} />
            </Pressable>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  screen: { flexGrow: 0, flexShrink: 1, backgroundColor: "transparent" },
  container: { backgroundColor: "transparent", padding: 20, paddingTop: 4, paddingBottom: 40 },
  centered: { justifyContent: "center", alignItems: "center" },
  title: { color: themeColors.forest, fontSize: 26, fontWeight: "800", textAlign: "center" },
  subtitle: { color: themeColors.muted, fontSize: 15, textAlign: "center", marginTop: 4, marginBottom: 20 },
  steps: { flexDirection: "row", justifyContent: "space-between", marginBottom: 20 },
  step: { flex: 1, alignItems: "center", gap: 6 },
  stepDot: { width: 14, height: 14, borderRadius: 7 },
  stepLabel: { fontSize: 12, color: themeColors.muted, textAlign: "center" },
  statusCard: {
    flexDirection: "row",
    gap: 12,
    alignItems: "flex-start",
    backgroundColor: themeColors.paper,
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 20,
  },
  statusTextWrap: { flex: 1 },
  statusLabel: { fontSize: 18, fontWeight: "800", marginBottom: 4 },
  statusMessage: { fontSize: 14, color: themeColors.forest, lineHeight: 20 },
  errorBox: {
    backgroundColor: themeColors.errorFill,
    borderColor: themeColors.errorFill,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
  },
  errorText: { color: themeColors.error, fontSize: 14 },
  actions: { alignItems: "center", gap: 12 },
  primaryButton: {
    backgroundColor: themeColors.info,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 30,
    width: "100%",
    alignItems: "center",
  },
  primaryButtonText: { color: themeColors.onInfo, fontWeight: "800", fontSize: 16 },
  secondaryButton: {
    backgroundColor: themeColors.paper,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 30,
    width: "100%",
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: themeColors.errorFill,
  },
  secondaryButtonText: { color: themeColors.error, fontWeight: "700", fontSize: 15 },
  disabled: { opacity: 0.5 },
  demos: { marginTop: 24 },
  demosTitle: { color: themeColors.muted, fontSize: 13, fontWeight: "600", marginBottom: 4 },
  demoLink: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 },
  demoText: { flexShrink: 1, color: themeColors.forest, fontSize: 15, fontWeight: "600" },
  emptyTitle: { fontSize: 20, fontWeight: "800", color: themeColors.forest, marginTop: 12 },
  emptyText: { fontSize: 14, color: themeColors.muted, textAlign: "center", marginVertical: 12 },
}));

export default function HelpRequestScreen() {
  const { dismissClosed } = useHelpRequest();
  return <EquipmentActionSheet label="help request" draggable onClose={dismissClosed}><HelpRequestContent /></EquipmentActionSheet>;
}
