import { useDisplay } from '@/contexts/DisplayContext';

export function useColorScheme() {
  return useDisplay().dark ? 'dark' : 'light';
}
