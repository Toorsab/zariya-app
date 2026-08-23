import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Pressable, Animated, Dimensions, Linking, Modal } from 'react-native';
import { useAuth } from '../context';
import { useSidebar } from '../context/SidebarContext';
import { navigate } from '../navigation/navigationRef';
import { fetchPlatformSettings } from '../lib/settings';
import { logSupabaseError } from '../utils/errors';
import { spacing, motion } from '../theme/tokens';
import { useTheme } from "../theme/ThemeContext";
import IconCmp from './ui/Icon';
import AvatarCmp from './ui/Avatar';
import LogoutConfirmModal from './LogoutConfirmModal';
import ThemeToggleRow from './ThemeToggleRow';
const {
  width: SCREEN_WIDTH
} = Dimensions.get('window');
const PANEL_WIDTH = Math.min(300, SCREEN_WIDTH * 0.8);

// Default matches the fallback used elsewhere (AuthProvider ban message,
// CustomerBookingsScreen, WorkerProfileScreen) — overridden below by
// platform_settings.support_whatsapp so admin changes propagate everywhere.
const DEFAULT_SUPPORT_WHATSAPP = '923706325098';
const MENU_ITEMS = [{
  key: 'bookings',
  icon: 'clock',
  label: 'Request History'
}, {
  key: 'notifications',
  icon: 'bell',
  label: 'Notifications'
}, {
  key: 'support',
  icon: 'message-circle',
  label: 'Support'
}];
export default function CustomerSidebar() {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  const {
    profile,
    signOut
  } = useAuth();
  const {
    isOpen,
    closeSidebar
  } = useSidebar();
  const translateX = useRef(new Animated.Value(-PANEL_WIDTH)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const [whatsappNumber, setWhatsappNumber] = useState(DEFAULT_SUPPORT_WHATSAPP);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  useEffect(() => {
    fetchPlatformSettings().then(s => {
      if (s.support_whatsapp) setWhatsappNumber(s.support_whatsapp);
    }).catch(e => logSupabaseError({
      message: e?.message
    }, 'Platform settings load karte waqt'));
  }, []);
  useEffect(() => {
    Animated.parallel([Animated.timing(translateX, {
      toValue: isOpen ? 0 : -PANEL_WIDTH,
      duration: motion.slow,
      useNativeDriver: true
    }), Animated.timing(backdropOpacity, {
      toValue: isOpen ? 1 : 0,
      duration: motion.slow,
      useNativeDriver: true
    })]).start();
  }, [isOpen]);
  const goTo = screen => {
    closeSidebar();
    navigate(screen);
  };
  const handleMenuPress = key => {
    if (key === 'bookings') {
      goTo('Bookings');
    } else if (key === 'notifications') {
      closeSidebar();
      // No dedicated in-app notifications list yet — deep-link to the OS
      // notification settings for this app so the toggle is still useful.
      Linking.openSettings().catch(() => {});
    } else if (key === 'support') {
      closeSidebar();
      Linking.openURL(`https://wa.me/${whatsappNumber}`).catch(() => {});
    }
  };

  // Closing the sidebar first (rather than after confirm) so the confirm
  // modal isn't rendered behind/underneath the sidebar's own Modal.
  const handleLogout = () => {
    closeSidebar();
    setShowLogoutConfirm(true);
  };

  // Modal guarantees the drawer paints above the map / bottom sheet on the
  // Home screen and every other screen, regardless of their own layering.
  //
  // LogoutConfirmModal is rendered as a SIBLING of the sidebar's own Modal
  // (not nested inside it) — handleLogout() closes the sidebar (isOpen ->
  // false) right before opening the confirm, and RN's <Modal> stops
  // rendering its children once visible=false, which would unmount a
  // nested confirm modal along with it.
  return <>
    <Modal visible={isOpen} transparent animationType="none" onRequestClose={closeSidebar} statusBarTranslucent>
      <View style={styles.overlay}>
        <Animated.View style={[styles.backdrop, {
          opacity: backdropOpacity
        }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={closeSidebar} />
        </Animated.View>

        <Animated.View style={[styles.panel, {
          transform: [{
            translateX
          }]
        }]}>
          {/* ── Profile summary (tap → full Profile screen) ──────────────── */}
          <TouchableOpacity style={styles.profileRow} onPress={() => goTo('Profile')}>
            <AvatarCmp name={profile?.name} size={52} style={{
              borderWidth: 2,
              borderColor: colors.brand.default
            }} />
            <View style={{
              flex: 1
            }}>
              <Text style={styles.profileName} numberOfLines={1}>{profile?.name || 'Warkin User'}</Text>
              {profile?.city ? <View style={styles.cityRow}>
                  <IconCmp name="map-pin" size="xs" color="muted" />
                  <Text style={styles.profileCity}> {profile.city}</Text>
                </View> : null}
            </View>
            <IconCmp name="chevron-right" size="md" color="muted" />
          </TouchableOpacity>

          <View style={styles.divider} />

          {/* ── Menu items ────────────────────────────────────────────────── */}
          {MENU_ITEMS.map(item => <TouchableOpacity key={item.key} style={styles.menuRow} onPress={() => handleMenuPress(item.key)}>
              <IconCmp name={item.icon} size="sm" color="secondary" style={styles.menuIcon} />
              <Text style={styles.menuLabel}>{item.label}</Text>
            </TouchableOpacity>)}

          <View style={styles.divider} />
          <ThemeToggleRow />

          <View style={{
            flex: 1
          }} />

          <View style={styles.divider} />

          {/* ── Logout ────────────────────────────────────────────────────── */}
          <TouchableOpacity style={styles.menuRow} onPress={handleLogout}>
            <IconCmp name="log-out" size="sm" color="danger" style={styles.menuIcon} />
            <Text style={[styles.menuLabel, styles.logoutLabel]}>Logout</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </Modal>

    <LogoutConfirmModal visible={showLogoutConfirm} onClose={() => setShowLogoutConfirm(false)} onConfirm={signOut} />
    </>;
}
// THEME FIX (#Issueii): drawer surface/text were pinned to the always-dark
// surface.dark*/inverse tokens — now follow the active theme (a real
// light drawer in Light mode, a moderate dark one in Dark mode).
const createStyles = colors => StyleSheet.create({
  overlay: {
    flex: 1,
    flexDirection: 'row'
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000'
  },
  panel: {
    width: PANEL_WIDTH,
    backgroundColor: colors.surface.card,
    paddingTop: 55,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingBottom: spacing.lg
  },
  avatarInitial: {
    color: colors.brand.default,
    fontSize: 22,
    fontWeight: '800'
  },
  profileName: {
    color: colors.text.primary,
    fontSize: 17,
    fontWeight: '800'
  },
  cityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2
  },
  profileCity: {
    color: colors.text.muted,
    fontSize: 12
  },
  divider: {
    height: 1,
    backgroundColor: colors.surface.border,
    marginVertical: spacing.sm
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    paddingVertical: spacing.md + 2
  },
  menuIcon: {
    width: 24
  },
  menuLabel: {
    color: colors.text.primary,
    fontSize: 15,
    fontWeight: '600'
  },
  logoutLabel: {
    color: colors.semantic.danger
  }
});