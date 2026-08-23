import React, { useState } from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text, Icon, Avatar } from '../ui';
import ImagePreviewModal from '../ImagePreviewModal';
import LogoutConfirmModal from '../LogoutConfirmModal';
import { spacing, radii } from '../../theme/tokens';

// photoUrl: profile.profile_photo_url — when present the header avatar
// shows the worker's real photo (same Avatar component/fallback behavior
// as ProfileHero.js) instead of just an initials circle, and tapping it
// opens a full-screen preview. Falls back to initials/icon exactly like
// every other Avatar usage when there's no photo yet.
import { useTheme } from "../../theme/ThemeContext";
export default function WorkerHeader({
  name,
  photoUrl,
  serviceIconName,
  serviceType,
  onLogout
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  const [previewVisible, setPreviewVisible] = useState(false);
  const [logoutConfirmVisible, setLogoutConfirmVisible] = useState(false);
  return <View style={styles.header}>
      <View style={styles.left}>
        <TouchableOpacity onPress={() => photoUrl && setPreviewVisible(true)} disabled={!photoUrl} activeOpacity={0.8}>
          <Avatar uri={photoUrl} name={name} size={44} />
        </TouchableOpacity>
        <View>
          <Text style={{
          color: colors.text.primary,
          fontSize: 16,
          fontWeight: '700'
        }}>{name}</Text>
          <Text style={{
          color: colors.brand.default,
          fontSize: 12,
          marginTop: 1
        }}>
            <Icon name={serviceIconName} size="xs" color="default" /> {serviceType?.replace(/_/g, ' ')}
          </Text>
        </View>
      </View>
      <TouchableOpacity style={styles.logoutBtn} onPress={() => setLogoutConfirmVisible(true)}>
        <Text style={{
        color: colors.brand.default,
        fontSize: 12,
        fontWeight: '600'
      }}>Logout</Text>
      </TouchableOpacity>

      <ImagePreviewModal visible={previewVisible} uri={photoUrl} onClose={() => setPreviewVisible(false)} />
      <LogoutConfirmModal visible={logoutConfirmVisible} onClose={() => setLogoutConfirmVisible(false)} onConfirm={onLogout} />
    </View>;
}
const createStyles = colors => StyleSheet.create({
  // THEME FIX (#Issueii): was pinned to the always-dark surface.dark
  // token — now follows the active theme like the rest of the chrome.
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingTop: 55,
    paddingBottom: spacing.lg,
    backgroundColor: colors.surface.card,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.surface.border
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md
  },
  logoutBtn: {
    backgroundColor: colors.surface.cardAlt,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill
  }
});