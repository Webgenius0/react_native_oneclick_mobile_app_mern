import React, { useContext, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Image,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmContext } from '../contexts/EmContext';
import ai from '../helpers/ai';
import { tr } from '../translate/i18n';
import { storageGet, storageSet } from '../helpers/storage';
import { setUser, resolveAvatarUrl } from '../helpers/auth';
import { isPhoneVerified, startPhoneVerification } from '../helpers/phoneVerification';
import AppHeader from '../components/common/AppHeader';
import DocumentPicker from 'react-native-document-picker';
import Svg, { Path } from 'react-native-svg';
import ProfileIcon from '../assets/svg/profile1.svg';

const { width } = Dimensions.get('window');

// Phone-only registrations get a placeholder email (user_<digits>@1clicktoshop.com); show it as empty.
const realEmail = user => {
  const e = (user?.email || user?.eposta || '').trim();
  return /^user_\d*@1clicktoshop\.com$/i.test(e) ? '' : e;
};

export default function PersonalInformation({ navigation }) {
  const { ctx, setCtx } = useContext(EmContext);

  const initialUser = ctx?.user || {};

  const [state, setState] = useState({
    s: initialUser,
    loading: false,
  });

  const [isEditing, setIsEditing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const [selectedAvatar, setSelectedAvatar] = useState(null);
  const [sendingCode, setSendingCode] = useState(false);

  // Form state
  const [fullName, setFullName] = useState(initialUser.ad || initialUser.name || '');
  const [phoneNumber, setPhoneNumber] = useState(initialUser.tel || '');
  const [emailAddress, setEmailAddress] = useState(realEmail(initialUser));
  const [city, setCity] = useState(initialUser.sehir || initialUser.adres || '');

  const fetchData = async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      }

      const currentUser = (await storageGet('user')) || ctx?.user;
      if (currentUser) {
        setState(prev => ({ ...prev, s: currentUser }));
        setFullName(prev => prev || currentUser.ad || currentUser.name || '');
        setPhoneNumber(prev => prev || currentUser.tel || '');
        setEmailAddress(prev => prev || realEmail(currentUser));
        setCity(prev => prev || currentUser.sehir || currentUser.adres || '');
      }

      const c = await ai.get('profile');

      let userData = currentUser || {};
      if (c?.data && c.data.error === false && c.data.s) {
        userData = {
          ...c.data.s,
          avatar: c.data.s.avatar || c.data.avatar || currentUser?.avatar,
          avatar_url: c.data.s.avatar_url || c.data.avatar_url || currentUser?.avatar_url,
        };
        await storageSet('user', userData);
        if (setCtx) {
          setCtx(prev => ({ ...prev, user: userData }));
        }
      }

      setState({
        s: userData,
        loading: false,
      });

      if (userData.ad || userData.name) setFullName(userData.ad || userData.name);
      if (userData.tel) setPhoneNumber(userData.tel);
      const resolvedEmail = realEmail(userData);
      if (resolvedEmail) setEmailAddress(resolvedEmail);
      if (userData.sehir || userData.adres) setCity(userData.sehir || userData.adres);
    } catch (err) {
      console.log('PersonalInformation fetch error:', err);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    const isGuest =
      !ctx?.token ||
      ctx?.token === 'GUEST' ||
      ctx?.user?.kod === 'GUEST' ||
      ctx?.user?.kod === 'HG1000';
    if (isGuest && !initialUser?.token) {
      navigation.goBack();
      return;
    }
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx?.token]);

  const selectAvatar = async () => {
    try {
      const res = await DocumentPicker.pick({
        type: [DocumentPicker.types.images],
        allowMultiSelection: false,
      });

      if (res && res[0]) {
        const file = res[0];
        setSelectedAvatar(file);
        setAvatarError(false);
        setIsEditing(true);
      }
    } catch (err) {
      if (!DocumentPicker.isCancel(err)) {
        console.log('DocumentPicker Error:', err);
      }
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      let res = null;

      if (selectedAvatar) {
        const formData = new FormData();
        formData.append('name', fullName);
        formData.append('ad', fullName);
        formData.append('phone', phoneNumber);
        formData.append('tel', phoneNumber);
        formData.append('email', emailAddress);
        formData.append('eposta', emailAddress);
        formData.append('adres', city);
        formData.append('sehir', city);

        formData.append('avatar', {
          uri: selectedAvatar.uri,
          type: selectedAvatar.type || 'image/jpeg',
          name: selectedAvatar.name || 'avatar.jpg',
        });

        res = await ai.post('profile-update', formData, {
          headers: {
            'Content-Type': 'multipart/form-data',
          },
        });
      } else {
        const payload = {
          name: fullName,
          ad: fullName,
          phone: phoneNumber,
          tel: phoneNumber,
          email: emailAddress,
          eposta: emailAddress,
          adres: city,
          sehir: city,
        };

        res = await ai.post('profile-update', payload);
      }

      if (res?.data && res.data.error === false) {
        Alert.alert(
          tr('Success') || 'Success',
          tr('Personal information updated successfully') ||
            'Personal information updated successfully',
        );

        const serverData = res.data.s || {};
        const newAvatar = res.data.avatar || serverData.avatar || (state.s || {}).avatar;
        const newAvatarUrl =
          res.data.avatar_url || serverData.avatar_url || (state.s || {}).avatar_url;

        const updatedUser = {
          ...(state.s || {}),
          ...serverData,
          name: fullName,
          ad: fullName,
          tel: phoneNumber,
          email: emailAddress,
          eposta: emailAddress,
          adres: city,
          sehir: city,
          ...(newAvatar ? { avatar: newAvatar } : {}),
          ...(newAvatarUrl ? { avatar_url: newAvatarUrl } : {}),
        };

        await setUser(updatedUser);
        await storageSet('user', updatedUser);
        if (setCtx) {
          setCtx(prev => ({
            ...prev,
            user: updatedUser,
          }));
        }
        setState(prev => ({
          ...prev,
          s: updatedUser,
        }));
        setSelectedAvatar(null);
        setIsEditing(false);
      } else {
        Alert.alert(
          tr('Error') || 'Error',
          res?.data?.msg ||
            tr('Failed to update information') ||
            'Failed to update information',
        );
      }
    } catch (e) {
      console.log('Profile update error:', e);
      Alert.alert(
        tr('Error') || 'Error',
        tr('Failed to update information') ||
          'Failed to update information',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    const s = state.s || {};
    setFullName(s.ad || s.name || '');
    setPhoneNumber(s.tel || '');
    setEmailAddress(realEmail(s));
    setCity(s.sehir || s.adres || '');
    setSelectedAvatar(null);
    setAvatarError(false);
    setIsEditing(false);
  };

  const isDark = ctx.isDark;
  const pageBg = isDark ? '#111827' : '#FFFFFF';
  const textColor = isDark ? '#F9FAFB' : '#252C34';
  const subTextColor = isDark ? '#9CA3AF' : '#64748B';
  const borderColor = isDark ? '#374151' : '#E5E7EB';
  const inputBg = isDark ? '#1F2937' : '#FFFFFF';

  // Verification status of the saved phone number (admin "Phone Verification").
  // Hidden while a different, unsaved number is being typed in.
  const savedUser = { ...(state.s || {}), ...(ctx?.user || {}) };
  const savedPhone = String(savedUser.tel || '').trim();
  const showPhoneStatus = savedPhone !== '' && phoneNumber.trim() === savedPhone;
  const phoneVerified = showPhoneStatus && isPhoneVerified(savedUser);

  const handleVerifyPhone = async () => {
    if (sendingCode) {
      return;
    }
    setSendingCode(true);
    await startPhoneVerification(navigation, setCtx);
    setSendingCode(false);
  };
  const userAvatarUri = resolveAvatarUrl(state.s || ctx?.user);
  const displayAvatarUri = selectedAvatar?.uri || userAvatarUri;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: pageBg }]}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={pageBg}
      />

      {/* Header matching Figma */}
      <AppHeader
        navigation={navigation}
        showBack={true}
        title={tr('Personal Information') || 'Personal Information'}
        style={{
          borderBottomWidth: 1,
          borderBottomColor: borderColor,
          backgroundColor: pageBg,
        }}
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}>
        <ScrollView
          style={[styles.container, { backgroundColor: pageBg }]}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchData(true)}
              colors={['#F67922']}
              tintColor="#F67922"
            />
          }>
          {state.loading && !refreshing ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator size="large" color="#F67922" />
            </View>
          ) : (
            <View style={styles.formWrap}>
              {/* Profile Photo Section matching Figma */}
              <View style={styles.avatarSection}>
                <View style={styles.avatarContainer}>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={selectAvatar}
                    style={styles.avatarWrap}>
                    {displayAvatarUri && !avatarError ? (
                      <Image
                        source={{ uri: displayAvatarUri }}
                        onError={() => setAvatarError(true)}
                        style={styles.avatarImage}
                        resizeMode="cover"
                      />
                    ) : (
                      <View style={styles.avatarIconPlaceholder}>
                        <ProfileIcon width={56} height={56} fill="#F67922" />
                      </View>
                    )}
                  </TouchableOpacity>

                  {/* Camera / Edit Badge */}
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={selectAvatar}
                    style={styles.avatarEditBadge}>
                    <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
                      <Path
                        d="M12 15a3 3 0 100-6 3 3 0 000 6z"
                        fill="#FFFFFF"
                      />
                      <Path
                        d="M20 7h-3.17l-1.24-1.35A2 2 0 0014.12 5H9.88a2 2 0 00-1.47.65L7.17 7H4a2 2 0 00-2 2v10a2 2 0 002 2h16a2 2 0 002-2V9a2 2 0 00-2-2zm-8 11a5 5 0 110-10 5 5 0 010 10z"
                        fill="#FFFFFF"
                      />
                    </Svg>
                  </TouchableOpacity>
                </View>

                <TouchableOpacity activeOpacity={0.7} onPress={selectAvatar}>
                  <Text
                    style={[
                      styles.avatarLabel,
                      { color: selectedAvatar ? '#F67922' : subTextColor },
                    ]}>
                    {selectedAvatar
                      ? (tr('New photo chosen (tap to change)') || 'New photo chosen (tap to change)')
                      : isEditing
                      ? (tr('Change photo') || 'Change photo')
                      : (tr('Profile photo') || 'Profile photo')}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Customer Code (read-only, system generated) */}
              {!!(state.s?.kod || ctx?.user?.kod) && (
                <View style={styles.fieldGroup}>
                  <Text style={[styles.fieldLabel, { color: subTextColor }]}>
                    {tr('Müşteri Kodu') || 'Customer Code'}
                  </Text>
                  <View
                    style={[
                      styles.fieldBox,
                      {
                        backgroundColor: isDark ? '#111827' : '#F8FAFC',
                        borderColor: borderColor,
                      },
                    ]}>
                    <Text
                      selectable
                      style={[styles.fieldInput, { color: textColor }]}>
                      {state.s?.kod || ctx?.user?.kod}
                    </Text>
                  </View>
                </View>
              )}

              {/* Field 1: Full Name */}
              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: subTextColor }]}>
                  {tr('Full Name') || 'Full Name'}
                </Text>
                <View
                  style={[
                    styles.fieldBox,
                    { backgroundColor: inputBg, borderColor: borderColor },
                    isEditing && styles.fieldBoxEditing,
                  ]}>
                  <TextInput
                    style={[styles.fieldInput, { color: textColor }]}
                    value={fullName}
                    onChangeText={setFullName}
                    editable={isEditing}
                    placeholder="Full Name"
                    placeholderTextColor={subTextColor}
                  />
                </View>
              </View>

              {/* Field 2: Phone Number */}
              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: subTextColor }]}>
                  {tr('Phone Number') || 'Phone Number'}
                </Text>
                <View
                  style={[
                    styles.fieldBox,
                    { backgroundColor: inputBg, borderColor: borderColor },
                    isEditing && styles.fieldBoxEditing,
                  ]}>
                  <TextInput
                    style={[styles.fieldInput, { color: textColor }]}
                    value={phoneNumber}
                    onChangeText={setPhoneNumber}
                    editable={isEditing}
                    keyboardType="phone-pad"
                    placeholder="+887315611353"
                    placeholderTextColor={subTextColor}
                  />
                </View>
                {phoneVerified ? (
                  <Text style={[styles.phoneStatus, styles.phoneStatusOk]}>
                    {tr('Verified') || 'Verified'}
                  </Text>
                ) : showPhoneStatus && !isEditing ? (
                  <TouchableOpacity
                    activeOpacity={0.7}
                    disabled={sendingCode}
                    onPress={handleVerifyPhone}>
                    <Text style={[styles.phoneStatus, styles.phoneStatusPending]}>
                      {sendingCode
                        ? tr('Sending code...') || 'Sending code...'
                        : tr('Not verified · Verify now') || 'Not verified · Verify now'}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>

              {/* Field 3: Email address */}
              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: subTextColor }]}>
                  {tr('Email address') || 'Email address'}
                </Text>
                <View
                  style={[
                    styles.fieldBox,
                    { backgroundColor: inputBg, borderColor: borderColor },
                    isEditing && styles.fieldBoxEditing,
                  ]}>
                  <TextInput
                    style={[styles.fieldInput, { color: textColor }]}
                    value={emailAddress}
                    onChangeText={setEmailAddress}
                    editable={isEditing}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    placeholder="name@example.com"
                    placeholderTextColor={subTextColor}
                  />
                </View>
              </View>

              {/* Field 4: City */}
              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: subTextColor }]}>
                  {tr('City') || 'City'}
                </Text>
                <View
                  style={[
                    styles.fieldBox,
                    { backgroundColor: inputBg, borderColor: borderColor },
                    isEditing && styles.fieldBoxEditing,
                  ]}>
                  <TextInput
                    style={[styles.fieldInput, { color: textColor }]}
                    value={city}
                    onChangeText={setCity}
                    editable={isEditing}
                    placeholder="City"
                    placeholderTextColor={subTextColor}
                  />
                </View>
              </View>

              {/* Action Buttons */}
              <View style={styles.buttonSection}>
                {isEditing ? (
                  <>
                    <TouchableOpacity
                      activeOpacity={0.88}
                      style={styles.primaryBtn}
                      onPress={handleSave}
                      disabled={saving}>
                      {saving ? (
                        <ActivityIndicator color="#FFFFFF" size="small" />
                      ) : (
                        <Text style={styles.primaryBtnText}>
                          {tr('Save Changes') || 'Save Changes'}
                        </Text>
                      )}
                    </TouchableOpacity>

                    <TouchableOpacity
                      activeOpacity={0.7}
                      style={styles.cancelBtn}
                      onPress={handleCancel}>
                      <Text style={[styles.cancelBtnText, { color: subTextColor }]}>
                        {tr('Cancel') || 'Cancel'}
                      </Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  <TouchableOpacity
                    activeOpacity={0.88}
                    style={styles.primaryBtn}
                    onPress={() => setIsEditing(true)}>
                    <Text style={styles.primaryBtnText}>
                      {tr('Edit Info') || 'Edit Info'}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 60,
  },
  loadingWrap: {
    paddingTop: 80,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formWrap: {
    width: '100%',
  },

  // Avatar Section
  avatarSection: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  avatarContainer: {
    position: 'relative',
    width: 110,
    height: 110,
  },
  avatarWrap: {
    width: 110,
    height: 110,
    borderRadius: 55,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(246, 121, 34, 0.12)',
    borderWidth: 2,
    borderColor: '#F67922',
  },
  avatarIconPlaceholder: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(246, 121, 34, 0.12)',
  },
  avatarEditBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F67922',
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 3,
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatarLabel: {
    fontSize: 14,
    color: '#64748B',
    marginTop: 10,
    fontWeight: '500',
  },

  // Fields
  phoneStatus: {
    fontSize: 12.5,
    fontWeight: '700',
    marginTop: 6,
  },
  phoneStatusOk: {
    color: '#16A34A',
  },
  phoneStatusPending: {
    color: '#F67922',
  },
  fieldGroup: {
    marginBottom: 18,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '500',
    color: '#64748B',
    marginBottom: 8,
  },
  fieldBox: {
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  fieldBoxEditing: {
    borderColor: '#F67922',
    backgroundColor: 'rgba(246, 121, 34, 0.02)',
  },
  fieldInput: {
    fontSize: 15,
    fontWeight: '500',
    color: '#252C34',
    padding: 0,
  },

  // Buttons
  buttonSection: {
    marginTop: 20,
    gap: 12,
  },
  primaryBtn: {
    height: 52,
    borderRadius: 14,
    backgroundColor: '#F67922',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#F67922',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
    elevation: 3,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  cancelBtn: {
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#64748B',
  },
});
