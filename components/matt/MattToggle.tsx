import { useAppColors } from '@/contexts/DisplayContext';
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Pressable, Switch, Text, View } from "react-native";
import { useAuth } from "@/contexts/AuthContext";
import { MattAvatar } from "./MattAvatar";

const enabledKey = (user: string) => "matt:enabled:" + user;

export function MattToggle() {
  const themeColors = useAppColors();

  const { user } = useAuth();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  useFocusEffect(
    useCallback(() => {
      let current = true;
      if (user)
        AsyncStorage.getItem(enabledKey(user.username)).then((v) => {
          if (current) setEnabled(v === "true");
        });
      return () => {
        current = false;
      };
    }, [user]),
  );
  async function change(next: boolean) {
    if (!user) return;
    try {
      await AsyncStorage.setItem(enabledKey(user.username), String(next));
      setEnabled(next);
      if (next) router.navigate("/(tabs)/(ai)/matt");
    } catch {
      Alert.alert("Could not save your Matt preference");
    }
  }
  return (
    <View
      style={{
        margin: 16,
        borderRadius: 20,
        padding: 16,
        backgroundColor: themeColors.pale,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
      }}
    >
      <MattAvatar size={60} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={{ fontSize: 20, fontWeight: "700", color: themeColors.green }}>
          Enable Matt
        </Text>
        <Text style={{ color: themeColors.muted }}>Your voice workout trainer</Text>
        {enabled && (
          <Pressable
            onPress={() => router.navigate("/(tabs)/(ai)/matt")}
            accessibilityRole="button"
            hitSlop={6}
          >
            <Text
              style={{
                color: themeColors.green,
                fontWeight: "700",
                paddingVertical: 5,
              }}
            >
              Open Matt →
            </Text>
          </Pressable>
        )}
      </View>
      <Switch
        accessibilityLabel="Enable Matt"
        disabled={enabled === null}
        value={enabled === true}
        onValueChange={change}
      />
    </View>
  );
}
