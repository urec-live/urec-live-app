import { BackgroundArt } from '@/components/display/BackgroundArt';
import { useAppColors, useDisplay, useThemedStyles } from '@/contexts/DisplayContext';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ProfileGroup, ProfilePage, ProfileRow } from '@/components/profile/ProfilePage';
import { AppColors, BACKGROUND_OPTIONS, AppearancePreference, DEFAULT_CUSTOM_ACCENT, normalizeAccent, ThemeSource } from '@/constants/displayTheme';

const sources: { value: ThemeSource; title: string; description: string }[] = [
  { value: 'gym', title: 'Match my gym', description: 'Use the selected gym’s brand colors.' },
  { value: 'original', title: 'RackHaven Original', description: 'Keep Volt Lime and Carbon.' },
  { value: 'custom', title: 'Custom theme', description: 'Choose an accent color.' },
];
const modes: { value: AppearancePreference; title: string }[] = [
  { value: 'light', title: 'Light' }, { value: 'dark', title: 'Dark' }, { value: 'system', title: 'System' },
];
const swatches = ['#CCFF35', '#005035', '#7435C9', '#2D63FF', '#CE4778', '#C56919'];

export default function DisplaySettings() {
  const router = useRouter();
  const c = useAppColors();
  const styles = useThemedStyles(createStyles);
  const { preferences, updatePreferences, resetPreferences, saveError, gymAccent, dark } = useDisplay();
  const [backgroundExpanded, setBackgroundExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(preferences.customAccent ?? DEFAULT_CUSTOM_ACCENT);
  const [invalid, setInvalid] = useState(false);
  const accent = preferences.customAccent ?? DEFAULT_CUSTOM_ACCENT;
  function applyAccent() {
    const value = normalizeAccent(draft);
    setInvalid(!value);
    if (!value) return;
    updatePreferences({ customAccent: value });
    setEditing(false);
  }
  return <ProfilePage title="Display" subtitle="Choose your colors and how the app appears." back
    onBack={() => router.dismissTo('/profile/settings')}>
    <ProfileGroup title="Theme source">
      {sources.map(({ value, title, description }, index) => <ProfileRow key={value}
        icon={value === 'gym' ? 'home-outline' : value === 'original' ? 'palette-outline' : 'tune-variant'}
        title={title} description={description} separator={index < 2} radioSelected={preferences.source === value}
        onPress={() => updatePreferences({ source: value })}
        trailing={<MaterialCommunityIcons name={preferences.source === value ? 'radiobox-marked' : 'radiobox-blank'}
          size={23} color={preferences.source === value ? c.green : c.muted} />}
      />)}
    </ProfileGroup>
    {preferences.source === 'gym' && !gymAccent && <Text style={styles.hint}>
      No gym palette is available. Using RackHaven Original.
    </Text>}
    <View style={styles.group}>
      <Text accessibilityRole="header" style={styles.label}>Appearance mode</Text>
      <View style={styles.segment} accessibilityRole="radiogroup">
        {modes.map(({ value, title }) => <Pressable key={value} accessibilityRole="radio"
          accessibilityLabel={title} accessibilityState={{ checked: preferences.appearance === value }}
          onPress={() => updatePreferences({ appearance: value })}
          style={[styles.mode, preferences.appearance === value && styles.selected]}>
          <Text style={[styles.modeText, preferences.appearance === value && styles.selectedText]}>{title}</Text>
        </Pressable>)}
      </View>
      <Text style={styles.hint}>System follows your device setting.</Text>
    </View>
    <View style={styles.group}>
      <Pressable accessibilityRole="button" accessibilityLabel="Background"
        accessibilityState={{ expanded: backgroundExpanded }}
        onPress={() => setBackgroundExpanded(value => !value)} style={styles.backgroundToggle}>
        <View style={styles.backgroundSummary}>
          <Text style={styles.modeText}>Background</Text>
          <Text style={styles.hint}>{BACKGROUND_OPTIONS.find(option => option.value === preferences.background)?.title ?? 'None'}</Text>
        </View>
        <MaterialCommunityIcons name={backgroundExpanded ? 'chevron-up' : 'chevron-down'} size={22} color={c.green} />
      </Pressable>
      {backgroundExpanded && <>
      <Text style={styles.hint}>A little personality, kept subtle. Choose a style or keep it clear.</Text>
      <View style={styles.patterns} accessibilityRole="radiogroup">
        {BACKGROUND_OPTIONS.map(({ value, title, description }) => <Pressable key={value}
          accessibilityRole="radio" accessibilityLabel={title} accessibilityHint={description}
          accessibilityState={{ checked: preferences.background === value }}
          onPress={() => updatePreferences({ background: value })}
          style={[styles.pattern, preferences.background === value && styles.patternSelected]}>
          <View style={styles.preview}>
            <BackgroundArt pattern={value} color={c.green} dark={dark} preview />
            {preferences.background === value && <MaterialCommunityIcons name="check-circle" size={20} color={c.green} style={styles.patternCheck} />}
          </View>
          <Text style={styles.modeText}>{title}</Text>
          <Text style={styles.patternDescription}>{description}</Text>
        </Pressable>)}
      </View>
      </>}
    </View>
    <ProfileGroup title="Custom accent color">
      <ProfileRow icon="palette-outline" title="Custom accent" description={accent} valueLabel={accent}
        onPress={() => { setDraft(accent); setInvalid(false); setEditing(!editing); }}
        trailing={<View style={styles.choose}>
          <View accessibilityLabel={`Accent ${accent}`} style={[styles.swatch, { backgroundColor: accent }]} />
          <Text style={styles.selectedText}>Choose color</Text>
          <MaterialCommunityIcons name="chevron-right" size={22} color={c.green} />
        </View>} />
      {editing && <View style={styles.editor}>
        <View style={styles.swatches}>{swatches.map(value => <Pressable key={value}
          accessibilityRole="button" accessibilityLabel={`Use accent ${value}`}
          onPress={() => { setDraft(value); setInvalid(false); }}
          style={[styles.swatchButton, { backgroundColor: value }, draft === value && styles.swatchSelected]} />)}</View>
        <TextInput accessibilityLabel="Custom accent hex color" value={draft} onChangeText={value => { setDraft(value); setInvalid(false); }}
          placeholder="#2D63FF" placeholderTextColor={c.muted} maxLength={7} autoCapitalize="characters"
          autoCorrect={false} style={styles.input} onSubmitEditing={applyAccent} returnKeyType="done" />
        {invalid && <Text accessibilityRole="alert" style={styles.error}>Enter a six-digit hex color, such as #2D63FF.</Text>}
        <View style={styles.editorActions}>
          <Pressable accessibilityRole="button" onPress={() => setEditing(false)} style={styles.cancel}><Text style={styles.modeText}>Cancel</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={applyAccent} style={styles.apply}><Text style={styles.applyText}>Save accent</Text></Pressable>
        </View>
      </View>}
    </ProfileGroup>
    <Text style={styles.hint}>Used only when Custom theme is selected.</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Reset to default" onPress={() => { resetPreferences(); setEditing(false); setDraft(DEFAULT_CUSTOM_ACCENT); setInvalid(false); }}
      style={styles.reset}>
      <Text style={styles.modeText}>Reset to default</Text>
      <MaterialCommunityIcons name="chevron-right" size={22} color={c.green} />
    </Pressable>
    {saveError && <Text accessibilityRole="alert" style={styles.error}>
      Couldn’t save display preferences on this device. Choose an option again to retry.
    </Text>}
  </ProfilePage>;
}
const createStyles = (c: AppColors) => StyleSheet.create({
  backgroundToggle: { minHeight: 60, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, borderWidth: 1, borderColor: c.line, borderRadius: 14, backgroundColor: c.paper },
  backgroundSummary: { flex: 1, gap: 4 },
  patterns: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  pattern: { width: '48%', flexGrow: 1, borderRadius: 14, borderWidth: 1, borderColor: c.line, padding: 10, gap: 5, backgroundColor: c.paper },
  patternSelected: { borderColor: c.green, backgroundColor: c.pale },
  preview: { height: 82, overflow: 'hidden', borderRadius: 9, backgroundColor: c.canvas },
  patternCheck: { position: 'absolute', right: 7, top: 7 },
  patternDescription: { color: c.muted, fontSize: 12, lineHeight: 17 },
  group: { gap: 10 },
  label: { color: c.muted, fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  hint: { color: c.muted, fontSize: 13, lineHeight: 19 },
  segment: { flexDirection: 'row', padding: 4, borderWidth: 1, borderColor: c.line, borderRadius: 14, backgroundColor: c.paper, gap: 4 },
  mode: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  modeText: { color: c.forest, fontSize: 14, fontWeight: '700' },
  selected: { backgroundColor: c.pale }, selectedText: { color: c.green, fontSize: 13, fontWeight: '700' },
  choose: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  swatch: { width: 24, height: 24, borderRadius: 7, borderWidth: 1, borderColor: c.outline },
  editor: { padding: 15, gap: 12, borderTopWidth: 1, borderColor: c.line },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  swatchButton: { width: 44, height: 44, borderRadius: 12, borderWidth: 1, borderColor: c.outline },
  swatchSelected: { borderWidth: 3, borderColor: c.forest },
  input: { minHeight: 48, borderWidth: 1, borderColor: c.outline, borderRadius: 10, paddingHorizontal: 12, color: c.forest, fontSize: 16 },
  editorActions: { flexDirection: 'row', gap: 10 },
  apply: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: c.primary, borderRadius: 12 },
  applyText: { color: c.onPrimary, fontWeight: '700', fontSize: 14 },
  cancel: { minHeight: 44, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  reset: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, borderWidth: 1, borderColor: c.outline, borderRadius: 14 },
  error: { color: c.error, fontSize: 13, lineHeight: 19 },
});
