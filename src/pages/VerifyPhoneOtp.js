import React, { useContext, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AppHeader from '../components/common/AppHeader';
import AppButton from '../components/common/AppButton';
import OtpInput from '../components/common/OtpInput';
import IllustrationPlaceholder from '../components/common/IllustrationPlaceholder';
import KeyboardAvoidingComponent from '../components/KeyboardAvoidingComponent';
import ai from '../helpers/ai';
import { saveVerifiedUser } from '../helpers/phoneVerification';
import { EmContext } from '../contexts/EmContext';
import { tr } from '../translate/i18n';

const t = text => tr(text) || text;

/**
 * Enter the SMS code sent to the phone number on the account (see
 * phone-verify-send). Same layout as VerifyOtp, without "Change Verification Method".
 */
export default function VerifyPhoneOtp({ route, navigation }) {
  const { ctx, setCtx } = useContext(EmContext);
  const { target = '', resendIn = 60 } = route?.params || {};
  const displayTarget = target || ctx?.user?.tel || '';

  const [otpCode, setOtpCode] = useState('');
  const [countdown, setCountdown] = useState(resendIn);
  const [canResend, setCanResend] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  // Timer countdown
  useEffect(() => {
    let timer = null;
    if (countdown > 0) {
      timer = setInterval(() => {
        setCountdown(prev => prev - 1);
      }, 1000);
    } else {
      setCanResend(true);
    }
    return () => {
      if (timer) {
        clearInterval(timer);
      }
    };
  }, [countdown]);

  const handleResend = async () => {
    if (!canResend || resending) {
      return;
    }

    try {
      setResending(true);
      const res = await ai.post('phone-verify-send', {});
      const data = res?.data || {};

      if (data.error === false && data.already_verified) {
        const profile = await ai.get('profile').catch(() => null);
        await saveVerifiedUser(profile?.data?.s, setCtx);
        finish();
        return;
      }

      if (data.error === false || data.code === 'cooldown') {
        setCanResend(false);
        setCountdown(data.resend_in || data.wait_seconds || 60);
        if (data.error === false) {
          Alert.alert(
            t('Code Sent'),
            data.msg || `A new verification code has been sent to ${displayTarget}`,
          );
        }
      } else {
        Alert.alert(
          t('Resend Failed'),
          data.msg || t('Could not resend code. Please try again.'),
        );
      }
    } catch (err) {
      Alert.alert(
        t('Resend Failed'),
        err?.response?.data?.msg ||
          err?.message ||
          t('Could not resend code. Please try again in a moment.'),
      );
    } finally {
      setResending(false);
    }
  };

  const finish = () => {
    Alert.alert(
      t('Phone verified'),
      t('Your phone number has been verified.'),
      [
        {
          text: t('OK'),
          onPress: () => {
            if (navigation.canGoBack()) {
              navigation.goBack();
            } else {
              navigation.navigate('AuthAfter');
            }
          },
        },
      ],
      { cancelable: false },
    );
  };

  const handleVerify = async () => {
    if (otpCode.length < 6) {
      Alert.alert(
        t('Invalid Code'),
        t('Please enter the complete 6-digit verification code.'),
      );
      return;
    }

    setLoading(true);
    try {
      const res = await ai.post('phone-verify-confirm', {
        otp: otpCode.trim(),
        code: otpCode.trim(),
      });
      const data = res?.data || {};

      if (data.error === false && data.verified) {
        await saveVerifiedUser(data.s, setCtx);
        finish();
        return;
      }

      if (['expired', 'too_many_attempts', 'no_code'].includes(data.code)) {
        // This code can no longer be used: allow requesting a new one right away
        setOtpCode('');
        setCountdown(0);
      }
      Alert.alert(
        t('Verification Failed'),
        data.msg || t('Invalid verification code. Please try again.'),
      );
    } catch (err) {
      Alert.alert(
        t('Verification Error'),
        err?.response?.data?.msg ||
          err?.message ||
          t('Verification failed. Please check your connection and try again.'),
      );
    } finally {
      setLoading(false);
    }
  };

  const formattedTimer = `00:${countdown < 10 ? '0' : ''}${countdown}`;

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      <AppHeader navigation={navigation} showBack={true} />

      <KeyboardAvoidingComponent>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}>
          {/* Header Title & Subtitle */}
          <View style={styles.headerSection}>
            <Text style={styles.title}>{t('Verify Your Phone')}</Text>
            <Text style={styles.subtitle}>
              {t("We've sent a 6-digit code to")}{' '}
              <Text style={styles.targetHighlight}>{displayTarget}</Text>
              {t(' via SMS. Enter the code below to verify your phone number.')}
            </Text>
          </View>

          {/* Illustration */}
          <View style={styles.illustrationWrap}>
            <IllustrationPlaceholder type="phone-verify" width={260} height={180} />
          </View>

          {/* 6-Digit OTP Boxes */}
          <OtpInput length={6} value={otpCode} onChangeCode={setOtpCode} />

          {/* Resend Row */}
          <View style={styles.resendRow}>
            <Text style={styles.resendQuery}>{t("Didn't receive code?")} </Text>
            {canResend ? (
              <TouchableOpacity activeOpacity={0.7} onPress={handleResend}>
                <Text style={styles.resendActive}>{t('Resend Now')}</Text>
              </TouchableOpacity>
            ) : (
              <Text style={styles.resendCountdown}>
                {t('Resend')} ({formattedTimer})
              </Text>
            )}
          </View>

          {/* Verify Button */}
          <AppButton
            title={t('Verify')}
            variant="primary"
            loading={loading}
            onPress={handleVerify}
            style={styles.verifyBtn}
          />
        </ScrollView>
      </KeyboardAvoidingComponent>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingTop: 10,
    paddingBottom: 40,
    alignItems: 'center',
  },
  headerSection: {
    width: '100%',
    marginBottom: 10,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 8,
    fontFamily: 'System',
  },
  subtitle: {
    fontSize: 14,
    color: '#6B7280',
    lineHeight: 20,
    fontFamily: 'System',
  },
  targetHighlight: {
    color: '#F58423',
    fontWeight: '700',
  },
  illustrationWrap: {
    marginVertical: 12,
  },
  resendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 14,
  },
  resendQuery: {
    fontSize: 13,
    color: '#6B7280',
    fontFamily: 'System',
  },
  resendCountdown: {
    fontSize: 13,
    fontWeight: '600',
    color: '#F58423',
    fontFamily: 'System',
  },
  resendActive: {
    fontSize: 13,
    fontWeight: '700',
    color: '#F58423',
    textDecorationLine: 'underline',
  },
  verifyBtn: {
    width: '100%',
    marginTop: 8,
    marginBottom: 18,
  },
});
