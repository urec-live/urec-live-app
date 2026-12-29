import { useAppColors, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import { useRouter } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppleSignInButton } from "@/components/AppleSignInButton";
import type { AppleSignInCredential } from "@/services/authAPI";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";

import { UNREACHABLE_COPY } from "@/constants/backendStatus";
import { createCatalogStyles } from "@/constants/catalogStyles";
import { useAuth } from "@/contexts/AuthContext";
import { unreachableKind } from "@/services/backendStatus";

function AuthField({ label, ...props }: TextInputProps & { label: string }) {
  const catalogStyles = useThemedStyles(createCatalogStyles);

  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        {...props}
        accessibilityLabel={label}
        selectionColor={themeColors.green}
        style={[catalogStyles.input, styles.input]}
      />
    </View>
  );
}

export default function LoginScreen() {
  const catalogStyles = useThemedStyles(createCatalogStyles);

  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const [isRegistering, setIsRegistering] = useState(false);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const { signIn, signInWithGoogle, signInWithApple, signUp } = useAuth();
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [googlePending, setGooglePending] = useState(false);
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const handleAuth = async () => {
    if (!username || !password) {
      Alert.alert("Error", "Please enter both username and password.");
      return;
    }

    if (isRegistering) {
      if (!email || !confirmPassword) {
        Alert.alert("Error", "Please fill in all fields.");
        return;
      }
      if (password !== confirmPassword) {
        Alert.alert("Error", "Passwords do not match.");
        return;
      }
      
      try {
        setLoading(true);
        await signUp(username, email, password);
        Alert.alert("Success", "Registration successful!");
        router.replace("/(tabs)");
      } catch (error: any) {
        const unreachable = unreachableKind(error);
        if (unreachable) Alert.alert("Couldn't register", UNREACHABLE_COPY[unreachable].short);
        else Alert.alert("Registration Failed", error.response?.data?.message || "Failed to register. Please try again.");
      } finally {
        setLoading(false);
      }
    } else {
      try {
        setLoading(true);
        await signIn(username, password);
        router.replace("/(tabs)");
      } catch (error: any) {
        // Without this, a server that can't be reached looked like a wrong password
        const unreachable = unreachableKind(error);
        if (unreachable) Alert.alert("Couldn't sign in", UNREACHABLE_COPY[unreachable].short);
        else Alert.alert("Login Failed", error.response?.data?.message || "Invalid credentials. Please try again.");
      } finally {
        setLoading(false);
      }
    }
  };

  const handleGoogleToken = async (idToken: string) => {
    try {
      setLoading(true);
      setGooglePending(true);
      setGoogleError(null);
      await signInWithGoogle(idToken);
      router.replace("/(tabs)");
    } catch (error: any) {
      const unreachable = unreachableKind(error);
      setGoogleError(
        error.code === "ECONNABORTED"
          ? "The server took too long to wake up. Please try Google sign-in again."
          : unreachable
            ? UNREACHABLE_COPY[unreachable].short
            : error.response?.data?.error || "Google sign-in failed. Please try again.",
      );
    } finally {
      setGooglePending(false);
      setLoading(false);
    }
  };

  const handleProviderBusy = (busy: boolean) => {
    setLoading(busy);
    if (busy) setGoogleError(null);
  };

  const handleAppleCredential = async (credential: AppleSignInCredential) => {
    setGoogleError(null);
    try {
      await signInWithApple(credential);
      router.replace("/(tabs)");
    } catch (error: any) {
      const unreachable = unreachableKind(error);
      setGoogleError(unreachable ? UNREACHABLE_COPY[unreachable].short
        : error.response?.data?.error || "Apple sign-in failed. Please try again.");
    }
  };

  return (
    <View style={styles.screen}>
      <Image
        accessible={false}
        source={require("@/assets/images/auth-background.jpg")}
        resizeMode="stretch"
        style={styles.background}
      />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.keyboardArea}
      >
        <ScrollView
          contentContainerStyle={[styles.scrollContent, {
            paddingTop: Math.max(insets.top, 24),
            paddingBottom: Math.max(insets.bottom, 24) + (isRegistering ? 0 : 48),
          }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          <View style={styles.content}>
            <View style={styles.header}>
              <Text accessibilityRole="header" style={styles.title}>
                {isRegistering ? "Create your account" : "Sign in"}
              </Text>
              <Text style={styles.subtitle}>
                {isRegistering
                  ? "Create an account to get started."
                  : "Welcome back! Sign in to your account to continue."}
              </Text>
            </View>

            <View style={[catalogStyles.card, styles.form]}>
              <AuthField
                label="Username"
                value={username}
                onChangeText={setUsername}
                autoCapitalize="none"
                editable={!loading}
              />

              {isRegistering && (
                <AuthField
                  label="Email"
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  editable={!loading}
                />
              )}

              <AuthField
                label="Password"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                editable={!loading}
              />

              {isRegistering && (
                <AuthField
                  label="Confirm Password"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry
                  editable={!loading}
                />
              )}

              {isRegistering && <Text style={styles.statusText}>Creating an account backs up the workouts and routine saved on this device.</Text>}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={isRegistering ? "Register" : "Login"}
                accessibilityState={{ busy: loading, disabled: loading }}
                style={({ pressed }) => [
                  catalogStyles.button,
                  styles.button,
                  (pressed || loading) && styles.dimmed,
                ]}
                onPress={handleAuth}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color={themeColors.onPrimary} />
                ) : (
                  <Text style={[catalogStyles.buttonText, styles.buttonText]}>
                    {isRegistering ? "Register" : "Login"}
                  </Text>
                )}
              </Pressable>

              {(Platform.OS === "ios" || Platform.OS === "android" || Platform.OS === "web") && (
                <>
                  <View style={styles.dividerRow}>
                    <View style={styles.dividerLine} />
                    <Text style={styles.dividerText}>or</Text>
                    <View style={styles.dividerLine} />
                  </View>
                  {Platform.OS === "ios" ? <AppleSignInButton disabled={loading} onCredential={handleAppleCredential} onBusyChange={handleProviderBusy} /> : null}
                  <GoogleSignInButton disabled={loading} onToken={handleGoogleToken} onBusyChange={handleProviderBusy} />
                  {googlePending ? (
                    <Text style={styles.statusText}>Signing you in. The server may take a few minutes to wake up.</Text>
                  ) : null}
                  {googleError ? <Text style={[catalogStyles.error, styles.errorText]}>{googleError}</Text> : null}
                </>
              )}
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isRegistering ? "Already have an account? Login" : "Don't have an account? Register"}
              style={[styles.linkTarget, styles.toggleTarget]}
              onPress={() => {
                setIsRegistering(!isRegistering);
                setUsername("");
                setEmail("");
                setPassword("");
                setConfirmPassword("");
              }}
              disabled={loading}
            >
              <Text style={[styles.toggleText, loading && styles.dimmed]}>
                {isRegistering ? "Already have an account? " : "Don’t have an account? "}
                <Text style={styles.toggleAction}>{isRegistering ? "Login" : "Register"}</Text>
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              style={styles.linkTarget}
              onPress={() => router.canGoBack() ? router.back() : router.replace("/workout")}
              disabled={loading}
            >
              <Text style={styles.footerText}>Continue as guest</Text>
            </Pressable>

            <View style={styles.footer}>
              <Pressable accessibilityRole="link" style={styles.linkTarget} onPress={() => router.push("/privacy-policy")}>
                <Text style={styles.footerText}>Privacy policy</Text>
              </Pressable>
              <View style={styles.footerSeparator} />
              <Pressable accessibilityRole="link" style={styles.linkTarget} onPress={() => router.push("/support")}>
                <Text style={styles.footerText}>Help & support</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close sign in"
        disabled={loading}
        onPress={() => router.canGoBack() ? router.back() : router.replace("/workout")}
        style={({ pressed }) => [styles.closeButton, { top: insets.top + 8 }, (pressed || loading) && styles.dimmed]}
      >
        <Text style={styles.closeIcon}>×</Text>
      </Pressable>
    </View>
  );
}

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  screen: { flex: 1, backgroundColor: themeColors.canvas },
  background: { ...StyleSheet.absoluteFillObject, width: "100%", height: "100%" },
  keyboardArea: { flex: 1 },
  closeButton: {
    position: "absolute",
    right: 18,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: themeColors.paper,
    alignItems: "center",
    justifyContent: "center",
  },
  closeIcon: { color: themeColors.forest, fontSize: 30, lineHeight: 34 },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 18,
  },
  content: { width: "100%", maxWidth: 440 },
  header: { marginHorizontal: 19, marginBottom: 29 },
  title: { color: themeColors.forest, fontSize: 42, fontWeight: "900", letterSpacing: -0.9, marginBottom: 8 },
  subtitle: { color: themeColors.muted, fontSize: 15, lineHeight: 21, maxWidth: 280 },
  form: {
    backgroundColor: themeColors.paper,
    borderColor: themeColors.pale,
    borderRadius: 16,
    gap: 15,
    marginVertical: 0,
    padding: 18,
    shadowColor: "#151715",
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  field: { gap: 7 },
  fieldLabel: { color: themeColors.forest, fontSize: 15, fontWeight: "700" },
  input: {
    minHeight: 50,
    marginVertical: 0,
    color: themeColors.forest,
    backgroundColor: themeColors.pale,
    borderColor: themeColors.line,
  },
  button: {
    minHeight: 53,
    justifyContent: "center",
    marginVertical: 0,
    marginTop: 2,
    borderRadius: 13,
    backgroundColor: themeColors.primary,
  },
  buttonText: { fontWeight: "700" },
  dimmed: { opacity: 0.6 },
  linkTarget: { minHeight: 44, justifyContent: "center", paddingHorizontal: 8, paddingVertical: 8 },
  toggleTarget: { marginVertical: 7 },
  toggleText: { color: themeColors.green, fontSize: 15, textAlign: "center" },
  toggleAction: { fontWeight: "800" },
  footer: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    columnGap: 10,
    paddingTop: 7,
    borderTopWidth: 1,
    borderTopColor: themeColors.line,
  },
  footerSeparator: { width: 1, height: 15, backgroundColor: themeColors.muted },
  footerText: { color: themeColors.muted, fontSize: 15, textAlign: "center" },
  dividerRow: { alignItems: "center", flexDirection: "row", gap: 12 },
  dividerLine: { backgroundColor: themeColors.line, flex: 1, height: 1 },
  dividerText: { color: themeColors.muted },
  errorText: { fontSize: 13, textAlign: "center", marginVertical: 0 },
  statusText: { color: themeColors.muted, fontSize: 13, textAlign: "center" },
}));
