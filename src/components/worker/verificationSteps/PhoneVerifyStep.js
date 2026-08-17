import React, { useRef, useEffect } from 'react';
import { View, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { Text, Button, Icon } from '../../ui';
import { spacing, radii } from '../../../theme/tokens';

// Only rendered for workers who don't already have a signup-verified phone
// (i.e. Google-OAuth signups — auth_provider !== 'phone'). Phone+password
// signups already proved ownership of their number via OTP at signup, so
// they skip this step entirely (see VerificationScreen.js's
// phoneAlreadyVerified check) and this component never mounts for them.
import { useTheme } from "../../../theme/ThemeContext";
export default function PhoneVerifyStep({
  phone,
  onChangePhone,
  otpSent,
  otpCode,
  onChangeOtpCode,
  otpLoading,
  onSendOtp,
  onResendOtp,
  onChangeNumber
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  const codeInputRef = useRef(null);
  useEffect(() => {
    if (otpSent) codeInputRef.current?.focus();
  }, [otpSent]);
  if (!otpSent) {
    return <View>
        <Icon name="phone" size={48} color="default" style={styles.icon} />
        <Text style={styles.title}>Phone Number</Text>
        <Text style={styles.desc}>Is number par hum ek verification code bhejenge</Text>
        <TextInput style={styles.input} placeholder="03XX-XXXXXXX" value={phone} onChangeText={onChangePhone} keyboardType="phone-pad" maxLength={11} placeholderTextColor={colors.text.muted} />
        <Button disabled={phone.length < 10 || otpLoading} loading={otpLoading} onPress={onSendOtp}>
          Send Code →
        </Button>
      </View>;
  }
  return <View>
      <Icon name="message-circle" size={48} color="default" style={styles.icon} />
      <Text style={styles.title}>Enter Code</Text>
      <Text style={styles.desc}>{phone} par bheja gaya 6-digit code darj karein</Text>
      <View style={styles.codeWrap}>
        <TextInput ref={codeInputRef} style={styles.codeInput} placeholder="••••••" value={otpCode} onChangeText={t => onChangeOtpCode(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" maxLength={6} placeholderTextColor={colors.text.muted} />
        {otpLoading && <ActivityIndicator style={styles.codeSpinner} color={colors.brand.default} />}
      </View>
      {/* No separate "Confirm" button by design — entering the 6th digit
          auto-submits (VerificationScreen.js's onChangeOtpCode), same
          "type it and it just works" pattern as the rest of the app. */}
      <View style={styles.linkRow}>
        <TouchableOpacity onPress={onChangeNumber} disabled={otpLoading}>
          <Text style={styles.linkText}>Number Badlein</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={onResendOtp} disabled={otpLoading}>
          <Text style={styles.linkText}>Code Dobara Bhejein</Text>
        </TouchableOpacity>
      </View>
    </View>;
}
const createStyles = colors => StyleSheet.create({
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
  input: {
    backgroundColor: colors.surface.card,
    borderRadius: radii.lg,
    padding: spacing.lg,
    fontSize: 16,
    color: colors.text.primary,
    borderWidth: 1,
    borderColor: colors.surface.border,
    marginBottom: spacing.md + 2,
    letterSpacing: 1
  },
  codeWrap: {
    position: 'relative',
    justifyContent: 'center'
  },
  codeInput: {
    backgroundColor: colors.surface.card,
    borderRadius: radii.lg,
    padding: spacing.lg,
    fontSize: 24,
    color: colors.text.primary,
    borderWidth: 1,
    borderColor: colors.surface.border,
    marginBottom: spacing.lg,
    letterSpacing: 8,
    textAlign: 'center',
    fontWeight: '800'
  },
  codeSpinner: {
    position: 'absolute',
    right: spacing.lg
  },
  linkRow: {
    flexDirection: 'row',
    justifyContent: 'space-between'
  },
  linkText: {
    color: colors.brand.default,
    fontSize: 13,
    fontWeight: '700'
  }
});