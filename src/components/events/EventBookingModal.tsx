import React, { useState, useEffect, useMemo } from 'react';
import { CommunityEvent, Booking, TicketTier, EventCoupon, EventSelectedMenuItem, UserWallet, EventAddOn, SelectedEventAddOn } from '../../types.ts';
import { 
  X, Ticket, Calendar, Clock, MapPin, Check, Sparkles, 
  CreditCard, ShieldCheck, Tag, AlertCircle, Plus, Minus, 
  User, Phone, ChevronRight, CheckCircle2, Mail, Send, Wallet, Utensils, Share2,
  Bus, Users
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { sendEventBookingNotifications, NotificationStatus } from '../../utils/notifications.ts';
import { dispatchEmailNotification } from '../../utils/firebaseEmailAuth.ts';
import { attributeAffiliateBooking } from '../../utils/affiliate.ts';
import { saveEventPurchase } from '../../data/eventPurchases.ts';
import EventMenuComponent from './EventMenuComponent.tsx';
import AdminEventAddOnsManager from './AdminEventAddOnsManager.tsx';
import { getStoredEventCart, saveStoredEventCart, clearStoredEventCart, syncEventCartOrderToOutbox } from '../../utils/eventCartStorage.ts';
import { getStoredWallet, debitFromWallet } from '../../utils/walletStorage.ts';
import { getGatheringSubCategory, GATHERING_SUBCATEGORIES, isSportsCourtEvent } from '../../utils/gatheringCategories.ts';
import { openRazorpayCheckout } from '../../utils/razorpayCheckout.ts';
import {
  validateCouponOnServer,
  redeemCouponOnServer,
  getPendingDeepLinkCoupon,
} from '../../utils/couponRewardsApi.ts';
import {
  getCachedCustomAddOns,
  fetchCustomEventAddOns,
  mergeEventAddOns
} from '../../utils/eventAddOnsStorage.ts';

interface EventBookingModalProps {
  event: CommunityEvent;
  userProfile: any;
  onClose: () => void;
  onBookingSuccess: (booking: Booking) => void;
  globalCommissionRate: number;
  onShare?: (event: CommunityEvent) => void;
}

const AVAILABLE_COUPONS: EventCoupon[] = [
  { code: 'VERNUNT10', discountType: 'percentage', discountValue: 10, description: '10% Off on all Community Events' },
  { code: 'EARLYBIRD', discountType: 'flat', discountValue: 50, description: '₹50 Flat Early Bird Discount' },
  { code: 'FAMILY20', discountType: 'percentage', discountValue: 20, minPurchase: 500, description: '20% Off on bookings over ₹500' },
  { code: 'KIDSFREE', discountType: 'percentage', discountValue: 100, description: '100% Free Sponsor Pass' }
];

export default function EventBookingModal({
  event,
  userProfile,
  onClose,
  onBookingSuccess,
  globalCommissionRate,
  onShare
}: EventBookingModalProps) {
  // Available Tiers (fallback to event base price if no custom tiers)
  const defaultTiers: TicketTier[] = event.ticketTiers && event.ticketTiers.length > 0 
    ? event.ticketTiers 
    : [
        {
          id: 'tier-general',
          name: 'General Admission (1 Kid + 1 Parent)',
          price: event.ticketPrice || 0,
          capacity: 50,
          remainingStock: 24,
          description: 'Standard event entry with access to all play zones.',
          maxPerOrder: 5
        },
        {
          id: 'tier-vip',
          name: 'VIP Family Pass + Workshop Activity Kit',
          price: event.ticketPrice ? Math.round(event.ticketPrice * 1.5) : 199,
          capacity: 20,
          remainingStock: 4,
          description: 'Priority front-row seating, take-home creative craft kit, and snack voucher.',
          maxPerOrder: 3,
          includesKit: true
        }
      ];

  const initialMinQty = Math.max(1, defaultTiers[0]?.minPerOrder ?? event.minBatchSize ?? 1);
  const [selectedTierId, setSelectedTierId] = useState<string>(defaultTiers[0]?.id || 'tier-general');
  const [quantity, setQuantity] = useState<number>(initialMinQty);
  const isCourtBooking = isSportsCourtEvent(event);
  const courtsTotal = Math.max(1, Math.min(12, event.courtDetails?.courtsCount || 1));
  const todayIsoDate = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }, []);
  const upcomingBookingDates = useMemo(() => {
    const list: Array<{ iso: string; weekday: string; day: string; month: string }> = [];
    const base = new Date();
    for (let i = 0; i < 7; i += 1) {
      const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      list.push({
        iso,
        weekday: i === 0 ? 'Today' : d.toLocaleDateString('en-IN', { weekday: 'short' }),
        day: String(d.getDate()).padStart(2, '0'),
        month: d.toLocaleDateString('en-IN', { month: 'short' }),
      });
    }
    return list;
  }, []);

  const maxPlayersPerCourt = Math.max(1, event.courtDetails?.maxPlayersPerCourt || 4);
  const [selectedBookingDate, setSelectedBookingDate] = useState<string>(todayIsoDate);
  const [selectedCourtIndex, setSelectedCourtIndex] = useState<number>(1);
  const [playerCount, setPlayerCount] = useState<number>(() => {
    try {
      const saved = sessionStorage.getItem(`vernunt_prefill_players_${event.id}`);
      if (saved) {
        sessionStorage.removeItem(`vernunt_prefill_players_${event.id}`);
        const parsed = Number(saved);
        if (Number.isFinite(parsed) && parsed >= 1) {
          return Math.min(maxPlayersPerCourt, Math.round(parsed));
        }
      }
    } catch {
      // ignore storage errors
    }
    return 1;
  });

  const allConfiguredSlots = useMemo(() => {
    const raw =
      event.recurringSlots && event.recurringSlots.length > 0
        ? event.recurringSlots
        : event.courtDetails?.bookingTimeSlots && event.courtDetails.bookingTimeSlots.length > 0
        ? event.courtDetails.bookingTimeSlots
        : [];
    return Array.from(new Set(raw.map(s => String(s || '').trim()).filter(Boolean)));
  }, [event.recurringSlots, event.courtDetails?.bookingTimeSlots]);

  const blockedSlotSet = useMemo(() => {
    const daySpecific = [
      ...(Array.isArray(event.blockedDateSlots?.[selectedBookingDate]) ? event.blockedDateSlots![selectedBookingDate] : []),
      ...(Array.isArray(event.courtDetails?.blockedDateSlots?.[selectedBookingDate]) ? event.courtDetails!.blockedDateSlots![selectedBookingDate] : []),
    ];
    const combined = [
      ...(Array.isArray(event.blockedSlots) ? event.blockedSlots : []),
      ...(Array.isArray(event.courtDetails?.blockedSlots) ? event.courtDetails.blockedSlots : []),
      ...daySpecific,
    ];
    return new Set(combined.map(s => String(s || '').trim()).filter(Boolean));
  }, [event.blockedSlots, event.courtDetails?.blockedSlots, event.blockedDateSlots, event.courtDetails?.blockedDateSlots, selectedBookingDate]);

  const isSlotBlockedForSelection = (slot: string) => {
    return blockedSlotSet.has(slot) || blockedSlotSet.has(`${selectedCourtIndex}::${slot}`);
  };

  const firstAvailableSlot =
    allConfiguredSlots.find(s => !isSlotBlockedForSelection(s)) ||
    (allConfiguredSlots.length > 0 ? '' : event.time);

  const [selectedTimeSlot, setSelectedTimeSlot] = useState<string>(firstAvailableSlot);

  useEffect(() => {
    if (allConfiguredSlots.length === 0) return;
    if (!selectedTimeSlot || isSlotBlockedForSelection(selectedTimeSlot)) {
      const nextOpen = allConfiguredSlots.find(s => !isSlotBlockedForSelection(s)) || '';
      setSelectedTimeSlot(nextOpen);
    }
  }, [selectedBookingDate, selectedCourtIndex, blockedSlotSet, allConfiguredSlots]);

  // Transport Opt-Out Discount, Accompanying Parent / Extra Person Fee & Event Add-Ons
  const [transportOptedOut, setTransportOptedOut] = useState<boolean>(false);
  const [accompanyingParentCount, setAccompanyingParentCount] = useState<number>(0);
  const [customAddOns, setCustomAddOns] = useState<EventAddOn[]>(() => getCachedCustomAddOns(event.id));
  const [addOnQuantities, setAddOnQuantities] = useState<Record<string, number>>({});

  useEffect(() => {
    let active = true;
    fetchCustomEventAddOns(event.id).then((list) => {
      if (active) setCustomAddOns(list);
    });
    const handleAddOnsSync = (e: any) => {
      if (e?.detail?.eventId === event.id && Array.isArray(e.detail.addons)) {
        setCustomAddOns(e.detail.addons);
      }
    };
    window.addEventListener('vernunt_event_addons_updated', handleAddOnsSync);
    return () => {
      active = false;
      window.removeEventListener('vernunt_event_addons_updated', handleAddOnsSync);
    };
  }, [event.id]);

  const allEventAddOns = useMemo(
    () => mergeEventAddOns(event.eventAddOns, customAddOns),
    [event.eventAddOns, customAddOns]
  );

  // Attendee Form
  const [buyerName, setBuyerName] = useState(userProfile?.parentName || '');
  const [buyerEmail, setBuyerEmail] = useState(userProfile?.email || 'parent@vernunt.org');
  const [buyerPhone, setBuyerPhone] = useState(userProfile?.phoneNumber || '+91 98765 43210');
  const [childName, setChildName] = useState(userProfile?.childName || '');
  const [childAge, setChildAge] = useState<number>(Math.max(event.minAge || 1, userProfile?.childAge || 5));
  const [specialNotes, setSpecialNotes] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState(userProfile?.phoneNumber || '');

  // Promo Engine (Unified Server + Google Pay Partner Deep-Link Auto-Apply)
  const [promoCode, setPromoCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<(EventCoupon & { maxDiscount?: number }) | null>(null);
  const [promoError, setPromoError] = useState('');
  const [isValidatingPromo, setIsValidatingPromo] = useState(false);

  // Checkout Step
  const [step, setStep] = useState<'tier_selection' | 'attendee_info' | 'payment_processing' | 'otp_verify' | 'confirmed'>('tier_selection');
  const [otpValue, setOtpValue] = useState('');
  const [createdBooking, setCreatedBooking] = useState<Booking | null>(null);
  const [notificationStatus, setNotificationStatus] = useState<NotificationStatus | null>(null);

  // Menu items pre-ordered with offline local storage persistence
  const [selectedMenuItems, setSelectedMenuItems] = useState<EventSelectedMenuItem[]>(() => 
    getStoredEventCart(event.id)
  );

  const handleSelectedMenuItemsChange = (items: EventSelectedMenuItem[]) => {
    setSelectedMenuItems(items);
    saveStoredEventCart(event.id, items);
  };
  
  // In-app Wallet state (Prioritized payment source)
  const [wallet, setWallet] = useState<UserWallet>(() => getStoredWallet());
  const [useWalletFunds, setUseWalletFunds] = useState<boolean>(true);

  useEffect(() => {
    const handleWalletSync = (e: any) => {
      if (e.detail) setWallet(e.detail);
    };
    window.addEventListener('vernunt_wallet_updated', handleWalletSync);
    return () => window.removeEventListener('vernunt_wallet_updated', handleWalletSync);
  }, []);

  const selectedTier = defaultTiers.find(t => t.id === selectedTierId) || defaultTiers[0];
  const minBatchQuantity = Math.max(
    1,
    selectedTier?.minPerOrder !== undefined ? selectedTier.minPerOrder : (event.minBatchSize || 1)
  );
  const maxOrderQuantity = Math.max(
    minBatchQuantity,
    selectedTier?.maxPerOrder || (minBatchQuantity > 1 ? 300 : 5)
  );

  // Sync quantity automatically when switching between Single (min 1) and Group Batch (min 30) tiers
  useEffect(() => {
    setQuantity((prev) => {
      if (prev < minBatchQuantity) return minBatchQuantity;
      if (prev > maxOrderQuantity) return minBatchQuantity;
      return prev;
    });
  }, [selectedTierId, minBatchQuantity, maxOrderQuantity]);

  const unitPrice = selectedTier ? selectedTier.price : (event.ticketPrice || 0);
  const effectiveUnitPrice = transportOptedOut && event.transportOptOutDiscount
    ? Math.max(0, unitPrice - event.transportOptOutDiscount)
    : unitPrice;
  const ticketsSubtotal = unitPrice * quantity;
  const transportDiscountAmount = transportOptedOut && event.transportOptOutDiscount
    ? event.transportOptOutDiscount * quantity
    : 0;

  const selectedAddOns: SelectedEventAddOn[] = useMemo(() => {
    const list: SelectedEventAddOn[] = [];
    allEventAddOns.forEach((addon) => {
      const count = addOnQuantities[addon.id] || 0;
      if (count <= 0) return;
      const effectiveQty = addon.chargeType === 'per_student' ? quantity : addon.chargeType === 'flat' ? 1 : count;
      const lineTotal = addon.price * effectiveQty;
      list.push({
        id: addon.id,
        name: addon.name,
        price: addon.price,
        chargeType: addon.chargeType,
        quantity: effectiveQty,
        unitLabel: addon.unitLabel,
        lineTotal
      });
    });
    return list;
  }, [allEventAddOns, addOnQuantities, quantity]);

  const accompanyingParentUnitFee = event.accompanyingParentFee && event.accompanyingParentFee > 0 ? event.accompanyingParentFee : 0;
  const accompanyingParentTotal = accompanyingParentUnitFee * accompanyingParentCount;
  const addOnsSubtotal = selectedAddOns.reduce((acc, item) => acc + item.lineTotal, 0);
  const menuSubtotal = selectedMenuItems.reduce((acc, curr) => acc + (curr.price * curr.quantity), 0);
  const subtotal = Math.max(0, ticketsSubtotal - transportDiscountAmount + accompanyingParentTotal + addOnsSubtotal + menuSubtotal);

  // Calculate Discounts
  let discountAmount = 0;
  if (appliedCoupon) {
    if (appliedCoupon.discountType === 'percentage') {
      const pctDisc = Math.round((subtotal * appliedCoupon.discountValue) / 100);
      discountAmount = appliedCoupon.maxDiscount ? Math.min(pctDisc, appliedCoupon.maxDiscount) : pctDisc;
    } else {
      discountAmount = Math.min(appliedCoupon.discountValue, subtotal);
    }
  }

  const discountedSubtotal = Math.max(0, subtotal - discountAmount);
  // Platform & Payment Gateway Fee: Applied & displayed ONLY at checkout for qualifying group batches (e.g. 2% for 30+ students)
  const platformGatewayFeePercent =
    event.groupPlatformFeePercent &&
    quantity >= (event.groupPlatformFeeMinQty || 30)
      ? event.groupPlatformFeePercent
      : 0;
  const convenienceFee =
    platformGatewayFeePercent > 0
      ? Math.round((discountedSubtotal * platformGatewayFeePercent) / 100)
      : 0;
  const finalTotal = discountedSubtotal + convenienceFee;

  // Real-time wallet balance lookup and prioritized deduction
  const latestWallet = getStoredWallet();
  const walletAvailable = latestWallet?.balance !== undefined ? latestWallet.balance : (wallet?.balance || 0);
  const walletDeduction = (useWalletFunds && finalTotal > 0)
    ? Math.min(walletAvailable, finalTotal)
    : 0;
  const remainingOnlinePayable = Math.max(0, finalTotal - walletDeduction);

  const applyPromoCodeByString = async (rawCode: string, silent = false) => {
    const clean = rawCode.trim().toUpperCase();
    if (!clean) {
      if (!silent) setPromoError('Please enter a promo or Google Pay reward code.');
      return;
    }
    if (!silent) setPromoError('');
    setIsValidatingPromo(true);
    try {
      const serverRes = await validateCouponOnServer({
        code: clean,
        channel: 'events',
        subtotal,
      });

      if (serverRes.valid && serverRes.code) {
        const mappedType: 'percentage' | 'flat' =
          serverRes.discountType === 'percentage' ? 'percentage' : 'flat';
        setAppliedCoupon({
          code: serverRes.code,
          discountType: mappedType,
          discountValue: serverRes.discountType === 'free_shipping' ? 0 : (serverRes.amount || 0),
          minPurchase: serverRes.minSpend || 0,
          description: serverRes.description || serverRes.title || 'Applied coupon',
          maxDiscount: serverRes.maxDiscount,
        });
        setPromoCode(serverRes.code);
        return;
      }

      if (serverRes.error && !serverRes.error.includes('Unable to validate coupon right now')) {
        if (!silent) setPromoError(serverRes.error);
        return;
      }

      // Offline fallback to local built-in event coupons
      const found = AVAILABLE_COUPONS.find(c => c.code === clean);
      if (!found) {
        if (!silent) setPromoError('Invalid coupon code. Try GPAY150, VERNUNT10, or EARLYBIRD.');
        return;
      }
      if (found.minPurchase && subtotal < found.minPurchase) {
        if (!silent) setPromoError(`Minimum order amount of ₹${found.minPurchase} required for this code.`);
        return;
      }
      setAppliedCoupon(found);
      setPromoCode(found.code);
    } finally {
      setIsValidatingPromo(false);
    }
  };

  // Auto-apply pending Google Pay / deep-link coupon on open if eligible for events
  useEffect(() => {
    const pending = getPendingDeepLinkCoupon();
    if (pending && pending.code && pending.applicableTo !== 'store' && !appliedCoupon && subtotal > 0) {
      applyPromoCodeByString(pending.code, true);
    }
  }, []);

  const handleApplyPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    await applyPromoCodeByString(promoCode, false);
  };

  const [isPaymentLoading, setIsPaymentLoading] = useState(false);
  const [paymentError, setPaymentError] = useState('');

  const handleProceedToPayment = async () => {
    setPaymentError('');
    if (!buyerName?.trim()) {
      setPaymentError('Please enter your Parent / Buyer name to complete registration.');
      return;
    }
    if (!buyerEmail?.trim() || !buyerEmail.includes('@')) {
      setPaymentError('Please provide a valid email address to receive your verified pass & QR ticket.');
      return;
    }

    // Perform real-time check of user wallet balance right at checkout trigger
    const realTimeWallet = getStoredWallet();
    const currentBalance = realTimeWallet.balance || 0;
    const realTimeWalletDeduction = useWalletFunds ? Math.min(currentBalance, finalTotal) : 0;
    const realTimeRemainingOnline = Math.max(0, finalTotal - realTimeWalletDeduction);

    // 1. CRITICAL: If payable amount is ₹0 (free event/class or 100% wallet/coupon covered):
    if (realTimeRemainingOnline === 0) {
      if (realTimeWalletDeduction > 0) {
        debitFromWallet(
          realTimeWalletDeduction,
          `Event Pass: ${event.title} (${quantity} tickets + ${selectedMenuItems.length} menu items)`
        );
      }
      finalizeOrder(
        realTimeWalletDeduction > 0 ? 'PAID_BY_VERNUNT_WALLET' : 'FREE_PASS_' + Date.now().toString().slice(-6),
        realTimeWalletDeduction,
        0,
        realTimeWalletDeduction > 0 ? 'VernuntWallet' : 'Free'
      );
      return;
    }

    // 2. Paid transaction (amount > 0): Process via Live Bank-Verified Razorpay Checkout
    setIsPaymentLoading(true);
    setPaymentError('');
    setStep('payment_processing');

    try {
      const amountInPaise = Math.max(100, Math.round(realTimeRemainingOnline * 100));
      const receiptId = `evt_rcpt_${Date.now().toString().slice(-8)}`;

      openRazorpayCheckout({
        amountInPaise,
        currency: 'INR',
        channel: 'events',
        name: 'Vernunt Events',
        description: `Pass: ${event.title} (${quantity} tickets)`,
        receipt: receiptId,
        customer: {
          name: buyerName || userProfile?.parentName || 'Parent Attendee',
          email: buyerEmail || 'parent@vernunt.com',
          contact: buyerPhone || userProfile?.phoneNumber || '9876543210',
        },
        notes: {
          event_id: String(event.id),
          event_title: event.title.substring(0, 30),
          wallet_used: String(realTimeWalletDeduction),
          ...(appliedCoupon?.code ? { coupon_code: appliedCoupon.code } : {}),
        },
        onSuccess: (_verifyResult, paymentResponse) => {
          setIsPaymentLoading(false);
          finalizeOrder(
            paymentResponse.razorpay_payment_id,
            realTimeWalletDeduction,
            realTimeRemainingOnline,
            realTimeWalletDeduction > 0 ? 'Hybrid' : 'OnlineGateway'
          );
        },
        onError: (err: any) => {
          console.error('[Event Razorpay Payment Error]:', err);
          setIsPaymentLoading(false);
          setStep('attendee_info');
          setPaymentError(err?.description || err?.message || 'Payment was unsuccessful or cancelled by user.');
        },
        onDismiss: () => {
          setIsPaymentLoading(false);
          setStep('attendee_info');
        }
      });
    } catch (payErr: any) {
      console.error('[Payment Processing Error]', payErr);
      setIsPaymentLoading(false);
      setStep('attendee_info');
      setPaymentError(payErr?.message || 'Payment Gateway unreachable. Please retry.');
    }
  };

  const finalizeOrder = (
    paymentId: string,
    walletUsed: number = walletDeduction,
    onlinePaid: number = remainingOnlinePayable,
    methodUsed: 'OnlineGateway' | 'VernuntWallet' | 'Hybrid' | 'Free' = walletUsed > 0 && onlinePaid > 0 ? 'Hybrid' : walletUsed > 0 ? 'VernuntWallet' : 'OnlineGateway'
  ) => {
    // If hybrid/online payment and wallet was debited:
    if (walletUsed > 0 && methodUsed === 'Hybrid') {
      debitFromWallet(
        walletUsed,
        `Hybrid Payment: ${event.title} (${quantity} tickets + ${selectedMenuItems.length} menu items)`
      );
    }

    const ticketNum = `VERN-EVT-${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(100 + Math.random() * 900)}`;
    const effectiveCommission = event.commissionPercentage !== undefined ? event.commissionPercentage : globalCommissionRate;
    const commEarned = Math.round((finalTotal * effectiveCommission) / 100);
    const hostEarned = finalTotal - commEarned;

    const newBooking: Booking = {
      id: `booking-${Date.now()}`,
      itemId: event.id,
      itemTitle: event.title,
      type: 'EventTicket',
      buyerName: buyerName,
      buyerEmail: buyerEmail,
      buyerPhone: buyerPhone,
      amountPaid: finalTotal,
      commissionPercentage: effectiveCommission,
      commissionEarned: commEarned,
      hostEarned: hostEarned,
      dateStr: allConfiguredSlots.length > 0 ? selectedBookingDate : event.date,
      timeSelected:
        isCourtBooking && courtsTotal > 1 && selectedTimeSlot
          ? `Court ${selectedCourtIndex} · ${selectedTimeSlot}`
          : selectedTimeSlot,
      paymentId: paymentId,
      paymentGateway: methodUsed === 'VernuntWallet' ? 'VernuntWallet' : (walletUsed > 0 ? 'Hybrid' : (onlinePaid === 0 ? 'Free' : 'OnlineGateway')),
      paymentStatus: onlinePaid === 0 && walletUsed === 0 ? 'NOT_REQUIRED' : 'PAID',
      status: 'Paid',
      ticketNumber: ticketNum,
      ticketTierName: selectedTier.name,
      tierId: selectedTier.id,
      childName: childName,
      childAge: childAge,
      specialRequirements: [
        isCourtBooking ? `Players: ${playerCount}` : '',
        accompanyingParentCount > 0
          ? `${event.accompanyingParentLabel || 'Accompanying Parent'}: ${accompanyingParentCount} (+₹${accompanyingParentTotal})`
          : '',
        specialNotes.trim(),
      ]
        .filter(Boolean)
        .join(' • '),
      emergencyPhone: emergencyPhone || buyerPhone,
      eventVenue: event.location,
      checkedIn: false,
      quantity: quantity,
      selectedMenuItems: selectedMenuItems.length > 0 ? selectedMenuItems : undefined,
      menuSubtotal: menuSubtotal > 0 ? menuSubtotal : undefined,
      selectedAddOns: selectedAddOns.length > 0 ? selectedAddOns : undefined,
      addOnsSubtotal: addOnsSubtotal !== 0 ? addOnsSubtotal : undefined,
      transportOptedOut: transportOptedOut || undefined,
      transportDiscountAmount: transportDiscountAmount > 0 ? transportDiscountAmount : undefined,
      accompanyingParentCount: accompanyingParentCount > 0 ? accompanyingParentCount : undefined,
      accompanyingParentFeeTotal: accompanyingParentTotal > 0 ? accompanyingParentTotal : undefined,
      walletAmountUsed: walletUsed > 0 ? walletUsed : undefined,
      onlineAmountPaid: onlinePaid > 0 ? onlinePaid : undefined,
      paymentMethodUsed: methodUsed,
      createdAt: new Date().toISOString()
    };

    setCreatedBooking(newBooking);
    onBookingSuccess(newBooking);

    // Record atomic coupon redemption on backend ledger
    if (appliedCoupon?.code) {
      redeemCouponOnServer({
        code: appliedCoupon.code,
        orderId: newBooking.id,
        channel: 'events',
        subtotal,
        customerEmail: buyerEmail,
      });
    }
    
    // Save to user event purchases ledger for immediate account dashboard access
    saveEventPurchase({
      eventId: event.id,
      eventTitle: event.title,
      eventType: event.category || 'Event Activity',
      eventDate: allConfiguredSlots.length > 0 ? selectedBookingDate : event.date,
      eventTime:
        isCourtBooking && courtsTotal > 1 && selectedTimeSlot
          ? `Court ${selectedCourtIndex} · ${selectedTimeSlot}`
          : selectedTimeSlot || event.time,
      eventLocation: event.location,
      ticketTierName: selectedTier?.name || 'General Pass',
      ticketQuantity: quantity,
      ticketPrice: unitPrice,
      totalPaid: finalTotal,
      buyerName: buyerName || userProfile?.parentName || 'Event Attendee',
      buyerPhone: buyerPhone || userProfile?.phoneNumber || '+91 9876543210',
      buyerEmail: buyerEmail || userProfile?.email || 'attendee@vernunt.com',
      buyerRole: userProfile?.userRole || 'eventbuyers',
      status: 'confirmed',
      qrPassCode: ticketNum,
      bookingReference: ticketNum,
      childName: childName || buyerName || userProfile?.childName,
      childAge: childAge,
      organizerName: event.hostName,
      notes: [
        isCourtBooking ? `Players: ${playerCount}` : '',
        accompanyingParentCount > 0
          ? `${event.accompanyingParentLabel || 'Accompanying Parent'}: ${accompanyingParentCount} (+₹${accompanyingParentTotal})`
          : '',
        specialNotes.trim(),
      ]
        .filter(Boolean)
        .join(' • ') || undefined
    });

    setStep('confirmed');

    // Automatically trigger instant Email and SMS notification delivery
    sendEventBookingNotifications({
      toEmail: buyerEmail,
      toPhone: buyerPhone,
      recipientName: buyerName,
      booking: newBooking,
      event: event,
      type: 'booking_confirmed'
    }).then((status) => {
      setNotificationStatus(status);
    }).catch((err) => {
      console.warn('Notification dispatch error:', err);
    });

    if (buyerEmail && buyerEmail.includes('@') && finalTotal > 0) {
      dispatchEmailNotification({
        toEmail: buyerEmail,
        recipientName: buyerName,
        type: 'payment_paid',
        details: {
          itemTitle: `Event Ticket: ${event.title} (${selectedTier.name} × ${quantity})`,
          amount: finalTotal,
          paymentMethod: methodUsed || 'Online Payment',
          paymentId
        }
      }).catch(() => {});
    }

    // Automatically attribute affiliate referral commission if buyer came via an affiliate partner link
    attributeAffiliateBooking(newBooking, event.title).then((affTx) => {
      if (affTx) {
        console.log('⚡ [Booking] Affiliate credited successfully:', affTx);
      }
    }).catch((affErr) => {
      console.warn('Affiliate attribution note:', affErr);
    });

    // Clear local storage event cart after purchase confirmation
    clearStoredEventCart(event.id);

    // Sync menu order to sync outbox for offline persistence & background sync
    if (selectedMenuItems.length > 0) {
      try {
        syncEventCartOrderToOutbox(event.id, event.title, selectedMenuItems, {
          name: buyerName || userProfile?.parentName || 'Event Attendee',
          email: buyerEmail || userProfile?.email || 'attendee@vernunt.com',
          phone: buyerPhone || userProfile?.phoneNumber,
          bookingId: newBooking.id,
          paymentMethod: methodUsed,
          paymentId: paymentId,
          walletDebited: walletUsed,
          onlinePaid: onlinePaid
        });
      } catch (syncErr) {
        console.warn('Outbox event cart sync note:', syncErr);
      }
    }

    confetti({
      particleCount: 80,
      spread: 70,
      origin: { y: 0.6 }
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto animate-fadeIn">
      <div className="relative w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto">
        
        {/* Modal Header */}
        {(() => {
          const subCategoryKey = getGatheringSubCategory(event);
          const subCategoryMeta = GATHERING_SUBCATEGORIES[subCategoryKey];
          const isCourt = isSportsCourtEvent(event);
          return (
            <div className={`p-5 text-white flex items-center justify-between ${
              isCourt
                ? 'bg-gradient-to-r from-teal-700 via-emerald-700 to-cyan-700'
                : 'bg-gradient-to-r from-orange-600 to-amber-600'
            }`}>
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center text-white border border-white/30">
                  {isCourt ? <span className="text-lg">🏟️</span> : <Ticket className="w-5 h-5" />}
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-[10px] uppercase tracking-widest font-extrabold block ${
                      isCourt ? 'text-teal-100' : 'text-orange-200'
                    }`}>
                      {isCourt ? 'Vernunt Sports Court Slot Booking' : 'Vernunt Events Verified Checkout'}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-black/25 text-white border border-white/20">
                      <span>{isCourt ? '🎾' : subCategoryMeta.emoji}</span>
                      <span>{isCourt ? (event.courtDetails?.sportType || 'Sports Court') : subCategoryMeta.badgeText}</span>
                    </span>
                  </div>
                  <h3 className="text-base font-black leading-tight text-white line-clamp-1">
                    {event.title}
                  </h3>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {onShare && (
                  <button
                    type="button"
                    id="btn-modal-share-event"
                    onClick={() => onShare(event)}
                    className="px-3 py-1.5 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center gap-1.5 transition-colors cursor-pointer text-xs font-black border border-white/30 shadow-xs backdrop-blur-xs"
                    title="Share Event on Social Media & WhatsApp"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share Event</span>
                  </button>
                )}
                <button
                  onClick={onClose}
                  className="w-8 h-8 rounded-full bg-black/20 hover:bg-black/40 text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
          );
        })()}

        {/* Step Progress Bar */}
        <div className="bg-slate-100 px-6 py-2 border-b border-slate-200 flex items-center justify-between text-xs font-semibold text-slate-500">
          <span className={step === 'tier_selection' ? 'text-emerald-700 font-bold' : ''}>
            {isCourtBooking ? '1. Slot & Players' : '1. Select Plan'}
          </span>
          <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
          <span className={step === 'attendee_info' ? 'text-emerald-700 font-bold' : ''}>
            {isCourtBooking ? '2. Player Details' : '2. Attendee Details'}
          </span>
          <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
          <span className={step === 'otp_verify' || step === 'confirmed' ? 'text-emerald-700 font-bold' : ''}>
            3. Confirmed Pass
          </span>
        </div>

        {/* Modal Body */}
        <div className="p-6 max-h-[70vh] overflow-y-auto space-y-5">
          
          {/* STEP 1: Tier Selection & Quantity */}
          {step === 'tier_selection' && (
            <div className="space-y-4">
              {/* Quiet Quick-Scan Age & Solo Pricing Bar (zero promo clutter) */}
              {(event.minAge || (event.safetyFeatures && event.safetyFeatures.length > 0)) && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-700">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-slate-900">
                      Ages {event.minAge ? `${event.minAge}+` : event.targetAgeRange || 'All Ages'}
                    </span>
                    {event.safetyFeatures && event.safetyFeatures.length > 0 && (
                      <>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          First-aid kit &amp; safe campus
                        </span>
                      </>
                    )}
                  </div>
                  {accompanyingParentUnitFee > 0 && (
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      Solo normal rate · +₹{accompanyingParentUnitFee}/parent
                    </span>
                  )}
                </div>
              )}

              {/* External Online Class Registration & Program Details (e.g. Learn Geeta) */}
              {event.externalRegistrationUrl && (
                <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-amber-50 via-orange-50 to-purple-50 border-2 border-amber-300 shadow-sm space-y-3.5 animate-fadeIn">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[10px] font-black uppercase tracking-wider bg-emerald-600 text-white px-2.5 py-1 rounded-full shadow-2xs">
                      ★ 100% Free Online Class ★
                    </span>
                    <span className="text-[10px] font-bold text-amber-900 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-200">
                      Live on Zoom
                    </span>
                  </div>

                  <div>
                    <h4 className="text-sm font-black text-slate-900 leading-snug">
                      Official Free Bhagavad Gita Program by Geeta Pariwar
                    </h4>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      {event.description}
                    </p>
                  </div>

                  {/* Highlights Grid */}
                  <div className="grid grid-cols-2 gap-2 text-[11px] pt-1">
                    <div className="p-2.5 rounded-xl bg-white/90 border border-amber-200/80">
                      <span className="font-bold text-amber-900 block">⏱️ Daily Duration:</span>
                      <span className="text-slate-600 font-medium">40 Mins (Mon–Fri)</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white/90 border border-amber-200/80">
                      <span className="font-bold text-amber-900 block">🕒 Flexible Batches:</span>
                      <span className="text-slate-600 font-medium">18+ Slots (5 AM – 2 AM IST)</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white/90 border border-amber-200/80">
                      <span className="font-bold text-amber-900 block">🗣️ 13 Languages:</span>
                      <span className="text-slate-600 font-medium">En, Hi, Kn, Ta, Te, Mr, Gu, etc.</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white/90 border border-amber-200/80">
                      <span className="font-bold text-amber-900 block">📜 Free Certification:</span>
                      <span className="text-slate-600 font-medium">Gītā Guñjana E-Certificate</span>
                    </div>
                  </div>

                  {/* External Links */}
                  <div className="pt-2 flex flex-col sm:flex-row gap-2">
                    <a
                      href={event.externalRegistrationUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 py-3 px-4 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-black text-xs rounded-xl shadow-md transition flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>Register for Free Class (New Tab) ↗</span>
                    </a>
                    {event.externalPortalUrl && (
                      <a
                        href={event.externalPortalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-3 px-4 bg-white hover:bg-slate-50 border border-amber-300 text-slate-800 font-bold text-xs rounded-xl shadow-2xs transition flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <span>Visit Play Portal ↗</span>
                      </a>
                    )}
                  </div>
                  <p className="text-[10px] text-center text-slate-500">
                    Clicking opens the official registration form in a new tab. Zero charges or hidden fees.
                  </p>
                </div>
              )}
              
              {/* Compact Court Info Strip for Sports Court Bookings */}
              {isSportsCourtEvent(event) && event.courtDetails && (
                <div className="p-3.5 rounded-2xl bg-teal-50 border border-teal-200 space-y-2 text-xs">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="font-black text-teal-950 flex items-center gap-1.5">
                      <span>🏟️</span>
                      <span>
                        {event.courtDetails.sportType}
                        {event.courtDetails.courtSubType ? ` • ${event.courtDetails.courtSubType}` : ''}
                      </span>
                    </span>
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-teal-600 text-white uppercase">
                      {event.courtDetails.environment || 'Outdoor'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-teal-900 font-medium">
                    <span>Surface: <strong>{event.courtDetails.surfaceType}</strong></span>
                    <span>Max Players: <strong>{event.courtDetails.maxPlayersPerCourt}</strong></span>
                    <span>Slot: <strong>{event.courtDetails.slotDurationMinutes} mins</strong></span>
                    {event.courtDetails.lightingAvailable && (
                      <span className="text-emerald-700 font-bold">💡 Floodlights</span>
                    )}
                    {event.courtDetails.equipmentRentalAvailable && (
                      <span className="text-emerald-700 font-bold">🎒 Gear Rental</span>
                    )}
                  </div>
                  {event.courtDetails.rulesAndShoePolicy && (
                    <p className="text-[10px] text-teal-800 bg-white/80 rounded-lg px-2.5 py-1.5 border border-teal-100">
                      <strong>Rules / Shoe Policy:</strong> {event.courtDetails.rulesAndShoePolicy}
                    </p>
                  )}
                </div>
              )}

              {/* Playo-Style Date, Court & Time Slot Selector */}
              {allConfiguredSlots.length > 0 && (
                <div className="space-y-3">
                  {/* Date Strip */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-700">
                      {isCourtBooking ? 'Select Play Date' : 'Select Session Date'}
                    </label>
                    <div className="grid grid-cols-7 gap-1.5">
                      {upcomingBookingDates.map((d) => {
                        const active = selectedBookingDate === d.iso;
                        return (
                          <button
                            key={d.iso}
                            type="button"
                            onClick={() => setSelectedBookingDate(d.iso)}
                            className={`py-2 px-1 rounded-xl border text-center transition cursor-pointer flex flex-col items-center ${
                              active
                                ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                                : 'bg-white border-slate-200 text-slate-700 hover:border-emerald-400'
                            }`}
                          >
                            <span className={`text-[10px] font-semibold ${active ? 'text-emerald-100' : 'text-slate-500'}`}>
                              {d.weekday}
                            </span>
                            <span className="text-xs font-bold tabular-nums">{d.day}</span>
                            <span className={`text-[9px] ${active ? 'text-emerald-100' : 'text-slate-400'}`}>
                              {d.month}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Court Selector (for multi-court venues) */}
                  {isCourtBooking && courtsTotal > 1 && (
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-slate-700">
                        Select Court
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {Array.from({ length: courtsTotal }, (_, i) => i + 1).map((cIdx) => (
                          <button
                            key={cIdx}
                            type="button"
                            onClick={() => setSelectedCourtIndex(cIdx)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer whitespace-nowrap ${
                              selectedCourtIndex === cIdx
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-white border-slate-200 text-slate-700 hover:border-emerald-400'
                            }`}
                          >
                            Court {cIdx}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Number of Players Selector (for sports courts) */}
                  {isCourtBooking && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label className="block text-xs font-bold text-slate-700">
                          Number of Players
                        </label>
                        <span className="text-[11px] font-bold text-emerald-700 tabular-nums">
                          {playerCount} {playerCount === 1 ? 'Player' : 'Players'} (Max {maxPlayersPerCourt})
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {Array.from({ length: maxPlayersPerCourt }, (_, i) => i + 1).map((num) => (
                          <button
                            key={num}
                            type="button"
                            onClick={() => setPlayerCount(num)}
                            className={`min-w-[44px] h-9 px-3 rounded-xl text-xs font-bold border transition cursor-pointer tabular-nums ${
                              playerCount === num
                                ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                                : 'bg-white border-slate-200 text-slate-700 hover:border-emerald-400'
                            }`}
                          >
                            {num}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Time Slots Grid */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="block text-xs font-bold text-slate-700">
                        {isCourtBooking
                          ? `Select Court Time Slot (${event.courtDetails?.operatingHours || '6:00 AM – 9:00 PM'})`
                          : 'Select Event Session / Time Slot'}
                      </label>
                      <span className="text-[11px] font-semibold text-slate-500 tabular-nums shrink-0">
                        {allConfiguredSlots.filter((s) => !isSlotBlockedForSelection(s)).length} of {allConfiguredSlots.length} open
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {allConfiguredSlots.map((slot, idx) => {
                        const isBlocked = isSlotBlockedForSelection(slot);
                        return (
                          <button
                            key={idx}
                            type="button"
                            disabled={isBlocked}
                            onClick={() => !isBlocked && setSelectedTimeSlot(slot)}
                            className={`p-2.5 rounded-xl text-xs font-semibold border transition-all text-left flex items-center justify-between gap-2 ${
                              isBlocked
                                ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed line-through'
                                : selectedTimeSlot === slot
                                ? isCourtBooking
                                  ? 'bg-emerald-50 border-emerald-600 text-emerald-950 ring-2 ring-emerald-500/20 cursor-pointer'
                                  : 'bg-orange-50 border-orange-500 text-orange-950 ring-2 ring-orange-500/20 cursor-pointer'
                                : 'bg-white border-slate-200 text-slate-700 hover:border-emerald-400 cursor-pointer'
                            }`}
                          >
                            <span className="flex items-center gap-1.5 min-w-0 truncate">
                              <Clock
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  isBlocked
                                    ? 'text-slate-400'
                                    : isCourtBooking
                                    ? 'text-emerald-600'
                                    : 'text-orange-500'
                                }`}
                              />
                              <span className="truncate tabular-nums">{slot}</span>
                            </span>
                            {isBlocked && (
                              <span className="no-underline text-[10px] font-bold text-rose-700 shrink-0">
                                Blocked
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                    {!selectedTimeSlot && allConfiguredSlots.every((s) => isSlotBlockedForSelection(s)) && (
                      <p className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                        All slots for {selectedBookingDate} are blocked by the host. Try selecting another date or court.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Ticket Tiers List */}
              <div className="space-y-2.5">
                <label className="block text-xs font-bold text-slate-700 uppercase">
                  Choose Ticket Tier
                </label>

                {defaultTiers.map((tier) => {
                  const isSelected = selectedTierId === tier.id;
                  const isLowStock = tier.remainingStock <= 5 && tier.remainingStock > 0;
                  const isSoldOut = tier.remainingStock === 0;

                  return (
                    <div
                      key={tier.id}
                      onClick={() => !isSoldOut && setSelectedTierId(tier.id)}
                      className={`p-4 rounded-2xl border-2 transition-all cursor-pointer ${
                        isSelected 
                          ? 'border-orange-500 bg-orange-50/40 shadow-xs' 
                          : isSoldOut 
                          ? 'border-slate-200 bg-slate-50 opacity-60 cursor-not-allowed' 
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="text-sm font-bold text-slate-900">{tier.name}</h4>
                            {tier.minPerOrder === 1 && (
                              <span className="text-[10px] font-extrabold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-md">
                                Single Booking Allowed
                              </span>
                            )}
                            {tier.minPerOrder && tier.minPerOrder > 1 && (
                              <span className="text-[10px] font-extrabold bg-amber-100 text-amber-900 px-2 py-0.5 rounded-md">
                                Min. {tier.minPerOrder} Students
                              </span>
                            )}
                            {tier.includesKit && (
                              <span className="text-[10px] font-extrabold bg-purple-100 text-purple-700 px-2 py-0.5 rounded-md">
                                Includes Kit
                              </span>
                            )}
                            {isLowStock && (
                              <span className="text-[10px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-md animate-pulse">
                                Only {tier.remainingStock} Left!
                              </span>
                            )}
                            {isSoldOut && (
                              <span className="text-[10px] font-bold bg-rose-100 text-rose-700 px-2 py-0.5 rounded-md">
                                Sold Out
                              </span>
                            )}
                          </div>
                          {tier.description && (
                            <p className="text-xs text-slate-500 leading-relaxed">
                              {tier.description}
                            </p>
                          )}
                        </div>

                        <div className="text-right flex-shrink-0">
                          <div className="text-base font-black text-slate-900">
                            {tier.price === 0 ? (
                              <span className="text-emerald-600">FREE</span>
                            ) : (
                              `₹${tier.price.toLocaleString('en-IN')}`
                            )}
                          </div>
                          <span className="text-[10px] text-slate-400">
                            {isSportsCourtEvent(event) ? 'per slot' : 'per student'}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Student Eligibility Requirement Notice */}
              {event.prerequisites && (
                <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-2xl bg-purple-50 border border-purple-200 text-xs">
                  <ShieldCheck className="w-4 h-4 text-purple-700 shrink-0 mt-0.5" />
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-purple-800 block">
                      Eligibility Requirement
                    </span>
                    <span className="font-bold text-slate-900">{event.prerequisites}</span>
                  </div>
                </div>
              )}

              {/* Booking Help Phone Banner */}
              {event.bookingHelpPhone && (
                <div className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl bg-blue-50 border border-blue-200 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                      <Phone className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-700 block">
                        Need Help in Booking?
                      </span>
                      <span className="font-black text-slate-900 text-xs">
                        Call / WhatsApp {event.bookingHelpPhone}
                      </span>
                    </div>
                  </div>
                  <a
                    href={`tel:${event.bookingHelpPhone.replace(/[^+\d]/g, '')}`}
                    className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] shrink-0 transition"
                  >
                    Call Now
                  </a>
                </div>
              )}

              {/* Quantity Counter (Respects selected tier's minPerOrder e.g. 1 for Single or 30 for Group Batch) */}
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-slate-800">
                        {isSportsCourtEvent(event)
                          ? 'Number of Court Slots'
                          : event.minBatchSize || selectedTier?.minPerOrder
                          ? 'Number of Students'
                          : 'Number of Attendees'}
                      </span>
                      {minBatchQuantity > 1 ? (
                        <span className="text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-300 px-2 py-0.5 rounded-md">
                          Min. Batch: {minBatchQuantity} Students
                        </span>
                      ) : selectedTier?.minPerOrder === 1 ? (
                        <span className="text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-md">
                          Single Booking (1–{maxOrderQuantity})
                        </span>
                      ) : null}
                    </div>
                    <span className="text-[11px] text-slate-500 block mt-0.5">
                      {isSportsCourtEvent(event)
                        ? `₹${effectiveUnitPrice.toLocaleString('en-IN')}/slot • Min ${minBatchQuantity}, Max ${maxOrderQuantity} slots`
                        : `₹${effectiveUnitPrice.toLocaleString('en-IN')}/student • Min ${minBatchQuantity}, Max ${maxOrderQuantity} ${event.minBatchSize ? 'students' : 'passes'}`}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-slate-300 shrink-0">
                    <button
                      type="button"
                      onClick={() => setQuantity(Math.max(minBatchQuantity, quantity - 1))}
                      disabled={quantity <= minBatchQuantity}
                      className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center disabled:opacity-30 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      min={minBatchQuantity}
                      max={maxOrderQuantity}
                      value={quantity}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        if (!Number.isNaN(val)) {
                          setQuantity(Math.min(maxOrderQuantity, Math.max(minBatchQuantity, val)));
                        }
                      }}
                      className="w-12 text-center font-bold text-sm text-slate-900 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setQuantity(Math.min(maxOrderQuantity, quantity + 1))}
                      disabled={quantity >= maxOrderQuantity}
                      className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center disabled:opacity-30 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {event.refreshmentsIncluded && (
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-900 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-xl">
                    <Utensils className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>{event.refreshmentsIncluded}</span>
                  </div>
                )}

                {event.includedGuideRatio && (
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl">
                    <Users className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>{event.includedGuideRatio}</span>
                  </div>
                )}
              </div>

              {/* Solo vs Accompanying Parent / Extra Person Pricing Selector */}
              {accompanyingParentUnitFee > 0 && (
                <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-xs font-bold text-slate-900 block">
                        {event.accompanyingParentLabel || 'Accompanying Parent / Extra Person'}
                      </span>
                      <span className="text-[11px] text-slate-500 block mt-0.5">
                        {accompanyingParentCount === 0
                          ? 'Solo booking — normal rate applies (₹0 extra).'
                          : `+₹${accompanyingParentUnitFee} × ${accompanyingParentCount} accompanying person${accompanyingParentCount > 1 ? 's' : ''}`}
                      </span>
                    </div>
                    <span className="text-xs font-bold text-emerald-700 tabular-nums shrink-0">
                      {accompanyingParentCount === 0 ? 'Normal Rate' : `+₹${accompanyingParentTotal.toLocaleString('en-IN')}`}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200">
                      <button
                        type="button"
                        onClick={() => setAccompanyingParentCount(0)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                          accompanyingParentCount === 0
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Solo (Normal)
                      </button>
                      <button
                        type="button"
                        onClick={() => setAccompanyingParentCount((c) => Math.max(1, c))}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                          accompanyingParentCount > 0
                            ? 'bg-white text-emerald-800 shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        + Parent / Guest
                      </button>
                    </div>

                    {accompanyingParentCount > 0 && (
                      <div className="flex items-center gap-1.5 bg-slate-50 p-1 rounded-xl border border-slate-300 shrink-0">
                        <button
                          type="button"
                          onClick={() => setAccompanyingParentCount((c) => Math.max(0, c - 1))}
                          className="w-7 h-7 rounded-lg bg-white hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
                          aria-label="Decrease accompanying persons"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-8 text-center font-bold text-sm text-slate-900 tabular-nums">
                          {accompanyingParentCount}
                        </span>
                        <button
                          type="button"
                          onClick={() => setAccompanyingParentCount((c) => Math.min(6, c + 1))}
                          className="w-7 h-7 rounded-lg bg-white hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
                          aria-label="Increase accompanying persons"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Transport Opt-Out Discount Option (-₹400/student if transport not required) */}
              {event.transportOptOutDiscount && event.transportOptOutDiscount > 0 && (
                <div className={`p-3.5 rounded-2xl border-2 transition ${
                  transportOptedOut
                    ? 'border-emerald-500 bg-emerald-50/70'
                    : 'border-slate-200 bg-white'
                }`}>
                  <label className="flex items-start justify-between gap-3 cursor-pointer select-none">
                    <div className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={transportOptedOut}
                        onChange={(e) => setTransportOptedOut(e.target.checked)}
                        className="mt-0.5 w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                      />
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Bus className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          <span className="text-xs font-extrabold text-slate-900">
                            Transport Not Required (Reduce ₹{event.transportOptOutDiscount}/student)
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          Base price ₹{unitPrice}/student includes Bangalore transport. Check this if your school/group arranges its own transport — reduces rate to <strong>₹{Math.max(0, unitPrice - event.transportOptOutDiscount)}/student</strong>.
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-black text-emerald-700 shrink-0 whitespace-nowrap">
                      {transportOptedOut
                        ? `-₹${(event.transportOptOutDiscount * quantity).toLocaleString('en-IN')}`
                        : `-₹${event.transportOptOutDiscount}/kid`}
                    </span>
                  </label>
                </div>
              )}

              {/* Event Add-Ons Section (ISO Food, Extra Tour Guides, Admin Custom Add-Ons) */}
              {allEventAddOns.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-orange-500" />
                      Optional Add-Ons &amp; Upgrades
                    </span>
                    {addOnsSubtotal !== 0 && (
                      <span className="text-xs font-black text-orange-700">
                        {addOnsSubtotal >= 0 ? `+₹${addOnsSubtotal.toLocaleString('en-IN')}` : `-₹${Math.abs(addOnsSubtotal).toLocaleString('en-IN')}`}
                      </span>
                    )}
                  </div>

                  <div className="space-y-2">
                    {allEventAddOns.map((addon) => {
                      const count = addOnQuantities[addon.id] || 0;
                      const isSelected = count > 0;
                      const isPerUnit = addon.chargeType === 'per_unit';
                      const lineTotal = addon.chargeType === 'per_student'
                        ? addon.price * quantity
                        : addon.chargeType === 'flat'
                        ? addon.price
                        : addon.price * Math.max(1, count);

                      return (
                        <div
                          key={addon.id}
                          className={`p-3.5 rounded-2xl border-2 transition ${
                            isSelected
                              ? 'border-orange-400 bg-orange-50/50'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-2.5 min-w-0">
                              {!isPerUnit && (
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={(e) => {
                                    setAddOnQuantities(prev => ({
                                      ...prev,
                                      [addon.id]: e.target.checked ? 1 : 0
                                    }));
                                  }}
                                  className="mt-0.5 w-4 h-4 rounded text-orange-600 focus:ring-orange-500 cursor-pointer shrink-0"
                                />
                              )}
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-xs font-extrabold text-slate-900">
                                    {addon.name}
                                  </span>
                                  {addon.badge && (
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-200">
                                      {addon.badge}
                                    </span>
                                  )}
                                  {addon.isAdminCustom && (
                                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-indigo-100 text-indigo-800">
                                      Custom
                                    </span>
                                  )}
                                </div>
                                {addon.description && (
                                  <p className="text-[11px] text-slate-600 leading-relaxed">
                                    {addon.description}
                                  </p>
                                )}
                                {addon.recommendedNote && (
                                  <p className="text-[10px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200/80 px-2 py-1 rounded-lg inline-block mt-1">
                                    {addon.recommendedNote}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="text-right shrink-0 flex flex-col items-end gap-1.5">
                              <div className={`text-xs font-black whitespace-nowrap ${addon.price < 0 ? 'text-emerald-700' : 'text-slate-900'}`}>
                                {addon.price >= 0 ? `+₹${addon.price}` : `-₹${Math.abs(addon.price)}`}
                                <span className="text-[10px] font-semibold text-slate-500 block">
                                  {addon.chargeType === 'per_student'
                                    ? 'per student'
                                    : addon.chargeType === 'flat'
                                    ? 'flat charge'
                                    : `per ${addon.unitLabel || 'unit'}`}
                                </span>
                              </div>

                              {isPerUnit ? (
                                count === 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => setAddOnQuantities(prev => ({ ...prev, [addon.id]: 1 }))}
                                    className="px-2.5 py-1 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-[11px] font-bold transition cursor-pointer"
                                  >
                                    + Add
                                  </button>
                                ) : (
                                  <div className="flex items-center gap-1.5 bg-white p-0.5 rounded-lg border border-orange-300">
                                    <button
                                      type="button"
                                      onClick={() => setAddOnQuantities(prev => ({ ...prev, [addon.id]: Math.max(0, count - 1) }))}
                                      className="w-6 h-6 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
                                    >
                                      <Minus className="w-3 h-3" />
                                    </button>
                                    <span className="w-6 text-center text-xs font-black text-slate-900">{count}</span>
                                    <button
                                      type="button"
                                      onClick={() => setAddOnQuantities(prev => ({ ...prev, [addon.id]: count + 1 }))}
                                      className="w-6 h-6 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
                                    >
                                      <Plus className="w-3 h-3" />
                                    </button>
                                  </div>
                                )
                              ) : isSelected ? (
                                <span className="text-[11px] font-extrabold text-orange-700 whitespace-nowrap">
                                  {lineTotal >= 0 ? `+₹${lineTotal.toLocaleString('en-IN')}` : `-₹${Math.abs(lineTotal).toLocaleString('en-IN')}`}
                                </span>
                              ) : null}

                              {isPerUnit && isSelected && (
                                <span className="text-[10px] font-extrabold text-orange-700 whitespace-nowrap">
                                  Total: {lineTotal >= 0 ? `+₹${lineTotal.toLocaleString('en-IN')}` : `-₹${Math.abs(lineTotal).toLocaleString('en-IN')}`}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Admin-Only Custom Add-Ons Creator & Manager */}
              <AdminEventAddOnsManager
                eventId={event.id}
                eventTitle={event.title}
                userProfile={userProfile}
                customAddOns={customAddOns}
                onAddOnsUpdated={(updated) => setCustomAddOns(updated)}
                compact
              />

              {/* Event Host Refreshments & Menu Pre-order (only shown when host configured menu items or non-court/non-class events) */}
              {((event.menuItems && event.menuItems.length > 0) || (!isCourtBooking && getGatheringSubCategory(event) !== 'classes')) && (
                <EventMenuComponent
                  eventId={event.id}
                  eventTitle={event.title}
                  initialMenuItems={event.menuItems}
                  isHost={userProfile?.id === (event as any).hostId || userProfile?.parentName === event.hostName}
                  selectedItems={selectedMenuItems}
                  onCartChange={(items) => handleSelectedMenuItemsChange(items)}
                />
              )}

              {/* Promo Code & Google Pay Rewards Input */}
              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-2.5">
                <form onSubmit={handleApplyPromo} className="flex gap-2">
                  <div className="relative flex-1">
                    <Tag className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
                    <input
                      type="text"
                      value={promoCode}
                      onChange={(e) => setPromoCode(e.target.value)}
                      placeholder="Promo or Google Pay reward code (e.g. GPAY150)"
                      className="w-full text-xs pl-8 pr-3 py-2 bg-white rounded-xl border border-slate-300 focus:outline-none focus:ring-1 focus:ring-orange-500 uppercase font-mono"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isValidatingPromo}
                    className="px-4 py-2 bg-slate-900 text-white text-xs font-bold rounded-xl hover:bg-slate-800 transition-colors disabled:opacity-60"
                  >
                    {isValidatingPromo ? 'Checking...' : 'Apply'}
                  </button>
                </form>

                {appliedCoupon && (
                  <div className="flex items-center justify-between text-xs bg-emerald-50 text-emerald-800 p-2 rounded-xl border border-emerald-200">
                    <span className="font-bold">🎉 {appliedCoupon.code} applied! (-₹{discountAmount})</span>
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedCoupon(null);
                        setPromoCode('');
                      }}
                      className="text-emerald-900 hover:underline font-bold text-[11px]"
                    >
                      Remove
                    </button>
                  </div>
                )}
                {promoError && (
                  <p className="text-xs text-rose-600 font-medium">{promoError}</p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setStep('attendee_info')}
                className="w-full py-3.5 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-sm shadow-md shadow-orange-600/20 flex items-center justify-center gap-2 transition-colors"
              >
                <span>Continue to Checkout (₹{discountedSubtotal.toLocaleString('en-IN')})</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* STEP 2: Attendee Details Form */}
          {step === 'attendee_info' && (
            <div className="space-y-4">
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Primary Parent / Buyer Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    placeholder="e.g. Priya Sharma"
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-orange-500 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Email Address (For Pass) *
                    </label>
                    <input
                      type="email"
                      required
                      value={buyerEmail}
                      onChange={(e) => setBuyerEmail(e.target.value)}
                      placeholder="parent@gmail.com"
                      className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-orange-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      WhatsApp Mobile Number *
                    </label>
                    <input
                      type="tel"
                      required
                      value={buyerPhone}
                      onChange={(e) => setBuyerPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-orange-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Attending Child's Name
                    </label>
                    <input
                      type="text"
                      value={childName}
                      onChange={(e) => setChildName(e.target.value)}
                      placeholder="e.g. Aarav"
                      className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-orange-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Player / Child&apos;s Age (Years){event.minAge ? ` · Min ${event.minAge}` : ''}
                    </label>
                    <input
                      type="number"
                      min={event.minAge || 1}
                      max={99}
                      value={childAge}
                      onChange={(e) => setChildAge(Number(e.target.value))}
                      className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Special Requirements or Allergies (Optional)
                  </label>
                  <input
                    type="text"
                    value={specialNotes}
                    onChange={(e) => setSpecialNotes(e.target.value)}
                    placeholder="e.g. Peanut allergy, wheelchair access, booster seat"
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-orange-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Order Summary Receipt Box */}
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-xs space-y-2">
                <span className="font-bold text-slate-800 uppercase tracking-wider text-[10px] block">
                  Order Summary
                </span>
                <div className="flex justify-between text-slate-600">
                  <span>{selectedTier.name} × {quantity}</span>
                  <span className="font-semibold text-slate-800">₹{ticketsSubtotal.toLocaleString('en-IN')}</span>
                </div>

                {isCourtBooking && (
                  <div className="flex justify-between text-slate-600">
                    <span>Number of Players</span>
                    <span className="font-semibold text-slate-800 tabular-nums">
                      {playerCount} {playerCount === 1 ? 'Player' : 'Players'}
                    </span>
                  </div>
                )}

                {accompanyingParentCount > 0 && accompanyingParentTotal > 0 && (
                  <div className="flex justify-between text-slate-800 bg-emerald-50/70 px-2.5 py-1.5 rounded-lg border border-emerald-200/70">
                    <span className="font-semibold">
                      {event.accompanyingParentLabel || 'Accompanying Parent'} (₹{accompanyingParentUnitFee} × {accompanyingParentCount})
                    </span>
                    <span className="font-bold tabular-nums">+₹{accompanyingParentTotal.toLocaleString('en-IN')}</span>
                  </div>
                )}

                {transportOptedOut && transportDiscountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700 bg-emerald-50/80 px-2 py-1 rounded-lg border border-emerald-200/70">
                    <span className="font-semibold">
                      Transport Not Required (-₹{event.transportOptOutDiscount} × {quantity})
                    </span>
                    <span className="font-bold">-₹{transportDiscountAmount.toLocaleString('en-IN')}</span>
                  </div>
                )}

                {selectedAddOns.length > 0 && (
                  <div className="space-y-1 bg-orange-50/70 px-2.5 py-2 rounded-xl border border-orange-200/70">
                    <span className="text-[10px] font-black uppercase tracking-wider text-orange-900 block">
                      Selected Add-Ons
                    </span>
                    {selectedAddOns.map((a) => (
                      <div key={a.id} className="flex justify-between text-orange-950">
                        <span>
                          {a.name}{' '}
                          {a.chargeType === 'per_student'
                            ? `(₹${a.price} × ${a.quantity})`
                            : a.chargeType === 'per_unit'
                            ? `(× ${a.quantity} ${a.unitLabel || 'unit'})`
                            : '(Flat)'}
                        </span>
                        <span className="font-bold">
                          {a.lineTotal >= 0
                            ? `+₹${a.lineTotal.toLocaleString('en-IN')}`
                            : `-₹${Math.abs(a.lineTotal).toLocaleString('en-IN')}`}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {menuSubtotal > 0 && (
                  <div className="flex justify-between text-amber-800 bg-amber-50/80 px-2 py-1 rounded-lg border border-amber-200/60">
                    <span className="flex items-center gap-1 font-semibold">
                      <Utensils className="w-3 h-3 text-amber-600" />
                      Pre-ordered Menu ({selectedMenuItems.reduce((a, b) => a + b.quantity, 0)} items)
                    </span>
                    <span className="font-bold">+₹{menuSubtotal}</span>
                  </div>
                )}

                {discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount ({appliedCoupon?.code})</span>
                    <span className="font-bold">-₹{discountAmount}</span>
                  </div>
                )}
                {convenienceFee > 0 ? (
                  <div className="flex justify-between text-slate-700 text-[11px] font-semibold bg-slate-100/90 px-2 py-1.5 rounded-lg border border-slate-200">
                    <span>Platform &amp; Payment Gateway Charges ({platformGatewayFeePercent}%)</span>
                    <span className="font-bold text-slate-900">+₹{convenienceFee.toLocaleString('en-IN')}</span>
                  </div>
                ) : (
                  <div className="flex justify-between text-emerald-700 text-[11px] font-semibold">
                    <span>App Charges / Convenience Fee</span>
                    <span className="font-bold">FREE (₹0)</span>
                  </div>
                )}
                <div className="border-t border-slate-200 pt-2 flex justify-between items-center text-sm">
                  <span className="font-bold text-slate-900">Total Order Amount:</span>
                  <span className="font-black text-slate-900 text-base">₹{finalTotal.toLocaleString('en-IN')}</span>
                </div>

                {/* Exclusive Google Wallet Pass Notice */}
                <div className="mt-2.5 pt-2.5 border-t border-slate-200/80 bg-slate-50 p-3 rounded-2xl border border-slate-200 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-slate-800">
                    <Wallet className="w-4 h-4 text-slate-900 shrink-0" />
                    <span className="font-semibold">
                      Google Wallet pass ready immediately after booking
                    </span>
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider bg-slate-900 text-white px-2 py-0.5 rounded-full shrink-0">
                    Google Wallet
                  </span>
                </div>

                {/* Final Net Payable Online */}
                <div className="pt-2 flex justify-between items-center text-sm font-bold border-t border-slate-100">
                  <div>
                    <span className="text-slate-900 block">Total Payable:</span>
                    <span className="text-[10px] text-slate-400 font-normal">
                      Google Pay / UPI, Cards &amp; NetBanking
                    </span>
                  </div>
                  <span className="font-black text-orange-600 text-lg">
                    ₹{remainingOnlinePayable}
                  </span>
                </div>
              </div>

              {paymentError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{paymentError}</span>
                </div>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setStep('tier_selection')}
                  disabled={isPaymentLoading}
                  className="py-3 px-4 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={handleProceedToPayment}
                  disabled={isPaymentLoading}
                  className="flex-1 py-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs shadow-md shadow-orange-600/20 flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {isPaymentLoading ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      <span>Processing Secure Payment...</span>
                    </>
                  ) : remainingOnlinePayable === 0 ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{walletDeduction > 0 ? `Confirm & Pay ₹${walletDeduction} with Wallet` : 'Confirm Free Registration'}</span>
                    </>
                  ) : (
                    <>
                      <CreditCard className="w-4 h-4" />
                      <span>
                        {walletDeduction > 0 
                          ? `Pay Remaining ₹${remainingOnlinePayable} via Cards / UPI (₹${walletDeduction} via Wallet)` 
                          : `Pay ₹${finalTotal} via Debit / Credit Card, NetBanking, UPI`}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: Payment Processing Indicator */}
          {step === 'payment_processing' && (
            <div className="py-10 text-center space-y-3 animate-fadeIn">
              <div className="w-14 h-14 rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center mx-auto animate-pulse">
                <CreditCard className="w-7 h-7" />
              </div>
              <h4 className="font-black text-slate-900 text-base">
                Connecting to Secure Payment Gateway...
              </h4>
              <p className="text-xs text-slate-500">
                Securing ₹{remainingOnlinePayable} transaction with bank-grade 256-bit SSL encryption.
                {walletDeduction > 0 && (
                  <span className="block text-[11px] text-emerald-700 font-semibold mt-1">
                    (₹{walletDeduction} already deducted from Vernunt Wallet)
                  </span>
                )}
              </p>
              <div className="flex items-center justify-center gap-2 pt-2">
                <div className="w-2 h-2 rounded-full bg-orange-500 animate-bounce"></div>
                <div className="w-2 h-2 rounded-full bg-amber-500 animate-bounce delay-100"></div>
                <div className="w-2 h-2 rounded-full bg-emerald-500 animate-bounce delay-200"></div>
              </div>
            </div>
          )}

          {step === 'otp_verify' && (
            <div className="space-y-4 animate-fadeIn">
              <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 text-center space-y-1 text-xs">
                <span className="font-bold text-blue-900 block">Bank 3D Secure OTP</span>
                <p className="text-blue-700">
                  Enter the 6-digit OTP sent to {buyerPhone} to confirm ₹{remainingOnlinePayable} payment.
                </p>
                {walletDeduction > 0 && (
                  <p className="text-[11px] text-emerald-800 font-semibold">
                    (₹{walletDeduction} deducted from your Vernunt Wallet balance)
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <input
                  type="text"
                  maxLength={6}
                  value={otpValue}
                  onChange={(e) => setOtpValue(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter 6-Digit OTP"
                  className="w-full text-center tracking-widest text-lg font-mono font-bold p-3 rounded-xl border border-slate-300 focus:ring-2 focus:ring-orange-500 focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => finalizeOrder(
                  'CF_PAY_' + Date.now().toString().slice(-8),
                  walletDeduction,
                  remainingOnlinePayable,
                  walletDeduction > 0 ? 'Hybrid' : 'OnlineGateway'
                )}
                className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md shadow-emerald-600/20 transition-colors"
              >
                Verify & Generate E-Ticket
              </button>
            </div>
          )}

          {/* STEP 4: Confirmed & Issued */}
          {step === 'confirmed' && createdBooking && (
            <div className="text-center py-6 space-y-4 animate-fadeIn">
              <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h4 className="text-lg font-black text-slate-900">
                  Booking Confirmed! 🎉
                </h4>
                <p className="text-xs text-slate-500">
                  Your admission pass <span className="font-mono font-bold text-slate-800">{createdBooking.ticketNumber}</span> has been issued.
                </p>
              </div>

              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-xs text-left space-y-1.5">
                <div><strong>Event:</strong> {createdBooking.itemTitle}</div>
                <div><strong>Date & Time:</strong> {createdBooking.dateStr} at {createdBooking.timeSelected}</div>
                <div><strong>Attendee:</strong> {createdBooking.childName || createdBooking.buyerName}</div>
                <div><strong>Pass Tier:</strong> {createdBooking.ticketTierName} (Qty: {createdBooking.quantity})</div>
                {createdBooking.transportOptedOut && createdBooking.transportDiscountAmount ? (
                  <div className="text-emerald-800">
                    <strong>Transport:</strong> Own Transport Selected (-₹{createdBooking.transportDiscountAmount.toLocaleString('en-IN')})
                  </div>
                ) : null}
                {createdBooking.selectedAddOns && createdBooking.selectedAddOns.length > 0 && (
                  <div className="pt-1 border-t border-slate-200 text-orange-950">
                    <strong>Selected Add-Ons:</strong>
                    <ul className="list-disc list-inside mt-0.5 space-y-0.5 text-[11px] text-slate-700">
                      {createdBooking.selectedAddOns.map(a => (
                        <li key={a.id}>
                          {a.name} ({a.chargeType === 'flat' ? 'Flat' : `× ${a.quantity}`}) — {a.lineTotal >= 0 ? `+₹${a.lineTotal.toLocaleString('en-IN')}` : `-₹${Math.abs(a.lineTotal).toLocaleString('en-IN')}`}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {createdBooking.selectedMenuItems && createdBooking.selectedMenuItems.length > 0 && (
                  <div className="pt-1 border-t border-slate-200 text-amber-900">
                    <strong>Pre-ordered Refreshments:</strong>
                    <ul className="list-disc list-inside mt-0.5 space-y-0.5 text-[11px] text-slate-700">
                      {createdBooking.selectedMenuItems.map(m => (
                        <li key={m.id}>{m.name} × {m.quantity} (₹{m.price * m.quantity})</li>
                      ))}
                    </ul>
                  </div>
                )}
                {createdBooking.walletAmountUsed ? (
                  <div className="pt-1 border-t border-slate-200 text-[11px] text-slate-600">
                    <span>Payment Mode: </span>
                    <strong className="text-slate-900">
                      {createdBooking.paymentMethodUsed === 'Hybrid' 
                        ? `Hybrid (₹${createdBooking.walletAmountUsed} Wallet + ₹${createdBooking.onlineAmountPaid} Online)`
                        : 'Vernunt Wallet (₹' + createdBooking.walletAmountUsed + ')'}
                    </strong>
                  </div>
                ) : null}
              </div>

              {/* Automated Email & SMS delivery badge */}
              <div className="bg-emerald-50/80 border border-emerald-200/90 rounded-2xl p-3.5 text-xs text-left space-y-2">
                <div className="flex items-center gap-2 text-emerald-900 font-bold">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Instant Notifications Dispatched:</span>
                </div>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                  <div className="flex items-center gap-2 bg-white/90 p-2 rounded-xl border border-emerald-100 shadow-2xs">
                    <Mail className="w-4 h-4 text-orange-500 shrink-0" />
                    <div className="min-w-0">
                      <span className="font-bold text-slate-800 block">E-Ticket & QR Email</span>
                      <span className="text-slate-500 truncate block">{createdBooking.buyerEmail}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 bg-white/90 p-2 rounded-xl border border-emerald-100 shadow-2xs">
                    <Phone className="w-4 h-4 text-blue-500 shrink-0" />
                    <div className="min-w-0">
                      <span className="font-bold text-slate-800 block">Gate SMS & Link</span>
                      <span className="text-slate-500 truncate block">{createdBooking.buyerPhone || buyerPhone}</span>
                    </div>
                  </div>
                </div>

                <p className="text-[10px] text-emerald-800 font-medium">
                  ✓ Full admission receipt, QR check-in code, and calendar reminders sent.
                </p>
              </div>

              {onShare && (
                <button
                  type="button"
                  id="btn-confirmed-share-event"
                  onClick={() => onShare(event)}
                  className="w-full py-3 rounded-2xl bg-gradient-to-r from-orange-500 to-rose-500 hover:from-orange-600 hover:to-rose-600 text-white font-black text-xs shadow-md transition flex items-center justify-center gap-2 cursor-pointer active:scale-98"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Invite Friends &amp; Share Event on WhatsApp / Social</span>
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="w-full py-3.5 rounded-2xl bg-slate-900 text-white font-bold text-sm hover:bg-slate-800 transition-colors"
              >
                View My E-Ticket Pass
              </button>
            </div>
          )}

        </div>

      </div>
    </div>
  );
}
