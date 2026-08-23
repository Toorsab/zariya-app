import React from 'react';
import { View, TouchableOpacity, TextInput, ActivityIndicator, StyleSheet } from 'react-native';
import { Text, Card, Icon, ListItem } from '../ui';
import { spacing, radii } from '../../theme/tokens';

// ACCOUNT — Security only. Password change is real, already-implemented
// account functionality, so it earns its "ONLY include Security if the
// existing application actually has meaningful security functionality"
// slot in the new IA. Logout/Delete now live in the separate, shared
// AccountActionsCard (ACCOUNT ACTIONS is its own section per the spec).
import { useTheme } from "../../theme/ThemeContext";
export default function SecurityCard({
  showPasswordSection,
  onTogglePasswordSection,
  oldPass,
  setOldPass,
  newPass,
  setNewPass,
  newPass2,
  setNewPass2,
  showPass,
  setShowPass,
  loading,
  onChangePassword,
  onCancelPassword
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  return <Card variant="dark" style={styles.card}>
      <Text style={styles.cardLabel}>ACCOUNT</Text>
      <ListItem dark icon="lock" label="Security" value={showPasswordSection ? undefined : 'Password'} right={<Icon name={showPasswordSection ? 'chevron-up' : 'chevron-down'} size="sm" color="muted" />} onPress={onTogglePasswordSection} />

      {showPasswordSection && <View style={styles.inlineForm}>
          {/* SECURITY FIX: old password now required and verified before a
              change is allowed — see WorkerProfileScreen's changePassword.
              Same field customer's CustomerProfileScreen already has. */}
          <TextInput style={styles.fieldInput} placeholder="Old Password" value={oldPass} onChangeText={setOldPass} secureTextEntry placeholderTextColor={colors.text.muted} />
          <View style={styles.passWrap}>
            <TextInput style={styles.passInput} placeholder="New Password" value={newPass} onChangeText={setNewPass} secureTextEntry={!showPass} placeholderTextColor={colors.text.muted} />
            <TouchableOpacity onPress={() => setShowPass(!showPass)} style={styles.eyeBtn}>
              <Icon name={showPass ? 'eye-off' : 'eye'} size="sm" color="muted" />
            </TouchableOpacity>
          </View>
          <TextInput style={styles.fieldInput} placeholder="Confirm Password" value={newPass2} onChangeText={setNewPass2} secureTextEntry placeholderTextColor={colors.text.muted} />
          <TouchableOpacity style={[styles.saveBtn, {
        backgroundColor: colors.semantic.success
      }]} onPress={onChangePassword} disabled={loading}>
            {loading ? <ActivityIndicator color={colors.text.inverse} size="small" /> : <Text style={styles.saveBtnText}>Update Password</Text>}
          </TouchableOpacity>
          <TouchableOpacity onPress={onCancelPassword} style={styles.cancelLink}>
            <Text style={styles.cancelLinkText}>Cancel</Text>
          </TouchableOpacity>
        </View>}
    </Card>;
}
// THEME FIX (#Issueii): form surfaces/text were pinned to the always-dark
// surface.dark*/inverse tokens — now follow the active theme.
const createStyles = colors => StyleSheet.create({
  card: {
    marginHorizontal: spacing.lg,
    marginTop: 14
  },
  cardLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.text.muted,
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginBottom: spacing.xs
  },
  inlineForm: {
    backgroundColor: colors.surface.cardAlt,
    borderRadius: radii.md,
    padding: spacing.lg,
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
    borderWidth: 1,
    borderColor: colors.surface.border
  },
  passWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.surface.border,
    marginBottom: spacing.md
  },
  passInput: {
    flex: 1,
    padding: spacing.md,
    fontSize: 14,
    color: colors.text.primary
  },
  eyeBtn: {
    paddingHorizontal: spacing.md
  },
  fieldInput: {
    backgroundColor: colors.surface.card,
    borderRadius: radii.md,
    padding: spacing.md,
    fontSize: 14,
    color: colors.text.primary,
    marginBottom: spacing.md,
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
  },
  cancelLinkText: {
    color: colors.text.muted,
    fontSize: 13
  }
});