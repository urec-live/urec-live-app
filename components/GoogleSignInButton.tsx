import { useAppColors } from '@/contexts/DisplayContext';
import React, { useRef, useState } from "react";
import { View, Text } from "react-native";
import { GoogleSigninButton } from "@react-native-google-signin/google-signin";
import { nativeGoogleSignIn, nativeSignInError, signInWasCancelled } from "@/services/nativeSignIn";

interface GoogleSignInButtonProps {
  disabled?: boolean;
  onToken: (idToken: string) => void | Promise<void>;
  onBusyChange?: (busy: boolean) => void;
}

export function GoogleSignInButton({ disabled = false, onToken, onBusyChange }: GoogleSignInButtonProps) {
  const themeColors = useAppColors();

  const pending = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const start = async () => {
    if (disabled || pending.current) return;
    pending.current = true;
    onBusyChange?.(true);
    setError(null);
    try {
      const token = await nativeGoogleSignIn();
      if (token) await onToken(token);
    } catch (failure) {
      if (!signInWasCancelled(failure)) setError(nativeSignInError(failure, "Google"));
    } finally {
      pending.current = false;
      onBusyChange?.(false);
    }
  };
  return <View style={{ width: "100%" }}>
    <GoogleSigninButton accessibilityLabel="Continue with Google" size={GoogleSigninButton.Size.Wide}
      color={GoogleSigninButton.Color.Light} disabled={disabled} onPress={start} style={{ width: "100%", height: 52 }} />
    {error ? <Text accessibilityRole="alert" style={{ color: themeColors.error, textAlign: "center" }}>{error}</Text> : null}
  </View>;
}
