import React, { useState, useEffect, useCallback } from 'react';
import {
  View, StyleSheet, Alert,
  KeyboardAvoidingView, Platform, ScrollView
} from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { fetchServices } from '../../lib/services';
import { getUserFriendlyMessage } from '../../utils/errors';
import { Text, Card, Button, LoadingState, ErrorState, OptionCard } from '../../components/ui';
import AuthLogo from '../../components/auth/AuthLogo';
import OfflineBanner from '../../components/OfflineBanner';
import { colors, spacing, radii } from '../../theme/tokens';

export default function ServiceSelectionScreen({ route, navigation }) {
  const { userId, phone, email, isNewUser } = route.params || {};
  const [services, setServices] = useState([]);
  const [serviceType, setServiceType] = useState('');
  const [loading, setLoading] = useState(false);
  const [dataLoading, setDataLoading] = useState(true);
  const [servicesError, setServicesError] = useState(false);
  const { updateProfileStep } = useAuth();

  const loadServices = useCallback(async () => {
    try {
      const svcs = await fetchServices();
      setServices(svcs);
      setServicesError(false);
    } catch (e) {
      setServicesError(true);
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    loadServices();
  }, [loadServices]);

  const handleContinue = async () => {
    if (!serviceType) {
      Alert.alert('Zariya', 'Apni service select karein');
      return;
    }
    setLoading(true);
    try {
      await updateProfileStep(userId, { service_type: serviceType });
      navigation.navigate('NameScreen', { userId, phone, email, serviceType, isNewUser });
    } catch (e) {
      Alert.alert('Error', getUserFriendlyMessage(e));
    } finally {
      setLoading(false);
    }
  };

  if (dataLoading) {
    return (
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView style={styles.container} contentContainerStyle={styles.inner}>
          <AuthLogo size="sm" />
          <Card style={styles.card}>
            <LoadingState fullScreen={false} message="Services load ho rahi hain..." />
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={styles.inner}>
        <AuthLogo size="sm" />

        <Card style={styles.card}>
          <Text variant="h2" style={styles.cardTitle}>Apni Service Select Karein</Text>
          <Text variant="body" color="secondary" style={styles.cardSub}>
            Aap kya kaam karte hain? (Multiple select kar sakte hain)
          </Text>

          {servicesError ? (
            <ErrorState fullScreen={false} message="Services load nahi ho sake" onRetry={loadServices} />
          ) : services.length === 0 ? (
            <View style={styles.emptyState}>
              <Text variant="body" color="secondary" style={{ textAlign: 'center' }}>
                Abhi koi service available nahi
              </Text>
            </View>
          ) : (
            <View style={styles.serviceGrid}>
              {services.map(s => (
                <OptionCard
                  key={s.service_type}
                  layout="row"
                  icon={s.icon}
                  label={s.display_name}
                  selected={serviceType === s.service_type}
                  onPress={() => setServiceType(s.service_type)}
                />
              ))}
            </View>
          )}

          <Button
            onPress={handleContinue}
            disabled={!serviceType || loading}
            loading={loading}
            style={styles.submitBtn}
          >
            Aage Barhein →
          </Button>

          <TouchableOpacity style={styles.backLink} onPress={() => navigation.goBack()}>
            <Text variant="bodyStrong" style={{ color: colors.brand.default }}>← Wapas</Text>
          </TouchableOpacity>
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
  serviceGrid: { gap: spacing.md, marginBottom: spacing.lg },
  emptyState: { paddingVertical: spacing.xxxl, alignItems: 'center' },
  submitBtn: { marginBottom: spacing.md },
  backLink: { alignItems: 'center', marginTop: spacing.md },
});