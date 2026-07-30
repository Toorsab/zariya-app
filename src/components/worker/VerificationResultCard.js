import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text } from '../ui';
import { colors, spacing, radii } from '../../theme/tokens';

export default function VerificationResultCard({ variant, onBack }) {
  if (variant === 'pending') {
    return (
      <View style={styles.container}>
        <View style={styles.card}>
          <Text style={styles.emoji}>⏳</Text>
          <Text style={styles.title}>Request Bhej Di Gayi!</Text>
          <Text style={styles.desc}>
            Aapki verification request admin ke paas gayi hai.{'\n'}
            24-48 ghante mein review hogi.{'\n\n'}
            Verify hone ke baad aap bookings accept kar paenge.
          </Text>
          <View style={styles.statusRow}>
            <Text style={styles.statusLabel}>Status</Text>
            <View style={styles.pendingBadge}>
              <Text style={styles.pendingText}>⏳ Review Mein Hai</Text>
            </View>
          </View>
          <TouchableOpacity style={styles.backBtn} onPress={onBack}>
            <Text style={styles.backBtnText}>← Profile Par Jao</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // variant === 'verified'
  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.emoji}>✅</Text>
        <Text style={styles.title}>Aap Verified Hain!</Text>
        <Text style={styles.desc}>Aapka account verify ho chuka hai. Ab aap kaam accept kar sakte hain.</Text>
        <TouchableOpacity style={[styles.backBtn, styles.backBtnSuccess]} onPress={onBack}>
          <Text style={[styles.backBtnText, styles.backBtnTextSuccess]}>← Wapas Jaen</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface.background },
  card: {
    margin: spacing.xxl, marginTop: 80, backgroundColor: colors.surface.card, borderRadius: radii.xl + 4,
    padding: spacing.xxl + 4, alignItems: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 16, elevation: 6,
  },
  emoji: { fontSize: 56, marginBottom: spacing.lg },
  title: { fontSize: 24, fontWeight: '800', color: colors.text.primary, marginBottom: spacing.md },
  desc: { fontSize: 14, color: colors.text.secondary, textAlign: 'center', lineHeight: 22, marginBottom: spacing.xl },
  statusRow: {
    backgroundColor: colors.surface.background, borderRadius: radii.lg, padding: spacing.lg, width: '100%',
    marginBottom: spacing.lg, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  statusLabel: { fontSize: 13, color: colors.text.secondary, fontWeight: '600' },
  pendingBadge: { backgroundColor: colors.brand.light, borderRadius: radii.pill, paddingHorizontal: spacing.md, paddingVertical: 5 },
  pendingText: { color: colors.brand.dark, fontSize: 12, fontWeight: '700' },
  backBtn: {
    backgroundColor: colors.surface.background, borderRadius: radii.lg, padding: spacing.lg, alignItems: 'center',
    width: '100%', borderWidth: 1, borderColor: colors.surface.border,
  },
  backBtnSuccess: { backgroundColor: colors.semantic.success, borderColor: colors.semantic.success },
  backBtnText: { color: colors.text.secondary, fontWeight: '700', fontSize: 14 },
  backBtnTextSuccess: { color: colors.text.inverse },
});
