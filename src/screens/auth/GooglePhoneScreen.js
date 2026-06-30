import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, Alert, ActivityIndicator,
  KeyboardAvoidingView, Platform, ScrollView
} from 'react-native';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { handleSupabaseError } from '../../utils/errors';
import { fetchPlatformSettings, getEnabledCities } from '../../lib/settings';

// ─── GooglePhoneScreen ────────────────────────────────────────────────────────
// Jab customer Google se pehli baar login kare tab yeh screen aata hai.
// Google ne naam aur email de diya — sirf city chahiye (phone optional rakha).
// Phone show_phone = false set hoga — customer ki phone number workers ko
// aur public profile mein nahi dikhi gi.
// ─────────────────────────────────────────────────────────────────────────────
export default function GooglePhoneScreen({ route, navigation }) {
  const { userId, name: googleName, email } = route.params || {};
  const { fetchProfile } = useAuth();

  const [name, setName] = useState(googleName || '');
  const [city, setCity] = useState('');
  const [enabledCities, setEnabledCities] = useState([]);
  const [loading, setLoading] = useState(false);
  const [citiesLoading, setCitiesLoading] = useState(true);

  React.useEffect(() => {
    fetchPlatformSettings()
      .then(s => {
        setEnabledCities(getEnabledCities(s));
        setCitiesLoading(false);
      })
      .catch(() => {
        setEnabledCities(['Karachi', 'Lahore', 'Islamabad / Rawalpindi']);
        setCitiesLoading(false);
      });
  }, []);

  const handleComplete = async () => {
    if (!name.trim()) { Alert.alert('Zariya', 'Naam likhein'); return; }
    if (!city) { Alert.alert('Zariya', 'Shehar select karein'); return; }

    setLoading(true);
    try {
      // Create profile — phone null, show_phone false (customer ka phone kabhi nahi dikhega)
      const { error } = await supabase.from('profiles').insert({
        id: userId,
        name: name.trim(),
        email,
        phone: null,        // Google users ka phone nahi hota
        role: 'customer',
        service_type: null,
        is_available: false,
        is_verified: false,
        city,
        auto_assign_enabled: false,
        show_phone: false,  // ← phone workers ko nahi dikhi gi
        auth_provider: 'google',
      });

      if (error) throw error;
      await fetchProfile(userId);
      // Navigation automatically handle hoga RootNavigation mein
    } catch (e) {
      handleSupabaseError({ message: e?.message }, 'Google profile setup karte waqt');
      Alert.alert('Error', e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView style={styles.container} contentContainerStyle={styles.inner}>

        <View style={styles.logoWrap}>
          <View style={styles.logoIcon}><Text style={styles.logoEmoji}>⚡</Text></View>
          <Text style={styles.logoText}>Zari<Text style={styles.logoAccent}>ya</Text></Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Ek Qadam Aur! 🎉</Text>
          <Text style={styles.cardSub}>Google account se connected ho gaye — bas yeh bhi bataein:</Text>

          <Text style={styles.label}>Naam</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="Apna naam"
            placeholderTextColor="#A09DB0"
          />

          <Text style={styles.label}>Apna Shehar</Text>
          {citiesLoading ? (
            <ActivityIndicator color="#F5A623" style={{ marginBottom: 16 }} />
          ) : (
            <View style={styles.cityGrid}>
              {enabledCities.map(c => (
                <TouchableOpacity
                  key={c}
                  style={[styles.cityCard, city === c && styles.cityCardActive]}
                  onPress={() => setCity(c)}>
                  <Text style={[styles.cityLabel, city === c && styles.cityLabelActive]}>{c}</Text>
                  {city === c && <Text style={styles.checkmark}>✓</Text>}
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* Privacy note */}
          <View style={styles.privacyNote}>
            <Text style={styles.privacyIcon}>🔒</Text>
            <Text style={styles.privacyText}>
              Aapka phone number workers ya kisi ko nahi dikhega — sirf aap dekh saktay hain.
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.btn, (!city || loading) && styles.btnDisabled]}
            onPress={handleComplete}
            disabled={!city || loading}>
            {loading
              ? <ActivityIndicator color="#fff" />
              : <Text style={styles.btnText}>Shuru Karein →</Text>}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1C1C2E' },
  inner: { padding: 24, paddingBottom: 48 },
  logoWrap: { alignItems: 'center', marginBottom: 24, marginTop: 20, flexDirection: 'row', justifyContent: 'center', gap: 12 },
  logoIcon: { width: 44, height: 44, backgroundColor: '#F5A623', borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  logoEmoji: { fontSize: 22 },
  logoText: { fontSize: 28, fontWeight: '800', color: '#fff' },
  logoAccent: { color: '#F5A623' },
  card: { backgroundColor: '#fff', borderRadius: 24, padding: 24 },
  cardTitle: { fontSize: 22, fontWeight: '800', color: '#1C1C2E', marginBottom: 6 },
  cardSub: { fontSize: 13, color: '#6B6980', marginBottom: 20, lineHeight: 20 },
  label: { fontSize: 12, fontWeight: '700', color: '#6B6980', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 },
  input: { backgroundColor: '#F7F6F2', borderRadius: 12, padding: 14, fontSize: 15, color: '#1C1C2E', marginBottom: 16, borderWidth: 1, borderColor: '#EEECEA' },
  cityGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  cityCard: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, borderWidth: 2, borderColor: '#EEECEA', backgroundColor: '#F7F6F2' },
  cityCardActive: { borderColor: '#F5A623', backgroundColor: '#FEF3DC' },
  cityLabel: { fontSize: 13, fontWeight: '600', color: '#6B6980' },
  cityLabelActive: { color: '#D4851A', fontWeight: '700' },
  checkmark: { color: '#F5A623', fontWeight: '800', fontSize: 14 },
  privacyNote: { flexDirection: 'row', gap: 8, backgroundColor: '#F0FDF4', borderRadius: 12, padding: 12, marginBottom: 20, borderWidth: 1, borderColor: '#86EFAC' },
  privacyIcon: { fontSize: 16 },
  privacyText: { flex: 1, fontSize: 12, color: '#166534', lineHeight: 18 },
  btn: { backgroundColor: '#F5A623', borderRadius: 14, padding: 16, alignItems: 'center' },
  btnDisabled: { opacity: 0.5 },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 16 },
});
