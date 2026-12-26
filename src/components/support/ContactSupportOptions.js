import React, { useContext, useEffect, useState } from 'react';
import { Alert, Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { EmContext } from '../../contexts/EmContext';
import ai from '../../helpers/ai';
import { storageGet, storageSet } from '../../helpers/storage';
import { tr } from '../../translate/i18n';
import { supportPhone } from '../../../config';
import WhatsappIcon from '../../assets/svg/whatsapp.svg';
import PhoneIcon from '../../assets/svg/phone.svg';
import MailIcon from '../../assets/svg/mail.svg';

const EMAIL_ADDRESS = 'support@1click.com';

/**
 * The "Chat with us on WhatsApp" button and the Email Us / Call Us cards from
 * the Contact 1 Click screen, as a reusable block. Contact details come from
 * the `contact` API (cached), like on that screen.
 */
export default function ContactSupportOptions({ whatsappMessage = 'Hello 1 Click, I need assistance.' }) {
  const { ctx } = useContext(EmContext);
  const [contact, setContact] = useState({ phone: [], social: [] });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const cached = await storageGet('contact_cache');
      if (cached && !cancelled) {
        setContact(cached);
      }
      try {
        const res = await ai.get('contact');
        if (res?.data && res.data.error === false && !cancelled) {
          setContact(res.data);
          await storageSet('contact_cache', res.data);
        }
      } catch (e) {}
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const isDark = ctx?.isDark;
  const cardBg = isDark ? '#1F2937' : '#FFFFFF';
  const textColor = isDark ? '#F9FAFB' : '#252C34';
  const subTextColor = isDark ? '#9CA3AF' : '#64748B';
  const borderColor = isDark ? '#374151' : '#E5E7EB';

  const phoneList = Array.isArray(contact.phone) ? contact.phone : [];
  const socialMedia = Array.isArray(contact.social) ? contact.social : [];
  const primaryPhone = phoneList.find(p => p.tel)?.tel || supportPhone || '';

  const handleWhatsApp = async () => {
    const waSocial = socialMedia.find(
      s => s.ad?.toLowerCase() === 'whatsapp' || s.url?.includes('wa.me'),
    );
    const waPhone = phoneList.find(p => p.link?.includes('wa.me'));
    const cleanPhone = primaryPhone ? primaryPhone.replace(/[^0-9]/g, '') : '252637979636';
    const fallbackWa = `https://wa.me/${cleanPhone}?text=` + encodeURIComponent(whatsappMessage);
    try {
      await Linking.openURL(waSocial?.url || waPhone?.link || fallbackWa);
    } catch (e) {
      Alert.alert(tr('Error') || 'Error', 'Could not open WhatsApp');
    }
  };

  const handleEmail = async () => {
    try {
      await Linking.openURL(`mailto:${EMAIL_ADDRESS}`);
    } catch (e) {
      Alert.alert(tr('Error') || 'Error', 'Could not open mail app');
    }
  };

  const handleCall = async () => {
    try {
      await Linking.openURL(`tel:${primaryPhone.replace(/\s+/g, '')}`);
    } catch (e) {
      Alert.alert(tr('Error') || 'Error', 'Could not initiate call');
    }
  };

  return (
    <View style={styles.wrap}>
      {/* WhatsApp Button: Full Width Green */}
      <TouchableOpacity activeOpacity={0.88} style={styles.whatsappButton} onPress={handleWhatsApp}>
        <WhatsappIcon width={22} height={22} />
        <Text style={styles.whatsappButtonText}>
          {tr('Chat with us on WhatsApp') || 'Chat with us on WhatsApp'}
        </Text>
      </TouchableOpacity>

      {/* Email Us Card */}
      <TouchableOpacity
        activeOpacity={0.75}
        style={[styles.actionCard, { backgroundColor: cardBg, borderColor: borderColor }]}
        onPress={handleEmail}>
        <View style={styles.actionIconBadge}>
          <MailIcon width={22} height={22} />
        </View>
        <View style={styles.actionTextWrap}>
          <Text style={[styles.actionLabel, { color: subTextColor }]}>
            {tr('Email Us') || 'Email Us'}
          </Text>
          <Text style={[styles.actionValue, { color: textColor }]}>{EMAIL_ADDRESS}</Text>
        </View>
      </TouchableOpacity>

      {/* Call Us Card */}
      {primaryPhone ? (
        <TouchableOpacity
          activeOpacity={0.75}
          style={[styles.actionCard, { backgroundColor: cardBg, borderColor: borderColor }]}
          onPress={handleCall}>
          <View style={styles.actionIconBadge}>
            <PhoneIcon width={22} height={22} fill="#F67922" />
          </View>
          <View style={styles.actionTextWrap}>
            <Text style={[styles.actionLabel, { color: subTextColor }]}>
              {tr('Call Us') || 'Call Us'}
            </Text>
            <Text style={[styles.actionValue, { color: textColor }]}>{primaryPhone}</Text>
          </View>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    gap: 14,
  },
  whatsappButton: {
    height: 52,
    borderRadius: 14,
    backgroundColor: '#10B981',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
    elevation: 3,
  },
  whatsappButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 3,
    elevation: 1,
  },
  actionIconBadge: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#FFF4EB',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  actionTextWrap: {
    flex: 1,
  },
  actionLabel: {
    fontSize: 12,
  },
  actionValue: {
    fontSize: 15,
    fontWeight: '700',
    marginTop: 2,
  },
});
