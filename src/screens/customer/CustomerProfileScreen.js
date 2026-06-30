import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput,
  Alert, ScrollView, ActivityIndicator, Switch, Linking, Modal,
  KeyboardAvoidingView, Platform
} from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';
import { handleSupabaseError } from '../../utils/errors';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatMemberSince(dateStr) {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export default function CustomerProfileScreen() {
  const { profile, signOut, fetchProfile } = useAuth();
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

  const showTemporaryMessage = (setter, message) => {
    setter(message);
    setTimeout(() => setter(''), 3000);
  };

  useEffect(() => {
    if (profile?.name !== undefined) setEditName(profile.name || '');
    if (profile?.phone !== undefined) setEditPhone(profile.phone || '');
    if (profile?.auto_assign_enabled !== undefined) setAutoAssign(profile.auto_assign_enabled);
  }, [profile?.name, profile?.phone, profile?.auto_assign_enabled]);

  const saveProfileEdits = async () => {
    const trimmedName = editName.trim();
    const trimmedPhone = editPhone.trim();
    let hasError = false;
    if (!trimmedName) {
      showTemporaryMessage(setNameError, 'Naam khali nahi ho sakta');
      hasError = true;
    } else setNameError('');
    if (!/^03\d{9}$/.test(trimmedPhone)) {
      showTemporaryMessage(setPhoneError, 'Phone 03 se shuru aur 11 digits ka ho');
      hasError = true;
    } else setPhoneError('');
    if (hasError) return;

    setSavingProfile(true);
    const { error } = await supabase
      .from('profiles').update({ name: trimmedName, phone: trimmedPhone }).eq('id', profile.id);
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
    if (newPass.length < 6) { Alert.alert('Error', 'Naya password kam az kam 6 characters'); return; }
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
      Alert.alert('✅ Ho Gaya!', 'Password update ho gaya!');
    } catch (e) {
      Alert.alert('Error', e.message);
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
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>

      {/* ── HERO HEADER ─────────────────────────────────────────────────── */}
      <View style={styles.hero}>
        {/* Avatar — no camera, customers don't need profile photo */}
        <View style={styles.avatar}>
          <Text style={styles.avatarInitial}>{profile?.name?.[0]?.toUpperCase()}</Text>
        </View>
        <Text style={styles.heroName}>{profile?.name}</Text>
        {profile?.city ? (
          <Text style={styles.heroCity}>📍 {profile.city}</Text>
        ) : null}
        {profile?.created_at ? (
          <Text style={styles.heroMemberSince}>Member since {formatMemberSince(profile.created_at)}</Text>
        ) : null}
      </View>

      {/* ── CARD 1 — Personal Info ───────────────────────────────────────── */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardLabel}>PERSONAL INFO</Text>
          {!editingPersonal ? (
            <TouchableOpacity style={styles.editPill} onPress={() => setEditingPersonal(true)}>
              <Text style={styles.editPillText}>✏️ Edit</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={styles.editPill} onPress={cancelEdit}>
              <Text style={styles.editPillText}>✕ Cancel</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Naam row */}
        <View style={styles.row}>
          <Text style={styles.rowIcon}>📛</Text>
          <View style={styles.rowBody}>
            <Text style={styles.rowSub}>Naam</Text>
            {editingPersonal ? (
              <>
                <TextInput
                  style={styles.inlineInput}
                  value={editName}
                  onChangeText={setEditName}
                  placeholder="Naam likhein"
                  placeholderTextColor="#A09DB0"
                  autoFocus
                />
                {!!nameError && <Text style={styles.fieldError}>{nameError}</Text>}
              </>
            ) : (
              <Text style={styles.rowTitle}>{profile?.name || '—'}</Text>
            )}
          </View>
        </View>

        {/* Phone row — sirf tab dikhe jab show_phone true ho ya phone exist kare */}
        {/* Google users ka phone nahi hota — unhe yeh row nahi dikhta */}
        {profile?.auth_provider !== 'google' && (
        <View style={styles.row}>
          <Text style={styles.rowIcon}>📱</Text>
          <View style={styles.rowBody}>
            <Text style={styles.rowSub}>Phone</Text>
            {editingPersonal ? (
              <>
                <TextInput
                  style={styles.inlineInput}
                  value={editPhone}
                  onChangeText={setEditPhone}
                  placeholder="03XXXXXXXXX"
                  keyboardType="phone-pad"
                  maxLength={11}
                  placeholderTextColor="#A09DB0"
                />
                {!!phoneError && <Text style={styles.fieldError}>{phoneError}</Text>}
              </>
            ) : (
              <Text style={styles.rowTitle}>{profile?.phone || '—'}</Text>
            )}
          </View>
        </View>
        )}

        {/* City row — display only */}
        <View style={[styles.row, !editingPersonal && styles.rowLast]}>
          <Text style={styles.rowIcon}>🏙️</Text>
          <View style={styles.rowBody}>
            <Text style={styles.rowSub}>Shehar</Text>
            <Text style={styles.rowTitle}>{profile?.city || '—'}</Text>
          </View>
        </View>

        {/* Save button — only visible when editing */}
        {editingPersonal && (
          <View style={styles.saveRow}>
            <TouchableOpacity style={styles.saveBtn} onPress={saveProfileEdits} disabled={savingProfile}>
              {savingProfile
                ? <ActivityIndicator color="#fff" size="small" />
                : <Text style={styles.saveBtnText}>Save Karein</Text>}
            </TouchableOpacity>
            {!!profileSavedMsg && <Text style={styles.successMsg}>{profileSavedMsg}</Text>}
          </View>
        )}
        {!!profileSavedMsg && !editingPersonal && (
          <Text style={[styles.successMsg, { marginTop: 8 }]}>{profileSavedMsg}</Text>
        )}
      </View>

      {/* ── CARD 2 — Preferences ─────────────────────────────────────────── */}
      <View style={styles.card}>
        <Text style={styles.cardLabel}>PREFERENCES</Text>
        <View style={[styles.row, styles.rowLast]}>
          <Text style={styles.rowIcon}>🤖</Text>
          <View style={styles.rowBody}>
            <Text style={styles.rowTitle}>Automatic Worker Assignment</Text>
            <Text style={styles.rowSub}>
              {autoAssign
                ? 'System khud behtreen worker choose karega'
                : 'Aap khud worker choose karein ge'}
            </Text>
          </View>
          <Switch
            value={autoAssign}
            onValueChange={toggleAutoAssign}
            trackColor={{ false: '#D1D0D8', true: '#22C55E' }}
            thumbColor="#fff"
            disabled={togglingAuto}
          />
        </View>
      </View>

      {/* ── CARD 3 — Account (Password + Logout) ────────────────────────── */}
      <View style={styles.card}>
        <Text style={styles.cardLabel}>ACCOUNT</Text>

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
            <Text style={styles.rowTitle}>Password Change</Text>
            <Text style={styles.rowSub}>Apna password update karein</Text>
          </View>
          <Text style={styles.rowChevron}>{showPassSection ? '▲' : '▶'}</Text>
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
              placeholderTextColor="#A09DB0"
            />
            <TextInput
              style={styles.fieldInput}
              placeholder="Naya Password (min 6 characters)"
              value={newPass}
              onChangeText={setNewPass}
              secureTextEntry
              placeholderTextColor="#A09DB0"
            />
            <TextInput
              style={styles.fieldInput}
              placeholder="Naya Password Dobara"
              value={newPass2}
              onChangeText={setNewPass2}
              secureTextEntry
              placeholderTextColor="#A09DB0"
            />
            <TouchableOpacity style={[styles.saveBtn, { backgroundColor: '#22C55E' }]} onPress={changePassword} disabled={passLoading}>
              {passLoading
                ? <ActivityIndicator color="#fff" size="small" />
                : <Text style={styles.saveBtnText}>Password Update Karein</Text>}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => { setShowPassSection(false); setOldPass(''); setNewPass(''); setNewPass2(''); }}
              style={styles.cancelLink}>
              <Text style={styles.cancelLinkText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Logout row */}
        <TouchableOpacity style={[styles.row, styles.rowLast]} onPress={signOut}>
          <Text style={styles.rowIcon}>🚪</Text>
          <Text style={styles.logoutText}>Logout Karein</Text>
        </TouchableOpacity>
      </View>

      {/* ── CARD 4 — Support ─────────────────────────────────────────────── */}
      <View style={styles.card}>
        <Text style={styles.cardLabel}>SUPPORT</Text>
        <Text style={styles.supportDesc}>Koi masla? Hum se seedha baat karein.</Text>
        <TouchableOpacity
          style={styles.whatsappBtn}
          onPress={() => Linking.openURL('https://wa.me/923706325098?text=Zariya+app+mein+madad+chahiye')}>
          <Text style={styles.whatsappBtnText}>💬 WhatsApp pe Rabta Karein</Text>
        </TouchableOpacity>
      </View>

    </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F6F2' },

  // ── Hero header ──────────────────────────────────────────────────────────
  hero: {
    backgroundColor: '#1C1C2E',
    paddingTop: 64, paddingBottom: 30, alignItems: 'center', paddingHorizontal: 20,
    borderBottomLeftRadius: 28, borderBottomRightRadius: 28,
  },
  avatar: {
    width: 84, height: 84, borderRadius: 42,
    backgroundColor: '#F5A623', alignItems: 'center', justifyContent: 'center',
    borderWidth: 3, borderColor: 'rgba(255,255,255,0.15)',
    marginBottom: 14,
  },
  avatarInitial: { color: '#fff', fontSize: 34, fontWeight: '800' },
  heroName: { color: '#fff', fontSize: 22, fontWeight: '800', marginBottom: 4 },
  heroCity: { color: 'rgba(255,255,255,0.5)', fontSize: 13, marginBottom: 3 },
  heroMemberSince: { color: 'rgba(255,255,255,0.35)', fontSize: 11, marginTop: 2 },

  // ── Cards ────────────────────────────────────────────────────────────────
  card: {
    backgroundColor: '#fff', borderRadius: 16, padding: 16,
    marginHorizontal: 16, marginTop: 14,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06, shadowRadius: 8, elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginBottom: 4,
  },
  cardLabel: {
    fontSize: 11, fontWeight: '700', color: '#A09DB0',
    letterSpacing: 1, textTransform: 'uppercase', marginBottom: 12,
  },
  editPill: {
    backgroundColor: '#F7F6F2', borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 5,
  },
  editPillText: { color: '#F5A623', fontSize: 12, fontWeight: '700' },

  // ── Rows ─────────────────────────────────────────────────────────────────
  row: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F0EEE8',
    gap: 12,
  },
  rowLast: { borderBottomWidth: 0 },
  rowIcon: { fontSize: 18, width: 26, textAlign: 'center' },
  rowBody: { flex: 1 },
  rowTitle: { fontSize: 13, fontWeight: '700', color: '#1C1C2E' },
  rowSub: { fontSize: 11, color: '#A09DB0', marginTop: 1 },
  rowChevron: { color: '#A09DB0', fontSize: 12, fontWeight: '600' },

  // Inline editing inputs (inside row)
  inlineInput: {
    backgroundColor: '#F7F6F2', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9,
    fontSize: 13, color: '#1C1C2E', marginTop: 6,
    borderWidth: 1, borderColor: '#EEECEA',
  },
  fieldError: { color: '#EF4444', fontSize: 11, marginTop: 4 },

  // Save row below fields when editing
  saveRow: { marginTop: 12 },
  saveBtn: { backgroundColor: '#F5A623', borderRadius: 12, padding: 14, alignItems: 'center' },
  saveBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  successMsg: { color: '#22C55E', fontSize: 13, fontWeight: '700', textAlign: 'center', marginTop: 8 },

  // Inline password form
  inlineForm: {
    backgroundColor: '#F7F6F2', borderRadius: 12, padding: 14,
    marginTop: 4, marginBottom: 4,
  },
  fieldInput: {
    backgroundColor: '#fff', borderRadius: 12, padding: 13,
    fontSize: 14, color: '#1C1C2E', marginBottom: 10,
    borderWidth: 1, borderColor: '#EEECEA',
  },
  cancelLink: { alignItems: 'center', paddingVertical: 10 },
  cancelLinkText: { color: '#6B6980', fontSize: 13 },

  // Logout
  logoutText: { color: '#EF4444', fontWeight: '700', fontSize: 14, flex: 1 },

  // Support
  supportDesc: { fontSize: 13, color: '#6B6980', marginBottom: 12, lineHeight: 20 },
  whatsappBtn: { backgroundColor: '#25D366', borderRadius: 12, padding: 13, alignItems: 'center' },
  whatsappBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
});
