import React from 'react';
import { Linking } from 'react-native';
import { Card, Text, ListItem, Divider } from '../ui';
import { spacing } from '../../theme/tokens';
import { useTheme } from "../../theme/ThemeContext";
import { LEGAL_URL } from '../../config/legal';

// SUPPORT — Help (WhatsApp) + Legal & Privacy (opens the website page in
// the browser). See src/config/legal.js to change the URL.
export default function SupportCard({
  whatsappNumber,
  style
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  return <Card variant="dark" style={[styles.card, style]}>
      <Text style={styles.cardLabel}>SUPPORT</Text>
      <ListItem dark icon="message-circle" label="Help & Support" onPress={() => Linking.openURL(`https://wa.me/${whatsappNumber}?text=Warkin+app+mein+madad+chahiye`)} />
      <Divider inset />
      <ListItem dark icon="file-text" label="Legal & Privacy" showChevron onPress={() => Linking.openURL(LEGAL_URL)} />
    </Card>;
}
const createStyles = colors => ({
  card: {
    marginHorizontal: spacing.lg,
    marginTop: 14
  },
  cardLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.text.muted,
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginBottom: spacing.xs
  }
});