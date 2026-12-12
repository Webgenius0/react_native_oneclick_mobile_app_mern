import { Alert } from 'react-native';
import ai from './ai';
import { getUser, setUser } from './auth';
import { tr } from '../translate/i18n';

const GUEST_CODES = ['GUEST', 'HG1000'];

// Admin panel "Phone Verification" (cari.tel_onay): 1 = Verified.
export const isPhoneVerified = user =>
  !!user && String(user.tel || '').trim() !== '' && Number(user.tel_onay) === 1;

// A logged-in (non-guest) account with a phone number that is not verified yet.
export const hasUnverifiedPhone = user => {
  if (!user || !user.token || GUEST_CODES.includes(String(user.kod || '').toUpperCase())) {
    return false;
  }
  return String(user.tel || '').trim() !== '' && !isPhoneVerified(user);
};

// Saves the server's copy of the user (e.g. after verification) to storage and context.
export const saveVerifiedUser = async (serverUser, setCtx) => {
  const existing = (await getUser()) || {};
  const updated = { ...existing, ...(serverUser || { tel_onay: 1 }) };
  await setUser(updated);
  if (setCtx) {
    setCtx(prev => ({ ...prev, user: updated }));
  }
  return updated;
};

/**
 * Sends an SMS code to the phone number on the account, then opens the code
 * screen. Returns true when the code screen was opened.
 */
export const startPhoneVerification = async (navigation, setCtx) => {
  try {
    const res = await ai.post('phone-verify-send', {});
    const data = res?.data || {};

    if (data.error === false && data.already_verified) {
      const profile = await ai.get('profile').catch(() => null);
      await saveVerifiedUser(profile?.data?.s, setCtx);
      Alert.alert(
        tr('Phone verified') || 'Phone verified',
        tr('Your phone number is already verified.') || 'Your phone number is already verified.',
      );
      return false;
    }

    // `cooldown`: a code was sent less than a minute ago and is still valid
    if (data.error === false || data.code === 'cooldown') {
      navigation.navigate('VerifyPhoneOtp', {
        target: data.sent_to || '',
        resendIn: data.resend_in || data.wait_seconds || 60,
      });
      return true;
    }

    Alert.alert(
      tr('Error') || 'Error',
      data.msg ||
        tr('Could not send the code. Please try again.') ||
        'Could not send the code. Please try again.',
    );
  } catch (err) {
    Alert.alert(
      tr('Error') || 'Error',
      err?.response?.data?.msg ||
        tr('Could not send the code. Please check your connection and try again.') ||
        'Could not send the code. Please check your connection and try again.',
    );
  }
  return false;
};
