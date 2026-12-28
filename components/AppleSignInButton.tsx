import { useAppColors } from '@/contexts/DisplayContext';
import React, { useEffect, useRef, useState } from "react";
import { Platform, View, Text } from "react-native";
import * as AppleAuthentication from "expo-apple-authentication";
import { AppleSignInCredential } from "@/services/authAPI";
import { nativeAppleSignIn, nativeSignInError, signInWasCancelled } from "@/services/nativeSignIn";
import { UNREACHABLE_COPY } from "@/constants/backendStatus";
import { unreachableKind } from "@/services/backendStatus";

export function AppleSignInButton({ disabled, onCredential, onBusyChange }: {
  disabled?: boolean;
  onCredential: (credential: AppleSignInCredential) => Promise<void>;
  onBusyChange: (busy: boolean) => void;
}) {
  const themeColors = useAppColors();

  const [available, setAvailable] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef(false);
  useEffect(() => {
    let active = true;
    if (Platform.OS === "ios") AppleAuthentication.isAvailableAsync().then(value => {
      if (active) setAvailable(value);
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  if (!available) return null;
  const start = async () => {
    if (disabled || pending.current) return;
    pending.current = true;
    onBusyChange(true);
    setError(null);
    try {
      await onCredential(await nativeAppleSignIn());
    } catch (failure) {
      const unreachable = unreachableKind(failure);
      if (!signInWasCancelled(failure)) setError(unreachable ? UNREACHABLE_COPY[unreachable].short : nativeSignInError(failure, "Apple"));
    } finally {
      pending.current = false;
      onBusyChange(false);
    }
  };
  return <View pointerEvents={disabled ? "none" : "auto"} accessibilityState={{ disabled }} style={{ opacity: disabled ? 0.5 : 1 }}>
    <AppleAuthentication.AppleAuthenticationButton
      buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
      buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
      cornerRadius={8} style={{ width: "100%", height: 48 }} onPress={start} />
    {error ? <Text accessibilityRole="alert" style={{ color: themeColors.error, textAlign: "center" }}>{error}</Text> : null}
  </View>;
}
