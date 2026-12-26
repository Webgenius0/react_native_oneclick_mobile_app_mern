/**
 * Meta (Facebook) SDK: initialization + the app events used for Meta ads.
 *
 * App ID / Client Token live in native config:
 *   iOS:     ios/OneClickToShop/Info.plist  (FacebookAppID, FacebookClientToken)
 *   Android: android/app/src/main/res/values/strings.xml (facebook_app_id, facebook_client_token)
 *
 * Install / app open is logged automatically by the SDK (fb_mobile_activate_app)
 * because auto-logging of app events is enabled in the native config.
 *
 * Every function here is fire-and-forget and never throws: analytics must not
 * break the shopping or payment flow.
 */
import { AppState, Platform } from 'react-native';
import { AEMReporterIOS, AppEventsLogger, Settings } from 'react-native-fbsdk-next';
import { getTrackingStatus, requestTrackingPermission } from 'react-native-tracking-transparency';
import { parsePrice } from './currencyHelper';

// Standard Meta event names (same values as AppEventsLogger.AppEvents.*).
const EVENT_COMPLETE_REGISTRATION = 'fb_mobile_complete_registration';
const EVENT_ADD_TO_CART = 'fb_mobile_add_to_cart';
const EVENT_INITIATE_CHECKOUT = 'fb_mobile_initiated_checkout';
const EVENT_PURCHASE = 'fb_mobile_purchase';

// Standard Meta parameter names (same values as AppEventsLogger.AppEventParams.*).
const PARAM_CONTENT_TYPE = 'fb_content_type';
const PARAM_CONTENT_ID = 'fb_content_id';
const PARAM_CONTENT = 'fb_content';
const PARAM_CURRENCY = 'fb_currency';
const PARAM_NUM_ITEMS = 'fb_num_items';
const PARAM_ORDER_ID = 'fb_order_id';
const PARAM_REGISTRATION_METHOD = 'fb_registration_method';

let initStarted = false;
const loggedPurchases = new Set();

const log = (...args) => {
  if (__DEV__) {
    console.log('[Meta]', ...args);
  }
};

const waitUntilActive = () =>
  new Promise(resolve => {
    if (AppState.currentState === 'active') {
      resolve();
      return;
    }
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        sub.remove();
        resolve();
      }
    });
  });

/**
 * Call once at app start, after other permission prompts (iOS shows only one
 * system prompt at a time). On iOS 14.5+ this asks the App Tracking
 * Transparency question, tells Meta the answer, then starts the SDK.
 */
export async function initMetaSdk() {
  if (initStarted) {
    return;
  }
  initStarted = true;

  try {
    if (Platform.OS === 'ios') {
      // iOS ignores the tracking prompt unless the app is in the foreground.
      await waitUntilActive();
      let status = await getTrackingStatus();
      if (status === 'not-determined') {
        status = await requestTrackingPermission();
      }
      // 'unavailable' = iOS older than 14, where no permission is needed.
      const allowed = status === 'authorized' || status === 'unavailable';
      await Settings.setAdvertiserTrackingEnabled(allowed);
      log('tracking status:', status);
    }
    Settings.initializeSDK();
    log('SDK initialized');
  } catch (e) {
    console.log('[Meta] init error:', e?.message || e);
  }
}

const safeLog = (eventName, valueToSum, params) => {
  try {
    if (typeof valueToSum === 'number') {
      AppEventsLogger.logEvent(eventName, valueToSum, params);
      AEMReporterIOS.logAEMEvent(eventName, valueToSum, params[PARAM_CURRENCY], params);
    } else {
      AppEventsLogger.logEvent(eventName, params);
      AEMReporterIOS.logAEMEvent(eventName, 0, params[PARAM_CURRENCY], params);
    }
    log(eventName, valueToSum ?? '', params);
  } catch (e) {
    console.log(`[Meta] ${eventName} error:`, e?.message || e);
  }
};

const toAmount = value => {
  const n = Number(String(value ?? '').replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
};

const orderIdsKey = orderIds =>
  (Array.isArray(orderIds) ? orderIds : String(orderIds ?? '').split(','))
    .map(id => String(id).trim())
    .filter(Boolean)
    .sort()
    .join(',');

// Cart currencies as stored by useCartStore -> ISO 4217 codes Meta accepts.
const CURRENCY_MAP = {
  $: 'USD',
  USD: 'USD',
  TL: 'TRY',
  TRY: 'TRY',
  AED: 'AED',
  SAR: 'SAR',
  AUD: 'AUD',
  EUR: 'EUR',
  GBP: 'GBP',
};

/** Account created (the registration OTP was verified). method: 'phone' | 'email' */
export function logCompleteRegistration(method) {
  safeLog(EVENT_COMPLETE_REGISTRATION, undefined, {
    [PARAM_REGISTRATION_METHOD]: method || 'unknown',
  });
}

/**
 * Product added to the cart. The price is sent as it is shown in the store,
 * in the store's own currency (not converted to USD). Without a known price
 * or currency the event is sent without a value.
 */
export function logAddToCart(item) {
  if (!item) {
    return;
  }
  const params = {
    [PARAM_CONTENT_TYPE]: 'product',
    [PARAM_CONTENT_ID]: String(item.url || item.id || '').slice(0, 500),
    [PARAM_CONTENT]: String(item.title || '').slice(0, 200),
    [PARAM_NUM_ITEMS]: 1,
    store: String(item.store || ''),
  };

  const currency = CURRENCY_MAP[String(item.currency || '').trim().toUpperCase()];
  const price = parsePrice(item.price);
  if (currency && price && price > 0) {
    params[PARAM_CURRENCY] = currency;
    safeLog(EVENT_ADD_TO_CART, Math.round(price * 100) / 100, params);
  } else {
    safeLog(EVENT_ADD_TO_CART, undefined, params);
  }
}

/** The payment screen was opened for one or more orders. amountUsd: order total in USD. */
export function logInitiateCheckout({ amountUsd, orderIds, numItems } = {}) {
  const ids = orderIdsKey(orderIds);
  const params = {
    [PARAM_CURRENCY]: 'USD',
    [PARAM_NUM_ITEMS]: Number(numItems) || (ids ? ids.split(',').length : 1),
    [PARAM_CONTENT_TYPE]: 'product',
  };
  if (ids) {
    params[PARAM_ORDER_ID] = ids;
  }
  const amount = toAmount(amountUsd);
  safeLog(EVENT_INITIATE_CHECKOUT, amount > 0 ? amount : undefined, params);
}

/**
 * A payment was confirmed by the backend. amountUsd: amount paid in USD.
 * Logged once per set of order IDs, so a payment is never counted twice.
 */
export function logPurchase({ amountUsd, orderIds, paymentMethod } = {}) {
  const amount = toAmount(amountUsd);
  const ids = orderIdsKey(orderIds);
  const key = ids || `amount:${amount}:${Date.now()}`;
  if (loggedPurchases.has(key)) {
    return;
  }
  loggedPurchases.add(key);

  const params = {
    [PARAM_CONTENT_TYPE]: 'product',
    [PARAM_NUM_ITEMS]: ids ? ids.split(',').length : 1,
    payment_method: paymentMethod || '',
  };
  if (ids) {
    params[PARAM_ORDER_ID] = ids;
  }

  try {
    AppEventsLogger.logPurchase(amount, 'USD', params);
    AEMReporterIOS.logAEMEvent(EVENT_PURCHASE, amount, 'USD', params);
    log(EVENT_PURCHASE, amount, params);
  } catch (e) {
    console.log('[Meta] purchase error:', e?.message || e);
  }
}
