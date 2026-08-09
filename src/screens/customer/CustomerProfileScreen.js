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
import { Text, Card } from '../../components/ui';
import OfflineBanner from '../../components/OfflineBanner';
import DeleteAccountModal from '../../components/DeleteAccountModal';
import { fetchPlatformSettings } from '../../lib/settings';
import { colors, spacing, radii } from '../../theme/tokens';
import { useToast } from '../../context/ToastContext';
import { useScreenTracking } from '../../hooks/useScreenTracking';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatMemberSince(dateStr) {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export default function CustomerProfileScreen({ route }) {
  const navigation = useNavigation();
  const nameInputRef = useRef(null);
  const phoneInputRef = useRef(null);
  // Tracks whether the current editingPersonal=true came from the phone
  // reminder (vs. the user tapping the "✏️ Edit" pencil themselves) so the
  // focus effect below knows which field to jump to.
  const cameFromPhoneReminderRef = useRef(false);
  const { profile, signOut, deleteAccount, fetchProfile } = useAuth();
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const { showToast } = useToast();
  const { openSidebar } = useSidebar();
  const { reportLoaded } = useScreenTracking('Profile', { role: 'customer' });
  const [autoAssign, setAutoAssign] = useState(profile?.auto_assign_enabled ?? false);
  const [togglingAuto, setTogglingAuto] = useState(false);

  // Edit Profile
  const [editName, setEditName] = useState(profile?.name || '');
  const [editPhone, setEditPhone] = useState(profile?.phone || '');
  const [nameError, setNameError] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSavedMsg, setProfileSavedMsg] = useState('');
  // Controls whether the edit fields are shown (tap pencil to reveal)
  const [editingPersonal, setEditingPersonal] = useState(false);

  // Password change — inline expansion in Account card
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
  const messageTimeoutRef = useRef(null);

  useEffect(() => {
    return () => {
      isMountedRef.current = false;
      if (messageTimeoutRef.current) clearTimeout(messageTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    fetchPlatformSettings()
      .then(s => { if (isMountedRef.current && s.support_whatsapp) setWhatsappNumber(s.support_whatsapp); })
      .catch(e => logSupabaseError({ message: e?.message }, 'Platform settings load karte waqt'));
  }, []);

  const showTemporaryMessage = (setter, message) => {
    if (messageTimeoutRef.current) clearTimeout(messageTimeoutRef.current);
    setter(message);
    messageTimeoutRef.current = setTimeout(() => {
      if (isMountedRef.current) setter('');
    }, 3000);
  };

  useEffect(() => {
    if (profile?.name !== undefined) setEditName(profile.name || '');
    if (profile?.phone !== undefined) setEditPhone(profile.phone || '');
    if (profile?.auto_assign_enabled !== undefined) setAutoAssign(profile.auto_assign_enabled);
  }, [profile?.name, profile?.phone, profile?.auto_assign_enabled]);

  // Landed here from PhoneReminderSheet (CustomerHomeScreen) — reveal the
  // editable fields straight away instead of making them find + tap the
  // pencil icon themselves.
  useEffect(() => {
    if (route?.params?.openPhoneEdit) {
      cameFromPhoneReminderRef.current = true;
      setEditingPersonal(true);
      navigation.setParams({ openPhoneEdit: undefined });
    }
  }, [route?.params?.openPhoneEdit]);

  // BUG FIX: tapping the phone reminder used to land on the Naam field —
  // the Naam TextInput had a hardcoded `autoFocus`, and since Naam+Phone
  // share one "Personal Info" edit block, revealing it always focused Naam
  // regardless of why the block was opened. Now focus is driven explicitly:
  // opening via the phone reminder focuses Phone (below); opening via the
  // "✏️ Edit" pencil still focuses Naam (see its onPress).
  useEffect(() => {
    if (editingPersonal && cameFromPhoneReminderRef.current) {
      cameFromPhoneReminderRef.current = false;
      const t = setTimeout(() => phoneInputRef.current?.focus(), 150);
      return () => clearTimeout(t);
    }
  }, [editingPersonal]);

  const saveProfileEdits = async () => {
    const trimmedName = editName.trim();
    const trimmedPhone = editPhone.trim();
    let hasError = false;
    if (!trimmedName) {
      showTemporaryMessage(setNameError, 'Naam khali nahi ho sakta');
      hasError = true;
    } else setNameError('');
    // Phone is OPTIONAL — only validate format if the user actually typed
    // something. Google/Facebook/Email-OTP signups start with phone=null
    // and must be able to save name-only edits without being forced to
    // supply a phone number.
    if (trimmedPhone && !/^03\d{9}$/.test(trimmedPhone)) {
      showTemporaryMessage(setPhoneError, 'Phone 03 se shuru aur 11 digits ka ho');
      hasError = true;
    } else setPhoneError('');
    if (hasError) return;

    setSavingProfile(true);
    const { error } = await supabase
      .from('profiles').update({ name: trimmedName, phone: trimmedPhone || null }).eq('id', profile.id);
    setSavingProfile(false);
    if (error) { handleSupabaseError(error, 'Profile update karte waqt'); return; }
    await fetchProfile(profile.id);
    setEditingPersonal(false);
    showTemporaryMessage(setProfileSavedMsg, '✓ Profile update ho gayi!');
  };

  const cancelEdit = () => {
    setEditName(profile?.name || '');
    setEditPhone(profile?.phone || '');
    setNameError('');
    setPhoneError('');
    setEditingPersonal(false);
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
        <TouchableOpacity style={styles.headerAvatar} onPress={openSidebar}>
          <Text style={{ color: colors.brand.default, fontSize: 16, fontWeight: '800' }}>
            {profile?.name?.[0]?.toUpperCase() || '?'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* ── HERO HEADER ─────────────────────────────────────────────────── */}
      <View style={styles.hero}>
        {/* Avatar — no camera, customers don't need profile photo */}
        <View style={styles.avatar}>
          <Text style={{ color: colors.text.inverse, fontSize: 34, fontWeight: '800' }}>
            {profile?.name?.[0]?.toUpperCase()}
          </Text>
        </View>
        <Text variant="h2" style={{ color: colors.text.inverse, marginBottom: 4 }}>{profile?.name}</Text>
        {profile?.city ? (
          <Text variant="caption" style={{ color: colors.text.muted, marginBottom: 3 }}>📍 {profile.city}</Text>
        ) : null}
        {profile?.created_at ? (
          <Text variant="caption" style={{ color: colors.text.secondary, marginTop: 2 }}>
            Member since {formatMemberSince(profile.created_at)}
          </Text>
        ) : null}
      </View>

      {/* ── CARD 1 — Personal Info ───────────────────────────────────────── */}
      <Card variant="dark" style={styles.card}>
        <View style={styles.cardHeader}>
          <Text variant="label" style={styles.cardLabel}>PERSONAL INFO</Text>
          {!editingPersonal ? (
            <TouchableOpacity
              style={styles.editPill}
              onPress={() => {
                setEditingPersonal(true);
                setTimeout(() => nameInputRef.current?.focus(), 150);
              }}
            >
              <Text style={{ color: colors.brand.default, fontSize: 12, fontWeight: '700' }}>✏️ Edit</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={styles.editPill} onPress={cancelEdit}>
              <Text style={{ color: colors.brand.default, fontSize: 12, fontWeight: '700' }}>✕ Cancel</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Naam row */}
        <View style={styles.row}>
          <Text style={styles.rowIcon}>📛</Text>
          <View style={styles.rowBody}>
            <Text variant="caption" style={styles.rowSub}>Naam</Text>
            {editingPersonal ? (
              <>
                <TextInput
                  ref={nameInputRef}
                  style={styles.inlineInput}
                  value={editName}
                  onChangeText={setEditName}
                  placeholder="Naam likhein"
                  placeholderTextColor={colors.text.muted}
                />
                {!!nameError && <Text variant="caption" style={styles.fieldError}>{nameError}</Text>}
              </>
            ) : (
              <Text variant="bodyStrong" style={{ color: colors.text.inverse }}>{profile?.name || '—'}</Text>
            )}
          </View>
        </View>

        {/* Phone row — ab sab providers ke liye dikhta hai. Pehle Google
            users ke liye chhupaya gaya tha kyun ke save karte waqt phone
            zaroori tha (koi bhi edit save karne ke liye), jo unhe name
            edit karne se bhi rok deta tha. Ab phone optional hai (upar
            saveProfileEdits dekhein), so ye row safely sabko dikha sakte
            hain. */}
        <View style={styles.row}>
          <Text style={styles.rowIcon}>📱</Text>
          <View style={styles.rowBody}>
            <Text variant="caption" style={styles.rowSub}>Phone</Text>
            {editingPersonal ? (
              <>
                <TextInput
                  ref={phoneInputRef}
                  style={styles.inlineInput}
                  value={editPhone}
                  onChangeText={setEditPhone}
                  placeholder="03XXXXXXXXX"
                  keyboardType="phone-pad"
                  maxLength={11}
                  placeholderTextColor={colors.text.muted}
                />
                {!!phoneError && <Text variant="caption" style={styles.fieldError}>{phoneError}</Text>}
              </>
            ) : (
              <Text variant="bodyStrong" style={{ color: colors.text.inverse }}>{profile?.phone || '—'}</Text>
            )}
          </View>
        </View>

        {/* City row — display only */}
        <View style={[styles.row, !editingPersonal && styles.rowLast]}>
          <Text style={styles.rowIcon}>🏙️</Text>
          <View style={styles.rowBody}>
            <Text variant="caption" style={styles.rowSub}>Shehar</Text>
            <Text variant="bodyStrong" style={{ color: colors.text.inverse }}>{profile?.city || '—'}</Text>
          </View>
        </View>

        {/* Save button — only visible when editing */}
        {editingPersonal && (
          <View style={styles.saveRow}>
            <TouchableOpacity style={styles.saveBtn} onPress={saveProfileEdits} disabled={savingProfile}>
              {savingProfile
                ? <ActivityIndicator color={colors.surface.darkBg} size="small" />
                : <Text style={styles.saveBtnText}>Save Karein</Text>}
            </TouchableOpacity>
            {!!profileSavedMsg && <Text style={styles.successMsg}>{profileSavedMsg}</Text>}
          </View>
        )}
        {!!profileSavedMsg && !editingPersonal && (
          <Text style={[styles.successMsg, { marginTop: spacing.sm }]}>{profileSavedMsg}</Text>
        )}
      </Card>

      {/* ── CARD 2 — Preferences ─────────────────────────────────────────── */}
      <Card variant="dark" style={styles.card}>
        <Text variant="label" style={styles.cardLabel}>PREFERENCES</Text>
        <View style={[styles.row, styles.rowLast]}>
          <Text style={styles.rowIcon}>🤖</Text>
          <View style={styles.rowBody}>
            <Text variant="bodyStrong" style={{ color: colors.text.inverse }}>Automatic Worker Assignment</Text>
            <Text variant="caption" style={styles.rowSub}>
              {autoAssign
                ? 'System khud behtreen worker choose karega'
                : 'Aap khud worker choose karein ge'}
            </Text>
          </View>
          <Switch
            value={autoAssign}
            onValueChange={toggleAutoAssign}
            trackColor={{ false: colors.surface.border, true: colors.semantic.success }}
            thumbColor={colors.text.inverse}
            disabled={togglingAuto}
          />
        </View>
      </Card>

      {/* ── CARD 3 — Account (Password + Logout) ────────────────────────── */}
      <Card variant="dark" style={styles.card}>
        <Text variant="label" style={styles.cardLabel}>ACCOUNT</Text>

        {/* Password row — tappable, expands inline */}
        <TouchableOpacity
          style={styles.row}
          onPress={() => {
            if (showPassSection) {
              setOldPass(''); setNewPass(''); setNewPass2('');
            }
            setShowPassSection(v => !v);
          }}>
          <Text style={styles.rowIcon}>🔑</Text>
          <View style={styles.rowBody}>
            <Text variant="bodyStrong" style={{ color: colors.text.inverse }}>Password Change</Text>
            <Text variant="caption" style={styles.rowSub}>Apna password update karein</Text>
          </View>
          <Text style={{ color: colors.text.muted, fontSize: 12, fontWeight: '600' }}>
            {showPassSection ? '▲' : '▶'}
          </Text>
        </TouchableOpacity>

        {/* Inline password form */}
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
              placeholder="Naya Password (min 6 characters)"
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

        {/* Logout row */}
        <TouchableOpacity style={styles.row} onPress={signOut}>
          <Text style={styles.rowIcon}>🚪</Text>
          <Text style={{ color: colors.semantic.danger, fontWeight: '700', fontSize: 14, flex: 1 }}>
            Logout Karein
          </Text>
        </TouchableOpacity>

        {/* Delete account row */}
        <TouchableOpacity style={[styles.row, styles.rowLast]} onPress={() => setShowDeleteModal(true)}>
          <Text style={styles.rowIcon}>🗑️</Text>
          <Text style={{ color: colors.semantic.danger, fontWeight: '700', fontSize: 14, flex: 1 }}>
            Account Delete Karein
          </Text>
        </TouchableOpacity>
      </Card>

      <DeleteAccountModal
        visible={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={deleteAccount}
      />

      {/* ── CARD 4 — Support ─────────────────────────────────────────────── */}
      <Card variant="dark" style={styles.card}>
        <Text variant="label" style={styles.cardLabel}>SUPPORT</Text>
        <Text variant="body" style={{ color: colors.text.muted, marginBottom: spacing.md, lineHeight: 20 }}>
          Koi masla? Hum se seedha baat karein.
        </Text>
        <TouchableOpacity
          style={styles.whatsappBtn}
          onPress={() => Linking.openURL(`https://wa.me/${whatsappNumber}?text=Zariya+app+mein+madad+chahiye`)}>
          <Text style={{ color: colors.text.inverse, fontWeight: '700', fontSize: 14 }}>💬 WhatsApp pe Rabta Karein</Text>
        </TouchableOpacity>
      </Card>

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
  headerAvatar: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: colors.surface.darkBg, borderWidth: 2, borderColor: colors.brand.default,
    alignItems: 'center', justifyContent: 'center',
  },

  // ── Hero header (inDrive-style: large avatar, name, meta) ────────────────
  hero: {
    backgroundColor: colors.surface.darkCard,
    paddingTop: spacing.md, paddingBottom: 30, alignItems: 'center', paddingHorizontal: spacing.xl,
    borderBottomWidth: 1, borderBottomColor: colors.surface.darkAlt,
  },
  avatar: {
    width: 88, height: 88, borderRadius: 44,
    backgroundColor: colors.brand.default, alignItems: 'center', justifyContent: 'center',
    borderWidth: 3, borderColor: colors.surface.darkAlt,
    marginBottom: spacing.md,
    shadowColor: colors.brand.default, shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.18, shadowRadius: 20, elevation: 4,
  },

  // ── Cards ────────────────────────────────────────────────────────────────
  card: { marginHorizontal: spacing.lg, marginTop: 14, padding: spacing.lg },
  cardHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginBottom: 4,
  },
  cardLabel: {
    color: colors.text.muted, letterSpacing: 1, textTransform: 'uppercase', marginBottom: spacing.md,
  },
  editPill: {
    backgroundColor: 'rgba(245,166,35,0.12)', borderRadius: radii.pill,
    paddingHorizontal: spacing.sm + 2, paddingVertical: 5,
  },

  // ── Rows ─────────────────────────────────────────────────────────────────
  row: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.surface.darkAlt,
    gap: spacing.md,
  },
  rowLast: { borderBottomWidth: 0 },
  rowIcon: { fontSize: 18, width: 26, textAlign: 'center' },
  rowBody: { flex: 1 },
  rowSub: { color: colors.text.muted, marginTop: 1 },

  // Inline editing inputs (inside row)
  inlineInput: {
    backgroundColor: colors.surface.dark, borderRadius: radii.sm + 4, paddingHorizontal: spacing.md, paddingVertical: 9,
    fontSize: 13, color: colors.text.inverse, marginTop: spacing.sm,
    borderWidth: 1, borderColor: colors.surface.darkAlt,
  },
  fieldError: { color: colors.semantic.danger, marginTop: spacing.xs },

  // Save row below fields when editing
  saveRow: { marginTop: spacing.md },
  saveBtn: { backgroundColor: colors.brand.default, borderRadius: radii.pill, padding: spacing.lg, alignItems: 'center' },
  saveBtnText: { color: colors.surface.darkBg, fontWeight: '800', fontSize: 14 },
  successMsg: { color: colors.semantic.success, fontSize: 13, fontWeight: '700', textAlign: 'center', marginTop: spacing.sm },

  // Inline password form
  inlineForm: {
    backgroundColor: colors.surface.dark, borderRadius: radii.lg, padding: spacing.md,
    marginTop: spacing.xs, marginBottom: spacing.xs,
    borderWidth: 1, borderColor: colors.surface.darkAlt,
  },
  fieldInput: {
    backgroundColor: colors.surface.darkCard, borderRadius: radii.md, padding: 13,
    fontSize: 14, color: colors.text.inverse, marginBottom: spacing.sm,
    borderWidth: 1, borderColor: colors.surface.darkAlt,
  },
  cancelLink: { alignItems: 'center', paddingVertical: spacing.md },

  // Support
  whatsappBtn: { backgroundColor: colors.brand.whatsapp, borderRadius: radii.pill, padding: 13, alignItems: 'center' },
});
