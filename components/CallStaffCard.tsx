import { useMachineActionPathnames } from "@/components/navigation/exercise-navigation-context";
import { useAppColors, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { HELP_STATUS_DISPLAY } from "@/constants/helpRequests";
import { useHelpRequest } from "@/contexts/HelpRequestContext";

interface Props {
  equipmentId: number;
  /** Sent when the member is clearly doing one exercise, so staff and the how-to link match it. */
  exerciseName?: string;
}

export default function CallStaffCard({ equipmentId, exerciseName }: Props) {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const router = useRouter();
  const actionPaths = useMachineActionPathnames();
  const { activeRequest } = useHelpRequest();

  const openRequest = () => router.push(actionPaths.help);

  const handleCall = async () => {
    router.push({ pathname: actionPaths.help, params: { equipmentId: String(equipmentId), exerciseName } });
  };

  if (activeRequest) {
    const display = HELP_STATUS_DISPLAY[activeRequest.status];
    const here = activeRequest.equipmentId === equipmentId;
    return (
      <View style={styles.container} testID="call-staff-card">
        <Text style={[styles.status, { color: display.color }]}>
          {here ? `Help requested: ${display.label}` : `You asked for help at ${activeRequest.equipmentName}`}
        </Text>
        <Pressable accessibilityRole="button" style={styles.button} onPress={openRequest}>
          <MaterialCommunityIcons name={display.icon} size={17} color={themeColors.info} />
          <Text style={styles.buttonText}>View your help request</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container} testID="call-staff-card">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Call staff"
        style={styles.button}
        onPress={handleCall}
      >
        <MaterialCommunityIcons name="face-agent" size={17} color={themeColors.info} />
        <Text style={styles.buttonText}>Call staff</Text>
      </Pressable>

    </View>
  );
}

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  container: { maxWidth: "100%", alignItems: "flex-start", gap: 6 },
  status: { fontSize: 13, fontWeight: "600" },
  error: { color: themeColors.error, fontSize: 13, maxWidth: 240 },
  button: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 48,
    minWidth: 105,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: themeColors.infoFill,
    borderWidth: 1,
    borderColor: `${themeColors.info}40`,
  },
  buttonText: { flexShrink: 1, color: themeColors.info, fontWeight: "600", fontSize: 13 },
  disabled: { opacity: 0.5 },
}));
