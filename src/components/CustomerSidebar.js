import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Pressable,
  Animated, Dimensions, Linking, Modal,
} from 'react-native';
import { useAuth } from '../context';
import { useSidebar } from '../context/SidebarContext';
import { navigate } from '../navigation/navigationRef';
import { fetchPlatformSettings } from '../lib/settings';
import { logSupabaseError } from '../utils/errors';
import { colors, spacing } from '../theme/tokens';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const PANEL_WIDTH = Math.min(300, SCREEN_WIDTH * 0.8);

// Default matches the fallback used elsewhere (AuthProvider ban message,
// CustomerBookingsScreen, WorkerProfileScreen) — overridden below by
// platform_settings.support_whatsapp so admin changes propagate everywhere.
const DEFAULT_SUPPORT_WHATSAPP = '923706325098';

const MENU_ITEMS = [
  { key: 'bookings', icon: '🕐', label: 'Request History' },
  { key: 'notifications', icon: '🔔', label: 'Notifications' },
  { key: 'support', icon: '💬', label: 'Support' },
];

export default function CustomerSidebar() {
  const { profile, signOut } = useAuth();
  const { isOpen, closeSidebar } = useSidebar();
  const translateX = useRef(new Animated.Value(-PANEL_WIDTH)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const [whatsappNumber, setWhatsappNumber] = useState(DEFAULT_SUPPORT_WHATSAPP);

  useEffect(() => {
    fetchPlatformSettings()
      .then(s => { if (s.support_whatsapp) setWhatsappNumber(s.support_whatsapp); })
      .catch(e => logSupabaseError({ message: e?.message }, 'Platform settings load karte waqt'));
  }, []);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(translateX, {
        toValue: isOpen ? 0 : -PANEL_WIDTH,
        duration: 260,
        useNativeDriver: true,
      }),
      Animated.timing(backdropOpacity, {
        toValue: isOpen ? 1 : 0,
        duration: 260,
        useNativeDriver: true,
      }),
    ]).start();
  }, [isOpen]);

  const goTo = (screen) => {
    closeSidebar();
    navigate(screen);
  };

  const handleMenuPress = (key) => {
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

  const handleLogout = () => {
    closeSidebar();
    signOut();
  };

  // Modal guarantees the drawer paints above the map / bottom sheet on the
  // Home screen and every other screen, regardless of their own layering.
  return (
    <Modal
      visible={isOpen}
      transparent
      animationType="none"
      onRequestClose={closeSidebar}
      statusBarTranslucent
    >
      <View style={styles.overlay}>
        <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={closeSidebar} />
        </Animated.View>

        <Animated.View style={[styles.panel, { transform: [{ translateX }] }]}>
          {/* ── Profile summary (tap → full Profile screen) ──────────────── */}
          <TouchableOpacity style={styles.profileRow} onPress={() => goTo('Profile')}>
            <View style={styles.avatar}>
              <Text style={styles.avatarInitial}>{profile?.name?.[0]?.toUpperCase() || '?'}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.profileName} numberOfLines={1}>{profile?.name || 'Zariya User'}</Text>
              {profile?.city ? <Text style={styles.profileCity}>📍 {profile.city}</Text> : null}
            </View>
            <Text style={styles.chevron}>›</Text>
          </TouchableOpacity>

          <View style={styles.divider} />

          {/* ── Menu items ────────────────────────────────────────────────── */}
          {MENU_ITEMS.map(item => (
            <TouchableOpacity
              key={item.key}
              style={styles.menuRow}
              onPress={() => handleMenuPress(item.key)}
            >
              <Text style={styles.menuIcon}>{item.icon}</Text>
              <Text style={styles.menuLabel}>{item.label}</Text>
            </TouchableOpacity>
          ))}

          <View style={{ flex: 1 }} />

          <View style={styles.divider} />

          {/* ── Logout ────────────────────────────────────────────────────── */}
          <TouchableOpacity style={styles.menuRow} onPress={handleLogout}>
            <Text style={styles.menuIcon}>🚪</Text>
            <Text style={[styles.menuLabel, styles.logoutLabel]}>Logout</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, flexDirection: 'row' },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000',
  },
  panel: {
    width: PANEL_WIDTH,
    backgroundColor: colors.surface.darkCard,
    paddingTop: 55,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  profileRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingBottom: spacing.lg,
  },
  avatar: {
    width: 52, height: 52, borderRadius: 26,
    backgroundColor: colors.surface.dark, borderWidth: 2, borderColor: colors.brand.default,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarInitial: { color: colors.brand.default, fontSize: 22, fontWeight: '800' },
  profileName: { color: colors.text.inverse, fontSize: 17, fontWeight: '800' },
  profileCity: { color: colors.text.muted, fontSize: 12, marginTop: 2 },
  chevron: { color: colors.text.muted, fontSize: 24, fontWeight: '300' },
  divider: { height: 1, backgroundColor: colors.surface.darkAlt, marginVertical: spacing.sm },
  menuRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.lg,
    paddingVertical: spacing.md + 2,
  },
  menuIcon: { fontSize: 20, width: 24, textAlign: 'center' },
  menuLabel: { color: colors.text.inverse, fontSize: 15, fontWeight: '600' },
  logoutLabel: { color: colors.semantic.danger },
});
