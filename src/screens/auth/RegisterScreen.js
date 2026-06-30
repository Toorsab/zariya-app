import React, { useState, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  Alert, ActivityIndicator, ScrollView, KeyboardAvoidingView, Platform
} from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { fetchPlatformSettings, getEnabledCities } from '../../lib/settings';
import { fetchServices } from '../../lib/services';
import { logSupabaseError } from '../../utils/errors';

export default function RegisterScreen({ navigation }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [role, setRole] = useState('customer');
  const [serviceType, setServiceType] = useState('');
  const [city, setCity] = useState('');
  const [loading, setLoading] = useState(false);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [services, setServices] = useState([]);
  const [registrationsEnabled, setRegistrationsEnabled] = useState(true);
  const [enabledCities, setEnabledCities] = useState([]);
  const { signUp } = useAuth();

  useEffect(() => {
    Promise.all([fetchPlatformSettings(), fetchServices()])
      .then(([s, svcs]) => {
        setRegistrationsEnabled(s.feature_new_registrations !== 'false');
        setEnabledCities(getEnabledCities(s));
        setServices(svcs);
        setSettingsLoading(false);
      })
      .catch(e => {
        logSupabaseError({ message: e?.message }, 'Platform settings load karte waqt');
        setRegistrationsEnabled(true);
        setEnabledCities([]);
        setSettingsLoading(false);
      });
  }, []);

  const handleRegister = async () => {
    if (!name.trim() || !phone.trim() || !password) {
      Alert.alert('Zariya', 'Sab fields bharna zaroori hain'); return;
    }
    if (!/^03\d{9}$/.test(phone.trim())) {
      Alert.alert('Zariya', 'Phone number 03 se shuru aur 11 digits ka hona chahiye'); return;
    }
    if (password.length < 6) {
      Alert.alert('Zariya', 'Password kam az kam 6 characters ka hona chahiye'); return;
    }
    if (role === 'worker' && !serviceType) {
      Alert.alert('Zariya', 'Apni service select karein'); return;
    }
    if (!city) {
      Alert.alert('Zariya', 'Apna shehar select karein'); return;
    }
    setLoading(true);
    try {
      // Auto-generate email from phone — Supabase Auth email maangta hai
      // User ko yeh kabhi nahi dikhni — sirf phone se login hoga
      const autoEmail = `${phone.trim()}@zariya.app`;
      await signUp(autoEmail, password, name.trim(), phone.trim(), role, serviceType, city);
      Alert.alert('Mubarak Ho! 🎉', 'Account ban gaya. Ab login karein.');
      navigation.navigate('Login');
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  if (settingsLoading) {
    return (
      <View style={[styles.container, { alignItems: 'center', justifyContent: 'center' }]}>
        <ActivityIndicator color="#F5A623" size="large" />
      </View>
    );
  }

  if (!registrationsEnabled) {
    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.inner}>
        <View style={styles.logoWrap}>
          <View style={styles.logoIcon}><Text style={styles.logoEmoji}>⚡</Text></View>
          <Text style={styles.logoText}>Zari<Text style={styles.logoAccent}>ya</Text></Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.bannerEmoji}>🚫</Text>
          <Text style={styles.bannerTitle}>Registrations Band Hain</Text>
          <Text style={styles.bannerDesc}>
            Abhi naye accounts banana band hai. Thodi dair baad dobara try karein ya admin se rabta karein.
          </Text>
          <TouchableOpacity style={styles.linkRow} onPress={() => navigation.navigate('Login')}>
            <Text style={styles.linkText}>Pehle se account hai? </Text>
            <Text style={styles.linkAccent}>Login Karein</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView style={styles.container} contentContainerStyle={styles.inner}>
        <View style={styles.logoWrap}>
          <View style={styles.logoIcon}><Text style={styles.logoEmoji}>⚡</Text></View>
          <Text style={styles.logoText}>Zari<Text style={styles.logoAccent}>ya</Text></Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Account Banayein</Text>

          {/* Role Selection */}
          <View style={styles.roleWrap}>
            <TouchableOpacity
              style={[styles.roleBtn, role === 'customer' && styles.roleBtnActive]}
              onPress={() => setRole('customer')}>
              <Text style={styles.roleIcon}>👤</Text>
              <Text style={[styles.roleLabel, role === 'customer' && styles.roleLabelActive]}>Customer</Text>
              <Text style={styles.roleDesc}>Service chahiye</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.roleBtn, role === 'worker' && styles.roleBtnActive]}
              onPress={() => setRole('worker')}>
              <Text style={styles.roleIcon}>🔨</Text>
              <Text style={[styles.roleLabel, role === 'worker' && styles.roleLabelActive]}>Worker</Text>
              <Text style={styles.roleDesc}>Kaam karna hai</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>Poora Naam</Text>
          <TextInput
            style={styles.input}
            placeholder="Muhammad Ali"
            value={name}
            onChangeText={setName}
            placeholderTextColor="#A09DB0"
          />

          <Text style={styles.label}>Phone Number</Text>
          <TextInput
            style={styles.input}
            placeholder="03XX-XXXXXXX"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            maxLength={11}
            placeholderTextColor="#A09DB0"
          />

          <Text style={styles.label}>Password</Text>
          <View style={styles.passWrap}>
            <TextInput
              style={styles.passInput}
              placeholder="••••••••  (kam az kam 6 characters)"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPass}
              placeholderTextColor="#A09DB0"
            />
            <TouchableOpacity style={styles.eyeBtn} onPress={() => setShowPass(!showPass)}>
              <Text style={styles.eyeIcon}>{showPass ? '🙈' : '👁️'}</Text>
            </TouchableOpacity>
          </View>

          {/* City Picker */}
          <Text style={styles.label}>Apna Shehar Select Karein</Text>
          {enabledCities.length === 0 ? (
            <View style={styles.noCityBox}>
              <Text style={styles.noCityText}>Abhi koi city available nahi. Admin se rabta karein.</Text>
            </View>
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

          {/* Worker-only: Service Type */}
          {role === 'worker' && (
            <View>
              <Text style={styles.label}>Apni Service Select Karein</Text>
              {services.map(s => (
                <TouchableOpacity
                  key={s.service_type}
                  style={[styles.serviceCard, serviceType === s.service_type && styles.serviceCardActive]}
                  onPress={() => setServiceType(s.service_type)}>
                  <Text style={styles.serviceIcon}>{s.icon}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.serviceLabel, serviceType === s.service_type && styles.serviceLabelActive]}>
                      {s.display_name}
                    </Text>
                  </View>
                  {serviceType === s.service_type && <Text style={styles.checkmark}>✓</Text>}
                </TouchableOpacity>
              ))}
            </View>
          )}

          <TouchableOpacity
            style={styles.btn}
            onPress={handleRegister}
            disabled={loading || enabledCities.length === 0}>
            {loading
              ? <ActivityIndicator color="#fff" />
              : <Text style={styles.btnText}>Account Banayein →</Text>
            }
          </TouchableOpacity>

          <TouchableOpacity style={styles.linkRow} onPress={() => navigation.navigate('Login')}>
            <Text style={styles.linkText}>Pehle se account hai? </Text>
            <Text style={styles.linkAccent}>Login Karein</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1C1C2E' },
  inner: { padding: 24, paddingBottom: 48 },
  logoWrap: {
    alignItems: 'center', marginBottom: 24, marginTop: 20,
    flexDirection: 'row', justifyContent: 'center', gap: 12,
  },
  logoIcon: {
    width: 44, height: 44, backgroundColor: '#F5A623',
    borderRadius: 14, alignItems: 'center', justifyContent: 'center',
  },
  logoEmoji: { fontSize: 22 },
  logoText: { fontSize: 28, fontWeight: '800', color: '#fff' },
  logoAccent: { color: '#F5A623' },
  card: {
    backgroundColor: '#fff', borderRadius: 24, padding: 24,
    shadowColor: '#000', shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3, shadowRadius: 20, elevation: 10,
  },
  cardTitle: { fontSize: 20, fontWeight: '800', color: '#1C1C2E', marginBottom: 20 },
  bannerEmoji: { fontSize: 48, textAlign: 'center', marginBottom: 12 },
  bannerTitle: { fontSize: 20, fontWeight: '800', color: '#1C1C2E', textAlign: 'center', marginBottom: 10 },
  bannerDesc: { fontSize: 14, color: '#6B6980', textAlign: 'center', lineHeight: 22, marginBottom: 24 },
  roleWrap: { flexDirection: 'row', gap: 10, marginBottom: 20 },
  roleBtn: {
    flex: 1, padding: 14, borderRadius: 14, borderWidth: 2,
    borderColor: '#EEECEA', backgroundColor: '#F7F6F2', alignItems: 'center',
  },
  roleBtnActive: { borderColor: '#F5A623', backgroundColor: '#FEF3DC' },
  roleIcon: { fontSize: 22, marginBottom: 4 },
  roleLabel: { fontSize: 14, fontWeight: '700', color: '#6B6980' },
  roleLabelActive: { color: '#D4851A' },
  roleDesc: { fontSize: 11, color: '#A09DB0', marginTop: 2 },
  label: {
    fontSize: 12, fontWeight: '700', color: '#6B6980',
    marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5,
  },
  input: {
    backgroundColor: '#F7F6F2', borderRadius: 12, padding: 14,
    fontSize: 15, color: '#1C1C2E', marginBottom: 16,
    borderWidth: 1, borderColor: '#EEECEA',
  },
  passWrap: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#F7F6F2',
    borderRadius: 12, borderWidth: 1, borderColor: '#EEECEA', marginBottom: 16,
  },
  passInput: { flex: 1, padding: 14, fontSize: 15, color: '#1C1C2E' },
  eyeBtn: { paddingHorizontal: 14 },
  eyeIcon: { fontSize: 18 },
  cityGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  cityCard: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12,
    borderWidth: 2, borderColor: '#EEECEA', backgroundColor: '#F7F6F2',
  },
  cityCardActive: { borderColor: '#F5A623', backgroundColor: '#FEF3DC' },
  cityLabel: { fontSize: 13, fontWeight: '600', color: '#6B6980' },
  cityLabelActive: { color: '#D4851A', fontWeight: '700' },
  noCityBox: {
    backgroundColor: '#FEE2E2', borderRadius: 12, padding: 14,
    marginBottom: 16, borderWidth: 1, borderColor: '#FECACA',
  },
  noCityText: { color: '#EF4444', fontSize: 13, textAlign: 'center' },
  serviceCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14,
    borderRadius: 12, borderWidth: 2, borderColor: '#EEECEA',
    backgroundColor: '#F7F6F2', marginBottom: 10,
  },
  serviceCardActive: { borderColor: '#F5A623', backgroundColor: '#FEF3DC' },
  serviceIcon: { fontSize: 24 },
  serviceLabel: { fontSize: 14, fontWeight: '700', color: '#1C1C2E' },
  serviceLabelActive: { color: '#D4851A' },
  checkmark: { color: '#F5A623', fontWeight: '800', fontSize: 16 },
  btn: {
    backgroundColor: '#F5A623', borderRadius: 14, padding: 16,
    alignItems: 'center', marginTop: 8, marginBottom: 16,
  },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  linkRow: { flexDirection: 'row', justifyContent: 'center' },
  linkText: { color: '#6B6980', fontSize: 14 },
  linkAccent: { color: '#F5A623', fontSize: 14, fontWeight: '700' },
});
