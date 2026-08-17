import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text, Button, Icon } from '../../ui';
import { spacing, radii } from '../../../theme/tokens';
import { useTheme } from "../../../theme/ThemeContext";
const ROWS = [{
  key: 'cnic',
  icon: 'credit-card',
  label: 'CNIC'
}, {
  key: 'phone',
  icon: 'phone',
  label: 'Phone'
}, {
  key: 'serviceType',
  icon: 'tool',
  label: 'Trade'
}, {
  key: 'experience',
  icon: 'calendar',
  label: 'Experience'
}, {
  key: 'selfie',
  icon: 'camera',
  label: 'Selfie'
}];
export default function ConfirmStep({
  cnic,
  phone,
  serviceType,
  experience,
  selfieUrl,
  loading,
  onSubmit
}) {
  const {
    colors,
    elevation
  } = useTheme();
  const styles = createStyles(colors, elevation);
  const values = {
    cnic,
    phone,
    serviceType: serviceType?.replace('_', ' '),
    experience,
    selfie: selfieUrl ? 'Taken' : '—'
  };
  return <View>
      <Icon name="check-circle" size={48} color="success" style={styles.icon} />
      <Text style={styles.title}>Confirm</Text>
      <Text style={styles.desc}>Check all details and submit</Text>
      <View style={styles.card}>
        {ROWS.map((row, i) => <React.Fragment key={row.key}>
            <View style={styles.row}>
              <View style={styles.labelRow}>
                <Icon name={row.icon} size="sm" color="secondary" />
                <Text style={styles.label}>{row.label}</Text>
              </View>
              <Text style={styles.value}>{values[row.key]}</Text>
            </View>
            {i < ROWS.length - 1 && <View style={styles.divider} />}
          </React.Fragment>)}
      </View>
      <View style={styles.infoBox}>
        <Text style={styles.infoText}>Admin will review it within 24-48 hours. You can use the app until then, but you won't be able to accept bookings.</Text>
      </View>
      <Button variant="successSolid" onPress={onSubmit} disabled={loading} loading={loading}>
        Submit Verification
      </Button>
    </View>;
}
const createStyles = (colors, elevation) => StyleSheet.create({
  icon: {
    marginBottom: spacing.md
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.text.primary,
    marginBottom: spacing.xs + 2
  },
  desc: {
    fontSize: 14,
    color: colors.text.secondary,
    marginBottom: spacing.xl
  },
  card: {
    backgroundColor: colors.surface.card,
    borderRadius: radii.xl,
    overflow: 'hidden',
    marginBottom: spacing.md + 2,
    ...elevation.raised
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.md + 2
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2
  },
  label: {
    fontSize: 13,
    color: colors.text.secondary
  },
  value: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text.primary
  },
  divider: {
    height: 1,
    backgroundColor: colors.surface.cardAlt,
    marginHorizontal: spacing.md + 2
  },
  infoBox: {
    backgroundColor: colors.surface.cardAlt,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.lg
  },
  infoText: {
    fontSize: 12,
    color: colors.text.secondary,
    lineHeight: 18
  }
});