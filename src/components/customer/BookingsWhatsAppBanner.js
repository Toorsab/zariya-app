import React from 'react';
import { View, TouchableOpacity, Linking, StyleSheet } from 'react-native';
import { Text, Icon } from '../ui';
import { spacing, radii } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
export default function BookingsWhatsAppBanner({
  whatsappNumber
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  return <View style={styles.banner}>
      <View style={styles.textRow}>
        <Icon name="message-circle" size="sm" color="inverse" />
        <Text style={styles.text}> Having an issue? Chat with us on WhatsApp</Text>
      </View>
      <TouchableOpacity style={styles.btn} onPress={() => Linking.openURL(`https://wa.me/${whatsappNumber}?text=Warkin+app+mein+madad+chahiye`)}>
        <Text style={styles.btnText}>Contact Us</Text>
      </TouchableOpacity>
    </View>;
}
const createStyles = colors => StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.brand.whatsapp,
    borderRadius: radii.lg,
    padding: spacing.md,
    marginBottom: spacing.lg
  },
  textRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: spacing.sm
  },
  text: {
    color: colors.text.inverse,
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1
  },
  btn: {
    backgroundColor: 'rgba(255,255,255,0.25)',
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm
  },
  btnText: {
    color: colors.text.inverse,
    fontSize: 12,
    fontWeight: '800'
  }
});