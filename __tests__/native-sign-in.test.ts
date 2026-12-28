import { nativeAppleSignIn, nativeGoogleSignIn, signInWasCancelled } from "@/services/nativeSignIn";
import { authAPI } from "@/services/authAPI";
import * as Apple from "expo-apple-authentication";
import { GoogleSignin } from "@react-native-google-signin/google-signin";

jest.mock("@/services/authAPI", () => ({ authAPI: { appleChallenge: jest.fn() } }));
jest.mock("expo-apple-authentication", () => ({
  signInAsync: jest.fn(), AppleAuthenticationScope: { EMAIL: 0 },
}));
jest.mock("@react-native-google-signin/google-signin", () => ({
  GoogleSignin: { configure: jest.fn(), hasPlayServices: jest.fn(), signIn: jest.fn() },
  isSuccessResponse: (response: { type: string }) => response.type === "success",
  isErrorWithCode: (error: { code?: string }) => Boolean(error?.code),
  statusCodes: { SIGN_IN_CANCELLED: "cancelled", PLAY_SERVICES_NOT_AVAILABLE: "unavailable" },
}));

beforeEach(() => jest.clearAllMocks());

test("Google uses the backend audience and returns only the ID token", async () => {
  jest.mocked(GoogleSignin.signIn).mockResolvedValue({ type: "success", data: { idToken: "google-id" } } as any);
  expect(await nativeGoogleSignIn()).toBe("google-id");
  expect(GoogleSignin.configure).toHaveBeenCalledWith({
    webClientId: "697367662485-066rm2kanfm0bjfj6l3sq5ephfme5pla.apps.googleusercontent.com",
    iosClientId: "697367662485-0g6h7dhs45dka8rg8pup3jni90sbopif.apps.googleusercontent.com",
  });
});

test("Google cancellation does not exchange a token and missing tokens fail", async () => {
  jest.mocked(GoogleSignin.signIn).mockResolvedValueOnce({ type: "cancelled", data: null });
  expect(await nativeGoogleSignIn()).toBeNull();
  jest.mocked(GoogleSignin.signIn).mockResolvedValueOnce({ type: "success", data: { idToken: null } } as any);
  await expect(nativeGoogleSignIn()).rejects.toThrow("Google did not return");
});

test("Apple binds its native request and backend exchange to a fresh server nonce", async () => {
  jest.mocked(authAPI.appleChallenge).mockResolvedValue({ nonce: "one-use-nonce" });
  jest.mocked(Apple.signInAsync).mockResolvedValue({ state: "one-use-nonce", identityToken: "apple-id", authorizationCode: "apple-code" } as any);
  expect(await nativeAppleSignIn()).toEqual({ nonce: "one-use-nonce", idToken: "apple-id", authorizationCode: "apple-code" });
  expect(Apple.signInAsync).toHaveBeenCalledWith({ nonce: "one-use-nonce", state: "one-use-nonce", requestedScopes: [0] });
});

test("Apple refuses a response from a different request", async () => {
  jest.mocked(authAPI.appleChallenge).mockResolvedValue({ nonce: "expected" });
  jest.mocked(Apple.signInAsync).mockResolvedValue({ state: "other", identityToken: "apple-id", authorizationCode: "apple-code" } as any);
  await expect(nativeAppleSignIn()).rejects.toThrow("complete sign-in credentials");
  expect(signInWasCancelled({ code: "ERR_REQUEST_CANCELED" })).toBe(true);
  expect(signInWasCancelled({ code: "cancelled" })).toBe(true);
  expect(signInWasCancelled(new Error("failed"))).toBe(false);
});
