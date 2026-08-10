import React, { useState, useEffect, useRef } from 'react';
import {
  View, TouchableOpacity, TextInput,
  Alert, ScrollView, ActivityIndicator, Switch, Linking,
  KeyboardAvoidingView, Platform, StyleSheet
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useAuth } from '../../context';
import { useSidebar } from '../../context/SidebarContext';
import { supabase } from '../../lib/supabase';
import { handleSupabaseError, getUserFriendlyMessage, logSupabaseError } from '../../utils/errors';
import { Text, Card, Icon, Avatar, ListItem, Divider } from '../../components/ui';
import OfflineBanner from '../../components/OfflineBanner';
import DeleteAccountModal from '../../components/DeleteAccountModal';
import AccountActionsCard from '../../components/AccountActionsCard';
import CustomerProfileEditModal from '../../components/customer/CustomerProfileEditModal';
import { fetchPlatformSettings } from '../../lib/settings';
import { LEGAL_URL } from '../../config/legal';
import { colors, spacing, radii } from '../../theme/tokens';
import { useToast } from '../../context/ToastContext';
import { useScreenTracking } from '../../hooks/useScreenTracking';

export default function CustomerProfileScreen({ route }) {
  const navigation = useNavigation();
  const { profile, signOut, deleteAccount, fetchProfile } = useAuth();
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const { showToast } = useToast();
  const { openSidebar } = useSidebar();
  const { reportLoaded } = useScreenTracking('Profile', { role: 'customer' });
  const [autoAssign, setAutoAssign] = useState(profile?.auto_assign_enabled ?? false);
  const [togglingAuto, setTogglingAuto] = useState(false);

  // ── Edit Profile — the single entry point for editable personal info ──────
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [draftName, setDraftName] = useState(profile?.name || '');
  const [draftPhone, setDraftPhone] = useState(profile?.phone || '');
  const [nameError, setNameError] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Password change — inline expansion in the ACCOUNT section
  const [showPassSection, setShowPassSection] = useState(false);
  const [oldPass, setOldPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [newPass2, setNewPass2] = useState('');
  const [passLoading, setPassLoading] = useState(false);

  // Default matches the fallback used elsewhere (AuthProvider ban message,
  // CustomerSidebar, WorkerProfileScreen) — overridden by
  // platform_settings.support_whatsapp so admin changes propagate here too.
  const [whatsappNumber, setWhatsappNumber] = useState('923706325098');

  const isMountedRef = useRef(true);

  useEffect(() => {
    return () => { isMountedRef.current = false; };
  }, []);

  useEffect(() => {
    fetchPlatformSettings()
      .then(s => { if (isMountedRef.current && s.support_whatsapp) setWhatsappNumber(s.support_whatsapp); })
      .catch(e => logSupabaseError({ message: e?.message }, 'Platform settings load karte waqt'));
  }, []);

  useEffect(() => {
    if (profile?.auto_assign_enabled !== undefined) setAutoAssign(profile.auto_assign_enabled);
  }, [profile?.auto_assign_enabled]);

  // Landed here from PhoneReminderSheet (CustomerHomeScreen) — open the
  // edit modal straight away instead of making them find + tap "Edit
  // profile" themselves.
  useEffect(() => {
    if (route?.params?.openPhoneEdit) {
      openProfileModal();
      navigation.setParams({ openPhoneEdit: undefined });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route?.params?.openPhoneEdit]);

  const openProfileModal = () => {
    setDraftName(profile?.name || '');
    setDraftPhone(profile?.phone || '');
    setNameError('');
    setPhoneError('');
    setShowProfileModal(true);
  };

  const saveProfileModal = async () => {
    const trimmedName = draftName.trim();
    const trimmedPhone = draftPhone.trim();
    let hasError = false;
    if (!trimmedName) {
      setNameError('Naam khali nahi ho sakta');
      hasError = true;
    } else setNameError('');
    // Phone is OPTIONAL — only validate format if the user actually typed
    // something. Google/Facebook/Email-OTP signups start with phone=null
    // and must be able to save name-only edits without being forced to
    // supply a phone number.
    if (trimmedPhone && !/^03\d{9}$/.test(trimmedPhone)) {
      setPhoneError('Phone 03 se shuru aur 11 digits ka ho');
      hasError = true;
    } else setPhoneError('');
    if (hasError) return;

    setSavingProfile(true);
    const { error } = await supabase
      .from('profiles').update({ name: trimmedName, phone: trimmedPhone || null }).eq('id', profile.id);
    setSavingProfile(false);
    if (error) { handleSupabaseError(error, 'Profile update karte waqt'); return; }
    await fetchProfile(profile.id);
    setShowProfileModal(false);
    showToast('Profile update ho gayi!', 'success');
  };

  const changePassword = async () => {
    if (!oldPass || !newPass || !newPass2) { Alert.alert('Error', 'Sab fields bharen'); return; }
    if (newPass.length < 8) { Alert.alert('Error', 'Naya password kam az kam 8 characters'); return; }
    if (newPass !== newPass2) { Alert.alert('Error', 'Naye passwords match nahi'); return; }
    setPassLoading(true);
    try {
      // SECURITY FIX: verify the old password actually matches before allowing
      // a change — previously oldPass was collected but never checked, so
      // any string in that field would succeed as long as the session was valid.
      const { error: reauthError } = await supabase.auth.signInWithPassword({
        email: profile.email,
        password: oldPass,
      });
      if (reauthError) {
        Alert.alert('Error', 'Purana password ghalat hai');
        setPassLoading(false);
        return;
      }

      const { error } = await supabase.auth.updateUser({ password: newPass });
      if (error) throw error;
      setShowPassSection(false);
      setOldPass(''); setNewPass(''); setNewPass2('');
      showToast('Password update ho gaya!', 'success');
    } catch (e) {
      Alert.alert('Error', getUserFriendlyMessage(e));
    } finally {
      setPassLoading(false);
    }
  };

  const toggleAutoAssign = async (val) => {
    const prev = autoAssign;
    setAutoAssign(val);
    setTogglingAuto(true);
    const { error } = await supabase.from('profiles').update({ auto_assign_enabled: val }).eq('id', profile.id);
    setTogglingAuto(false);
    if (error) { setAutoAssign(prev); handleSupabaseError(error, 'Auto-assign save karte waqt'); return; }
    await fetchProfile(profile.id);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <OfflineBanner />
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>

      {/* ── Minimal top bar (sidebar trigger — keeps the drawer universal) ── */}
      <View style={styles.topBar}>
        <Text variant="bodyStrong" style={{ color: colors.text.inverse }}>Profile</Text>
        <TouchableOpacity onPress={openSidebar}>
          <Avatar name={profile?.name} size="sm" />
        </TouchableOpacity>
      </View>

      {/* ── HERO HEADER — avatar, name, phone, single Edit profile entry ─── */}
      <View style={styles.hero}>
        {/* No camera — customers don't need a profile photo */}
        <Avatar name={profile?.name} size="xl" style={styles.avatar} />
        <Text variant="h2" numberOfLines={1} style={{ color: colors.text.inverse, marginBottom: 4 }}>{profile?.name}</Text>
        {profile?.phone ? (
          <Text variant="body" numberOfLines={1} style={{ color: colors.text.muted }}>{profile.phone}</Text>
        ) : null}
        <TouchableOpacity style={styles.editPill} onPress={openProfileModal}>
          <Icon name="edit-2" size="xs" color="default" />
          <Text style={{ color: colors.brand.default, fontSize: 13, fontWeight: '700' }}> Edit profile</Text>
        </TouchableOpacity>
      </View>

      {/* ── ACCOUNT ─────────────────────────────────────────────────────── */}
      <Card variant="dark" style={styles.card}>
        <Text variant="label" style={styles.cardLabel}>ACCOUNT</Text>

        {/* Automatic Worker Assignment — real, already-implemented booking
            behavior tied to this account (not a generic app "preference"
            like notifications/language), so it stays here rather than
            being dropped or given its own Preferences section. */}
        <ListItem
          dark
          icon="sliders"
          label="Automatic Worker Assignment"
          value={autoAssign ? 'On' : 'Off'}
          right={(
            <Switch
              value={autoAssign}
              onValueChange={toggleAutoAssign}
              trackColor={{ false: colors.surface.border, true: colors.semantic.success }}
              thumbColor={colors.text.inverse}
              disabled={togglingAuto}
              style={{ marginLeft: spacing.sm }}
            />
          )}
        />

        <ListItem
          dark
          icon="lock"
          label="Security"
          value={showPassSection ? undefined : 'Password'}
          right={<Icon name={showPassSection ? 'chevron-up' : 'chevron-down'} size="sm" color="muted" />}
          onPress={() => {
            if (showPassSection) { setOldPass(''); setNewPass(''); setNewPass2(''); }
            setShowPassSection(v => !v);
          }}
        />

        {showPassSection && (
          <View style={styles.inlineForm}>
            <TextInput
              style={styles.fieldInput}
              placeholder="Purana Password"
              value={oldPass}
              onChangeText={setOldPass}
              secureTextEntry
              placeholderTextColor={colors.text.muted}
            />
            <TextInput
              style={styles.fieldInput}
              placeholder="Naya Password (min 8 characters)"
              value={newPass}
              onChangeText={setNewPass}
              secureTextEntry
              placeholderTextColor={colors.text.muted}
            />
            <TextInput
              style={styles.fieldInput}
              placeholder="Naya Password Dobara"
              value={newPass2}
              onChangeText={setNewPass2}
              secureTextEntry
              placeholderTextColor={colors.text.muted}
            />
            <TouchableOpacity style={[styles.saveBtn, { backgroundColor: colors.semantic.success }]} onPress={changePassword} disabled={passLoading}>
              {passLoading
                ? <ActivityIndicator color={colors.text.inverse} size="small" />
                : <Text style={[styles.saveBtnText, { color: colors.text.inverse }]}>Password Update Karein</Text>}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => { setShowPassSection(false); setOldPass(''); setNewPass(''); setNewPass2(''); }}
              style={styles.cancelLink}>
              <Text variant="caption" style={{ color: colors.text.muted }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        )}
      </Card>

      {/* ── SUPPORT ─────────────────────────────────────────────────────── */}
      <Card variant="dark" style={styles.card}>
        <Text variant="label" style={styles.cardLabel}>SUPPORT</Text>
        <ListItem
          dark
          icon="message-circle"
          label="Help & Support"
          onPress={() => Linking.openURL(`https://wa.me/${whatsappNumber}?text=Zariya+app+mein+madad+chahiye`)}
        />
        <Divider inset />
        <ListItem
          dark
          icon="file-text"
          label="Legal & Privacy"
          showChevron
          onPress={() => Linking.openURL(LEGAL_URL)}
        />
      </Card>

      {/* ── ACCOUNT ACTIONS ─────────────────────────────────────────────── */}
      <AccountActionsCard onSignOut={signOut} onDeleteAccount={() => setShowDeleteModal(true)} />

      <DeleteAccountModal
        visible={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={deleteAccount}
      />

      <CustomerProfileEditModal
        visible={showProfileModal}
        onClose={() => setShowProfileModal(false)}
        draftName={draftName}
        setDraftName={setDraftName}
        nameError={nameError}
        draftPhone={draftPhone}
        setDraftPhone={setDraftPhone}
        phoneError={phoneError}
        saving={savingProfile}
        onSave={saveProfileModal}
      />

    </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface.darkBg },

  // ── Minimal top bar (sidebar trigger) ────────────────────────────────────
  topBar: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: spacing.xl, paddingTop: 55, paddingBottom: spacing.sm,
  },

  // ── Hero header ────────────────────────────────────────────────────────
  hero: {
    backgroundColor: colors.surface.darkCard,
    paddingTop: spacing.md, paddingBottom: spacing.xl, alignItems: 'center', paddingHorizontal: spacing.xl,
    borderBottomWidth: 1, borderBottomColor: colors.surface.darkAlt,
  },
  avatar: {
    marginBottom: spacing.md,
    shadowColor: colors.brand.default, shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.18, shadowRadius: 20, elevation: 4,
  },
  editPill: {
    flexDirection: 'row', alignItems: 'center', marginTop: spacing.lg,
    backgroundColor: colors.brand.light + '1F', borderRadius: radii.pill,
    paddingHorizontal: spacing.lg, paddingVertical: 7, borderWidth: 1, borderColor: colors.brand.default + '4D',
  },

  // ── Cards ────────────────────────────────────────────────────────────────
  card: { marginHorizontal: spacing.lg, marginTop: 14 },
  cardLabel: {
    color: colors.text.muted, letterSpacing: 1, textTransform: 'uppercase', marginBottom: spacing.xs,
  },

  // Inline password form
  inlineForm: {
    backgroundColor: colors.surface.dark, borderRadius: radii.lg, padding: spacing.md,
    marginTop: spacing.sm, marginBottom: spacing.xs,
    borderWidth: 1, borderColor: colors.surface.darkAlt,
  },
  fieldInput: {
    backgroundColor: colors.surface.darkCard, borderRadius: radii.md, padding: 13,
    fontSize: 14, color: colors.text.inverse, marginBottom: spacing.sm,
    borderWidth: 1, borderColor: colors.surface.darkAlt,
  },
  saveBtn: { backgroundColor: colors.brand.default, borderRadius: radii.pill, padding: spacing.lg, alignItems: 'center' },
  saveBtnText: { color: colors.surface.darkBg, fontWeight: '800', fontSize: 14 },
  cancelLink: { alignItems: 'center', paddingVertical: spacing.md },
});
