import { AppEventsLogger } from 'react-native-fbsdk-next';
import {
  logAddToCart,
  logCompleteRegistration,
  logInitiateCheckout,
  logPurchase,
} from '../src/helpers/metaEvents';

describe('metaEvents', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('logs CompleteRegistration with the method', () => {
    logCompleteRegistration('phone');
    expect(AppEventsLogger.logEvent).toHaveBeenCalledWith('fb_mobile_complete_registration', {
      fb_registration_method: 'phone',
    });
  });

  it('logs AddToCart with the store price and its own currency (not converted)', () => {
    logAddToCart({ url: 'https://www.trendyol.com/x-p-1', title: 'Shoe', price: '1299.90', currency: 'TL', store: 'Trendyol' });
    expect(AppEventsLogger.logEvent).toHaveBeenCalledWith(
      'fb_mobile_add_to_cart',
      1299.9,
      expect.objectContaining({ fb_currency: 'TRY', fb_content_id: 'https://www.trendyol.com/x-p-1' }),
    );
  });

  it('maps "$" to USD for AddToCart', () => {
    logAddToCart({ url: 'u', title: 't', price: '$12.50', currency: '$' });
    expect(AppEventsLogger.logEvent).toHaveBeenCalledWith(
      'fb_mobile_add_to_cart',
      12.5,
      expect.objectContaining({ fb_currency: 'USD' }),
    );
  });

  it('logs AddToCart without a value when the currency is unknown', () => {
    logAddToCart({ url: 'u', title: 't', price: '10', currency: '' });
    const call = AppEventsLogger.logEvent.mock.calls[0];
    expect(call[0]).toBe('fb_mobile_add_to_cart');
    expect(typeof call[1]).toBe('object');
    expect(call[1].fb_currency).toBeUndefined();
  });

  it('logs InitiateCheckout in USD', () => {
    logInitiateCheckout({ amountUsd: '45.30', orderIds: ['12', '11'] });
    expect(AppEventsLogger.logEvent).toHaveBeenCalledWith(
      'fb_mobile_initiated_checkout',
      45.3,
      expect.objectContaining({ fb_currency: 'USD', fb_order_id: '11,12', fb_num_items: 2 }),
    );
  });

  it('logs Purchase in USD only once per set of orders', () => {
    logPurchase({ amountUsd: 20, orderIds: '7,8', paymentMethod: 'waafipay' });
    logPurchase({ amountUsd: 20, orderIds: ['8', '7'], paymentMethod: 'waafipay' });
    expect(AppEventsLogger.logPurchase).toHaveBeenCalledTimes(1);
    expect(AppEventsLogger.logPurchase).toHaveBeenCalledWith(
      20,
      'USD',
      expect.objectContaining({ fb_order_id: '7,8', payment_method: 'waafipay' }),
    );
  });
});
