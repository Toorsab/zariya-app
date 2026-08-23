import React, { useState } from 'react';
import { View, TextInput, ScrollView, KeyboardAvoidingView, Platform, StyleSheet, Alert } from 'react-native';
import { useAuth } from '../../context';
import { supabase } from '../../lib/supabase';
import { handleSupabaseError } from '../../utils/errors';
import { Text, Button } from '../../components/ui';
import OfflineBanner from '../../components/OfflineBanner';
import { spacing, radii } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
import { useScreenTracking } from '../../hooks/useScreenTracking';
const MAX_BIO_LENGTH = 500;

// Dedicated Bio screen — pulled out of ProfileEditModal's single big form so
// bio has its own focused view+edit surface (params.bio is passed from
// WorkerProfileScreen, which already holds the current value from its own
// loadProfileData(); this screen doesn't re-fetch it separately).
export default function WorkerBioScreen({
  navigation,
  route
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  const {
    profile,
    fetchProfile
  } = useAuth();
  const {
    reportLoaded
  } = useScreenTracking('WorkerBio');
  const [draftBio, setDraftBio] = useState(route?.params?.bio || '');
  const [saving, setSaving] = useState(false);
  const handleSave = async () => {
    setSaving(true);
    try {
      const {
        error
      } = await supabase.from('profiles').update({
        bio: draftBio.trim()
      }).eq('id', profile.id);
      if (error) throw error;
      await fetchProfile(profile.id);
      // Let WorkerProfileScreen know the new value so it doesn't have to
      // re-fetch bio/experience/skills/courses just to pick up this one
      // field — same pattern as openPhoneEdit's route.params signalling.
      navigation.navigate('WorkerTabs', {
        screen: 'Profile',
        params: {
          updatedBio: draftBio.trim()
        }
      });
    } catch (e) {
      handleSupabaseError({
        message: e?.message
      }, 'Bio save karte waqt');
    } finally {
      setSaving(false);
    }
  };
  return <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={styles.inner} keyboardShouldPersistTaps="handled">
        {/* COPY FIX (worker-profile-copy-cleanup): simple, plain English
            throughout — matches Issue #xiii (low-literacy-friendly copy). */}
        <Text style={styles.label}>Write Your Bio</Text>
        <Text style={styles.hint}>Tell customers what you do, how you work, and what makes you reliable.</Text>
        <TextInput style={styles.input} placeholder="e.g. I have 8 years of experience as an electrician. I work on home and office wiring, and I always explain the problem before I start." value={draftBio} onChangeText={t => setDraftBio(t.slice(0, MAX_BIO_LENGTH))} multiline textAlignVertical="top" placeholderTextColor={colors.text.muted} autoFocus />
        <Text style={styles.counter}>{draftBio.length}/{MAX_BIO_LENGTH}</Text>

        <Button loading={saving} disabled={saving} onPress={handleSave} style={styles.saveBtn}>
          Save
        </Button>
      </ScrollView>
    </KeyboardAvoidingView>;
}
const createStyles = colors => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface.background
  },
  inner: {
    padding: spacing.xl
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing.xs
  },
  hint: {
    fontSize: 13,
    color: colors.text.secondary,
    marginBottom: spacing.lg,
    lineHeight: 19
  },
  input: {
    backgroundColor: colors.surface.card,
    borderRadius: radii.lg,
    padding: spacing.lg,
    fontSize: 15,
    color: colors.text.primary,
    borderWidth: 1,
    borderColor: colors.surface.border,
    minHeight: 180,
    lineHeight: 22
  },
  counter: {
    fontSize: 11,
    color: colors.text.muted,
    textAlign: 'right',
    marginTop: spacing.xs,
    marginBottom: spacing.xl
  },
  saveBtn: {
    marginTop: spacing.md
  }
});