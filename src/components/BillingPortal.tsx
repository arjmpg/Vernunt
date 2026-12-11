import React, { useState, useEffect } from 'react';
import { Sparkles, Check, CreditCard, ShieldCheck, Gift, Calendar, User, Zap, Hourglass } from 'lucide-react';
import { ChildProfile, SubscriptionPlan } from '../types.ts';
import { doc, setDoc, onSnapshot } from 'firebase/firestore';
import { db, auth } from '../utils/firebase.ts';
import confetti from 'canvas-confetti';
import { openRazorpayCheckout } from '../utils/razorpayCheckout.ts';
import { dispatchEmailNotification } from '../utils/firebaseEmailAuth.ts';

interface BillingPortalProps {
  userProfile: ChildProfile | null;
  onUpdateUserProfile: (updated: ChildProfile) => void;
  onNavigateToReferrals?: () => void;
}

export default function BillingPortal({ userProfile, onUpdateUserProfile, onNavigateToReferrals }: BillingPortalProps) {
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // --- COUPON REDEMPTION STATES ---
  const [couponCodeInput, setCouponCodeInput] = useState('');
  const [isRedeemingCoupon, setIsRedeemingCoupon] = useState(false);
  const [couponSuccessMsg, setCouponSuccessMsg] = useState<string | null>(null);
  const [couponErrorMsg, setCouponErrorMsg] = useState<string | null>(null);

  const defaultPlans: SubscriptionPlan[] = [
    {
      id: 'yearly',
      title: 'Annual Full Golden Year Pass',
      price: 2499,
      period: '12 Months',
      popular: true,
      saving: '₹2,499/year or FREE with 1 Referral',
      color: 'border-orange-500',
      durationDays: 365,
      description: 'Complete year-round coverage for optimal Bangalore neighborhood playdates, daycare access, and community classes.',
      capabilities: [
        '✨ **Full App Usage** for 1 Full Year (365 Days)',
        'Unlimited verified playmate companion chats',
        'Direct booking access for daycares & playhomes',
        'Free bookings for non-paid classes & events',
        '🔐 Full view of Specialist & Educator Portfolios',
        '🥇 Bonus: **60** Contact Unlock Credits included',
        '🎁 **Tip**: Unlock this 100% FREE by referring 1 parent friend!'
      ]
    },
    {
      id: 'quarterly',
      title: 'Tri-Active Pass',
      price: 799,
      period: '3 Months',
      popular: false,
      saving: 'Save 15%',
      color: 'border-amber-400',
      durationDays: 90,
      description: 'Ideal seasonal pass for early childhood growth friends & weekend workshops.',
      capabilities: [
        'Unlimited companion playdate chats',
        'Direct daycares & playhomes discovery',
        'Free bookings for non-paid classes & events',
        '🔐 Access to Professional Portfolios',
        '🥇 Bonus: **15** Contact Unlock Credits included'
      ]
    },
    {
      id: 'monthly',
      title: 'Monthly Pass',
      price: 299,
      period: '1 Month',
      popular: false,
      saving: null,
      color: 'border-slate-200',
      durationDays: 30,
      description: 'Flexible monthly renewal pass for active family connection.',
      capabilities: [
        'Unlimited companion playdate chats',
        'Daycares & weekend workshops booking',
        '🔐 Access to Professional Portfolios',
        '🥇 Bonus: **5** Contact Unlock Credits included'
      ]
    }
  ];

  const [plans, setPlans] = useState<SubscriptionPlan[]>(() => {
    const cached = localStorage.getItem('vernunt_sub_plans');
    return cached ? JSON.parse(cached) : defaultPlans;
  });

  useEffect(() => {
    let unsub: (() => void) | undefined;
    try {
      unsub = onSnapshot(doc(db, 'subscription_config', 'plans'), (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          if (data && Array.isArray(data.plans) && data.plans.length > 0) {
            setPlans(data.plans);
            localStorage.setItem('vernunt_sub_plans', JSON.stringify(data.plans));
          }
        }
      }, (err) => {
        console.warn('[Billing Plans Sync] Offline/fallback note:', err?.message || err);
      });
    } catch (e) {
      console.warn('[Billing Plans Sync] Init error:', e);
    }
    return () => {
      if (unsub) unsub();
    };
  }, []);

  const handleSubscribe = async (plan: any) => {
    setLoadingPlan(plan.id);
    setErrorMessage(null);

    try {
      // 1. If Plan is Free (₹0 or promotional zero-cost set by admin), activate instantly without payment gateway
      if (!plan.price || Number(plan.price) <= 0) {
        const today = new Date();
        const expiryDate = new Date(today);
        expiryDate.setDate(today.getDate() + (plan.durationDays || 30));

        const bonusCredits = Math.max(1, Math.round(((plan.durationDays || 30) / 30) * 5));

        const baseProfile: ChildProfile = userProfile ? { ...userProfile } : {
          id: auth.currentUser?.uid || 'user-parent-me',
          parentName: auth.currentUser?.displayName || 'Parent Member',
          childName: 'My Child',
          childAge: 5,
          interests: ['Outdoor Play', 'Art & Crafts', 'Social Games'],
          playStyle: 'Social & Active',
          gradeLevel: 'Kindergarten',
          location: 'Bangalore, India',
          photoUrl: auth.currentUser?.photoURL || 'https://images.unsplash.com/photo-1544717305-2782549b5136?w=150&auto=format&fit=crop&q=80',
          aadhaarVerified: true,
          verificationStatus: 'verified',
          email: auth.currentUser?.email || 'parent@vernunt.com',
          phoneNumber: '+91 98765 43210'
        };

        const updatedProfile: ChildProfile = {
          ...baseProfile,
          subscriptionActive: true,
          subscriptionPlan: plan.id as any,
          subscriptionExpiryDate: expiryDate.toISOString().split('T')[0],
          contactViewCredits: (baseProfile.contactViewCredits || 0) + bonusCredits,
        };

        // Persist locally in React state
        onUpdateUserProfile(updatedProfile);
        try {
          localStorage.setItem('vernunt_user_profile', JSON.stringify(updatedProfile));
        } catch (e) {
          console.warn("Storage note:", e);
        }

        // Persist in Firestore
        if (auth.currentUser) {
          try {
            const userRef = doc(db, 'users', auth.currentUser.uid);
            await setDoc(userRef, updatedProfile, { merge: true });
          } catch (dbErr) {
            console.warn("Firestore user sync note:", dbErr);
          }
        }

        // Fire celebration confetti!
        confetti({
          particleCount: 150,
          spread: 80,
          colors: ['#f59e0b', '#10b981', '#3b82f6', '#ec4899']
        });

        const freeRecipient = updatedProfile.email || auth.currentUser?.email;
        if (freeRecipient) {
          dispatchEmailNotification({
            toEmail: freeRecipient,
            subject: `👑 Vernunt VIP Plan Activated: ${plan.title}`,
            type: 'subscription_activated',
            details: {
              userName: updatedProfile.parentName || 'Parent Member',
              planTitle: plan.title,
              period: plan.period,
              expiryDate: expiryDate.toLocaleDateString('en-IN'),
              bonusCredits,
              amount: 0
            }
          }).catch(() => {});
        }

        setErrorMessage(null);
        setCouponSuccessMsg(`🎉 Free Subscription Activated! Welcome to Kids Connect Club. Your ${plan.title} (${plan.period}) is now ACTIVE until ${expiryDate.toLocaleDateString('en-IN')}.`);
        return;
      }

      if (!userProfile) {
        setErrorMessage("Please sign in or complete registration first before purchasing.");
        return;
      }

      // 2. Paid Plan (price > 0): Process via Verified Online Payment Gateway
      const activateConfirmedPlan = async (orderRef: string) => {
        const today = new Date();
        const expiryDate = new Date(today);
        expiryDate.setDate(today.getDate() + (plan.durationDays || 30));

        const bonusCredits = Math.max(1, Math.round(((plan.durationDays || 30) / 30) * 5));

        const updatedProfile: ChildProfile = {
          ...userProfile,
          subscriptionActive: true,
          subscriptionPlan: plan.id as any,
          subscriptionExpiryDate: expiryDate.toISOString().split('T')[0],
          contactViewCredits: (userProfile.contactViewCredits || 0) + bonusCredits,
        };

        onUpdateUserProfile(updatedProfile);

        if (auth.currentUser) {
          const userRef = doc(db, 'users', auth.currentUser.uid);
          await setDoc(userRef, updatedProfile, { merge: true });
        }

        confetti({
          particleCount: 150,
          spread: 80,
          colors: ['#f59e0b', '#10b981', '#3b82f6', '#ec4899']
        });

        const paidRecipient = updatedProfile.email || auth.currentUser?.email;
        if (paidRecipient) {
          dispatchEmailNotification({
            toEmail: paidRecipient,
            subject: `👑 Vernunt VIP Subscription Activated: ${plan.title}`,
            type: 'subscription_activated',
            details: {
              userName: updatedProfile.parentName || 'Parent Member',
              planTitle: plan.title,
              period: plan.period,
              expiryDate: expiryDate.toLocaleDateString('en-IN'),
              bonusCredits,
              amount: Number(plan.price),
              referenceId: orderRef
            }
          }).catch(() => {});

          dispatchEmailNotification({
            toEmail: paidRecipient,
            subject: `✅ Payment Received (₹${Number(plan.price).toLocaleString('en-IN')}) — ${plan.title}`,
            type: 'payment_paid',
            details: {
              userName: updatedProfile.parentName || 'Parent Member',
              itemTitle: `${plan.title} (${plan.period})`,
              amount: Number(plan.price),
              paymentMethod: 'Google Pay API Checkout',
              transactionId: orderRef
            }
          }).catch(() => {});
        }

        setCouponSuccessMsg(`🎉 Subscription Activated! Welcome to VIP Kids Connect Club (Ref: ${orderRef}). Active until ${expiryDate.toLocaleDateString('en-IN')}.`);
      };

      // Process via Live Bank-Verified Razorpay Checkout (Google Pay / UPI-First)
      const amountInPaise = Math.max(100, Math.round(Number(plan.price) * 100));
      const receiptId = `sub_rcpt_${Date.now().toString().slice(-8)}`;

      openRazorpayCheckout({
        amountInPaise,
        currency: 'INR',
        channel: 'vip',
        name: 'Vernunt VIP Club',
        description: `${plan.title} (${plan.period})`,
        receipt: receiptId,
        customer: {
          name: userProfile?.parentName || 'Parent Member',
          email: userProfile?.email || 'parent@vernunt.com',
          contact: userProfile?.phoneNumber || '9876543210',
        },
        notes: {
          plan_id: plan.id,
          plan_name: plan.title,
        },
        onSuccess: async (_verifyResult, paymentResponse) => {
          await activateConfirmedPlan(paymentResponse.razorpay_payment_id);
          setLoadingPlan(null);
        },
        onError: (err: any) => {
          console.error('[BillingPortal Razorpay Error]:', err);
          const errMsg = err?.description || err?.message || 'Payment cancelled or unsuccessful.';
          setErrorMessage(errMsg);
          const failRecipient = userProfile?.email || auth.currentUser?.email;
          if (failRecipient && !String(errMsg).toLowerCase().includes('cancel')) {
            dispatchEmailNotification({
              toEmail: failRecipient,
              subject: `⚠️ Subscription Payment Unsuccessful — ${plan.title}`,
              type: 'payment_failed',
              details: {
                userName: userProfile?.parentName || 'Parent Member',
                itemTitle: `${plan.title} (${plan.period})`,
                amount: Number(plan.price),
                reason: errMsg
              }
            }).catch(() => {});
          }
          setLoadingPlan(null);
        },
        onDismiss: () => {
          setLoadingPlan(null);
        }
      });
    } catch (err: any) {
      console.error("Subscription workflow failed:", err);
      setErrorMessage(err.message || "An unexpected error occurred during subscription activation.");
      setLoadingPlan(null);
    }
  };

  const remainingDays = () => {
    if (!userProfile?.subscriptionExpiryDate) return 0;
    const expiry = new Date(userProfile.subscriptionExpiryDate);
    const today = new Date();
    const diffTime = expiry.getTime() - today.getTime();
    return Math.max(0, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));
  };

  const handleRedeemCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = couponCodeInput.trim().toUpperCase();
    if (!cleanCode) {
      setCouponErrorMsg('Please enter a valid coupon code.');
      return;
    }

    if (!userProfile) {
      setCouponErrorMsg('Please sign in or complete your profile first.');
      return;
    }

    setIsRedeemingCoupon(true);
    setCouponErrorMsg(null);
    setCouponSuccessMsg(null);

    try {
      // 1. Retrieve coupons from localStorage admin store and system defaults
      let storedCoupons: any[] = [];
      try {
        const raw = localStorage.getItem('vernunt_admin_coupons');
        if (raw) storedCoupons = JSON.parse(raw);
      } catch {
        storedCoupons = [];
      }

      // Default system influencer & promo coupons
      const systemCoupons = [
        {
          code: 'INFLUENCER365',
          description: 'VIP Creator Access Pass',
          freeDurationDays: 365,
          grantPlan: 'yearly',
          bonusCredits: 60,
          isActive: true
        },
        {
          code: 'VIPMOM',
          description: 'Bangalore Mom Ambassador VIP Access',
          freeDurationDays: 365,
          grantPlan: 'yearly',
          bonusCredits: 60,
          isActive: true
        },
        {
          code: 'BANGALOREKIDS',
          description: 'Bangalore Community VIP Access',
          freeDurationDays: 365,
          grantPlan: 'yearly',
          bonusCredits: 60,
          isActive: true
        },
        {
          code: 'VERNUNT1YEAR',
          description: 'Platform VIP Access Pass',
          freeDurationDays: 365,
          grantPlan: 'yearly',
          bonusCredits: 60,
          isActive: true
        },
        {
          code: 'CREATORVIP',
          description: 'Verified Influencer Ambassador Pass',
          freeDurationDays: 365,
          grantPlan: 'yearly',
          bonusCredits: 100,
          isActive: true
        }
      ];

      const allCoupons = [...storedCoupons, ...systemCoupons];
      const matchedCoupon = allCoupons.find(c => (c.code || '').trim().toUpperCase() === cleanCode);

      if (!matchedCoupon) {
        throw new Error(`Coupon code "${cleanCode}" is invalid or does not exist.`);
      }

      if (matchedCoupon.isActive === false) {
        throw new Error(`Coupon code "${cleanCode}" has been paused or expired.`);
      }

      if (matchedCoupon.validUntil && new Date(matchedCoupon.validUntil) < new Date()) {
        throw new Error(`Coupon code "${cleanCode}" expired on ${matchedCoupon.validUntil}.`);
      }

      const freeDays = matchedCoupon.freeDurationDays || matchedCoupon.discountDurationDays || 365;
      const bonusCredits = matchedCoupon.bonusCredits || 60;

      // 2. Calculate new expiry
      const today = new Date();
      const expiryDate = new Date(today);
      expiryDate.setDate(today.getDate() + freeDays);

      const updatedProfile: ChildProfile = {
        ...userProfile,
        subscriptionActive: true,
        subscriptionPlan: (matchedCoupon.grantPlan as any) || 'yearly',
        subscriptionExpiryDate: expiryDate.toISOString().split('T')[0],
        contactViewCredits: (userProfile.contactViewCredits || 0) + bonusCredits,
        usedCouponCode: cleanCode
      };

      // 3. Persist locally and in Firestore
      onUpdateUserProfile(updatedProfile);

      if (auth.currentUser) {
        const userRef = doc(db, 'users', auth.currentUser.uid);
        await setDoc(userRef, updatedProfile, { merge: true });
      }

      // Update redemption count in admin store if applicable
      if (storedCoupons.length > 0) {
        const idx = storedCoupons.findIndex(c => (c.code || '').trim().toUpperCase() === cleanCode);
        if (idx !== -1) {
          storedCoupons[idx].timesRedeemed = (storedCoupons[idx].timesRedeemed || 0) + 1;
          if (!storedCoupons[idx].redeemedByUsers) storedCoupons[idx].redeemedByUsers = [];
          if (!storedCoupons[idx].redeemedByUsers.includes(userProfile.id)) {
            storedCoupons[idx].redeemedByUsers.push(userProfile.id);
          }
          localStorage.setItem('vernunt_admin_coupons', JSON.stringify(storedCoupons));
        }
      }

      // 4. Confetti & Success Feedback
      try {
        confetti({
          particleCount: 120,
          spread: 80,
          origin: { y: 0.6 }
        });
      } catch (confettiErr) {
        console.debug('Confetti animation bypassed', confettiErr);
      }

      const couponRecipient = updatedProfile.email || auth.currentUser?.email;
      if (couponRecipient) {
        dispatchEmailNotification({
          toEmail: couponRecipient,
          subject: `🎟️ VIP Pass Activated via Coupon ${cleanCode}`,
          type: 'subscription_activated',
          details: {
            userName: updatedProfile.parentName || 'Parent Member',
            planTitle: matchedCoupon.description || `VIP Pass (${cleanCode})`,
            period: `${freeDays} Days`,
            expiryDate: expiryDate.toLocaleDateString('en-IN'),
            bonusCredits,
            amount: 0,
            referenceId: cleanCode
          }
        }).catch(() => {});
      }

      setCouponSuccessMsg(`🎉 Success! Coupon "${cleanCode}" applied! You now have ${freeDays} Days of VIP Access for all app features!`);
      setCouponCodeInput('');
    } catch (err: any) {
      setCouponErrorMsg(err.message || 'Failed to apply coupon.');
    } finally {
      setIsRedeemingCoupon(false);
    }
  };

  return (
    <div id="billing-payment-portal" className="max-w-5xl mx-auto p-4 sm:p-6 lg:p-8 space-y-8 animate-fade-in">
      
      {/* Intro Banner */}
      <div id="billing-header-banner" className="bg-gradient-to-r from-slate-900 via-amber-950 to-slate-900 rounded-3xl p-6 sm:p-10 text-white relative overflow-hidden border border-amber-500/20 shadow-xl">
        <div className="absolute top-0 right-0 w-64 h-64 bg-amber-500/10 rounded-full blur-3xl"></div>
        <div className="absolute -bottom-10 left-12 w-48 h-48 bg-emerald-500/5 rounded-full blur-2xl"></div>

        <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
          <div className="space-y-3">
            <span className="bg-amber-500 text-slate-950 text-[10px] uppercase font-black px-3 py-1 rounded-full tracking-widest inline-flex items-center gap-1">
              <Sparkles className="w-3 h-3 fill-slate-950" /> Vernunt Premium Club
            </span>
            <h1 className="text-2xl sm:text-3xl font-serif font-black tracking-tight">Kids Playdate Connect Pass</h1>
            <p className="text-slate-300 text-xs sm:text-sm max-w-xl leading-relaxed">
              Unlock absolute playtime integration! Get access to secure companion list matching, premium chat badges, unlock hidden profiles, consult specialists, and join neighborhood classes for free.
            </p>
          </div>

          <div className="bg-white/10 backdrop-blur-md rounded-2xl p-5 border border-white/15 w-full md:w-auto min-w-[240px]">
            <p className="text-[10px] uppercase font-black text-amber-400 tracking-wider">Current Membership Mode</p>
            {userProfile?.subscriptionActive && remainingDays() > 0 ? (
              <div className="mt-1.5 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-lg font-serif font-black text-amber-200">👑 ACTIVE VIP</span>
                  <span className="text-[9px] bg-amber-500 text-slate-950 font-black px-2 py-0.5 rounded uppercase">
                    {userProfile.subscriptionPlan}
                  </span>
                </div>
                <div className="text-xs text-slate-350 space-y-0.5 font-mono">
                  <div className="flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-amber-400" />
                    <span>Expires: {userProfile.subscriptionExpiryDate}</span>
                  </div>
                  <div className="flex items-center gap-1 font-bold text-amber-200">
                    <Hourglass className="w-3.5 h-3.5" />
                    <span>{remainingDays()} Days remaining</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-1.5 space-y-1">
                <span className="text-lg font-serif font-bold text-slate-300 italic">No Active Subscription</span>
                <p className="text-[10px] text-slate-400">Join the VIP club to unlock unlimited early childhood play connections.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {errorMessage && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-2xl flex items-center gap-2">
          <span>⚠️ {errorMessage}</span>
        </div>
      )}

      {/* Refer & Get Free Subscription Hero Card */}
      <div id="referral-subscription-promo" className="bg-gradient-to-r from-amber-500/15 via-orange-500/20 to-amber-500/15 border-2 border-amber-400/90 rounded-3xl p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-5">
        <div className="flex items-center gap-4 text-left">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-2xl shrink-0 shadow-sm">
            🎁
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] uppercase font-black tracking-widest text-amber-900 bg-amber-200/80 px-2.5 py-0.5 rounded-full">
                Special Parent Reward
              </span>
              <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                100% Free
              </span>
            </div>
            <h3 className="text-base sm:text-lg font-black text-slate-900 font-serif mt-1">
              Refer &amp; Unlock Free Premium Membership!
            </h3>
            <p className="text-xs text-slate-600 font-medium mt-0.5">
              Invite 1 parent friend or playmate family to Vernunt. When they sign up, you both unlock complimentary Vernunt Premium Connect (worth ₹2,499) completely free!
            </p>
          </div>
        </div>
        {onNavigateToReferrals ? (
          <button
            type="button"
            id="btn-billing-go-to-referrals"
            onClick={onNavigateToReferrals}
            className="w-full sm:w-auto px-5 py-3 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white text-xs font-black rounded-2xl transition cursor-pointer shadow-md shadow-orange-500/20 shrink-0 flex items-center justify-center gap-2 active:scale-95"
          >
            <Gift className="w-4 h-4" />
            <span>Open Referral Portal</span>
          </button>
        ) : (
          <div className="w-full sm:w-auto px-4 py-2.5 bg-white border border-amber-300 text-amber-950 text-xs font-black rounded-2xl shrink-0 text-center">
            Referral Code: <span className="font-mono text-orange-600">{userProfile?.referralCode || 'VERNUNT2025'}</span>
          </div>
        )}
      </div>

      {/* Influencer & Admin Coupon Code Redemption Card */}
      <div id="coupon-redemption-card" className="bg-white border-2 border-dashed border-orange-300 rounded-3xl p-5 sm:p-6 shadow-sm space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 rounded-2xl bg-orange-100 text-orange-600 items-center justify-center text-lg shadow-xs">
              🎟️
            </span>
            <div>
              <h3 className="text-sm sm:text-base font-black text-slate-900 font-serif">
                Have an Influencer Partner or Admin Coupon Code?
              </h3>
              <p className="text-xs text-slate-500">
                Redeem your code for <strong className="text-orange-600">Complimentary VIP Access</strong> across the entire app.
              </p>
            </div>
          </div>
          <span className="text-[10px] uppercase font-bold text-orange-700 bg-orange-50 px-2.5 py-1 rounded-full border border-orange-200 w-fit">
            VIP Partner Pass
          </span>
        </div>

        <form onSubmit={handleRedeemCoupon} className="flex flex-col sm:flex-row items-stretch gap-2.5 pt-1">
          <div className="relative flex-1">
            <input
              type="text"
              id="input-coupon-code"
              value={couponCodeInput}
              onChange={(e) => setCouponCodeInput(e.target.value.toUpperCase())}
              placeholder="e.g. INFLUENCER365 / VIPMOM / BANGALOREKIDS"
              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 focus:border-orange-500 rounded-2xl text-xs font-mono font-bold tracking-wider uppercase outline-none focus:ring-2 focus:ring-orange-200 transition"
            />
          </div>
          <button
            type="submit"
            id="btn-redeem-coupon"
            disabled={isRedeemingCoupon || !couponCodeInput.trim()}
            className="px-6 py-3 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-black rounded-2xl transition cursor-pointer shadow-sm hover:shadow flex items-center justify-center gap-2 shrink-0"
          >
            {isRedeemingCoupon ? (
              <span>Validating...</span>
            ) : (
              <>
                <Zap className="w-4 h-4 text-amber-400" />
                <span>Apply VIP Code</span>
              </>
            )}
          </button>
        </form>

        {couponSuccessMsg && (
          <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-2xl text-xs font-semibold flex items-start gap-2 animate-fade-in">
            <span className="text-base">✅</span>
            <div className="space-y-1">
              <p>{couponSuccessMsg}</p>
              <p className="text-[10.5px] text-emerald-700 font-normal">
                * Note: App features and zero-cost activities are 100% free. If an event or class has third-party ticket charges set by hosts, you pay the organizer ticket fee with 0% platform surcharge.
              </p>
            </div>
          </div>
        )}

        {couponErrorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl text-xs font-semibold flex items-center gap-2 animate-fade-in">
            <span>⚠️</span>
            <span>{couponErrorMsg}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-slate-500">
          <span className="font-semibold text-slate-700">Quick Test Coupons:</span>
          {['INFLUENCER365', 'VIPMOM', 'BANGALOREKIDS', 'VERNUNT1YEAR'].map((quickCode) => (
            <button
              key={quickCode}
              type="button"
              onClick={() => {
                setCouponCodeInput(quickCode);
                setCouponErrorMsg(null);
                setCouponSuccessMsg(null);
              }}
              className="px-2.5 py-1 bg-slate-100 hover:bg-orange-50 hover:text-orange-700 hover:border-orange-300 border border-slate-200 rounded-lg font-mono font-bold transition cursor-pointer text-[10px]"
            >
              {quickCode}
            </button>
          ))}
        </div>
      </div>

      {/* Grid: 4 Pricing Packages */}
      <div className="space-y-4">
        <div className="text-center md:text-left">
          <h2 className="text-xl font-serif font-black text-slate-900 tracking-tight">Select Premium Playdate Plan</h2>
          <p className="text-xs text-slate-500 mt-1">Payments are protected with 256-bit bank encryption. Pay via Google Pay / UPI, Debit &amp; Credit Cards, NetBanking, with passes saved in Google Wallet.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {plans.map((plan) => {
            const isActivePlan = userProfile?.subscriptionActive && userProfile?.subscriptionPlan === plan.id && remainingDays() > 0;
            return (
              <div
                key={plan.id}
                className={`bg-white rounded-3xl p-6 border-2 relative flex flex-col justify-between transition-all duration-300 shadow-sm hover:shadow-lg ${
                  plan.popular ? 'ring-2 ring-orange-500 border-orange-500/20' : (plan.color || 'border-slate-200')
                } ${isActivePlan ? 'bg-amber-50/20 border-amber-400' : ''}`}
              >
                {plan.popular && (
                  <span className="absolute -top-3 left-1/2 transform -translate-x-1/2 bg-orange-500 text-white text-[9px] uppercase font-black px-3.5 py-1 rounded-full tracking-widest shadow-sm">
                    Most Popular
                  </span>
                )}
                {plan.saving && (
                  <span className="absolute top-4 right-4 bg-emerald-100 text-emerald-800 text-[9px] font-black px-2 py-0.5 rounded-lg uppercase">
                    {plan.saving}
                  </span>
                )}

                <div>
                  <h3 className="text-sm font-black text-slate-800 font-mono tracking-wide uppercase">{plan.title}</h3>
                  <div className="mt-4 flex items-baseline">
                    <span className="text-3xl font-black font-serif text-slate-900">₹{plan.price}</span>
                    <span className="text-xs text-slate-500 ml-1">/ {plan.period}</span>
                  </div>
                  {plan.durationDays >= 30 ? (
                    <p className="text-[10px] text-slate-400 mt-1">Equivalent to ₹{Math.round(plan.price / (plan.durationDays / 30))}/month</p>
                  ) : (
                    <p className="text-[10px] text-slate-400 mt-1">₹{Math.round(plan.price / (plan.durationDays || 1))}/day flexible pass</p>
                  )}
                  {plan.description && (
                    <p className="text-[10.5px] text-slate-500 italic mt-2 bg-slate-50/65 p-2 rounded-xl leading-relaxed border border-slate-100/50">{plan.description}</p>
                  )}

                  <div className="mt-6 space-y-2.5 border-t border-slate-100 pt-5 text-left">
                    {Array.isArray(plan.capabilities) ? (
                      plan.capabilities.map((cap: string, cIdx: number) => (
                        <div key={cIdx} className="flex items-start gap-2">
                          <Check className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                          <span className="text-[11px] text-slate-650 font-medium">{cap}</span>
                        </div>
                      ))
                    ) : (
                      <>
                        <div className="flex items-start gap-2">
                          <Check className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                          <span className="text-[11px] text-slate-650 font-medium">Unlimited companion playdate chats</span>
                        </div>
                        <div className="flex items-start gap-2">
                          <Check className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                          <span className="text-[11px] text-slate-650 font-medium">✨ **FREE** Bookings for non-paid classes</span>
                        </div>
                        <div className="flex items-start gap-2">
                          <Check className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                          <span className="text-[11px] text-slate-650 font-medium">🔐 **FREE** view of Professional Portfolios</span>
                        </div>
                        <div className="flex items-start gap-2">
                          <Check className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                          <span className="text-[11px] text-slate-650 font-medium">🥇 Bonus: **{ Math.max(1, Math.round(((plan.durationDays || 30) / 30) * 5)) }** Decrypt Credits included</span>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-8 pt-4">
                  {isActivePlan ? (
                    <div className="w-full py-2.5 bg-emerald-100/70 border border-emerald-300 text-emerald-800 text-xs font-black rounded-2xl text-center select-none flex items-center justify-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-600" /> Active Plan
                    </div>
                  ) : Number(plan.price) <= 0 ? (
                    <button
                      id={`pay-btn-${plan.id}`}
                      onClick={() => handleSubscribe(plan)}
                      disabled={loadingPlan !== null}
                      className="w-full py-2.5 rounded-2xl font-black text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white shadow-md shadow-emerald-500/20 active:scale-95 disabled:opacity-50"
                    >
                      {loadingPlan === plan.id ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                          Activating...
                        </>
                      ) : (
                        <>
                          <Zap className="w-3.5 h-3.5 fill-current text-amber-200" />
                          ⚡ Claim Free Plan (₹0)
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      id={`pay-btn-${plan.id}`}
                      onClick={() => handleSubscribe(plan)}
                      disabled={loadingPlan !== null}
                      className={`w-full py-2.5 rounded-2xl font-black text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                        plan.popular 
                          ? 'bg-orange-600 hover:bg-orange-700 text-white shadow-md shadow-orange-500/10' 
                          : 'bg-slate-900 hover:bg-slate-800 text-white'
                      } disabled:opacity-50`}
                    >
                      {loadingPlan === plan.id ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                          Processing...
                        </>
                      ) : (
                        <>
                          <CreditCard className="w-3.5 h-3.5" />
                          Subscribe {plan.period}
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Subscription Privilege Guidelines Rule 2 & 3 */}
      <div className="bg-slate-50 rounded-3xl p-6 sm:p-8 border border-slate-200">
        <h3 className="text-sm font-black text-slate-900 uppercase font-mono tracking-wider flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600" /> Vernunt Premium Playdate Policy Connect
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-4 text-xs text-slate-600 leading-relaxed text-left">
          <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-2xs space-y-2">
            <span className="text-[10px] font-black uppercase text-amber-600 font-mono">🌟 Rule #1: neighborhood Events & Classes</span>
            <p className="leading-relaxed">
              Your overall subscription allows you to book **all free community play events and kids development classes** without paying extra! If the event host organizes a specific **paid event/class/activity**, you can still easily join by paying that host's ticket fee directly online via card, netbanking, or UPI at check-in.
            </p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-2xs space-y-2">
            <span className="text-[10px] font-black uppercase text-amber-600 font-mono">🎨 Rule #2: Specialist Consultations & Portfolios</span>
            <p className="leading-relaxed">
              Active Kids Connect Club subscribers enjoy **unlimited, completely free access to search and view early childhood specialists' profiles, portfolios, and skills catalogs**. If you book a custom **paid, private expert consultation**, you pay their session consultation fee safely and separately.
            </p>
          </div>
        </div>
      </div>

    </div>
  );
}
