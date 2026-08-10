import React from 'react';
import { View, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { Text, Button, Icon } from '../../ui';
import { colors, spacing, radii } from '../../../theme/tokens';

const EXPERIENCE_OPTIONS = ['1 saal se kam', '1-3 saal', '3-5 saal', '5-10 saal', '10+ saal'];

export function PhoneStep({ phone, onChangePhone, onNext }) {
  return (
    <View>
      <Icon name="phone" size={48} color="default" style={styles.icon} />
      <Text style={styles.title}>Phone Number</Text>
      <Text style={styles.desc}>Confirm karein ke phone number sahi hai</Text>
      <TextInput
        style={styles.input}
        placeholder="03XX-XXXXXXX"
        value={phone}
        onChangeText={onChangePhone}
        keyboardType="phone-pad"
        placeholderTextColor={colors.text.muted}
      />
      <Button disabled={phone.length < 10} onPress={onNext}>Aage Barhen →</Button>
    </View>
  );
}

export function ExperienceStep({ experience, onSelectExperience, onNext }) {
  return (
    <View>
      <Icon name="tool" size={48} color="default" style={styles.icon} />
      <Text style={styles.title}>Tajruba Batain</Text>
      <Text style={styles.desc}>Kitne saal se yeh kaam kar rahe hain?</Text>
      <View style={styles.expGrid}>
        {EXPERIENCE_OPTIONS.map(e => (
          <TouchableOpacity
            key={e}
            style={[styles.expCard, experience === e && styles.expCardActive]}
            onPress={() => onSelectExperience(e)}
          >
            <Text style={[styles.expText, experience === e && styles.expTextActive]}>{e}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <Button disabled={!experience} onPress={onNext}>Aage Barhen →</Button>
    </View>
  );
}

const styles = StyleSheet.create({
  icon: { marginBottom: spacing.md },
  title: { fontSize: 24, fontWeight: '800', color: colors.text.primary, marginBottom: spacing.xs + 2 },
  desc: { fontSize: 14, color: colors.text.secondary, marginBottom: spacing.xl },
  input: {
    backgroundColor: colors.surface.card, borderRadius: radii.lg, padding: spacing.lg, fontSize: 16,
    color: colors.text.primary, borderWidth: 1, borderColor: colors.surface.border, marginBottom: spacing.md + 2, letterSpacing: 1,
  },
  expGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm + 2, marginBottom: spacing.xl },
  expCard: {
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderRadius: radii.md,
    borderWidth: 2, borderColor: colors.surface.border, backgroundColor: colors.surface.card,
  },
  expCardActive: { borderColor: colors.brand.default, backgroundColor: colors.brand.light },
  expText: { fontSize: 13, fontWeight: '600', color: colors.text.secondary },
  expTextActive: { color: colors.brand.dark, fontWeight: '700' },
});
