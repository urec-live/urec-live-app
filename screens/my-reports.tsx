import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { isAxiosError } from "axios";

import { SEVERITY_DISPLAY, STATUS_DISPLAY, STATUS_STEPS, WITHDRAWN_DISPLAY } from "@/constants/issues";
import { issueAPI, IssueReport, IssueStatus } from "@/services/issueAPI";
import { toWithdrawErrorMessage } from "@/utils/issueErrors";

const colors = {
  background: "#F4F7F3",
  ink: "#16392E",
  muted: "#60756A",
  green: "#22694F",
  soft: "#E7EEE3",
  border: "#DCE4DB",
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/** Submitted → Seen → Repairing → Fixed, filled up to the report's current status. */
function ProgressStrip({ status }: { status: IssueStatus }) {
  const currentIndex = STATUS_STEPS.indexOf(status);
  return (
    <View style={styles.progress}>
      {STATUS_STEPS.map((step, index) => {
        const reached = index <= currentIndex;
        return (
          <View key={step} style={styles.progressStep}>
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressLine,
                  index === 0 && styles.progressLineHidden,
                  reached && styles.progressReached,
                ]}
              />
              <View style={[styles.progressDot, reached && styles.progressReached]} />
              <View
                style={[
                  styles.progressLine,
                  index === STATUS_STEPS.length - 1 && styles.progressLineHidden,
                  index < currentIndex && styles.progressReached,
                ]}
              />
            </View>
            <Text style={[styles.progressLabel, reached && styles.progressLabelReached]}>
              {STATUS_DISPLAY[step].short}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/**
 * One report. While it's open, the member can withdraw it if they filed it by mistake. That's confirmed
 * on the card rather than in an Alert, so it also works on web.
 */
function ReportCard({
  report,
  onWithdrawn,
  onStale,
}: {
  report: IssueReport;
  onWithdrawn: (updated: IssueReport) => void;
  onStale: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const severity = SEVERITY_DISPLAY[report.severity];
  const status = report.withdrawnAt ? WITHDRAWN_DISPLAY : STATUS_DISPLAY[report.status];
  const isOpen = report.status !== "RESOLVED";

  const withdraw = async () => {
    setWithdrawing(true);
    setError(null);
    try {
      onWithdrawn(await issueAPI.withdrawReport(report.id));
      setConfirming(false);
    } catch (e) {
      setError(toWithdrawErrorMessage(e));
      // Staff may have closed it in the meantime, so show its current status
      if (isAxiosError(e) && e.response?.status === 409) onStale();
    } finally {
      setWithdrawing(false);
    }
  };

  return (
    <View style={styles.card} testID={`report-${report.id}`}>
      <View style={styles.cardHeader}>
        <Text style={styles.machineName} numberOfLines={1}>
          {report.equipmentName}
        </Text>
        <View style={[styles.statusPill, { backgroundColor: `${status.color}1A` }]}>
          <Text style={[styles.statusPillText, { color: status.color }]}>{status.label}</Text>
        </View>
      </View>
      <View style={styles.metaRow}>
        <View style={[styles.severityChip, { backgroundColor: severity.tint }]}>
          <MaterialCommunityIcons name={severity.icon} size={13} color={severity.color} />
          <Text style={[styles.severityChipText, { color: severity.color }]}>{severity.short}</Text>
        </View>
        <Text style={styles.date}>Reported {formatDate(report.reportedAt)}</Text>
      </View>
      <Text style={styles.description} numberOfLines={3}>
        {report.description}
      </Text>
      {report.withdrawnAt ? (
        <Text style={styles.withdrawnNote}>
          You withdrew this report on {formatDate(report.withdrawnAt)}.
        </Text>
      ) : (
        <ProgressStrip status={report.status} />
      )}

      {isOpen && !confirming && (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setConfirming(true);
            setError(null);
          }}
          hitSlop={8}
          style={styles.withdrawLink}
        >
          <Text style={styles.withdrawLinkText}>Reported by mistake? Withdraw</Text>
        </Pressable>
      )}
      {isOpen && confirming && (
        <View style={styles.confirmBox}>
          <Text style={styles.confirmTitle}>Withdraw this report?</Text>
          <Text style={styles.confirmText}>
            {"Staff will see that you reported it by mistake. You can't undo this."}
          </Text>
          <View style={styles.confirmActions}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setConfirming(false)}
              disabled={withdrawing}
              style={styles.keepButton}
            >
              <Text style={styles.keepButtonText}>Keep report</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Withdraw report"
              accessibilityState={{ disabled: withdrawing, busy: withdrawing }}
              onPress={withdraw}
              disabled={withdrawing}
              style={[styles.withdrawButton, withdrawing && styles.buttonDisabled]}
            >
              {withdrawing ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={styles.withdrawButtonText}>Withdraw report</Text>
              )}
            </Pressable>
          </View>
        </View>
      )}
      {error && (
        <Text style={styles.withdrawError} accessibilityRole="alert">
          {error}
        </Text>
      )}
    </View>
  );
}

export default function MyReportsScreen() {
  const router = useRouter();
  const [reports, setReports] = useState<IssueReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      setReports(await issueAPI.getMyReports());
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Reload whenever the screen regains focus so admin status changes show up
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const replaceReport = useCallback((updated: IssueReport) => {
    setReports((current) => current.map((report) => (report.id === updated.id ? updated : report)));
  }, []);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/(profile)/profile");
  };

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={goBack}
          style={styles.backButton}
        >
          <MaterialCommunityIcons name="chevron-left" size={30} color={colors.green} />
        </Pressable>
        <Text accessibilityRole="header" style={styles.title}>Equipment reports</Text>
      </View>
      <Text style={styles.subtitle}>Track repairs on machines you’ve reported.</Text>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.green} accessibilityLabel="Loading reports" />
        </View>
      ) : (
        <FlatList showsHorizontalScrollIndicator={false}
          data={reports}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <ReportCard report={item} onWithdrawn={replaceReport} onStale={() => load()} />
          )}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => load(true)}
              tintColor={colors.green}
              colors={[colors.green]}
            />
          }
          ListEmptyComponent={
            loadFailed ? (
              <View style={styles.empty}>
                <MaterialCommunityIcons name="wifi-off" size={44} color="#ccc" />
                <Text style={styles.emptyTitle}>{"Couldn't load your reports"}</Text>
                <Text style={styles.emptyText}>Pull down to try again.</Text>
              </View>
            ) : (
              <View style={styles.emptyContent}>
                <View style={styles.emptyCard}>
                  <View style={styles.emptyIcon}>
                    <MaterialCommunityIcons name="clipboard-check-outline" size={34} color={colors.green} />
                  </View>
                  <Text accessibilityRole="header" style={styles.emptyCardTitle}>No reports yet</Text>
                  <Text style={styles.emptyCardText}>
                    If a machine isn’t working right, open it and tap “Report a problem”.
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.replace("/settings/gym")}
                    style={styles.gymButton}
                  >
                    <Text style={styles.gymButtonText}>Back to my gym</Text>
                  </Pressable>
                </View>
                <View style={styles.note}>
                  <Text style={styles.noteTitle}>Keep track in one place</Text>
                  <Text style={styles.noteText}>Your reported machines and their repair status will appear here.</Text>
                </View>
              </View>
            )
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: 20,
    paddingTop: 18,
  },
  header: { flexDirection: "row", alignItems: "center", gap: 12 },
  backButton: { minWidth: 30, minHeight: 44, justifyContent: "center" },
  title: { flexShrink: 1, color: colors.ink, fontSize: 28, fontWeight: "700" },
  subtitle: { marginTop: 12, marginBottom: 16, color: colors.muted, fontSize: 14, lineHeight: 20 },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  listContent: {
    paddingBottom: 40,
    flexGrow: 1,
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#e0e0e0",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 1,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  machineName: {
    flex: 1,
    fontSize: 17,
    fontWeight: "800",
    color: "#1a1a1a",
  },
  statusPill: {
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusPillText: {
    fontSize: 12,
    fontWeight: "800",
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 8,
  },
  severityChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  severityChipText: {
    fontSize: 12,
    fontWeight: "700",
  },
  date: {
    fontSize: 12,
    color: "#999",
  },
  description: {
    fontSize: 14,
    color: "#444",
    lineHeight: 20,
    marginTop: 10,
  },
  progress: {
    flexDirection: "row",
    marginTop: 14,
  },
  progressStep: {
    flex: 1,
    alignItems: "center",
  },
  progressTrack: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "stretch",
  },
  progressLine: {
    flex: 1,
    height: 2,
    backgroundColor: "#e0e0e0",
  },
  progressLineHidden: {
    backgroundColor: "transparent",
  },
  progressDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#e0e0e0",
  },
  progressReached: {
    backgroundColor: "#4CAF50",
  },
  progressLabel: {
    fontSize: 11,
    color: "#aaa",
    marginTop: 4,
  },
  progressLabelReached: {
    color: "#1a1a1a",
    fontWeight: "600",
  },
  withdrawnNote: {
    fontSize: 13,
    color: "#757575",
    marginTop: 12,
  },
  withdrawLink: {
    alignSelf: "flex-start",
    marginTop: 14,
  },
  withdrawLinkText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#757575",
    textDecorationLine: "underline",
  },
  confirmBox: {
    backgroundColor: "#FDECEA",
    borderColor: "#F5C2C0",
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginTop: 14,
  },
  confirmTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#1a1a1a",
  },
  confirmText: {
    fontSize: 13,
    color: "#555",
    lineHeight: 18,
    marginTop: 4,
  },
  confirmActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 12,
  },
  keepButton: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#ccc",
    backgroundColor: "#fff",
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  keepButtonText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#444",
  },
  withdrawButton: {
    borderRadius: 20,
    backgroundColor: "#D32F2F",
    paddingHorizontal: 14,
    paddingVertical: 8,
    minWidth: 130,
    alignItems: "center",
  },
  withdrawButtonText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#fff",
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  withdrawError: {
    color: "#B71C1C",
    fontSize: 13,
    marginTop: 8,
  },
  emptyContent: { paddingTop: 72, gap: 24 },
  emptyCard: {
    alignItems: "center",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#fff",
    paddingHorizontal: 27,
    paddingTop: 30,
    paddingBottom: 23,
  },
  emptyIcon: {
    width: 65,
    height: 65,
    borderRadius: 21,
    backgroundColor: colors.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyCardTitle: {
    marginTop: 29,
    color: colors.ink,
    fontSize: 24,
    fontWeight: "700",
    textAlign: "center",
  },
  emptyCardText: {
    marginTop: 20,
    color: colors.muted,
    fontSize: 14,
    lineHeight: 19,
    textAlign: "center",
  },
  gymButton: {
    alignSelf: "stretch",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
    marginTop: 25,
    padding: 10,
    borderRadius: 14,
    backgroundColor: colors.soft,
  },
  gymButtonText: { color: colors.green, fontSize: 14, fontWeight: "700", textAlign: "center" },
  note: {
    minHeight: 111,
    padding: 17,
    borderRadius: 20,
    backgroundColor: colors.soft,
    gap: 12,
  },
  noteTitle: { color: colors.ink, fontSize: 15, fontWeight: "700" },
  noteText: { color: colors.muted, fontSize: 13, lineHeight: 18, maxWidth: 265 },
  empty: {
    alignItems: "center",
    paddingVertical: 60,
    paddingHorizontal: 20,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#1a1a1a",
    marginTop: 12,
  },
  emptyText: {
    fontSize: 14,
    color: "#888",
    textAlign: "center",
    marginTop: 6,
    lineHeight: 20,
  },
});
