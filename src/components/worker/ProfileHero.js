import React from 'react';
import { View, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { Text } from '../ui';
import { Image } from '../ui/Image';
import { colors, spacing, radii } from '../../theme/tokens';

const SERVICE_ICONS = { electrician: '⚡', plumber: '🔧', ac_technician: '❄️' };

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

function formatMonthYear(dateStr) {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

// Extracted 1:1 from WorkerProfileScreen.js's hero + status bar + verification
// CTA block — same fields, same conditions, same copy, just componentized.
export default function ProfileHero({
  profile,
  jobsDone,
  avgRating,
  photoUploading,
  onChangePhoto,
  onVerifyPress,
}) {
  const svcIcon = SERVICE_ICONS[profile?.service_type] || '🔧';
  const verifStatus = profile?.is_verified
    ? { label: '✅ Verified', color: colors.semantic.success, bg: colors.semantic.successLight }
    : profile?.verification_status === 'pending'
    ? { label: '⏳ Review Mein', color: colors.brand.default, bg: colors.brand.light }
    : { label: '❌ Unverified', color: colors.semantic.danger, bg: colors.semantic.dangerLight };

  return (
    <>
      <View style={styles.hero}>
        <TouchableOpacity style={styles.avatarWrap} onPress={onChangePhoto} disabled={photoUploading} activeOpacity={0.85}>
          <View style={styles.avatar}>
            {profile?.profile_photo_url
              ? <Image source={{ uri: profile.profile_photo_url }} style={styles.avatarImage} />
              : <Text style={styles.avatarInitial}>{profile?.name?.[0]?.toUpperCase()}</Text>}
            {photoUploading && <View style={styles.avatarOverlay}><ActivityIndicator color={colors.text.inverse} size="small" /></View>}
          </View>
          <View style={styles.cameraBadge}><Text style={styles.cameraBadgeIcon}>📷</Text></View>
        </TouchableOpacity>

        <Text style={styles.heroName}>{profile?.name}</Text>
        <View style={styles.heroBadgeRow}>
          <View style={styles.servicePill}>
            <Text style={styles.servicePillText}>{svcIcon} {profile?.service_type?.replace(/_/g, ' ')}</Text>
          </View>
          {profile?.is_verified && (
            <View style={styles.verifiedPill}><Text style={styles.verifiedPillText}>✓ Verified</Text></View>
          )}
        </View>

        <View style={styles.statRow}>
          <View style={styles.statPill}>
            <Text style={styles.statPillNum}>{jobsDone}</Text>
            <Text style={styles.statPillLabel}>Jobs Done</Text>
          </View>
          <View style={styles.statPillDivider} />
          <View style={styles.statPill}>
            <Text style={styles.statPillNum}>{avgRating ? `${avgRating}★` : '—'}</Text>
            <Text style={styles.statPillLabel}>Rating</Text>
          </View>
          <View style={styles.statPillDivider} />
          <View style={styles.statPill}>
            <Text style={styles.statPillNum}>{profile?.created_at ? formatMonthYear(profile.created_at).split(' ')[1] : '—'}</Text>
            <Text style={styles.statPillLabel}>Member Since</Text>
          </View>
        </View>
      </View>

      <View style={styles.statusBar}>
        <View style={[styles.statusChip, profile?.is_available ? styles.statusChipOn : styles.statusChipOff]}>
          <Text style={[styles.statusChipText, { color: profile?.is_available ? colors.semantic.success : colors.text.muted }]}>
            {profile?.is_available ? '● Online' : '● Offline'}
          </Text>
        </View>
        <View style={[styles.statusChip, { backgroundColor: verifStatus.bg }]}>
          <Text style={[styles.statusChipText, { color: verifStatus.color }]}>{verifStatus.label}</Text>
        </View>
      </View>

      {!profile?.is_verified && profile?.verification_status !== 'pending' && (
        <TouchableOpacity style={styles.verifCta} onPress={onVerifyPress}>
          <View style={{ flex: 1 }}>
            <Text style={styles.verifCtaTitle}>🔐 Account Verify Karein</Text>
            <Text style={styles.verifCtaDesc}>Verify hone ke baad hi bookings milein gi</Text>
          </View>
          <Text style={styles.verifCtaArrow}>→</Text>
        </TouchableOpacity>
      )}
      {profile?.verification_status === 'pending' && (
        <View style={styles.pendingBanner}>
          <Text style={styles.pendingBannerText}>⏳ Verification review mein hai — 24-48 ghante mein update milega</Text>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: colors.surface.darkCard, paddingTop: 60, paddingBottom: spacing.xxl,
    alignItems: 'center', paddingHorizontal: spacing.xl, borderBottomWidth: 1, borderBottomColor: colors.surface.darkAlt,
  },
  avatarWrap: { position: 'relative', marginBottom: spacing.lg },
  avatar: {
    width: 88, height: 88, borderRadius: 44, backgroundColor: colors.semantic.success,
    alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: colors.surface.darkAlt, overflow: 'hidden',
  },
  avatarImage: { width: 88, height: 88, borderRadius: 44 },
  avatarInitial: { color: colors.text.inverse, fontSize: 34, fontWeight: '800' },
  avatarOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 44, alignItems: 'center', justifyContent: 'center',
  },
  cameraBadge: {
    position: 'absolute', bottom: 0, right: 0, width: 26, height: 26, borderRadius: 13,
    backgroundColor: colors.brand.default, alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: colors.surface.darkCard,
  },
  cameraBadgeIcon: { fontSize: 12 },
  heroName: { color: colors.text.inverse, fontSize: 22, fontWeight: '800', marginBottom: spacing.md },
  heroBadgeRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.xl },
  servicePill: { backgroundColor: colors.brand.default, borderRadius: radii.pill, paddingHorizontal: spacing.lg, paddingVertical: 5 },
  servicePillText: { color: colors.surface.darkBg, fontSize: 12, fontWeight: '800' },
  verifiedPill: { backgroundColor: colors.semantic.success, borderRadius: radii.pill, paddingHorizontal: spacing.lg, paddingVertical: 5 },
  verifiedPillText: { color: colors.surface.darkBg, fontSize: 12, fontWeight: '800' },
  statRow: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface.dark, borderRadius: radii.xl,
    paddingVertical: spacing.lg, paddingHorizontal: spacing.sm, width: '100%', borderWidth: 1, borderColor: colors.surface.darkAlt,
  },
  statPill: { flex: 1, alignItems: 'center' },
  statPillNum: { color: colors.text.inverse, fontSize: 16, fontWeight: '800', marginBottom: 3 },
  statPillLabel: { color: colors.text.muted, fontSize: 10, fontWeight: '600', letterSpacing: 0.3 },
  statPillDivider: { width: 1, height: 30, backgroundColor: colors.surface.darkAlt },

  statusBar: {
    flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    backgroundColor: colors.surface.darkCard, borderBottomWidth: 1, borderBottomColor: colors.surface.darkAlt,
  },
  statusChip: { borderRadius: radii.pill, paddingHorizontal: spacing.md, paddingVertical: 5 },
  statusChipOn: { backgroundColor: colors.semantic.successLight + '24' },
  statusChipOff: { backgroundColor: colors.surface.dark },
  statusChipText: { fontSize: 12, fontWeight: '700' },

  verifCta: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface.darkCard, marginHorizontal: spacing.lg,
    marginTop: spacing.md, borderRadius: radii.xl, padding: spacing.lg, borderWidth: 1, borderColor: colors.brand.default,
  },
  verifCtaTitle: { color: colors.text.inverse, fontSize: 14, fontWeight: '800', marginBottom: 3 },
  verifCtaDesc: { color: colors.text.muted, fontSize: 12 },
  verifCtaArrow: { color: colors.brand.default, fontSize: 20, fontWeight: '800', marginLeft: spacing.sm },
  pendingBanner: {
    backgroundColor: colors.brand.light + '1F', marginHorizontal: spacing.lg, marginTop: spacing.md,
    borderRadius: radii.lg, padding: spacing.md, borderWidth: 1, borderColor: colors.brand.default + '66',
  },
  pendingBannerText: { color: colors.brand.default, fontSize: 13, fontWeight: '600', lineHeight: 20 },
});
