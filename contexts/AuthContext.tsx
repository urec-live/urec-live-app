import { beginGuestBackup, discardGuestBackup } from "@/services/guestWorkouts";
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { authAPI, setAuthFailureHandler } from '../services/authAPI';
import { COMMUNITY_RULES_VERSION } from '@/constants/communityRulesVersion';
import { clearUserCache, preloadCache } from '../services/resourceCache';
import { disableNudgeNotifications } from '../services/workoutNudgeNotifications';

interface User {
  username: string;
  email: string;
  backupOnCreate?: boolean;
  /**
   * The community rules version this member agreed to: null if they haven't, undefined if this
   * copy was saved before the app knew (chat asks the server then).
   */
  communityRulesVersion?: number | null;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  signIn: (username: string, password: string) => Promise<void>;
  signInWithGoogle: (idToken: string) => Promise<void>;
  signUp: (username: string, email: string, password: string) => Promise<void>;
  signOut: (options?: { deletedAccount?: boolean }) => Promise<void>;
  /** Saves the community rules version the member agreed to (or null, after a rules update). */
  setCommunityRulesVersion: (version: number | null) => Promise<void>;
  restoreToken: () => Promise<void>;
  isSignedIn: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

async function prepareNewAccountBackup(user: User): Promise<User> {
  if (!user.backupOnCreate) return user;
  try {
    await beginGuestBackup(user.username, true);
    const ready = { username: user.username, email: user.email, communityRulesVersion: user.communityRulesVersion };
    await AsyncStorage.setItem("user", JSON.stringify(ready));
    return ready;
  } catch {
    // Keep the consent from registration so the next restore can retry local storage.
    return user;
  }
}

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSignedIn, setIsSignedIn] = useState(false);

  // Try to restore token on app load
  useEffect(() => {
    restoreToken();
    setAuthFailureHandler(() => {
      clearUserCache();
      setUser(null);
      setIsSignedIn(false);
    });
  }, []);

  const restoreToken = async () => {
    try {
      setLoading(true);
      // Saved data into memory first, so the first screens show it instead of a spinner
      await preloadCache();
      const userData = await AsyncStorage.getItem('user');
      const accessToken = await AsyncStorage.getItem('accessToken');

      if (userData && accessToken) {
        setUser(await prepareNewAccountBackup(JSON.parse(userData)));
        setIsSignedIn(true);
      } else {
        setUser(null);
        setIsSignedIn(false);
      }
    } catch (error) {
      console.error('Error restoring token:', error);
      setUser(null);
      setIsSignedIn(false);
    } finally {
      setLoading(false);
    }
  };

  const signIn = async (username: string, password: string) => {
    try {
      const response = await authAPI.login(username, password);

      // Store tokens
      await AsyncStorage.setItem('accessToken', response.accessToken);
      await AsyncStorage.setItem('refreshToken', response.refreshToken);

      // Store user info
      const userData: User = {
        username: response.username,
        email: response.email,
        communityRulesVersion: response.communityRulesVersion ?? null,
      };
      await AsyncStorage.setItem('user', JSON.stringify(userData));

      setUser(userData);
      setIsSignedIn(true);
    } catch (error) {
      console.error('Sign in error:', error);
      throw error;
    }
  };

  const persistAuthenticatedUser = async (response: {
    accessToken: string;
    refreshToken: string;
    username: string;
    email: string;
    accountCreated?: boolean;
    communityRulesVersion?: number | null;
  }) => {
    await AsyncStorage.setItem('accessToken', response.accessToken);
    await AsyncStorage.setItem('refreshToken', response.refreshToken);

    const userData: User = {
      username: response.username,
      email: response.email,
      communityRulesVersion: response.communityRulesVersion ?? null,
    };
    await AsyncStorage.setItem('user', JSON.stringify(userData));
    if (response.accountCreated) await beginGuestBackup(userData.username, true).catch(() => {});
    setUser(userData);
    setIsSignedIn(true);
  };

  const signInWithGoogle = async (idToken: string) => {
    try {
      const response = await authAPI.loginWithGoogle(idToken);
      await persistAuthenticatedUser(response);
    } catch (error) {
      console.error('Google sign in error:', error);
      throw error;
    }
  };

  const signUp = async (username: string, email: string, password: string) => {
    try {
      // The sign-up form only enables Register once the rules box is ticked
      const response = await authAPI.register(username, email, password, COMMUNITY_RULES_VERSION);

      await persistAuthenticatedUser({ ...response, accountCreated: true });
    } catch (error) {
      console.error('Sign up error:', error);
      throw error;
    }
  };

  // Stable, so chat screens can list it in effect dependencies.
  const userRef = useRef(user);
  userRef.current = user;
  const setCommunityRulesVersion = useCallback(async (version: number | null) => {
    const current = userRef.current;
    if (!current || current.communityRulesVersion === version) return;
    const updated: User = { ...current, communityRulesVersion: version };
    userRef.current = updated;
    setUser(updated);
    await AsyncStorage.setItem('user', JSON.stringify(updated)).catch(() => {});
  }, []);

  const signOut = async ({ deletedAccount = false } = {}) => {
    try {
      setLoading(true);
      if (user && !deletedAccount) await disableNudgeNotifications(user.username).catch(() => {});
      const keys = ['accessToken', 'refreshToken', 'user'];
      if (deletedAccount && user) {
        const { username } = user;
        await discardGuestBackup(username).catch(() => {});
        keys.push(
          `active_workout:${username}`,
          `pending_workout_sessions:${username}`,
          `gym:${username}`,
          `matt:session:${username}`,
          `weekly_workout_targets:${username}`,
          `body-measurements:${encodeURIComponent(username)}`,
          `workout-nudge-token:${username}`,
        );
      }
      await AsyncStorage.multiRemove(keys);
      await clearUserCache();
    } catch (error) {
      console.error('Sign out error:', error);
    } finally {
      setUser(null);
      setIsSignedIn(false);
      setLoading(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        signIn,
        signInWithGoogle,
        signUp,
        signOut,
        setCommunityRulesVersion,
        restoreToken,
        isSignedIn,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
