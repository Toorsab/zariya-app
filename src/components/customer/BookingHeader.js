import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text, Icon, Avatar } from '../ui';
import { spacing } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
export default function BookingHeader({
  displayStep,
  totalSteps,
  onBack,
  worker,
  iconName,
  bg,
  accent
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  return <>
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={styles.backBtnWrap} hitSlop={{
        top: 8,
        bottom: 8,
        left: 8,
        right: 8
      }}>
          <Icon name="chevron-left" size="sm" color="default" />
          <Text style={styles.backBtn}> Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Book Service</Text>
        <Text style={styles.stepText}>Step {displayStep}/{totalSteps}</Text>
      </View>

      <View style={[styles.workerBanner, {
      backgroundColor: bg
    }]}>
        {worker ? <>
            <Avatar name={worker.name} size={50} style={{
          borderWidth: 2,
          borderColor: accent
        }} />
            <View>
              <Text style={styles.wName}>{worker.name}</Text>
              <Text style={[styles.wService, {
            color: accent
          }]}>
                <Icon name={iconName} size="xs" color={accent} /> {worker.service_type?.replace('_', ' ')}
              </Text>
            </View>
          </> : <>
            <View style={[styles.wAvatar, {
          borderColor: accent
        }]}>
              <Icon name={iconName} size="md" color="primary" />
            </View>
            <View>
              <Text style={styles.wName}>Best Worker Will Be Found</Text>
              <Text style={[styles.wService, {
            color: accent
          }]}>
                The system will offer the job to the nearest available worker
              </Text>
            </View>
          </>}
      </View>
    </>;
}
const createStyles = colors => StyleSheet.create({
  // THEME FIX (#Issueii): was pinned to the always-dark surface.dark token.
  header: {
    backgroundColor: colors.surface.card,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: 55,
    paddingBottom: spacing.md + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.surface.border
  },
  backBtnWrap: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  backBtn: {
    color: colors.brand.default,
    fontSize: 14,
    fontWeight: '600'
  },
  headerTitle: {
    color: colors.text.primary,
    fontSize: 17,
    fontWeight: '800'
  },
  stepText: {
    color: colors.text.muted,
    fontSize: 12
  },
  workerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md + 2,
    padding: spacing.lg
  },
  wAvatar: {
    width: 50,
    height: 50,
    borderRadius: 14,
    backgroundColor: colors.surface.card,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2
  },
  wAvatarText: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.text.primary
  },
  wName: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.text.primary
  },
  wService: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2
  }
});