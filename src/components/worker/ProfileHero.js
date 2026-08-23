import React from 'react';
import { View, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { Text, Icon, Avatar } from '../ui';
import { spacing, radii } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
const SERVICE_ICONS = {
  electrician: 'zap',
  plumber: 'tool',
  ac_technician: 'wind'
};
function titleCaseService(serviceType) {
  if (!serviceType) return '';
  return serviceType.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

// Header: WHO the worker is + their trust signals. Avatar, name, verified
// checkmark (only when actually verified), professional identity line
// (service · city), and the tappable rating/review summary — per the
// profile-redesign spec these live in the header, not as separate rows.
// "Edit profile" is the single entry point into ProfileEditModal.
export default function ProfileHero({
  profile,
  photoUploading,
  onChangePhoto,
  onEditProfile
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  const svcIcon = SERVICE_ICONS[profile?.service_type] || 'tool';
  const identityLine = [titleCaseService(profile?.service_type), profile?.city].filter(Boolean).join(' · ');
  return <View style={styles.hero}>
      <TouchableOpacity style={styles.avatarWrap} onPress={onChangePhoto} disabled={photoUploading} activeOpacity={0.85}>
        <View style={styles.avatar}>
          <Avatar uri={profile?.profile_photo_url} name={profile?.name} size={82} />
          {photoUploading && <View style={styles.avatarOverlay}><ActivityIndicator color={colors.text.inverse} size="small" /></View>}
        </View>
        <View style={styles.cameraBadge}><Icon name="camera" size="xs" color="inverse" /></View>
      </TouchableOpacity>

      <View style={styles.nameRow}>
        <Text style={styles.heroName} numberOfLines={1}>{profile?.name}</Text>
        {profile?.is_verified ? <View style={styles.verifiedBadge}>
            <Icon name="check" size="xs" color={colors.surface.darkBg} />
          </View> : null}
      </View>

      {!!identityLine && <View style={styles.identityRow}>
          <Icon name={svcIcon} size="xs" color="muted" />
          <Text style={styles.identityText} numberOfLines={1}> {identityLine}</Text>
        </View>}

      {/* BUG FIX (redundant-reviews-entry-point #Issuexi): removed — this
          rating summary duplicated the entry point already provided by
          ReviewsCard just below the bio, which is now the single review
          entry point on this screen. */}

      <TouchableOpacity style={styles.editPill} onPress={onEditProfile}>
        <Icon name="edit-2" size="xs" color="default" />
        <Text style={styles.editPillText}> Edit profile</Text>
      </TouchableOpacity>
    </View>;
}
// THEME FIX (#Issueii): hero surface/border/text were pinned to the
// always-dark darkCard/darkAlt/inverse tokens — now follow the active
// theme (a real light hero in Light mode, a moderate dark one in Dark
// mode) like the rest of this screen.
const createStyles = colors => StyleSheet.create({
  hero: {
    backgroundColor: colors.surface.card,
    paddingTop: 60,
    paddingBottom: spacing.xl,
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    borderBottomWidth: 1,
    borderBottomColor: colors.surface.border
  },
  avatarWrap: {
    position: 'relative',
    marginBottom: spacing.md
  },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: colors.semantic.success,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: colors.surface.border,
    overflow: 'hidden'
  },
  avatarOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center'
  },
  cameraBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.brand.default,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.surface.card
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '100%'
  },
  heroName: {
    color: colors.text.primary,
    fontSize: 22,
    fontWeight: '800',
    flexShrink: 1
  },
  verifiedBadge: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.semantic.success,
    alignItems: 'center',
    justifyContent: 'center'
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4
  },
  identityText: {
    color: colors.text.muted,
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'capitalize'
  },
  editPill: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.lg,
    backgroundColor: colors.brand.light + '1F',
    borderRadius: radii.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: colors.brand.default + '4D'
  },
  editPillText: {
    color: colors.brand.default,
    fontSize: 13,
    fontWeight: '700'
  }
});