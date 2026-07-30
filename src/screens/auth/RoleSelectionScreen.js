import React, { useState } from 'react';
import {
  View, StyleSheet, Alert,
  KeyboardAvoidingView, Platform, ScrollView
} from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { Text, Card, Button, OptionCard } from '../../components/ui';
import AuthLogo from '../../components/auth/AuthLogo';
import OfflineBanner from '../../components/OfflineBanner';
import { colors, spacing, radii } from '../../theme/tokens';

export default function RoleSelectionScreen({ route, navigation }) {
  const { userId, name: prefillName, email, provider, isNewUser } = route.params || {};
  const [role, setRole] = useState(null);
  const [loading, setLoading] = useState(false);
  const { createProfileStep } = useAuth();

  const handleRoleSelect = async (selectedRole) => {
    setRole(selectedRole);
    setLoading(true);
    try {
      await createProfileStep(userId, { role: selectedRole });
      // Small delay for visual feedback
      setTimeout(() => {
        if (selectedRole === 'worker') {
          navigation.navigate('ServiceSelection', { userId, phone: null, email, name: prefillName, isNewUser });
        } else {
          navigation.navigate('CitySelection', { userId, phone: null, email, name: prefillName, role: 'customer', isNewUser });
        }
        setLoading(false);
      }, 150);
    } catch (e) {
      setLoading(false);
      Alert.alert('Error', e?.message || 'Error');
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={styles.inner}>
        <AuthLogo size="sm" />

        <Card style={styles.card}>
          <Text variant="h2" style={styles.cardTitle}>Ek Qadam Aur! 🎉</Text>
          <Text variant="body" color="secondary" style={styles.cardSub}>
            Aap Customer hain ya Worker?
          </Text>

          <View style={styles.optionRow}>
            <OptionCard
              layout="block"
              icon="👤"
              label="Customer"
              desc="Service chahiye"
              selected={role === 'customer'}
              onPress={() => handleRoleSelect('customer')}
            />
            <OptionCard
              layout="block"
              icon="🔨"
              label="Worker"
              desc="Kaam karna hai"
              selected={role === 'worker'}
              onPress={() => handleRoleSelect('worker')}
            />
          </View>

          {role && (
            <Button
              onPress={() => {}}
              disabled={loading}
              loading={loading}
              style={styles.submitBtn}
            >
              Aage Barhein →
            </Button>
          )}
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface.dark },
  inner: { padding: spacing.xxl, paddingBottom: spacing.xxxl + spacing.lg },
  card: { borderRadius: radii.xl, padding: spacing.xxl },
  cardTitle: { marginBottom: spacing.xs },
  cardSub: { marginBottom: spacing.xl, lineHeight: 20 },
  optionRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.xl },
  submitBtn: { marginTop: spacing.sm, marginBottom: spacing.lg },
});