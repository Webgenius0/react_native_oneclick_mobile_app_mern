import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  Text,
  View,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  Linking,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import FastImage from 'react-native-fast-image';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets, SafeAreaView } from 'react-native-safe-area-context';
import moment from 'moment';
import AppHeader from '../components/common/AppHeader';
import { tr } from '../translate/i18n';
import { EmContext } from '../contexts/EmContext';
import ai from '../helpers/ai';
import { supportPhone } from '../../config';
import WhatsAppIcon from '../assets/svg/whatsapp.svg';
import {
  buildFallbackTimeline,
  buildTrackedItems,
  buildTrackingParams,
  getBadgeColors,
  getOrderGroupId,
  getOrderStatusCategory,
  normalizeOrderRecord,
  pickDefaultTrackedItemId,
} from '../helpers/orderStatus';

const FALLBACK_SUBTITLES = {
  pending: 'Your order is awaiting confirmation and payment.',
  confirmed: 'Payment received. Your order will be placed soon.',
  cancelled: 'This order has been cancelled.',
  delivered: 'Your order has been delivered.',
};

export default function TrackOrder({ route, navigation }) {
  const insets = useSafeAreaInsets();
  const { ctx } = useContext(EmContext);

  const orderParam = route.params?.s || {};
  const orderId = route.params?.id || orderParam.id || '1CLK-582941';
  // Only group cards have a grupID; single orders come back with grupID 0.
  const grupId = Number(route.params?.grupID) > 0
    ? route.params.grupID
    : getOrderGroupId(orderParam);
  const isGroup = Number(grupId) > 0;
  // Set when opened from an item's "Track Order" button on the order details page
  const focusOrderId = route.params?.focusOrderId;

  // A passed-in customerTracking describes the whole order, so it is only a
  // valid placeholder for single orders; a group waits for its per-item data.
  const initialTracking = isGroup ? null : route.params?.customerTracking || null;

  const [loading, setLoading] = useState(!initialTracking);
  const [refreshing, setRefreshing] = useState(false);
  const [customerTracking, setCustomerTracking] = useState(initialTracking);
  const [trackedItems, setTrackedItems] = useState([]);
  const [selectedItemId, setSelectedItemId] = useState(null);
  const [groupOrderNumber, setGroupOrderNumber] = useState(null);

  const tabsScrollRef = useRef(null);
  const tabOffsets = useRef({});

  // Fallback defaults if API call fails or while loading
  const rawDate = orderParam.tarih || new Date();
  const initialFormattedDate = route.params?.formattedDate || moment(rawDate).format('MMM DD, YYYY');

  const fetchTracking = useCallback(async () => {
    try {
      // GET /api/order-tracking?grupID={grupId} for groups, ?id={orderId} otherwise
      const res = await ai.get('order-tracking', {
        params: buildTrackingParams(orderId, grupId),
      });

      if (res?.data && res.data.error === false) {
        const data = res.data;
        const items = buildTrackedItems(data);
        setTrackedItems(items);
        if (data.group_order_number) {
          setGroupOrderNumber(data.group_order_number);
        }
        // Keep the user's tab across refreshes; otherwise open the tapped item,
        // or the item whose status changed most recently
        setSelectedItemId(prev =>
          prev != null && items.some(i => i.id === prev)
            ? prev
            : pickDefaultTrackedItemId(items, focusOrderId, data.latest_changed_order_id),
        );
        const fallbackTracking = data.customer_tracking || data.tracking;
        if (fallbackTracking) {
          setCustomerTracking(fallbackTracking);
        } else if (items.length === 0) {
          console.log('order-tracking: no customer_tracking in response', data);
        }
      } else {
        console.log('order-tracking error response:', res?.data);
      }
    } catch (e) {
      console.log('fetchTracking API note:', e?.message || e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [orderId, grupId, focusOrderId]);

  useEffect(() => {
    fetchTracking();
  }, [fetchTracking]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchTracking();
  }, [fetchTracking]);

  const selectedItem =
    trackedItems.find(i => i.id === selectedItemId) || trackedItems[0] || null;
  const activeTracking = selectedItem?.customerTracking || customerTracking;
  const showItemTabs = trackedItems.length > 1;

  // Bring the selected tab into view (e.g. when it opens on the third item)
  useEffect(() => {
    const x = selectedItem ? tabOffsets.current[selectedItem.id] : undefined;
    if (showItemTabs && x !== undefined) {
      tabsScrollRef.current?.scrollTo({ x: Math.max(0, x - 16), animated: true });
    }
  }, [selectedItem, showItemTabs]);

  // Fallback record: the focused item of the order when we know it, else the order
  const fallbackSource = (() => {
    const subItems = orderParam.ordered_items || orderParam.orders || [];
    const targetId = selectedItem?.id ?? focusOrderId;
    const match =
      targetId != null && Array.isArray(subItems)
        ? subItems.find(o => String(o.id) === String(targetId))
        : null;
    return match || orderParam;
  })();

  // Order number shown on top; for a group the selected item's own number is
  // shown under it ("Item #713 · Product name")
  const orderNumber = isGroup
    ? groupOrderNumber || orderParam.order_number || `Order #${orderId}`
    : activeTracking?.order_number || `Order #${orderId}`;
  const itemNumberLine =
    isGroup && selectedItem
      ? `${tr('Item') || 'Item'} #${selectedItem.id} · ${selectedItem.title}`
      : null;
  const orderDate = activeTracking?.order_date || initialFormattedDate;
  // Fallbacks come from the order's real status, never assumed progress
  const fallbackOrder = normalizeOrderRecord(fallbackSource) || {};
  const fallbackCategory = getOrderStatusCategory(fallbackSource);
  const fallbackExpected = fallbackSource.expected_delivery_date
    ? ` Expected delivery on ${fallbackSource.expected_delivery_date}`
    : '';
  const fallbackDesc =
    FALLBACK_SUBTITLES[fallbackCategory] ||
    `Your order is on the way.${fallbackExpected}`;

  const statusTitle =
    activeTracking?.status_title ||
    (isGroup ? null : route.params?.statusText) ||
    fallbackOrder.app_status_text ||
    'Pending';
  const statusDesc = activeTracking?.status_subtitle || fallbackDesc;
  const rawBadgeColor =
    activeTracking?.status_badge_color ||
    (activeTracking ? activeTracking.status_badge : null) ||
    fallbackOrder.app_badge_color ||
    'orange';
  const badgeColor =
    rawBadgeColor === 'green'
      ? 'green'
      : rawBadgeColor === 'red'
      ? 'red'
      : rawBadgeColor === 'orange'
      ? 'orange'
      : 'blue';

  const steps = (activeTracking?.steps && Array.isArray(activeTracking.steps) && activeTracking.steps.length > 0)
    ? activeTracking.steps
    : buildFallbackTimeline(fallbackSource);

  const supportSubject = itemNumberLine
    ? `${orderNumber} (Item #${selectedItem.id})`
    : orderNumber;

  const isDark = ctx?.isDark;
  const pageBg = isDark ? '#111827' : '#F8FAFC';
  const cardBg = isDark ? '#1F2937' : '#FFFFFF';
  const textColor = isDark ? '#F9FAFB' : '#1E293B';
  const subTextColor = isDark ? '#9CA3AF' : '#64748B';
  const borderColor = isDark ? '#374151' : '#F1F5F9';

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: cardBg }]}
      edges={['top', 'left', 'right']}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={cardBg}
      />

      {/* Header */}
      <AppHeader
        navigation={navigation}
        showBack={true}
        title={tr('Track Order') || 'Track Order'}
        style={{
          borderBottomWidth: 1,
          borderBottomColor: borderColor,
          backgroundColor: cardBg,
        }}
      />

      <ScrollView
        style={[styles.container, { backgroundColor: pageBg }]}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={['#F67922']}
            tintColor="#F67922"
          />
        }>
        {loading && !activeTracking ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color="#F67922" />
            <Text style={[styles.loadingText, { color: subTextColor }]}>
              {tr('Tracking order status...') || 'Tracking order status...'}
            </Text>
          </View>
        ) : (
          <>
            {/* Item tabs: one per item of a group order */}
            {showItemTabs ? (
              <ScrollView
                ref={tabsScrollRef}
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.itemTabsScroll}
                contentContainerStyle={styles.itemTabsContent}>
                {trackedItems.map(item => {
                  const isSelected = item.id === selectedItem?.id;
                  const dotColor = getBadgeColors(
                    item.customerTracking?.status_badge_color,
                  ).fg;
                  return (
                    <TouchableOpacity
                      key={`item-tab-${item.id}`}
                      activeOpacity={0.8}
                      onLayout={e => {
                        const { x } = e.nativeEvent.layout;
                        tabOffsets.current[item.id] = x;
                        if (isSelected) {
                          tabsScrollRef.current?.scrollTo({
                            x: Math.max(0, x - 16),
                            animated: false,
                          });
                        }
                      }}
                      onPress={() => setSelectedItemId(item.id)}
                      style={[
                        styles.itemTab,
                        isSelected
                          ? styles.itemTabSelected
                          : { backgroundColor: cardBg, borderColor: borderColor },
                      ]}>
                      <View style={[styles.itemTabThumb, { borderColor: borderColor }]}>
                        {item.image ? (
                          <FastImage
                            source={{ uri: item.image }}
                            style={styles.itemTabThumbImg}
                            resizeMode={FastImage.resizeMode.contain}
                          />
                        ) : null}
                      </View>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.itemTabText,
                          { color: isSelected ? '#FFFFFF' : subTextColor },
                        ]}>
                        {item.title}
                      </Text>
                      <View
                        style={[
                          styles.itemTabDot,
                          { backgroundColor: dotColor },
                          isSelected && styles.itemTabDotSelected,
                        ]}
                      />
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            ) : null}

            {/* Top Order Info Card */}
            <View
              style={[
                styles.sectionCard,
                { backgroundColor: cardBg, borderColor: borderColor },
              ]}>
              <View
                style={[
                  styles.orderTopHeader,
                  itemNumberLine ? styles.orderTopHeaderWithItem : null,
                ]}>
                <Text style={[styles.orderNumberTitle, { color: textColor }]}>
                  {orderNumber}
                </Text>
                <Text style={[styles.orderDateTitle, { color: subTextColor }]}>
                  {orderDate}
                </Text>
              </View>
              {itemNumberLine ? (
                <Text
                  numberOfLines={1}
                  style={[styles.itemNumberLine, { color: subTextColor }]}>
                  {itemNumberLine}
                </Text>
              ) : null}

              {/* Status Banner */}
              <View
                style={[
                  styles.statusBannerWrap,
                  badgeColor === 'green'
                    ? { backgroundColor: '#DCFCE7' }
                    : badgeColor === 'red'
                    ? { backgroundColor: '#FEE2E2' }
                    : badgeColor === 'orange'
                    ? { backgroundColor: '#FEF3C7' }
                    : { backgroundColor: '#EFF6FF' },
                ]}>
                <View
                  style={[
                    styles.statusTruckCircle,
                    badgeColor === 'green'
                      ? { backgroundColor: '#BBF7D0' }
                      : badgeColor === 'red'
                      ? { backgroundColor: '#FECACA' }
                      : badgeColor === 'orange'
                      ? { backgroundColor: '#FDE68A' }
                      : { backgroundColor: '#DBEAFE' },
                  ]}>
                  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
                    <Path
                      d="M1 3h15v13H1zM16 8h4l3 3v5h-7V8z"
                      stroke={badgeColor === 'green' ? '#16A34A' : badgeColor === 'red' ? '#DC2626' : badgeColor === 'orange' ? '#D97706' : '#2563EB'}
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <Path
                      d="M5.5 18a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM18.5 18a2.5 2.5 0 100-5 2.5 2.5 0 000 5z"
                      fill={badgeColor === 'green' ? '#16A34A' : badgeColor === 'red' ? '#DC2626' : badgeColor === 'orange' ? '#D97706' : '#2563EB'}
                    />
                  </Svg>
                </View>
                <View style={styles.statusBannerTextCol}>
                  <Text
                    style={[
                      styles.statusBannerTitle,
                      badgeColor === 'green'
                        ? { color: '#16A34A' }
                        : badgeColor === 'red'
                        ? { color: '#DC2626' }
                        : badgeColor === 'orange'
                        ? { color: '#D97706' }
                        : { color: '#2563EB' },
                    ]}>
                    {tr(statusTitle) || statusTitle}
                  </Text>
                  <Text style={[styles.statusBannerDesc, { color: subTextColor }]}>
                    {statusDesc}
                  </Text>
                </View>
              </View>
            </View>

            {/* 6-Step Order Tracking Timeline Card */}
            <View
              style={[
                styles.sectionCard,
                { backgroundColor: cardBg, borderColor: borderColor },
              ]}>
              <Text style={[styles.sectionTitle, { color: textColor }]}>
                {tr('Order Tracking') || 'Order Tracking'}
              </Text>

              <View style={styles.timelineList}>
                {steps.map((stepItem, idx) => {
                  const state = stepItem.state || (stepItem.is_completed ? 'completed' : stepItem.is_current ? 'current' : 'pending');
                  const isCompleted = state === 'completed';
                  const isCurrent = state === 'current';
                  const isPending = state === 'pending';
                  const isLast = idx === steps.length - 1;

                  return (
                    <View key={stepItem.key || stepItem.step || idx} style={styles.stepRow}>
                      {/* Stepper Indicator & Vertical Line */}
                      <View style={styles.indicatorCol}>
                        {isCompleted ? (
                          <View style={styles.completedCircle}>
                            <Text style={styles.checkmark}>✓</Text>
                          </View>
                        ) : isCurrent ? (
                          <View style={styles.currentOuterCircle}>
                            <View style={styles.currentInnerDot} />
                          </View>
                        ) : (
                          <View style={styles.pendingCircle} />
                        )}

                        {!isLast && (
                          <View
                            style={[
                              styles.verticalLine,
                              {
                                backgroundColor: isCompleted ? '#10B981' : isCurrent ? '#F97316' : '#E2E8F0',
                              },
                            ]}
                          />
                        )}
                      </View>

                      {/* Step Content */}
                      <View style={styles.stepContentCol}>
                        <Text
                          style={[
                            styles.stepTitle,
                            {
                              color: isPending ? subTextColor : textColor,
                              fontWeight: isCurrent ? '700' : '600',
                            },
                          ]}>
                          {tr(stepItem.title) || stepItem.title}
                        </Text>

                        {stepItem.description ? (
                          <Text style={[styles.stepDesc, { color: subTextColor }]}>
                            {tr(stepItem.description) || stepItem.description}
                          </Text>
                        ) : null}

                        {stepItem.date ? (
                          <Text style={[styles.stepTimestamp, { color: subTextColor }]}>
                            {stepItem.date}
                          </Text>
                        ) : idx === 0 && (isCompleted || isCurrent) ? (
                          <Text style={[styles.stepTimestamp, { color: subTextColor }]}>
                            {orderDate}
                          </Text>
                        ) : null}
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>

            {/* Help / WhatsApp CTA */}
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => {
                const phoneClean = (supportPhone || '+252637979636').replace(/[^0-9]/g, '');
                const text = encodeURIComponent(
                  `Hello 1Click Support, I want to track my ${supportSubject}`,
                );
                Linking.openURL(`https://wa.me/${phoneClean}?text=${text}`).catch(e => {
                  console.log('WhatsApp open error:', e);
                });
              }}
              style={styles.whatsAppBtn}>
              <WhatsAppIcon width={20} height={20} fill="#FFFFFF" />
              <Text style={styles.whatsAppBtnText}>
                {tr('Need Help? Contact Support') || 'Need Help? Contact Support'}
              </Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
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
    padding: 16,
    paddingBottom: 40,
  },
  loadingWrap: {
    paddingVertical: 80,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
  },
  sectionCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 2,
  },
  orderTopHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  itemTabsScroll: {
    marginHorizontal: -16,
    marginBottom: 12,
  },
  itemTabsContent: {
    paddingHorizontal: 16,
  },
  itemTab: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    paddingLeft: 5,
    paddingRight: 12,
    marginRight: 8,
  },
  itemTabSelected: {
    backgroundColor: '#F67922',
    borderColor: '#F67922',
  },
  itemTabThumb: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    marginRight: 8,
  },
  itemTabThumbImg: {
    width: '100%',
    height: '100%',
  },
  itemTabText: {
    maxWidth: 120,
    fontSize: 13,
    fontWeight: '600',
  },
  itemTabDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginLeft: 8,
  },
  itemTabDotSelected: {
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  orderTopHeaderWithItem: {
    marginBottom: 4,
  },
  itemNumberLine: {
    fontSize: 12,
    marginBottom: 12,
  },
  orderNumberTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  orderDateTitle: {
    fontSize: 13,
  },
  statusBannerWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    padding: 12,
  },
  statusTruckCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  statusBannerTextCol: {
    flex: 1,
  },
  statusBannerTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#2563EB',
    marginBottom: 2,
  },
  statusBannerDesc: {
    fontSize: 12,
    lineHeight: 16,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 16,
  },
  timelineList: {
    paddingLeft: 4,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  indicatorCol: {
    alignItems: 'center',
    width: 28,
  },
  completedCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkmark: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  currentOuterCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2.5,
    borderColor: '#F97316',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  currentInnerDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#F97316',
  },
  pendingCircle: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#E2E8F0',
    marginVertical: 4,
  },
  verticalLine: {
    width: 2,
    minHeight: 46,
    flex: 1,
    marginVertical: 2,
  },
  stepContentCol: {
    flex: 1,
    paddingLeft: 12,
    paddingTop: 1,
    marginBottom: 20,
  },
  stepTitle: {
    fontSize: 14,
    marginBottom: 2,
  },
  stepDesc: {
    fontSize: 12,
    lineHeight: 16,
    marginBottom: 4,
  },
  stepTimestamp: {
    fontSize: 11,
    marginTop: 2,
  },
  whatsAppBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#25D366',
    borderRadius: 12,
    paddingVertical: 14,
    marginTop: 4,
  },
  whatsAppBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
    marginLeft: 8,
  },
});
