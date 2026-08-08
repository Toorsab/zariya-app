import React from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { Text } from './ui';
import { colors, spacing, radii } from '../theme/tokens';

// PhoneReminderBanner — soft, non-blocking nudge shown on the home screen
// when profile.phone is missing (always true right after a Google/Facebook/
// Email-OTP signup, since those flows never collect a phone number — see
// completeOAuthProfile() in ProfileProvider.tsx).
//
// IMPORTANT: this is a nudge only. Nothing in the booking/job flow checks
// or requires phone — dismiss/ignore this and every workflow keeps working
// exactly as before. It just links to the profile screen where phone is
// now an optional editable field (see CustomerProfileScreen.js /
// WorkerProfileScreen.js's ProfileEditModal).
export default function PhoneReminderBanner({ onPress }) {
  return (
    <TouchableOpacity style={styles.banner} onPress={onPress} activeOpacity={0.85}>
      <Text style={styles.icon}>📱</Text>
      <View style={{ flex: 1 }}>
        <Text variant="label" style={styles.title}>Phone Number Add Karein</Text>
        <Text variant="caption" color="secondary" style={styles.body}>
          Contact aur support ke liye apna number add karein — optional hai, kabhi bhi kar sakte hain.
        </Text>
      </View>
      <Text style={styles.chevron}>›</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    marginHorizontal: spacing.lg, marginBottom: spacing.lg,
    borderRadius: radii.lg, padding: 14, borderLeftWidth: 4,
    backgroundColor: colors.semantic.warningLight, borderLeftColor: colors.brand.default,
  },
  icon: { fontSize: 22 },
  title: { marginBottom: 2 },
  body: { lineHeight: 17 },
  chevron: { fontSize: 22, color: colors.text.muted },
});
