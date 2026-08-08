import React from 'react';
import { View, TouchableOpacity, TextInput, ActivityIndicator, StyleSheet } from 'react-native';
import { Text, Card } from '../ui';
import { colors, spacing, radii } from '../../theme/tokens';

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
  onCancelPassword,
  onSignOut,
  onDeleteAccount,
}) {
  return (
    <Card variant="dark" style={styles.card}>
      <Text style={styles.cardLabel}>ACCOUNT</Text>
      <TouchableOpacity style={styles.row} onPress={onTogglePasswordSection}>
        <Text style={styles.rowIcon}>🔑</Text>
        <View style={styles.rowBody}>
          <Text style={styles.rowTitle}>Password Change</Text>
          <Text style={styles.rowSub}>Apna account password update karein</Text>
        </View>
        <Text style={styles.rowChevron}>{showPasswordSection ? '▲' : '▼'}</Text>
      </TouchableOpacity>

      {showPasswordSection && (
        <View style={styles.inlineForm}>
          {/* SECURITY FIX: old password now required and verified before a
              change is allowed — see WorkerProfileScreen's changePassword.
              Same field customer's CustomerProfileScreen already has. */}
          <TextInput
            style={styles.fieldInput}
            placeholder="Purana Password"
            value={oldPass}
            onChangeText={setOldPass}
            secureTextEntry
            placeholderTextColor={colors.text.muted}
          />
          <View style={styles.passWrap}>
            <TextInput
              style={styles.passInput}
              placeholder="Naya Password"
              value={newPass}
              onChangeText={setNewPass}
              secureTextEntry={!showPass}
              placeholderTextColor={colors.text.muted}
            />
            <TouchableOpacity onPress={() => setShowPass(!showPass)} style={styles.eyeBtn}>
              <Text>{showPass ? '🙈' : '👁️'}</Text>
            </TouchableOpacity>
          </View>
          <TextInput
            style={styles.fieldInput}
            placeholder="Confirm Password"
            value={newPass2}
            onChangeText={setNewPass2}
            secureTextEntry
            placeholderTextColor={colors.text.muted}
          />
          <TouchableOpacity style={[styles.saveBtn, { backgroundColor: colors.semantic.success }]} onPress={onChangePassword} disabled={loading}>
            {loading ? <ActivityIndicator color={colors.text.inverse} size="small" /> : <Text style={styles.saveBtnText}>Password Update Karein</Text>}
          </TouchableOpacity>
          <TouchableOpacity onPress={onCancelPassword} style={styles.cancelLink}>
            <Text style={styles.cancelLinkText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      )}

      <TouchableOpacity style={styles.row} onPress={onSignOut}>
        <Text style={styles.rowIcon}>🚪</Text>
        <Text style={styles.logoutText}>Logout Karein</Text>
      </TouchableOpacity>

      <TouchableOpacity style={[styles.row, styles.rowLast]} onPress={onDeleteAccount}>
        <Text style={styles.rowIcon}>🗑️</Text>
        <Text style={styles.logoutText}>Account Delete Karein</Text>
      </TouchableOpacity>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: spacing.lg, marginTop: spacing.md },
  cardLabel: { fontSize: 11, fontWeight: '700', color: colors.text.muted, letterSpacing: 1, textTransform: 'uppercase', marginBottom: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.surface.darkAlt, gap: spacing.md },
  rowLast: { borderBottomWidth: 0 },
  rowIcon: { fontSize: 18, width: 26, textAlign: 'center' },
  rowBody: { flex: 1 },
  rowTitle: { fontSize: 13, fontWeight: '700', color: colors.text.inverse },
  rowSub: { fontSize: 11, color: colors.text.muted, marginTop: 1 },
  rowChevron: { color: colors.text.muted, fontSize: 11, fontWeight: '700' },
  logoutText: { color: colors.semantic.danger, fontWeight: '700', fontSize: 14, flex: 1 },
  inlineForm: { backgroundColor: colors.surface.dark, borderRadius: radii.md, padding: spacing.lg, marginVertical: spacing.sm, borderWidth: 1, borderColor: colors.surface.darkAlt },
  passWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface.darkCard, borderRadius: radii.md, borderWidth: 1, borderColor: colors.surface.darkAlt, marginBottom: spacing.md },
  passInput: { flex: 1, padding: spacing.md, fontSize: 14, color: colors.text.inverse },
  eyeBtn: { paddingHorizontal: spacing.md },
  fieldInput: { backgroundColor: colors.surface.darkCard, borderRadius: radii.md, padding: spacing.md, fontSize: 14, color: colors.text.inverse, marginBottom: spacing.md, borderWidth: 1, borderColor: colors.surface.darkAlt },
  saveBtn: { backgroundColor: colors.brand.default, borderRadius: radii.pill, padding: spacing.lg, alignItems: 'center' },
  saveBtnText: { color: colors.surface.darkBg, fontWeight: '800', fontSize: 14 },
  cancelLink: { alignItems: 'center', paddingVertical: spacing.md },
  cancelLinkText: { color: colors.text.muted, fontSize: 13 },
});
