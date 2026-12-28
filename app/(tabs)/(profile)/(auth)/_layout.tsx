import { useAppColors } from '@/contexts/DisplayContext';
import { Stack } from 'expo-router';



export default function AuthLayout() {
  const themeColors = useAppColors();

  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: themeColors.canvas } }} />;
}
