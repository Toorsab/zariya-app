import React from 'react';
import { View, TouchableOpacity, TextInput, ActivityIndicator, Modal, KeyboardAvoidingView, ScrollView, Platform, StyleSheet } from 'react-native';
import { Text, Icon } from '../ui';
import { spacing, radii } from '../../theme/tokens';

// Customer's single "Edit Profile" entry point — mirrors the worker side's
// ProfileEditModal (same sheet pattern, same field-level validation
// messages) but scoped to the customer data model: just name + phone.
// Nothing else in CustomerProfileScreen edits personal info anymore.
import { useTheme } from "../../theme/ThemeContext";
export default function CustomerProfileEditModal({
  visible,
  onClose,
  draftName,
  setDraftName,
  nameError,
  draftPhone,
  setDraftPhone,
  phoneError,
  saving,
  onSave
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  return <Modal visible={visible} transparent animationType="slide">
      <KeyboardAvoidingView style={{
      flex: 1
    }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.overlay}>
          <View style={styles.sheet}>
            <View style={styles.header}>
              <Text style={styles.title}>Edit Profile</Text>
              <TouchableOpacity onPress={onClose} hitSlop={{
              top: 8,
              bottom: 8,
              left: 8,
              right: 8
            }}>
                <Icon name="x" size="md" color="muted" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <Text style={styles.sectionLabel}>Naam</Text>
              <TextInput style={styles.fieldInput} placeholder="Naam likhein" value={draftName} onChangeText={setDraftName} placeholderTextColor={colors.text.muted} />
              {!!nameError && <Text variant="caption" style={styles.fieldErrorText}>{nameError}</Text>}

              <Text style={styles.sectionLabel}>Phone (Optional)</Text>
              <TextInput style={styles.fieldInput} placeholder="03XXXXXXXXX" value={draftPhone} onChangeText={setDraftPhone} keyboardType="phone-pad" maxLength={11} placeholderTextColor={colors.text.muted} />
              {!!phoneError && <Text variant="caption" style={styles.fieldErrorText}>{phoneError}</Text>}

              <TouchableOpacity style={[styles.saveBtn, {
              marginTop: spacing.lg,
              marginBottom: spacing.sm
            }]} onPress={onSave} disabled={saving}>
                {saving ? <ActivityIndicator color={colors.text.inverse} /> : <View style={{
                flexDirection: 'row',
                alignItems: 'center'
              }}>
                    <Icon name="check" size="sm" color={colors.surface.darkBg} />
                    <Text style={styles.saveBtnText}> Save</Text>
                  </View>}
              </TouchableOpacity>
              <TouchableOpacity style={styles.cancelLink} onPress={onClose}>
                <Text style={styles.cancelLinkText}>Cancel</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>;
}
// THEME FIX (#Issueii): sheet/field surfaces were pinned to the
// always-dark surface.dark*/inverse tokens — now follow the active theme.
const createStyles = colors => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end'
  },
  sheet: {
    backgroundColor: colors.surface.card,
    borderTopLeftRadius: radii.xl + 4,
    borderTopRightRadius: radii.xl + 4,
    padding: spacing.xxl,
    paddingBottom: 40,
    maxHeight: '92%',
    borderWidth: 1,
    borderColor: colors.surface.border
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xl
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.text.primary
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.text.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing.sm,
    marginTop: spacing.xs
  },
  fieldInput: {
    backgroundColor: colors.surface.cardAlt,
    borderRadius: radii.md,
    padding: spacing.md,
    fontSize: 14,
    color: colors.text.primary,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.surface.border
  },
  fieldErrorText: {
    color: colors.semantic.danger,
    fontSize: 11,
    marginTop: -spacing.sm,
    marginBottom: spacing.md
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