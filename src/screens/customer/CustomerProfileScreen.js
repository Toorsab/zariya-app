import React, { useState, useEffect, useRef } from 'react';
import { View, TouchableOpacity, TextInput, Alert, ScrollView, ActivityIndicator, Linking, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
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
import { spacing, radii } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
import { useToast } from '../../context/ToastContext';
import { useScreenTracking } from '../../hooks/useScreenTracking';
export default function CustomerProfileScreen({
  route
}) {
  const {
    colors,
    elevation
  } = useTheme();
  const styles = createStyles(colors, elevation);
  const navigation = useNavigation();
  const {
    profile,
    signOut,
    deleteAccount,
    fetchProfile
  } = useAuth();
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const {
    showToast
  } = useToast();
  const {
    openSidebar
  } = useSidebar();
  const {
    reportLoaded
  } = useScreenTracking('Profile', {
    role: 'customer'
  });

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
    return () => {
      isMountedRef.current = false;
    };
  }, []);
  useEffect(() => {
    fetchPlatformSettings().then(s => {
      if (isMountedRef.current && s.support_whatsapp) setWhatsappNumber(s.support_whatsapp);
    }).catch(e => logSupabaseError({
      message: e?.message
    }, 'Platform settings load karte waqt'));
  }, []);

  // Landed here from PhoneReminderSheet (CustomerHomeScreen) — open the
  // edit modal straight away instead of making them find + tap "Edit
  // profile" themselves.
  useEffect(() => {
    if (route?.params?.openPhoneEdit) {
      openProfileModal();
      navigation.setParams({
        openPhoneEdit: undefined
      });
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
      setNameError('Name cannot be empty');
      hasError = true;
    } else setNameError('');
    // Phone is OPTIONAL — only validate format if the user actually typed
    // something. Google/Email-OTP signups start with phone=null
    // and must be able to save name-only edits without being forced to
    // supply a phone number.
    if (trimmedPhone && !/^03\d{9}$/.test(trimmedPhone)) {
      setPhoneError('Phone must start with 03 and be 11 digits');
      hasError = true;
    } else setPhoneError('');
    if (hasError) return;
    setSavingProfile(true);
    const {
      error
    } = await supabase.from('profiles').update({
      name: trimmedName,
      phone: trimmedPhone || null
    }).eq('id', profile.id);
    setSavingProfile(false);
    if (error) {
      handleSupabaseError(error, 'Profile update karte waqt');
      return;
    }
    await fetchProfile(profile.id);
    setShowProfileModal(false);
    showToast('Profile updated!', 'success');
  };
  const changePassword = async () => {
    if (!oldPass || !newPass || !newPass2) {
      Alert.alert('Error', 'Sab fields bharen');
      return;
    }
    if (newPass.length < 8) {
      Alert.alert('Error', 'New password must be at least 8 characters');
      return;
    }
    if (newPass !== newPass2) {
      Alert.alert('Error', 'New passwords do not match');
      return;
    }
    setPassLoading(true);
    try {
      // SECURITY FIX: verify the old password actually matches before allowing
      // a change — previously oldPass was collected but never checked, so
      // any string in that field would succeed as long as the session was valid.
      const {
        error: reauthError
      } = await supabase.auth.signInWithPassword({
        email: profile.email,
        password: oldPass
      });
      if (reauthError) {
        Alert.alert('Error', 'Old password is incorrect');
        setPassLoading(false);
        return;
      }
      const {
        error
      } = await supabase.auth.updateUser({
        password: newPass
      });
      if (error) throw error;
      setShowPassSection(false);
      setOldPass('');
      setNewPass('');
      setNewPass2('');
      showToast('Password updated!', 'success');
    } catch (e) {
      Alert.alert('Error', getUserFriendlyMessage(e));
    } finally {
      setPassLoading(false);
    }
  };
  return <KeyboardAvoidingView style={{
    flex: 1
  }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <OfflineBanner />
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false} contentContainerStyle={{
      paddingBottom: 40
    }}>

      {/* ── Minimal top bar (sidebar trigger — keeps the drawer universal) ──
          BUG FIX (customer-profile-duplication #Issueiii): this used to
          show the user's Avatar as the sidebar trigger — right above the
          HERO section below, which shows that exact same avatar (plus name
          + phone). Since we're already on the Profile screen, repeating
          the avatar here was a duplicate profile display. Swapped for a
          plain menu icon so there's only one profile display on screen
          (the hero), and the sidebar is still one tap away. */}
      <View style={styles.topBar}>
        <Text variant="bodyStrong" style={{
          color: colors.text.primary
        }}>Profile</Text>
        <TouchableOpacity onPress={openSidebar} hitSlop={{
          top: 8,
          bottom: 8,
          left: 8,
          right: 8
        }}>
          <Icon name="menu" size="md" color="primary" />
        </TouchableOpacity>
      </View>

      {/* ── HERO HEADER — avatar, name, phone, single Edit profile entry ─── */}
      <View style={styles.hero}>
        {/* No camera — customers don't need a profile photo */}
        <Avatar name={profile?.name} size="xl" style={styles.avatar} />
        <Text variant="h2" numberOfLines={1} style={{
          color: colors.text.primary,
          marginBottom: 4
        }}>{profile?.name}</Text>
        {profile?.phone ? <Text variant="body" numberOfLines={1} style={{
          color: colors.text.muted
        }}>{profile.phone}</Text> : null}
        <TouchableOpacity style={styles.editPill} onPress={openProfileModal}>
          <Icon name="edit-2" size="xs" color="default" />
          <Text style={{
            color: colors.brand.default,
            fontSize: 13,
            fontWeight: '700'
          }}> Edit profile</Text>
        </TouchableOpacity>
      </View>

      {/* ── ACCOUNT ─────────────────────────────────────────────────────── */}
      {/* Password change only applies to phone+password signups. OAuth
          (Google) customers have auth_provider !== 'phone' and never set a
          password, so the whole ACCOUNT card (today it holds nothing but
          Security) is skipped for them rather than showing a form that
          can't work. */}
      {profile?.auth_provider === 'phone' && <Card variant="dark" style={styles.card}>
          <Text variant="label" style={styles.cardLabel}>ACCOUNT</Text>

          <ListItem dark icon="lock" label="Security" value={showPassSection ? undefined : 'Password'} right={<Icon name={showPassSection ? 'chevron-up' : 'chevron-down'} size="sm" color="muted" />} onPress={() => {
          if (showPassSection) {
            setOldPass('');
            setNewPass('');
            setNewPass2('');
          }
          setShowPassSection(v => !v);
        }} />

          {showPassSection && <View style={styles.inlineForm}>
              <TextInput style={styles.fieldInput} placeholder="Old Password" value={oldPass} onChangeText={setOldPass} secureTextEntry placeholderTextColor={colors.text.muted} />
              <TextInput style={styles.fieldInput} placeholder="New Password (min 8 characters)" value={newPass} onChangeText={setNewPass} secureTextEntry placeholderTextColor={colors.text.muted} />
              <TextInput style={styles.fieldInput} placeholder="Confirm New Password" value={newPass2} onChangeText={setNewPass2} secureTextEntry placeholderTextColor={colors.text.muted} />
              <TouchableOpacity style={[styles.saveBtn, {
            backgroundColor: colors.semantic.success
          }]} onPress={changePassword} disabled={passLoading}>
                {passLoading ? <ActivityIndicator color={colors.text.inverse} size="small" /> : <Text style={[styles.saveBtnText, {
              color: colors.text.inverse
            }]}>Update Password</Text>}
              </TouchableOpacity>
              <TouchableOpacity onPress={() => {
            setShowPassSection(false);
            setOldPass('');
            setNewPass('');
            setNewPass2('');
          }} style={styles.cancelLink}>
                <Text variant="caption" style={{
              color: colors.text.muted
            }}>Cancel</Text>
              </TouchableOpacity>
            </View>}
        </Card>}

      {/* ── SUPPORT ─────────────────────────────────────────────────────── */}
      <Card variant="dark" style={styles.card}>
        <Text variant="label" style={styles.cardLabel}>SUPPORT</Text>
        <ListItem dark icon="message-circle" label="Help & Support" onPress={() => Linking.openURL(`https://wa.me/${whatsappNumber}?text=Warkin+app+mein+madad+chahiye`)} />
        <Divider inset />
        <ListItem dark icon="file-text" label="Legal & Privacy" showChevron onPress={() => Linking.openURL(LEGAL_URL)} />
      </Card>

      {/* ── ACCOUNT ACTIONS ─────────────────────────────────────────────── */}
      <AccountActionsCard onSignOut={signOut} onDeleteAccount={() => setShowDeleteModal(true)} />

      <DeleteAccountModal visible={showDeleteModal} onClose={() => setShowDeleteModal(false)} onConfirm={deleteAccount} />

      <CustomerProfileEditModal visible={showProfileModal} onClose={() => setShowProfileModal(false)} draftName={draftName} setDraftName={setDraftName} nameError={nameError} draftPhone={draftPhone} setDraftPhone={setDraftPhone} phoneError={phoneError} saving={savingProfile} onSave={saveProfileModal} />

    </ScrollView>
    </KeyboardAvoidingView>;
}
// THEME FIX (#Issueii): container/hero/form were pinned to the always-dark
// surface.dark*/inverse tokens — now follow the active theme.
const createStyles = (colors, elevation) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface.background
  },
  // ── Minimal top bar (sidebar trigger) ────────────────────────────────────
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingTop: 55,
    paddingBottom: spacing.sm
  },
  // ── Hero header ────────────────────────────────────────────────────────
  hero: {
    backgroundColor: colors.surface.card,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    borderBottomWidth: 1,
    borderBottomColor: colors.surface.border
  },
  avatar: {
    marginBottom: spacing.md,
    shadowColor: colors.brand.default,
    shadowOffset: {
      width: 0,
      height: 0
    },
    shadowOpacity: 0.18,
    shadowRadius: 20,
    elevation: 4
  },
  editPill: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.lg,
    backgroundColor: colors.brand.light + '1F',
    borderRadius: radii.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: colors.brand.default + '4D'
  },
  // ── Cards ────────────────────────────────────────────────────────────────
  card: {
    marginHorizontal: spacing.lg,
    marginTop: 14
  },
  cardLabel: {
    color: colors.text.muted,
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginBottom: spacing.xs
  },
  // Inline password form
  inlineForm: {
    backgroundColor: colors.surface.cardAlt,
    borderRadius: radii.lg,
    padding: spacing.md,
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
    borderWidth: 1,
    borderColor: colors.surface.border
  },
  fieldInput: {
    backgroundColor: colors.surface.card,
    borderRadius: radii.md,
    padding: 13,
    fontSize: 14,
    color: colors.text.primary,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.surface.border
  },
  saveBtn: {
    backgroundColor: colors.brand.default,
    borderRadius: radii.pill,
    padding: spacing.lg,
    alignItems: 'center'
  },
  saveBtnText: {
    color: colors.surface.darkBg,
    fontWeight: '800',
    fontSize: 14
  },
  cancelLink: {
    alignItems: 'center',
    paddingVertical: spacing.md
  }
});