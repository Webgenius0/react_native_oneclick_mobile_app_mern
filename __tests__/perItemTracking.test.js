import {
  buildTrackedItems,
  getItemStatusTab,
  isOrderCardTrackable,
  pickDefaultTrackedItemId,
} from '../src/helpers/orderStatus';

const tracking = (title, color = 'blue') => ({
  status_title: title,
  status_badge_color: color,
  steps: [],
});

// Shape of GET /api/order-tracking?grupID=712
const groupResponse = {
  error: false,
  grupID: 712,
  group_order_number: 'Order #712',
  latest_changed_order_id: 714,
  group_tracking: [
    {
      order_id: 712,
      item: { id: 712, title: 'Sneakers', image: 'https://x/a.jpg', marketplace: 'SHEIN' },
      status_changed_at: '2026-12-10 09:00:00',
      customer_tracking: tracking('In Transit'),
    },
    {
      order_id: 713,
      item: { id: 713, title: 'Sandals', image: null, marketplace: 'Trendyol' },
      status_changed_at: '2026-12-08 12:00:00',
      customer_tracking: tracking('Delivered', 'green'),
    },
    {
      order_id: 714,
      item: { id: 714, title: 'Phone case', image: 'https://x/c.jpg', marketplace: 'Amazon' },
      status_changed_at: '2026-12-12 15:30:00',
      customer_tracking: tracking('Out For Delivery'),
    },
  ],
  customer_tracking: tracking('Out For Delivery'),
};

describe('buildTrackedItems', () => {
  test('returns one entry per item of a group with its own tracking', () => {
    const items = buildTrackedItems(groupResponse);
    expect(items.map(i => i.id)).toEqual([712, 713, 714]);
    expect(items[1]).toMatchObject({
      title: 'Sandals',
      image: null,
      statusChangedAt: '2026-12-08 12:00:00',
    });
    expect(items[1].customerTracking.status_title).toBe('Delivered');
  });

  test('falls back to the single tracking of a standalone order', () => {
    const items = buildTrackedItems({
      error: false,
      tracking: {
        order_id: 711,
        item: { id: 711, title: 'iPhone' },
        customer_tracking: tracking('Order Placed'),
      },
      customer_tracking: tracking('Order Placed'),
    });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ id: 711, title: 'iPhone' });
  });

  test('handles older responses without item details', () => {
    const items = buildTrackedItems({
      group_tracking: [{ order_id: 9, customer_tracking: tracking('Shipped') }],
    });
    expect(items[0]).toMatchObject({ id: 9, title: 'Item #9', image: null });
  });

  test('skips failed timelines and empty responses', () => {
    expect(buildTrackedItems(null)).toEqual([]);
    expect(buildTrackedItems({ group_tracking: [{ error: true, msg: 'Order not found' }] })).toEqual([]);
  });
});

describe('pickDefaultTrackedItemId', () => {
  const items = buildTrackedItems(groupResponse);

  test('opens the item tapped on the order details page', () => {
    expect(pickDefaultTrackedItemId(items, 713, 714)).toBe(713);
    expect(pickDefaultTrackedItemId(items, '712', 714)).toBe(712);
  });

  test('opens the latest changed item when coming from the order list', () => {
    expect(pickDefaultTrackedItemId(items, undefined, 714)).toBe(714);
  });

  test('uses status_changed_at when the server gives no latest id', () => {
    expect(pickDefaultTrackedItemId(items, undefined, null)).toBe(714);
  });

  test('ignores ids that are not part of the order', () => {
    expect(pickDefaultTrackedItemId(items, 999, 888)).toBe(714);
  });

  test('returns null without items', () => {
    expect(pickDefaultTrackedItemId([], 1, 2)).toBeNull();
  });
});

describe('isOrderCardTrackable', () => {
  test('a group stays trackable while any item is still in progress', () => {
    const card = { id: 712, durum: 6, orders: [{ id: 712, durum: 6 }, { id: 713, durum: 4 }] };
    expect(isOrderCardTrackable(card)).toBe(true);
  });

  test('a group with every item delivered or cancelled is not trackable', () => {
    const card = { id: 712, durum: 6, orders: [{ id: 712, durum: 6 }, { id: 713, durum: 7 }] };
    expect(isOrderCardTrackable(card)).toBe(false);
  });

  test('pending (unpaid) single orders stay trackable', () => {
    expect(isOrderCardTrackable({ id: 711, durum: 16 })).toBe(true);
  });
});

describe('getItemStatusTab', () => {
  test('maps an item durum to its status tab', () => {
    expect(getItemStatusTab({ durum: 5 })).toMatchObject({ id: 'delivery_warehouse', badgeColor: 'blue' });
    expect(getItemStatusTab({ durum: 6 })).toMatchObject({ id: 'delivered', statusText: 'Delivered' });
  });

  test('returns null for items without any status (older API)', () => {
    expect(getItemStatusTab({ id: 1, title: 'Shirt' })).toBeNull();
  });
});
