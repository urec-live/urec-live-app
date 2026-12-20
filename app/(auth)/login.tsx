import { MaterialCommunityIcons } from "@expo/vector-icons";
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

import { GoogleSignInButton } from "@/components/GoogleSignInButton";
import { workoutColors as c } from "@/components/workout/palette";
import { UNREACHABLE_COPY } from "@/constants/backendStatus";
import { catalogStyles } from "@/constants/catalogStyles";
import { useAuth } from "@/contexts/AuthContext";
import { unreachableKind } from "@/services/backendStatus";

function AuthField({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        {...props}
        accessibilityLabel={label}
        selectionColor={c.green}
        style={[catalogStyles.input, styles.input]}
      />
    </View>
  );
}

export default function LoginScreen() {
  const [isRegistering, setIsRegistering] = useState(false);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  /** The community rules and privacy policy box on the sign-up form. */
  const [agreed, setAgreed] = useState(false);
  const [loading, setLoading] = useState(false);
  const { signIn, signInWithGoogle, signUp } = useAuth();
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
      if (!agreed) {
        Alert.alert("Error", "Agree to the Community rules and Privacy policy to create an account.");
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
        else Alert.alert("Registration Failed", error.response?.data?.error || error.response?.data?.message || "Failed to register. Please try again.");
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

              {isRegistering && (
                <View style={styles.agreeRow}>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityLabel="I agree to the Community rules and Privacy policy"
                    accessibilityState={{ checked: agreed, disabled: loading }}
                    hitSlop={8}
                    onPress={() => setAgreed((value) => !value)}
                    disabled={loading}
                    testID="agree-checkbox"
                  >
                    <MaterialCommunityIcons
                      name={agreed ? "checkbox-marked" : "checkbox-blank-outline"}
                      size={26}
                      color={agreed ? "#166247" : c.muted}
                    />
                  </Pressable>
                  <Text style={styles.agreeText}>
                    {"I agree to the "}
                    <Text accessibilityRole="link" style={styles.agreeLink} onPress={() => router.push("/community-rules")}>
                      Community rules
                    </Text>
                    {" and "}
                    <Text accessibilityRole="link" style={styles.agreeLink} onPress={() => router.push("/privacy-policy")}>
                      Privacy policy
                    </Text>
                  </Text>
                </View>
              )}
              {isRegistering && <Text style={styles.statusText}>Creating an account backs up the workouts and routine saved on this device.</Text>}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={isRegistering ? "Register" : "Login"}
                accessibilityState={{ busy: loading, disabled: loading || (isRegistering && !agreed) }}
                style={({ pressed }) => [
                  catalogStyles.button,
                  styles.button,
                  (pressed || loading || (isRegistering && !agreed)) && styles.dimmed,
                ]}
                onPress={handleAuth}
                disabled={loading || (isRegistering && !agreed)}
              >
                {loading ? (
                  <ActivityIndicator color={c.paper} />
                ) : (
                  <Text style={[catalogStyles.buttonText, styles.buttonText]}>
                    {isRegistering ? "Register" : "Login"}
                  </Text>
                )}
              </Pressable>

              {Platform.OS === "web" && !isRegistering && (
                <>
                  <View style={styles.dividerRow}>
                    <View style={styles.dividerLine} />
                    <Text style={styles.dividerText}>or</Text>
                    <View style={styles.dividerLine} />
                  </View>
                  <GoogleSignInButton disabled={loading} onToken={handleGoogleToken} />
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
                setAgreed(false);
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
              <Pressable accessibilityRole="link" style={styles.linkTarget} onPress={() => router.push("/community-rules")}>
                <Text style={styles.footerText}>Community rules</Text>
              </Pressable>
              <View style={styles.footerSeparator} />
              <Pressable accessibilityRole="link" style={styles.linkTarget} onPress={() => router.push("/support")}>
                <Text style={styles.footerText}>Help & support</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.canvas },
  background: { ...StyleSheet.absoluteFillObject, width: "100%", height: "100%" },
  keyboardArea: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 18,
  },
  content: { width: "100%", maxWidth: 440 },
  header: { marginHorizontal: 19, marginBottom: 29 },
  title: { color: "#103B2E", fontSize: 42, fontWeight: "900", letterSpacing: -0.9, marginBottom: 8 },
  subtitle: { color: c.muted, fontSize: 15, lineHeight: 21, maxWidth: 280 },
  form: {
    backgroundColor: c.paper,
    borderColor: "#E8EEE6",
    borderRadius: 16,
    gap: 15,
    marginVertical: 0,
    padding: 18,
    shadowColor: c.forest,
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  field: { gap: 7 },
  fieldLabel: { color: "#103B2E", fontSize: 15, fontWeight: "700" },
  input: {
    minHeight: 50,
    marginVertical: 0,
    color: c.forest,
    backgroundColor: "#F0F3EF",
    borderColor: c.line,
  },
  button: {
    minHeight: 53,
    justifyContent: "center",
    marginVertical: 0,
    marginTop: 2,
    borderRadius: 13,
    backgroundColor: "#166247",
  },
  buttonText: { fontWeight: "700" },
  dimmed: { opacity: 0.6 },
  linkTarget: { minHeight: 44, justifyContent: "center", paddingHorizontal: 8, paddingVertical: 8 },
  toggleTarget: { marginVertical: 7 },
  toggleText: { color: "#166247", fontSize: 15, textAlign: "center" },
  toggleAction: { fontWeight: "800" },
  footer: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    columnGap: 10,
    paddingTop: 7,
    borderTopWidth: 1,
    borderTopColor: c.line,
  },
  footerSeparator: { width: 1, height: 15, backgroundColor: c.muted },
  footerText: { color: c.muted, fontSize: 15, textAlign: "center" },
  dividerRow: { alignItems: "center", flexDirection: "row", gap: 12 },
  dividerLine: { backgroundColor: c.line, flex: 1, height: 1 },
  dividerText: { color: c.muted },
  errorText: { fontSize: 13, textAlign: "center", marginVertical: 0 },
  statusText: { color: c.muted, fontSize: 13, textAlign: "center" },
  agreeRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  agreeText: { flex: 1, color: c.forest, fontSize: 14, lineHeight: 20 },
  agreeLink: { color: "#166247", fontWeight: "700", textDecorationLine: "underline" },
});
