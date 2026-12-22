import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, BackHandler, Linking, Platform } from 'react-native';
import ReceiveSharingIntent from 'react-native-receive-sharing-intent';
import { EmContext } from './src/contexts/EmContext';
import AppNavigator from './AppNavigator';
import { notificationListener, requestUserPermission, setBackgroundMessageHandler, tokenRefreshListener } from './src/helpers/notification';
import { appVersionCheck, IS_DEV } from './src/helpers/common';
import Toast from 'react-native-toast-message';
import { fetchAllNotifications } from './src/helpers/notificationV2';
import { loadTheme } from './src/helpers/theme';
import { i18n, tr } from './src/translate/i18n';
import { storageGet, storageSet } from './src/helpers/storage';
import { DEV_REDIRECT_STORE, FIREBASE_ENABLED, MOBIL_SCRIPT } from './config';
import { useScriptServiceStore } from './src/store/useScriptServiceStore';
import { useSheinPriceStore } from './src/store/useSheinPriceStore';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ErrorBoundary from './src/components/common/ErrorBoundary';
import { initMetaSdk } from './src/helpers/metaEvents';

// @ts-ignore
const App = () => {
  const [ctx, setCtx] = useState({
    token: null,
    user: null,
    theme: 'light',
    bgColor: '#fff',
    backgroundColor: '#fff',
    color: '#333',
    isDark: false,
    isLight: true,
    localNotifications: [],
    serverNotifications: [],
    notifications: [],
    notificationCount: 0,
    nextFetchNotifications: 0,

    // cart: __DEV__ ? [] : [],
  });

  const setInjectScript = useScriptServiceStore(state => state.setInjectScript);
  const [ctxDil, setCtxDil] = useState('en'); // i18n.locale default is 'en'
  const [methods, setMethods] = useState({});
  const [direction, setDirection] = useState('ltr');

  const appendMethods = useCallback(newMethods => {
    setMethods(prev => ({
      ...prev,
      ...newMethods,
    }));
  }, []);

  // Memoized so the ~50 useContext(EmContext) consumers only re-render when a
  // value actually changes, not every time App renders.
  const contextData = useMemo(
    () => ({
      ctxDil,
      setCtxDil,
      methods,
      appendMethods,
      direction,
      setDirection,
      ctx,
      setCtx,
    }),
    [ctxDil, methods, appendMethods, direction, ctx],
  );

  const checkVersion = async () => {
    try {
      var s = await appVersionCheck();

      if (s && !s.valid && s.redirect && (!__DEV__ || DEV_REDIRECT_STORE)) {
        var url = Platform.select({ ios: s.ios, android: s.android });

        Alert.alert(
          tr('Update Required') || 'Update Required',
          tr('A new version is available. Please update the application.') ||
            'A new version is available. Please update the application.',
          [
            {
              text: tr('Update') || 'Update',
              onPress: () => {
                BackHandler.exitApp();
                Linking.openURL(url);
              },
            },
          ],
          { cancelable: false },
        );

        return false;
      }
    } catch (e) {
      console.log('checkVersion error:', e?.message);
    }
  };

  const notifInerval = true;

  useEffect(() => {
    let unsubscribeTokenRefresh = null;
    if (FIREBASE_ENABLED) {
      notificationListener();
      setBackgroundMessageHandler(ctx, setCtx);
      unsubscribeTokenRefresh = tokenRefreshListener();
    }

    // Notification prompt first, then the Meta SDK (which shows the iOS
    // "Allow tracking?" prompt): iOS only shows one system prompt at a time.
    // Android has no tracking prompt, so the SDK starts right away there.
    if (Platform.OS !== 'ios') {
      initMetaSdk();
    }
    (async () => {
      if (FIREBASE_ENABLED) {
        try {
          await requestUserPermission();
        } catch (permErr) {
          console.log('Notification permission error:', permErr);
        }
      }
      if (Platform.OS === 'ios') {
        await initMetaSdk();
      }
    })();
    checkVersion();

    // Translate script'i uygulama açılışında fetch et
    (async () => {
      try {
        // console.log('====== fetchInjectScript ====== ', MOBIL_SCRIPT);
        const response = await fetch(MOBIL_SCRIPT, { cache: 'no-cache' });
        if (response && response.ok) {
          const script = await response.text();
          setInjectScript(script);
        }
      } catch (error) {
        console.warn('fetchInjectScript network error:', error?.message || error);
      }
    })();

    loadTheme(ctx, setCtx);
    fetchAllNotifications(ctx, setCtx);
    useSheinPriceStore.getState().fetchSheinPrice();

    (async () => {
      try {
        const savedLang = await storageGet('language');
        const activeLang = savedLang && ['en', 'som'].includes(savedLang) ? savedLang : 'en';
        i18n.locale = activeLang;
        setCtxDil(activeLang);
        if (savedLang === 'tr') {
          await storageSet('language', 'en');
        }
      } catch (langErr) {
        console.log('App init language error:', langErr);
      }
    })();

    // Handle shared links
    try {
      ReceiveSharingIntent.getReceivedFiles(
        files => {
          if (files && files.length > 0) {
            const sharedText = files[0].text;
            if (sharedText && (sharedText.includes('trendyol.') || sharedText.includes('trendyol.com') || sharedText.includes('hepsiburada.com') || sharedText.includes('amazon.'))) {
              console.log('Shared link received:', sharedText);
              ReceiveSharingIntent.clearReceivedFiles();
            }
          }
        },
        error => {
          // Normal on cold launch when no shared content is present
        },
      );
    } catch (e) {
      // Ignored
    }

    let intervalId = null;
    if (notifInerval && FIREBASE_ENABLED) {
      let timeout = IS_DEV ? 1000 * 60 * 3 : 1000 * 60 * 3;
      intervalId = setInterval(async () => {
        await fetchAllNotifications(ctx, setCtx);
      }, timeout);
    }

    return () => {
      if (intervalId) {
        clearInterval(intervalId);
      }
      if (typeof unsubscribeTokenRefresh === 'function') {
        unsubscribeTokenRefresh();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <EmContext.Provider value={contextData}>
          {/*__DEV__ ? <WaafiPay /> : <AppNavigator />*/}
          <AppNavigator />
          <Toast />
        </EmContext.Provider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
};

export default App;
