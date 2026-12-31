import { createContext, useContext, useMemo } from 'react';
import { AppColors, createDisplayColors, DEFAULT_DISPLAY, DisplayPreferences, ORIGINAL_ACCENT } from '@/constants/displayTheme';

const fallbackColors = createDisplayColors(ORIGINAL_ACCENT, false);
interface DisplayValue {
  preferences: DisplayPreferences;
  colors: AppColors;
  dark: boolean;
  ready: boolean;
  saveError: boolean;
  updatePreferences: (patch: Partial<DisplayPreferences>) => void;
  resetPreferences: () => void;
  gymAccent: string | null;
}
export const DisplayContext = createContext<DisplayValue>({
  preferences: DEFAULT_DISPLAY, colors: fallbackColors, dark: false, ready: true, saveError: false,
  updatePreferences: () => {}, resetPreferences: () => {}, gymAccent: null,
});

export function useDisplay() { return useContext(DisplayContext); }
export function useAppColors() { return useDisplay().colors; }
export function useThemedStyles<T>(factory: (colors: AppColors) => T): T {
  const colors = useAppColors();
  return useMemo(() => factory(colors), [factory, colors]);
}
