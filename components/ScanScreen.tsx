import { useAppColors, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import { isAxiosError } from "axios";
import { CameraView, useCameraPermissions } from "expo-camera";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import { useWorkout } from "@/contexts/WorkoutContext";
import { parseMachineQr, ParsedMachineScan } from "@/utils/qr";
import { machineAPI } from "@/services/machineAPI";

type BarCodeScannedData = {
  data: string;
  type: string;
};

// The backend answers 409 when someone tries to check in to a machine staff marked out of order
const OUT_OF_ORDER_MESSAGE =
  "This machine is out of order. Pick another machine, or report a problem if something else is wrong.";

export default function ScanScreen() {
  const c = useAppColors();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { checkIn } = useWorkout();

  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const [lastResult, setLastResult] = useState<BarCodeScannedData | null>(null);
  const [parsed, setParsed] = useState<ParsedMachineScan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const handleScan = (result: BarCodeScannedData) => {
    if (scanned) return; // throttle double-fires
    setScanned(true);
    setLastResult(result);
    setMessage(null);
    setError(null);

    const parsedResult = parseMachineQr(result.data);
    if (parsedResult.error) {
      setParsed(null);
      setError(parsedResult.error);
      return;
    }
    setParsed(parsedResult.parsed || null);
  };

  const resetScan = () => {
    setScanned(false);
    setParsed(null);
    setError(null);
    setMessage(null);
  };

  const handleConfirmCheckIn = async () => {
    if (!parsed?.machineId) {
      setError("No machine ID found in QR code.");
      return;
    }

    const exerciseName = parsed.exercise || parsed.machineId;
    const muscleGroup = parsed.muscle || "General";

    try {
      await machineAPI.checkIn(parsed.machineId);
      checkIn(exerciseName, parsed.machineId, muscleGroup);
      setMessage(`Checked into ${parsed.machineId}`);
    } catch (e) {
      const response = isAxiosError(e) ? e.response : undefined;
      // Spring's error body is an object, so only show it when it's text
      const body: unknown = response?.data;
      const msg = typeof body === "string" ? body : e instanceof Error ? e.message : undefined;
      if (response?.status === 401) setError("Please sign in to check in.");
      else if (response?.status === 409) setError(OUT_OF_ORDER_MESSAGE);
      else if (response?.status === 404) setError("Machine not found.");
      else setError(msg || "Unable to check in right now.");
      return;
    }

    // Navigate to the related equipment list if we know the exercise
    if (parsed.exercise) {
      router.replace({
        pathname: "/workout/equipment/[exercise]",
        params: { exercise: parsed.exercise, muscle: parsed.muscle ?? undefined },
      });
    }
  };

  // Lets a member report a broken machine without checking in to it
  const handleReportProblem = () => {
    if (!parsed?.machineId) return;
    router.push({ pathname: "/report-issue", params: { code: parsed.machineId } });
  };

  if (!permission) {
    return (
      <CenteredScreen>
        <ActivityIndicator color={c.green} />
        <Text style={styles.subtitle}>Loading camera…</Text>
      </CenteredScreen>
    );
  }

  if (!permission.granted) {
    return (
      <CenteredScreen>
        <Text style={styles.title}>Camera permission is required to scan QR codes.</Text>
        <Text style={styles.subtitle}>Enable camera access to continue.</Text>
        <Pressable style={styles.button} onPress={requestPermission}>
          <Text style={styles.buttonText}>Grant Permission</Text>
        </Pressable>
      </CenteredScreen>
    );
  }

  return (
    <LinearGradient colors={[c.canvas, c.canvas, c.canvas]} style={{ flex: 1 }}>
      <View style={styles.container}>
        <Text style={styles.title}>Scan Machine QR</Text>
        <Text style={styles.subtitle}>
          Point your camera at the QR code on the machine. We’ll show the payload for now.
        </Text>

        <View style={styles.scannerFrame}>
          {!scanned ? (
            <CameraView
              style={StyleSheet.absoluteFillObject}
              facing="back"
              barcodeScannerSettings={{
                barcodeTypes: ["qr"],
              }}
              onBarcodeScanned={scanned ? undefined : handleScan}
            />
          ) : (
            <View style={styles.resultBox}>
              <Text style={styles.resultLabel}>Last scan</Text>
              <Text style={styles.resultText}>{lastResult?.data || "No data"}</Text>
              {parsed?.machineId && (
                <>
                  <Text style={styles.metaText}>Machine: {parsed.machineId}</Text>
                  {parsed.exercise && <Text style={styles.metaText}>Exercise: {parsed.exercise}</Text>}
                  {parsed.muscle && <Text style={styles.metaText}>Muscle: {parsed.muscle}</Text>}
                  <Pressable style={styles.button} onPress={handleConfirmCheckIn}>
                    <Text style={styles.buttonText}>Confirm Check-In</Text>
                  </Pressable>
                  <Pressable style={[styles.button, styles.reportButton]} onPress={handleReportProblem}>
                    <Text style={styles.reportButtonText}>Report a Problem</Text>
                  </Pressable>
                </>
              )}
              <Pressable style={[styles.button, styles.secondaryButton]} onPress={resetScan}>
                <Text style={styles.secondaryButtonText}>Scan Again</Text>
              </Pressable>
            </View>
          )}
        </View>

        {error && (
          <View style={[styles.metaBox, styles.errorBox]}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {message && (
          <View style={[styles.metaBox, styles.successBox]}>
            <Text style={styles.successText}>{message}</Text>
          </View>
        )}

        {lastResult && (
          <View style={styles.metaBox}>
            <Text style={styles.metaText}>Type: {lastResult.type}</Text>
            <Text style={styles.metaText}>Raw: {lastResult.data}</Text>
          </View>
        )}
      </View>
    </LinearGradient>
  );
}

const CenteredScreen: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const c = useAppColors();
  const styles = useThemedStyles(createStyles);
  return (
  <LinearGradient colors={[c.canvas, c.canvas, c.canvas]} style={{ flex: 1 }}>
    <View style={[styles.container, { justifyContent: "center" }]}>{children}</View>
  </LinearGradient>
);
};

const createStyles = (c: AppColors) => StyleSheet.create({
  container: { flex: 1, padding: 20, paddingTop: 60 },
  title: {
    fontSize: 26,
    color: c.green,
    fontWeight: "900",
    textAlign: "center",
    marginBottom: 10,
  },
  subtitle: {
    color: c.muted,
    textAlign: "center",
    marginBottom: 20,
    lineHeight: 20,
  },
  scannerFrame: {
    height: 320,
    borderRadius: 18,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: c.green,
    backgroundColor: c.pale,
  },
  resultBox: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
    gap: 10,
  },
  resultLabel: { color: c.muted, fontSize: 14 },
  resultText: { color: c.green, fontSize: 16, fontWeight: "700", textAlign: "center" },
  button: {
    marginTop: 10,
    backgroundColor: c.primary,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: c.green,
  },
  buttonText: { color: c.onPrimary, fontWeight: "900" },
  metaBox: {
    marginTop: 20,
    padding: 14,
    borderRadius: 10,
    backgroundColor: c.pale,
    borderWidth: 1,
    borderColor: c.green,
  },
  metaText: { color: c.muted, marginBottom: 4 },
  secondaryButton: {
    backgroundColor: c.pale,
  },
  secondaryButtonText: { color: c.green, fontWeight: "900" },
  reportButton: { backgroundColor: c.errorFill, borderColor: c.error },
  reportButtonText: { color: c.error, fontWeight: "900" },
  errorBox: { borderColor: c.error, backgroundColor: c.errorFill },
  errorText: { color: c.error, textAlign: "center" },
  successBox: { borderColor: c.green, backgroundColor: c.pale },
  successText: { color: c.green, textAlign: "center" },
});
