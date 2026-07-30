import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text } from '../ui';
import { colors, spacing } from '../../theme/tokens';

export default function BookingHeader({ displayStep, totalSteps, onBack, worker, icon, bg, accent }) {
  return (
    <>
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack}>
          <Text style={styles.backBtn}>← Wapas</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Booking Karein</Text>
        <Text style={styles.stepText}>Step {displayStep}/{totalSteps}</Text>
      </View>

      <View style={[styles.workerBanner, { backgroundColor: bg }]}>
        {worker ? (
          <>
            <View style={[styles.wAvatar, { borderColor: accent }]}>
              <Text style={styles.wAvatarText}>{worker.name?.[0]?.toUpperCase()}</Text>
            </View>
            <View>
              <Text style={styles.wName}>{worker.name}</Text>
              <Text style={[styles.wService, { color: accent }]}>
                {icon} {worker.service_type?.replace('_', ' ')}
              </Text>
            </View>
          </>
        ) : (
          <>
            <View style={[styles.wAvatar, { borderColor: accent }]}>
              <Text style={styles.wAvatarText}>{icon}</Text>
            </View>
            <View>
              <Text style={styles.wName}>Best Worker Dhoonda Jayega</Text>
              <Text style={[styles.wService, { color: accent }]}>
                System qareeb tareen available worker offer karega
              </Text>
            </View>
          </>
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: colors.surface.dark, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: spacing.lg, paddingTop: 55, paddingBottom: spacing.md + 2,
  },
  backBtn: { color: colors.brand.default, fontSize: 14, fontWeight: '600' },
  headerTitle: { color: colors.text.inverse, fontSize: 17, fontWeight: '800' },
  stepText: { color: 'rgba(255,255,255,0.4)', fontSize: 12 },
  workerBanner: { flexDirection: 'row', alignItems: 'center', gap: spacing.md + 2, padding: spacing.lg },
  wAvatar: {
    width: 50, height: 50, borderRadius: 14, backgroundColor: colors.surface.card,
    alignItems: 'center', justifyContent: 'center', borderWidth: 2,
  },
  wAvatarText: { fontSize: 22, fontWeight: '800', color: colors.text.primary },
  wName: { fontSize: 16, fontWeight: '800', color: colors.text.primary },
  wService: { fontSize: 13, fontWeight: '700', marginTop: 2 },
});
