import React from 'react';
import { View, ScrollView, StyleSheet } from 'react-native';
import { Text, Card, Icon } from '../ui';
import { colors, spacing, radii } from '../../theme/tokens';

// WORK — bio, skills, courses & training, experience. No dedicated screen
// exists for this content anywhere else in the app, so it stays a real
// section on Profile (per the redesign spec's "unless an existing feature
// specifically requires a Profile entry" carve-out) rather than being cut.
// Editing happens exclusively through ProfileEditModal, opened from the
// "Edit profile" action in the header — this card has no edit button of
// its own, so there's a single entry point for editable info.
export default function ProfileInfoCard({ bio, skills, courses, experience }) {
  return (
    <Card variant="dark" style={styles.card}>
      <Text style={styles.cardLabel}>WORK</Text>

      <Text style={styles.sectionLabel}>Bio</Text>
      <Text style={styles.bioText}>
        {bio || 'Bio likhein... customers ko apne kaam ke baare mein batayen.'}
      </Text>

      {!!experience && (
        <View style={styles.experienceRow}>
          <Icon name="calendar" size="sm" color="muted" />
          <Text style={styles.experienceText}> {experience} tajruba</Text>
        </View>
      )}

      {skills.length > 0 && (
        <>
          <Text style={[styles.sectionLabel, { marginTop: spacing.lg }]}>Skills</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.skillsScroll}>
            {skills.map((skill, idx) => (
              <View key={idx} style={styles.skillChip}>
                <Text style={styles.skillChipText}>{skill}</Text>
              </View>
            ))}
          </ScrollView>
        </>
      )}

      {courses.length > 0 && (
        <>
          <Text style={[styles.sectionLabel, { marginTop: spacing.lg }]}>Courses & Training</Text>
          {courses.map((course, idx) => (
            <View key={idx} style={[styles.row, idx === courses.length - 1 && styles.rowLast]}>
              <View style={styles.courseDot} />
              <View style={styles.rowBody}>
                <Text style={styles.rowTitle}>{course.name}</Text>
                {course.org ? <Text style={styles.rowSub}>{course.org}</Text> : null}
              </View>
            </View>
          ))}
        </>
      )}

      {skills.length === 0 && courses.length === 0 && !bio && (
        <Text style={styles.emptyHint}>Profile edit karo — bio, skills aur courses add karein</Text>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: spacing.lg, marginTop: spacing.md },
  cardLabel: { fontSize: 11, fontWeight: '700', color: colors.text.muted, letterSpacing: 1, textTransform: 'uppercase', marginBottom: spacing.md },
  sectionLabel: { fontSize: 11, fontWeight: '700', color: colors.text.muted, letterSpacing: 0.5, textTransform: 'uppercase', marginBottom: spacing.sm },
  bioText: { fontSize: 13, color: colors.text.invertedSecondary, lineHeight: 21 },
  experienceRow: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.md },
  experienceText: { fontSize: 13, color: colors.text.invertedSecondary },
  skillsScroll: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.xs },
  skillChip: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: colors.brand.light + '1F', borderRadius: radii.pill,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderWidth: 1, borderColor: colors.brand.default + '4D',
  },
  skillChipText: { color: colors.brand.default, fontSize: 12, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.surface.darkAlt, gap: spacing.md },
  rowLast: { borderBottomWidth: 0 },
  rowBody: { flex: 1 },
  rowTitle: { fontSize: 13, fontWeight: '700', color: colors.text.inverse },
  rowSub: { fontSize: 11, color: colors.text.muted, marginTop: 1 },
  courseDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.semantic.info, marginTop: 2 },
  emptyHint: { fontSize: 13, color: colors.text.secondary, fontStyle: 'italic', lineHeight: 20 },
});
