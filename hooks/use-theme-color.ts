import { useAppColors } from '@/contexts/DisplayContext';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';

export function useThemeColor(
  props: { light?: string; dark?: string },
  colorName: keyof typeof Colors.light & keyof typeof Colors.dark,
) {
  const colors = useAppColors();
  const mode = useColorScheme();
  const roles = { text: colors.forest, background: colors.canvas, tint: colors.green,
    icon: colors.muted, tabIconDefault: colors.muted, tabIconSelected: colors.green };
  return props[mode] ?? roles[colorName];
}
