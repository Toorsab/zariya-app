import React from 'react';
import { View, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { Text, Card, Icon } from '../ui';
import { spacing, radii } from '../../theme/tokens';

// WORK — bio, skills, courses & training, experience. No dedicated screen
// exists for skills/courses editing, so that stays behind ProfileEditModal
// via the header's "Edit profile" entry point — but bio now has its own
// focused screen (WorkerBioScreen), reached by tapping this section, since
// a full-height text box crammed into the same modal as phone/skills/
// courses made bio hard to actually write in.
import { useTheme } from "../../theme/ThemeContext";
export default function ProfileInfoCard({
  bio,
  skills,
  courses,
  experience,
  onPressBio
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  return <Card variant="dark" style={styles.card}>
      {/* COPY FIX (worker-profile-copy-cleanup): section label used to say
          "WORK" — read like an unfinished sentence, not a section title.
          "ABOUT" matches the plain, one-word section-label pattern used
          elsewhere in the app (ACCOUNT, SUPPORT on CustomerProfileScreen). */}
      <Text style={styles.cardLabel}>ABOUT</Text>

      <TouchableOpacity style={styles.bioRow} onPress={onPressBio} activeOpacity={0.7}>
        <View style={{
        flex: 1
      }}>
          <Text style={styles.sectionLabel}>Bio</Text>
          <Text style={styles.bioText} numberOfLines={3}>
            {bio || 'Write a short bio so customers know what you do before they book you.'}
          </Text>
        </View>
        <Icon name="chevron-right" size="sm" color="muted" />
      </TouchableOpacity>

      {!!experience && <View style={styles.experienceRow}>
          <Icon name="calendar" size="sm" color="muted" />
          <Text style={styles.experienceText}> {experience} of experience</Text>
        </View>}

      {skills.length > 0 && <>
          <Text style={[styles.sectionLabel, {
        marginTop: spacing.lg
      }]}>Skills</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.skillsScroll}>
            {skills.map((skill, idx) => <View key={idx} style={styles.skillChip}>
                <Text style={styles.skillChipText}>{skill}</Text>
              </View>)}
          </ScrollView>
        </>}

      {courses.length > 0 && <>
          <Text style={[styles.sectionLabel, {
        marginTop: spacing.lg
      }]}>Courses & Training</Text>
          {courses.map((course, idx) => <View key={idx} style={[styles.row, idx === courses.length - 1 && styles.rowLast]}>
              <View style={styles.courseDot} />
              <View style={styles.rowBody}>
                <Text style={styles.rowTitle}>{course.name}</Text>
                {course.org ? <Text style={styles.rowSub}>{course.org}</Text> : null}
              </View>
            </View>)}
        </>}

      {skills.length === 0 && courses.length === 0 && !bio && <Text style={styles.emptyHint}>Add a bio, your skills, and any courses — a complete profile gets more bookings.</Text>}
    </Card>;
}
const createStyles = colors => StyleSheet.create({
  card: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.md
  },
  cardLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.text.muted,
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginBottom: spacing.md
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.text.muted,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginBottom: spacing.sm
  },
  bioRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm
  },
  bioText: {
    fontSize: 13,
    color: colors.text.secondary,
    lineHeight: 21
  },
  experienceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.md
  },
  experienceText: {
    fontSize: 13,
    color: colors.text.secondary
  },
  skillsScroll: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.xs
  },
  skillChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.brand.light + '1F',
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: colors.brand.default + '4D'
  },
  skillChipText: {
    color: colors.brand.default,
    fontSize: 12,
    fontWeight: '700'
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.surface.border,
    gap: spacing.md
  },
  rowLast: {
    borderBottomWidth: 0
  },
  rowBody: {
    flex: 1
  },
  rowTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text.primary
  },
  rowSub: {
    fontSize: 11,
    color: colors.text.muted,
    marginTop: 1
  },
  courseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.semantic.info,
    marginTop: 2
  },
  emptyHint: {
    fontSize: 13,
    color: colors.text.secondary,
    fontStyle: 'italic',
    lineHeight: 20
  }
});