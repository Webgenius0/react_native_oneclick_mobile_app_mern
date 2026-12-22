import React, { useContext, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  InteractionManager,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { EmContext } from '../../contexts/EmContext';
import { storageDelete, storageGet } from '../../helpers/storage';
import { tr } from '../../translate/i18n';
import { hasUnverifiedPhone, startPhoneVerification } from '../../helpers/phoneVerification';

// Storage flag set by Login when the account is missing a phone number or email,
// or its phone number is not verified yet.
export const COMPLETE_PROFILE_FLAG = 'prompt_complete_profile';

const GUEST_CODES = ['GUEST', 'HG1000'];

// Phone-only registrations get an auto-generated placeholder email on the server
// (user_<digits>@1clicktoshop.com); treat that as "no email".
const isPlaceholderEmail = email =>
  /^user_\d*@1clicktoshop\.com$/i.test(String(email || '').trim());

export const getMissingContactFields = user => {
  if (!user || !user.token || GUEST_CODES.includes(String(user.kod || '').toUpperCase())) {
    return { phone: false, email: false };
  }
  const phone = String(user.tel || '').trim();
  const email = String(user.eposta || user.email || '').trim();
  return {
    phone: phone === '',
    email: email === '' || isPlaceholderEmail(email),
  };
};

export default function CompleteProfileModal() {
  const navigation = useNavigation();
  const { ctx, setCtx } = useContext(EmContext);
  const [missing, setMissing] = useState(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let timer = null;

    // Wait until the post-login screen transition has finished before opening
    // the modal: opening a Modal mid-transition stalls navigation on Android,
    // which kept the Login button spinning.
    const task = InteractionManager.runAfterInteractions(() => {
      timer = setTimeout(async () => {
        const flag = await storageGet(COMPLETE_PROFILE_FLAG);
        if (!flag || cancelled) {
          return;
        }
        const m = {
          ...getMissingContactFields(ctx?.user),
          unverifiedPhone: hasUnverifiedPhone(ctx?.user),
        };
        if (m.unverifiedPhone || m.phone || m.email) {
          setMissing(m);
        } else {
          await storageDelete(COMPLETE_PROFILE_FLAG);
        }
      }, 500);
    });

    return () => {
      cancelled = true;
      task?.cancel?.();
      if (timer) {
        clearTimeout(timer);
      }
    };
  }, [ctx?.user]);

  // Show once per login: clear the flag whenever the modal is closed.
  const close = async () => {
    setMissing(null);
    await storageDelete(COMPLETE_PROFILE_FLAG);
  };

  const goToPersonalInformation = async () => {
    await close();
    navigation.navigate('PersonalInformation');
  };

  // Sends the SMS code to the number on the account, then opens the code screen
  const verifyNow = async () => {
    if (sending) {
      return;
    }
    setSending(true);
    const opened = await startPhoneVerification(navigation, setCtx);
    setSending(false);
    if (opened) {
      await close();
    }
  };

  if (!missing) {
    return null;
  }

  // A saved but unverified phone number comes first; otherwise ask for the
  // missing phone / email in Personal Information.
  const isVerifyPrompt = missing.unverifiedPhone;
  let title;
  let message;
  let primaryLabel;
  let onPrimary;
  if (isVerifyPrompt) {
    title = tr('Phone number not verified') || 'Phone number not verified';
    message =
      tr("Your phone number isn't verified. We'll send a verification code to it by SMS.") ||
      "Your phone number isn't verified. We'll send a verification code to it by SMS.";
    primaryLabel = tr('Verify now') || 'Verify now';
    onPrimary = verifyNow;
  } else {
    title = tr('Complete your profile') || 'Complete your profile';
    message =
      missing.phone && missing.email
        ? tr('Please add your phone and email to your profile.') ||
          'Please add your phone and email to your profile.'
        : missing.phone
        ? tr('Please add your phone number to your profile.') ||
          'Please add your phone number to your profile.'
        : tr('Please add your email to your profile.') ||
          'Please add your email to your profile.';
    primaryLabel = tr('Go to Personal Information') || 'Go to Personal Information';
    onPrimary = goToPersonalInformation;
  }

  const isDark = ctx?.isDark;

  return (
    <Modal transparent animationType="fade" visible onRequestClose={close}>
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: isDark ? '#1F2937' : '#FFFFFF' }]}>
          <Text style={[styles.title, { color: isDark ? '#F9FAFB' : '#252C34' }]}>
            {title}
          </Text>
          <Text style={[styles.message, { color: isDark ? '#9CA3AF' : '#64748B' }]}>
            {message}
          </Text>
          <TouchableOpacity
            activeOpacity={0.88}
            style={styles.primaryBtn}
            disabled={sending}
            onPress={onPrimary}>
            {sending ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryBtnText}>{primaryLabel}</Text>
            )}
          </TouchableOpacity>
          {isVerifyPrompt ? (
            <TouchableOpacity
              activeOpacity={0.7}
              style={styles.laterBtn}
              disabled={sending}
              onPress={close}>
              <Text style={[styles.laterBtnText, { color: isDark ? '#9CA3AF' : '#64748B' }]}>
                {tr('Later') || 'Later'}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 20,
    paddingHorizontal: 22,
    paddingTop: 26,
    paddingBottom: 22,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 10,
  },
  message: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    marginBottom: 24,
  },
  primaryBtn: {
    height: 52,
    borderRadius: 14,
    backgroundColor: '#F67922',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  laterBtn: {
    marginTop: 12,
    paddingVertical: 8,
    alignItems: 'center',
  },
  laterBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
