import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  StatusBar,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AppHeader from '../components/common/AppHeader';
import AppTextInput from '../components/common/AppTextInput';
import AppButton from '../components/common/AppButton';
import KeyboardAvoidingComponent from '../components/KeyboardAvoidingComponent';
import ContactSupportOptions from '../components/support/ContactSupportOptions';
import ai from '../helpers/ai';
import { tr } from '../translate/i18n';

const NO_CONTACT_MSG =
  'There is no phone number or email address on this account, so we cannot send you a code. Please contact our support team to reset your password.';

export default function ForgotPassword({ navigation }) {
  const [target, setTarget] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  // No code can be sent: the account has no phone or email (no_contact), or the
  // SMS to its phone failed and it has no real email (sms_failed). Holds the
  // message shown above the support contact; empty = hidden.
  const [supportMsg, setSupportMsg] = useState('');

  const handleSendCode = async () => {
    if (!target.trim()) {
      setError('Please enter your phone number or email');
      return;
    }

    const cleanInput = target.trim();
    const isEmail = cleanInput.includes('@');
    const selectedMethod = isEmail ? 'email' : 'phone';

    // Trigger forget-password API matching frontend_api_guide.txt spec:
    // identifier (required), method: "phone" | "email"
    const payload = {
      identifier: cleanInput,
      kod: cleanInput,
      method: selectedMethod,
    };
    if (isEmail) {
      payload.email = cleanInput;
      payload.eposta = cleanInput;
    } else {
      payload.phone = cleanInput;
      payload.tel = cleanInput;
    }

    let sentVia = selectedMethod;
    let sentTo = cleanInput;
    setLoading(true);
    try {
      const res = await ai.post('forget-password', payload);
      const data = res?.data || {};
      if (data.code === 'no_contact' || data.code === 'sms_failed') {
        setSupportMsg(
          data.code === 'no_contact'
            ? NO_CONTACT_MSG
            : data.msg ||
                'We could not send a code to the phone number on this account. Please contact support to reset your password.',
        );
        return;
      }
      // Any other error (e.g. hourly code limit, account not found, SMS failed):
      // show the server's message and stay on this screen.
      if (data.error !== false) {
        setError(data.msg || 'Could not send the verification code. Please try again.');
        return;
      }
      if (data.delivery_method === 'email' || data.delivery_method === 'phone') {
        sentVia = data.delivery_method;
        sentTo = data.sent_to || cleanInput;
      }
      if (data.delivery_method === 'email' && selectedMethod === 'phone') {
        Alert.alert('Code sent by email', data.msg || 'The code was sent to your email address.');
      }
    } catch (err) {
      console.log('Forget-password dispatch error:', err?.message || err);
      setError(
        err?.response?.data?.msg ||
          'Could not send the verification code. Please check your connection and try again.',
      );
      return;
    } finally {
      setLoading(false);
    }

    // The server may have sent the code by email instead of SMS (unreachable
    // phone), so show where it actually went.
    navigation.navigate('VerifyOtp', {
      method: sentVia,
      target: sentTo,
      identifier: cleanInput,
      isPasswordReset: true,
    });
  };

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
            <Text style={styles.title}>Forgot Password?</Text>
            <Text style={styles.subtitle}>
              No worries! Enter your phone number or email address and we'll
              send you a verification code to reset your password.
            </Text>
          </View>

          {/* Input Field */}
          <AppTextInput
            label="Phone Number/Email Address"
            placeholder="Enter your phone number or email"
            value={target}
            onChangeText={t => {
              setTarget(t);
              setSupportMsg('');
              if (error) {
                setError('');
              }
            }}
            error={error}
          />

          {/* Send Code Button */}
          <AppButton
            title="Send Code"
            variant="primary"
            loading={loading}
            onPress={handleSendCode}
            style={styles.sendBtn}
          />

          {supportMsg ? (
            <View style={styles.supportSection}>
              <Text style={styles.supportTitle}>
                {tr('Contact Support') || 'Contact Support'}
              </Text>
              <Text style={styles.supportText}>
                {tr(supportMsg) || supportMsg}
              </Text>
              <ContactSupportOptions
                whatsappMessage={`Hello 1 Click, I forgot my password and need help resetting it. My customer code is ${target.trim()}.`}
              />
            </View>
          ) : null}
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
    paddingTop: 16,
    paddingBottom: 40,
  },
  headerSection: {
    marginBottom: 28,
  },
  title: {
    fontSize: 26,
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
  sendBtn: {
    marginTop: 20,
  },
  supportSection: {
    marginTop: 28,
  },
  supportTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#252C34',
    marginBottom: 6,
  },
  supportText: {
    fontSize: 13.5,
    lineHeight: 20,
    color: '#64748B',
    marginBottom: 16,
  },
});
