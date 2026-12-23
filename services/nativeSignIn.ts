import * as AppleAuthentication from "expo-apple-authentication";
import { GoogleSignin, isSuccessResponse, isErrorWithCode, statusCodes } from "@react-native-google-signin/google-signin";
import { GOOGLE_IOS_CLIENT_ID, GOOGLE_WEB_CLIENT_ID } from "@/constants/nativeAuth";
import { authAPI, AppleSignInCredential } from "@/services/authAPI";

export function signInWasCancelled(error: unknown): boolean {
  const code = (error as { code?: string })?.code;
  return code === "ERR_REQUEST_CANCELED" || code === statusCodes.SIGN_IN_CANCELLED;
}

export async function nativeGoogleSignIn(): Promise<string | null> {
  GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID, iosClientId: GOOGLE_IOS_CLIENT_ID });
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const response = await GoogleSignin.signIn();
  if (!isSuccessResponse(response)) return null;
  if (!response.data.idToken) throw new Error("Google did not return a sign-in token. Please try again.");
  return response.data.idToken;
}

export function nativeSignInError(error: unknown, provider: "Google" | "Apple"): string {
  if (isErrorWithCode(error) && error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
    return "Google Play services are unavailable. Update Google Play services, then try again.";
  }
  return `${provider} sign-in could not finish. Please try again.`;
}

export async function nativeAppleSignIn(): Promise<AppleSignInCredential> {
  const { nonce } = await authAPI.appleChallenge();
  const credential = await AppleAuthentication.signInAsync({
    requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL],
    nonce,
    state: nonce,
  });
  if (credential.state !== nonce || !credential.identityToken || !credential.authorizationCode) {
    throw new Error("Apple did not return complete sign-in credentials. Please try again.");
  }
  return { idToken: credential.identityToken, authorizationCode: credential.authorizationCode, nonce };
}
