import React from 'react';
import {
  View, TouchableOpacity, TextInput, ActivityIndicator, Modal,
  KeyboardAvoidingView, ScrollView, Platform, StyleSheet,
} from 'react-native';
import { Text, Icon } from '../ui';
import { colors, spacing, radii } from '../../theme/tokens';

export default function ProfileEditModal({
  visible,
  onClose,
  draftPhone,
  setDraftPhone,
  phoneError,
  draftBio,
  setDraftBio,
  draftSkills,
  draftNewSkill,
  setDraftNewSkill,
  onAddSkill,
  onRemoveSkill,
  draftCourses,
  draftNewCourse,
  setDraftNewCourse,
  draftNewCourseOrg,
  setDraftNewCourseOrg,
  onAddCourse,
  onRemoveCourse,
  saving,
  onSave,
}) {
  return (
    <Modal visible={visible} transparent animationType="slide">
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.overlay}>
          <View style={styles.sheet}>
            <View style={styles.header}>
              <Text style={styles.title}>Profile Edit Karein</Text>
              <TouchableOpacity onPress={onClose} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Icon name="x" size="md" color="muted" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <Text style={styles.sectionLabel}>Phone (Optional)</Text>
              <TextInput
                style={styles.fieldInput}
                placeholder="03XXXXXXXXX"
                value={draftPhone}
                onChangeText={setDraftPhone}
                keyboardType="phone-pad"
                maxLength={11}
                placeholderTextColor={colors.text.muted}
              />
              {!!phoneError && <Text variant="caption" style={styles.fieldErrorText}>{phoneError}</Text>}

              <Text style={styles.sectionLabel}>Bio</Text>
              <TextInput
                style={[styles.fieldInput, { minHeight: 80, textAlignVertical: 'top' }]}
                placeholder="Apna tajruba, kaam ka andaz, kya khaas baat hai..."
                value={draftBio}
                onChangeText={setDraftBio}
                multiline
                placeholderTextColor={colors.text.muted}
              />

              <Text style={styles.sectionLabel}>Skills</Text>
              <View style={styles.skillsScroll}>
                {draftSkills.map((skill, idx) => (
                  <TouchableOpacity key={idx} style={styles.skillChip} onPress={() => onRemoveSkill(idx)}>
                    <Text style={styles.skillChipText}>{skill}</Text>
                    <Text style={styles.skillChipX}> ×</Text>
                  </TouchableOpacity>
                ))}
              </View>
              {draftSkills.length > 0 && <Text style={styles.hintTiny}>Skill tap karein hatane ke liye</Text>}
              <View style={styles.addRow}>
                <TextInput
                  style={[styles.fieldInput, { flex: 1, marginBottom: 0, marginRight: spacing.sm }]}
                  placeholder="Skill likhein (e.g. Solar Panel)"
                  value={draftNewSkill}
                  onChangeText={setDraftNewSkill}
                  placeholderTextColor={colors.text.muted}
                  onSubmitEditing={onAddSkill}
                  returnKeyType="done"
                />
                <TouchableOpacity style={styles.addBtn} onPress={onAddSkill}>
                  <Text style={styles.addBtnText}>+ Add</Text>
                </TouchableOpacity>
              </View>

              <Text style={[styles.sectionLabel, { marginTop: spacing.sm }]}>Courses & Training</Text>
              {draftCourses.map((course, idx) => (
                <View key={idx} style={styles.courseRow}>
                  <View style={styles.courseDot} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>{course.name}</Text>
                    {course.org ? <Text style={styles.rowSub}>{course.org}</Text> : null}
                  </View>
                  <TouchableOpacity onPress={() => onRemoveCourse(idx)}>
                    <Text style={styles.removeX}>×</Text>
                  </TouchableOpacity>
                </View>
              ))}
              <TextInput
                style={styles.fieldInput}
                placeholder="Course ka naam"
                value={draftNewCourse}
                onChangeText={setDraftNewCourse}
                placeholderTextColor={colors.text.muted}
              />
              <View style={styles.addRow}>
                <TextInput
                  style={[styles.fieldInput, { flex: 1, marginBottom: 0, marginRight: spacing.sm }]}
                  placeholder="Organization (optional)"
                  value={draftNewCourseOrg}
                  onChangeText={setDraftNewCourseOrg}
                  placeholderTextColor={colors.text.muted}
                />
                <TouchableOpacity style={styles.addBtn} onPress={onAddCourse}>
                  <Text style={styles.addBtnText}>+ Add</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity style={[styles.saveBtn, { marginTop: spacing.lg, marginBottom: spacing.sm }]} onPress={onSave} disabled={saving}>
                {saving ? <ActivityIndicator color={colors.text.inverse} /> : (
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Icon name="check" size="sm" color={colors.surface.darkBg} />
                    <Text style={styles.saveBtnText}> Save Karein</Text>
                  </View>
                )}
              </TouchableOpacity>
              <TouchableOpacity style={styles.cancelLink} onPress={onClose}>
                <Text style={styles.cancelLinkText}>Cancel</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface.darkCard, borderTopLeftRadius: radii.xl + 4, borderTopRightRadius: radii.xl + 4,
    padding: spacing.xxl, paddingBottom: 40, maxHeight: '92%', borderWidth: 1, borderColor: colors.surface.darkAlt,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.xl },
  title: { fontSize: 18, fontWeight: '800', color: colors.text.inverse },
  close: { fontSize: 20, color: colors.text.muted, fontWeight: '700', padding: spacing.xs },
  sectionLabel: { fontSize: 12, fontWeight: '700', color: colors.text.muted, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: spacing.sm, marginTop: spacing.xs },
  fieldInput: { backgroundColor: colors.surface.dark, borderRadius: radii.md, padding: spacing.md, fontSize: 14, color: colors.text.inverse, marginBottom: spacing.md, borderWidth: 1, borderColor: colors.surface.darkAlt },
  fieldErrorText: { color: colors.semantic.danger, fontSize: 11, marginTop: -spacing.sm, marginBottom: spacing.md },
  skillsScroll: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.xs },
  skillChip: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: colors.brand.light + '1F', borderRadius: radii.pill,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderWidth: 1, borderColor: colors.brand.default + '4D',
  },
  skillChipText: { color: colors.brand.default, fontSize: 12, fontWeight: '700' },
  skillChipX: { color: colors.brand.default, fontSize: 14, fontWeight: '800' },
  hintTiny: { fontSize: 10, color: colors.text.secondary, marginBottom: spacing.sm },
  addRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md },
  addBtn: { backgroundColor: colors.brand.default, borderRadius: radii.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  addBtnText: { color: colors.surface.darkBg, fontWeight: '800', fontSize: 13 },
  courseRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.surface.darkAlt },
  courseDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.semantic.info, marginTop: 2 },
  rowTitle: { fontSize: 13, fontWeight: '700', color: colors.text.inverse },
  rowSub: { fontSize: 11, color: colors.text.muted, marginTop: 1 },
  removeX: { color: colors.semantic.danger, fontSize: 20, fontWeight: '700', paddingHorizontal: spacing.xs },
  saveBtn: { backgroundColor: colors.brand.default, borderRadius: radii.pill, padding: spacing.lg, alignItems: 'center' },
  saveBtnText: { color: colors.surface.darkBg, fontWeight: '800', fontSize: 14 },
  cancelLink: { alignItems: 'center', paddingVertical: spacing.md },
  cancelLinkText: { color: colors.text.muted, fontSize: 13 },
});
