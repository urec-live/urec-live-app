import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useColorScheme as useDeviceColorScheme } from 'react-native';
import {
  createDisplayColors, DEFAULT_CUSTOM_ACCENT, DEFAULT_DISPLAY, DISPLAY_STORAGE_KEY,
  DisplayPreferences, normalizeAccent, ORIGINAL_ACCENT, parseDisplayPreferences,
} from '@/constants/displayTheme';
import { useGym } from './GymContext';
import { DisplayContext } from './DisplayContext';

/** Device-local preferences also work for guests and survive sign-out. */
export function DisplayProvider({ children }: { children: React.ReactNode }) {
  const { gym } = useGym();
  const deviceScheme = useDeviceColorScheme();
  const [preferences, setPreferences] = useState<DisplayPreferences>(DEFAULT_DISPLAY);
  const [ready, setReady] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const current = useRef(preferences);
  const writes = useRef(Promise.resolve());
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(DISPLAY_STORAGE_KEY).then(raw => {
      if (active) { current.current = parseDisplayPreferences(raw); setPreferences(current.current); }
    }).catch(() => { if (active) setSaveError(true); }).finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);
  function updatePreferences(patch: Partial<DisplayPreferences>) {
    const next = parseDisplayPreferences(JSON.stringify({ ...current.current, ...patch }));
    current.current = next;
    setPreferences(next);
    // Serialize writes so rapid taps cannot persist an older choice last.
    writes.current = writes.current.then(async () => {
      try { await AsyncStorage.setItem(DISPLAY_STORAGE_KEY, JSON.stringify(next)); setSaveError(false); }
      catch { setSaveError(true); }
    });
  }
  const gymAccent = normalizeAccent(gym?.brandColor);
  const seed = preferences.source === 'custom' ? preferences.customAccent ?? DEFAULT_CUSTOM_ACCENT
    : preferences.source === 'gym' ? gymAccent ?? ORIGINAL_ACCENT : ORIGINAL_ACCENT;
  const dark = preferences.appearance === 'system' ? deviceScheme === 'dark' : preferences.appearance === 'dark';
  const matchGym = preferences.source === 'gym' && gymAccent !== null;
  const secondary = matchGym ? normalizeAccent(gym?.brandSecondaryColor) : null;
  const surface = matchGym ? normalizeAccent(gym?.brandSurfaceColor) : null;
  const colors = useMemo(() => createDisplayColors(seed, dark, { secondary, surface }), [seed, dark, secondary, surface]);
  return <DisplayContext.Provider value={{ preferences, colors, dark, ready, saveError, updatePreferences,
    resetPreferences: () => updatePreferences(DEFAULT_DISPLAY), gymAccent }}>
    {ready ? children : null}
  </DisplayContext.Provider>;
}
