import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, Alert, ActivityIndicator,
  KeyboardAvoidingView, Platform, ScrollView
} from 'react-native';
import { useAuth } from '../../context/AuthContext';

export default function LoginScreen({ navigation }) {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const { signInWithPhone, signInWithGoogle } = useAuth();

  const handlePhoneLogin = async () => {
    if (!phone.trim() || !password) {
      Alert.alert('Zariya', 'Phone number aur password dono bharo'); return;
    }
    if (!/^03\d{9}$/.test(phone.trim())) {
      Alert.alert('Zariya', 'Phone number 03 se shuru aur 11 digits ka hona chahiye'); return;
    }
    setLoading(true);
    try { await signInWithPhone(phone.trim(), password); }
    catch (error) { Alert.alert('Login Nahi Hua', error.message); }
    finally { setLoading(false); }
  };

  const handleGoogleLogin = async () => {
    setGoogleLoading(true);
    try {
      // Client ID is configured server-side in Supabase Dashboard
      // (Authentication → Providers → Google) — not passed from the app.
      const result = await signInWithGoogle();
      if (result.cancelled) return; // User ne cancel kiya
      if (result.needsProfile) {
        // Naya Google user — city collect karne ke liye
        navigation.navigate('GooglePhone', {
          userId: result.userId,
          name: result.name,
          email: result.email,
        });
      }
      // Agar needsProfile false hai to RootNavigation automatically CustomerStack show karega
    } catch (error) {
      Alert.alert('Google Login Error', error.message);
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={styles.inner} keyboardShouldPersistTaps="handled">
        <View style={styles.logoWrap}>
          <View style={styles.logoIcon}><Text style={styles.logoEmoji}>⚡</Text></View>
          <Text style={styles.logoText}>Zari<Text style={styles.logoAccent}>ya</Text></Text>
          <Text style={styles.logoUrdu}>زاریہ</Text>
          <Text style={styles.tagline}>Kaam dhundna ab aasaan hai</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Login Karein</Text>

          {/* ── Google Sign In (Customer only) ─────────────────────────── */}
          <TouchableOpacity
            style={styles.googleBtn}
            onPress={handleGoogleLogin}
            disabled={googleLoading || loading}>
            {googleLoading ? (
              <ActivityIndicator color="#1C1C2E" size="small" />
            ) : (
              <>
                <Text style={styles.googleIcon}>G</Text>
                <Text style={styles.googleBtnText}>Google se Login Karein</Text>
                <View style={styles.customerOnly}>
                  <Text style={styles.customerOnlyText}>Customers only</Text>
                </View>
              </>
            )}
          </TouchableOpacity>

          {/* Divider */}
          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>ya phone se</Text>
            <View style={styles.dividerLine} />
          </View>

          {/* ── Phone Login ─────────────────────────────────────────────── */}
          <Text style={styles.label}>Phone Number</Text>
          <TextInput
            style={styles.input}
            placeholder="03XXXXXXXXX"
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
              placeholder="••••••••"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPass}
              placeholderTextColor="#A09DB0"
            />
            <TouchableOpacity style={styles.eyeBtn} onPress={() => setShowPass(!showPass)}>
              <Text style={styles.eyeIcon}>{showPass ? '🙈' : '👁️'}</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[styles.btn, (loading || googleLoading) && styles.btnDisabled]}
            onPress={handlePhoneLogin}
            disabled={loading || googleLoading}>
            {loading
              ? <ActivityIndicator color="#fff" />
              : <Text style={styles.btnText}>Login Karein →</Text>}
          </TouchableOpacity>

          <TouchableOpacity style={styles.linkRow} onPress={() => navigation.navigate('Register')}>
            <Text style={styles.linkText}>Naya account? </Text>
            <Text style={styles.linkAccent}>Register Karein</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1C1C2E' },
  inner: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  logoWrap: { alignItems: 'center', marginBottom: 32 },
  logoIcon: { width: 80, height: 80, backgroundColor: '#F5A623', borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  logoEmoji: { fontSize: 38 },
  logoText: { fontSize: 38, fontWeight: '800', color: '#fff', letterSpacing: -1 },
  logoAccent: { color: '#F5A623' },
  logoUrdu: { fontSize: 16, color: 'rgba(255,255,255,0.4)', marginTop: 2 },
  tagline: { fontSize: 13, color: 'rgba(255,255,255,0.35)', marginTop: 6 },
  card: { backgroundColor: '#fff', borderRadius: 24, padding: 24, shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.3, shadowRadius: 20, elevation: 10 },
  cardTitle: { fontSize: 20, fontWeight: '800', color: '#1C1C2E', marginBottom: 16 },

  // Google button
  googleBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: '#fff', borderRadius: 14, padding: 14,
    borderWidth: 2, borderColor: '#EEECEA', marginBottom: 16,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08, shadowRadius: 4, elevation: 2,
  },
  googleIcon: {
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: '#4285F4', color: '#fff',
    fontSize: 16, fontWeight: '800',
    textAlign: 'center', lineHeight: 28,
  },
  googleBtnText: { flex: 1, fontSize: 14, fontWeight: '700', color: '#1C1C2E' },
  customerOnly: { backgroundColor: '#FEF3DC', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 3 },
  customerOnlyText: { fontSize: 10, color: '#D4851A', fontWeight: '700' },

  // Divider
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 },
  dividerLine: { flex: 1, height: 1, backgroundColor: '#EEECEA' },
  dividerText: { fontSize: 12, color: '#A09DB0', fontWeight: '600' },

  label: { fontSize: 12, fontWeight: '700', color: '#6B6980', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 },
  input: { backgroundColor: '#F7F6F2', borderRadius: 12, padding: 14, fontSize: 15, color: '#1C1C2E', marginBottom: 16, borderWidth: 1, borderColor: '#EEECEA' },
  passWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F7F6F2', borderRadius: 12, borderWidth: 1, borderColor: '#EEECEA', marginBottom: 16 },
  passInput: { flex: 1, padding: 14, fontSize: 15, color: '#1C1C2E' },
  eyeBtn: { paddingHorizontal: 14, paddingVertical: 14 },
  eyeIcon: { fontSize: 18 },
  btn: { backgroundColor: '#F5A623', borderRadius: 14, padding: 16, alignItems: 'center', marginTop: 4, marginBottom: 16 },
  btnDisabled: { opacity: 0.6 },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  linkRow: { flexDirection: 'row', justifyContent: 'center' },
  linkText: { color: '#6B6980', fontSize: 14 },
  linkAccent: { color: '#F5A623', fontSize: 14, fontWeight: '700' },
});
