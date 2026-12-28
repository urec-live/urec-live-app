import React from 'react';
import { Text } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import DisplaySettings from '@/app/(tabs)/(profile)/profile/display';
import { DisplayProvider } from '@/contexts/DisplayProvider';
import { useDisplay } from '@/contexts/DisplayContext';
import { DEFAULT_DISPLAY, DISPLAY_STORAGE_KEY } from '@/constants/displayTheme';

let mockScheme = 'light';
let mockGym: { id: number; name: string; brandColor?: string | null; brandSecondaryColor?: string | null; brandSurfaceColor?: string | null } | null = null;
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => mockScheme }));
jest.mock('@react-native-async-storage/async-storage', () => jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@/contexts/GymContext', () => ({ useGym: () => ({ gym: mockGym }) }));
jest.mock('expo-router', () => ({ useRouter: () => ({ dismissTo: jest.fn() }) }));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => false }));
jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: () => null }));
function Probe() {
  const { preferences, colors, dark } = useDisplay();
  return <><Text testID="resolved">{JSON.stringify({ preferences, primary: colors.primary, seed: colors.seed, secondarySeed: colors.secondarySeed, paper: colors.paper, dark })}</Text><DisplaySettings /></>;
}
function Wrapper() { return <DisplayProvider><Probe /></DisplayProvider>; }
const resolved = () => JSON.parse(screen.getByTestId('resolved').props.children);
async function mount() { const view = render(<Wrapper />); await screen.findByTestId('resolved'); return view; }
beforeEach(async () => { jest.restoreAllMocks(); await AsyncStorage.clear(); mockScheme = 'light'; mockGym = null; });

it('persists source, explicit appearance and custom hex across remounts', async () => {
  const view = await mount();
  fireEvent.press(screen.getByRole('radio', { name: 'Custom theme' }));
  fireEvent.press(screen.getByRole('radio', { name: 'Dark' }));
  fireEvent.press(screen.getByRole('button', { name: 'Custom accent' }));
  fireEvent.changeText(screen.getByLabelText('Custom accent hex color'), 'CE4778');
  fireEvent.press(screen.getByRole('button', { name: 'Save accent' }));
  await waitFor(() => expect(JSON.parse((AsyncStorage.setItem as jest.Mock).mock.calls.at(-1)[1]))
    .toEqual({ source: 'custom', appearance: 'dark', customAccent: '#CE4778', background: 'none' }));
  expect(resolved()).toMatchObject({ seed: '#CE4778', dark: true });
  view.unmount(); await mount();
  expect(resolved()).toMatchObject({ seed: '#CE4778', dark: true });
  expect(screen.getByRole('radio', { name: 'Custom theme' })).toBeChecked();
});

it('follows system changes live and keeps explicit choices independent', async () => {
  const view = await mount(); expect(resolved().dark).toBe(false);
  mockScheme = 'dark'; view.rerender(<Wrapper />); expect(resolved().dark).toBe(true);
  fireEvent.press(screen.getByRole('radio', { name: 'Light' })); expect(resolved().dark).toBe(false);
  mockScheme = 'light'; view.rerender(<Wrapper />); expect(resolved().dark).toBe(false);
});

it('uses the active gym palette, falls back safely, and pins Original independently', async () => {
  mockGym = { id: 1, name: 'Gym', brandColor: '#005035' };
  const view = await mount(); expect(resolved().seed).toBe('#005035');
  mockGym = { id: 2, name: 'Another gym', brandColor: '#7435C9' }; view.rerender(<Wrapper />);
  expect(resolved().seed).toBe('#7435C9');
  fireEvent.press(screen.getByRole('radio', { name: 'RackHaven Original' }));
  expect(resolved().seed).toBe('#CCFF35');
  fireEvent.press(screen.getByRole('radio', { name: 'Match my gym' }));
  mockGym = null; view.rerender(<Wrapper />); expect(resolved().seed).toBe('#CCFF35');
  expect(screen.getByText('No gym palette is available. Using RackHaven Original.')).toBeTruthy();
});

it('rejects invalid custom colors and reset clears the saved accent', async () => {
  await mount();
  fireEvent.press(screen.getByRole('button', { name: 'Custom accent' }));
  fireEvent.changeText(screen.getByLabelText('Custom accent hex color'), '#GGGGGG');
  fireEvent.press(screen.getByRole('button', { name: 'Save accent' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Enter a six-digit hex color, such as #2D63FF.');
  expect(resolved().preferences.customAccent).toBeNull();
  fireEvent.changeText(screen.getByLabelText('Custom accent hex color'), '#000000');
  fireEvent.press(screen.getByRole('button', { name: 'Save accent' }));
  fireEvent.press(screen.getByRole('radio', { name: 'Custom theme' }));
  fireEvent.press(screen.getByRole('button', { name: 'Reset to default' }));
  expect(resolved().preferences).toEqual(DEFAULT_DISPLAY);
  await waitFor(() => expect(JSON.parse((AsyncStorage.setItem as jest.Mock).mock.calls.at(-1)[1])).toEqual(DEFAULT_DISPLAY));
});

it('recovers from corrupt storage and reports failed saves without losing the live choice', async () => {
  await AsyncStorage.setItem(DISPLAY_STORAGE_KEY, '{broken');
  await mount(); expect(resolved().preferences).toEqual(DEFAULT_DISPLAY);
  (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(new Error('disk full'));
  fireEvent.press(screen.getByRole('radio', { name: 'Dark' }));
  await screen.findByText('Couldn’t save display preferences on this device. Choose an option again to retry.');
  expect(resolved().dark).toBe(true);
  fireEvent.press(screen.getByRole('radio', { name: 'Light' }));
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
});

it('serializes rapid changes so the final choice is the one persisted', async () => {
  await mount();
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  (AsyncStorage.setItem as jest.Mock).mockImplementationOnce(() => pending);
  fireEvent.press(screen.getByRole('radio', { name: 'Dark' }));
  fireEvent.press(screen.getByRole('radio', { name: 'Light' }));
  await act(async () => { release(); });
  await waitFor(() => expect(JSON.parse((AsyncStorage.setItem as jest.Mock).mock.calls.at(-1)[1]).appearance).toBe('light'));
});


it('applies the database-supplied green/gold/white palette only in Match my gym', async () => {
  mockGym = { id: 1, name: 'UREC', brandColor: '#005035', brandSecondaryColor: '#B47D0A', brandSurfaceColor: '#FFFFFF' };
  await mount();
  expect(resolved()).toMatchObject({ seed: '#005035', secondarySeed: '#B47D0A', paper: '#FFFFFF' });
  fireEvent.press(screen.getByRole('radio', { name: 'RackHaven Original' }));
  expect(resolved()).toMatchObject({ seed: '#CCFF35', secondarySeed: null, paper: '#FFFFFF' });
  fireEvent.press(screen.getByRole('radio', { name: 'Custom theme' }));
  expect(resolved()).toMatchObject({ seed: '#2D63FF', secondarySeed: null });
  fireEvent.press(screen.getByRole('radio', { name: 'Match my gym' }));
  expect(resolved()).toMatchObject({ seed: '#005035', secondarySeed: '#B47D0A' });
});

it('persists a background across remounts and resets it with the theme', async () => {
  const view = await mount();
  expect(screen.queryByRole('radio', { name: 'Hazy stars' })).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Background' }));
  fireEvent.press(screen.getByRole('radio', { name: 'Hazy stars' }));
  expect(resolved().preferences.background).toBe('stars');
  await waitFor(() => expect(JSON.parse((AsyncStorage.setItem as jest.Mock).mock.calls.at(-1)[1]).background).toBe('stars'));
  view.unmount(); await mount();
  expect(screen.getByRole('button', { name: 'Background' }).props.accessibilityState).toEqual({ expanded: false });
  fireEvent.press(screen.getByRole('button', { name: 'Background' }));
  expect(screen.getByRole('radio', { name: 'Hazy stars' })).toBeChecked();
  fireEvent.press(screen.getByRole('button', { name: 'Reset to default' }));
  expect(screen.getByRole('radio', { name: 'None' })).toBeChecked();
});
