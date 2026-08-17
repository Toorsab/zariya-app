import React from 'react';
import { View, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { Text, Button, Icon } from '../../ui';
import { spacing, radii } from '../../../theme/tokens';
import { useTheme } from "../../../theme/ThemeContext";
const EXPERIENCE_OPTIONS = ['Less than 1 year', '1-3 years', '3-5 years', '5-10 years', '10+ years'];
export function PhoneStep({
  phone,
  onChangePhone,
  onNext
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  return <View>
      <Icon name="phone" size={48} color="default" style={styles.icon} />
      <Text style={styles.title}>Phone Number</Text>
      <Text style={styles.desc}>Confirm that your phone number is correct</Text>
      <TextInput style={styles.input} placeholder="03XX-XXXXXXX" value={phone} onChangeText={onChangePhone} keyboardType="phone-pad" placeholderTextColor={colors.text.muted} />
      <Button disabled={phone.length < 10} onPress={onNext}>Continue →</Button>
    </View>;
}
export function ExperienceStep({
  experience,
  onSelectExperience,
  onNext
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  return <View>
      <Icon name="tool" size={48} color="default" style={styles.icon} />
      <Text style={styles.title}>Tell Us Your Experience</Text>
      <Text style={styles.desc}>How many years have you been doing this work?</Text>
      <View style={styles.expGrid}>
        {EXPERIENCE_OPTIONS.map(e => <TouchableOpacity key={e} style={[styles.expCard, experience === e && styles.expCardActive]} onPress={() => onSelectExperience(e)}>
            <Text style={[styles.expText, experience === e && styles.expTextActive]}>{e}</Text>
          </TouchableOpacity>)}
      </View>
      <Button disabled={!experience} onPress={onNext}>Continue →</Button>
    </View>;
}
const createStyles = colors => StyleSheet.create({
  icon: {
    marginBottom: spacing.md
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.text.primary,
    marginBottom: spacing.xs + 2
  },
  desc: {
    fontSize: 14,
    color: colors.text.secondary,
    marginBottom: spacing.xl
  },
  input: {
    backgroundColor: colors.surface.card,
    borderRadius: radii.lg,
    padding: spacing.lg,
    fontSize: 16,
    color: colors.text.primary,
    borderWidth: 1,
    borderColor: colors.surface.border,
    marginBottom: spacing.md + 2,
    letterSpacing: 1
  },
  expGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm + 2,
    marginBottom: spacing.xl
  },
  expCard: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radii.md,
    borderWidth: 2,
    borderColor: colors.surface.border,
    backgroundColor: colors.surface.card
  },
  expCardActive: {
    borderColor: colors.brand.default,
    backgroundColor: colors.brand.light
  },
  expText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text.secondary
  },
  expTextActive: {
    color: colors.brand.dark,
    fontWeight: '700'
  }
});