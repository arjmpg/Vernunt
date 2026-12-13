/**
 * Live Bank-Verified Razorpay Checkout Client (Google Pay / UPI-First)
 * - Dual verification: HMAC-SHA256 signature + live Razorpay capture status check
 * - Automatic fallback to Other UPI Apps (PhonePe, Paytm, BHIM) on technical failure
 * - Zero frontend exposure of merchant bank details or phone numbers
 */
import { authFetch } from './adminAuthHeaders.ts';

export interface RazorpayPublicConfig {
  success: boolean;
  provider: 'RAZORPAY';
  configured: boolean;
  key_id: string;
  currency: 'INR';
  merchantName: string;
  webhookConfigured: boolean;
  isLiveKey: boolean;
}

export interface RazorpayOrderResponse {
  success: boolean;
  provider: 'RAZORPAY';
  order_id: string;
  amount: number; // paise
  amount_rupees: number;
  currency: 'INR';
  receipt: string;
  status: string;
  split_settlement?: {
    totalOrderRupees: number;
    advanceRupees: number;
    vendorSplitRupees: number;
    vernuntCommissionRupees: number;
    routeTransferAttached: boolean;
    status: string;
  };
  error?: string;
}

export interface RazorpaySuccessResponse {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
  method?: string;
  upi_app?: string;
  bank_rrn?: string;
}

export interface RazorpayVerifyResponse {
  success: boolean;
  verified?: boolean;
  pending?: boolean;
  failed?: boolean;
  status?: string;
  order_id?: string;
  payment_id?: string;
  method?: string;
  upi_app?: string;
  bank_rrn?: string;
  message?: string;
  error?: string;
  timestamp?: string;
}

export interface RazorpayOrderStatusResponse {
  success: boolean;
  order_id: string;
  status: 'created' | 'pending_bank_confirmation' | 'captured' | 'failed';
  verified: boolean;
  payment_id?: string;
  method?: string;
  upi_app?: string;
  bank_rrn?: string;
  failure_reason?: string;
  captured_at?: string;
}

export interface RazorpayCheckoutOptions {
  amountInPaise: number; // minimum 100 paise (₹1.00)
  currency?: string;
  receipt?: string;
  channel?: 'store' | 'events' | 'wallet' | 'specialists' | 'vip' | 'general';
  notes?: Record<string, string>;
  customer?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  themeColor?: string;
  name?: string;
  description?: string;
  image?: string;
  splitPayment?: {
    productIds: string[];
    totalOrderAmountRupees: number;
    advancePercent?: number;
    vendorSplitPercent?: number;
    commissionPercent?: number;
  };
  onSuccess: (verifyResult: RazorpayVerifyResponse, paymentResponse: RazorpaySuccessResponse) => void;
  onError?: (error: Error | { code?: string; description?: string; reason?: string; message?: string }) => void;
  onDismiss?: () => void;
}

export type RazorpayOverlayPhase =
  | 'verifying_bank'
  | 'pending_bank_confirmation'
  | 'failed_retry_other_upi'
  | 'confirmed';

export interface ActiveRazorpayStatusState {
  phase: RazorpayOverlayPhase;
  orderId: string;
  amountRupees: number;
  description: string;
  merchantName: string;
  paymentId?: string;
  bankRrn?: string;
  upiApp?: string;
  failureReason?: string;
  startedAt: number;
  onRetryOtherUpi?: () => void;
  onRetryGooglePay?: () => void;
  onClose?: () => void;
  onConfirmed?: (status: RazorpayOrderStatusResponse) => void;
}

export interface AdminRazorpaySettlementsData {
  success: boolean;
  config: {
    provider: 'RAZORPAY';
    configured: boolean;
    isLiveKey: boolean;
    keyIdMasked: string;
    webhookConfigured: boolean;
    webhookEndpoint: string;
  };
  summary: {
    totalOrders: number;
    capturedOrders: number;
    pendingOrders: number;
    failedOrders: number;
    totalSettledRupees: number;
  };
  recentOrders: Array<{
    order_id: string;
    receipt: string;
    amount: number;
    amountRupees: number;
    description: string;
    channel: string;
    status: 'created' | 'pending_bank_confirmation' | 'captured' | 'failed';
    payment_id?: string;
    method?: string;
    upiApp?: string;
    bankRrn?: string;
    verifiedVia?: string;
    failureReason?: string;
    createdAt: string;
    capturedAt?: string;
  }>;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, any>) => {
      open: () => void;
      on: (event: string, handler: (resp: any) => void) => void;
    };
  }
}

type StatusListener = (state: ActiveRazorpayStatusState | null) => void;
const statusListeners = new Set<StatusListener>();
let currentStatusState: ActiveRazorpayStatusState | null = null;

function setOverlayState(next: ActiveRazorpayStatusState | null) {
  currentStatusState = next;
  statusListeners.forEach((fn) => fn(next));
}

export function subscribeRazorpayStatus(listener: StatusListener): () => void {
  statusListeners.add(listener);
  listener(currentStatusState);
  return () => {
    statusListeners.delete(listener);
  };
}

export function dismissRazorpayStatusOverlay() {
  setOverlayState(null);
}

/**
 * Load Razorpay Standard Web Checkout SDK dynamically if not already present
 */
export function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') {
      resolve(false);
      return;
    }

    if (window.Razorpay) {
      resolve(true);
      return;
    }

    const existing = document.querySelector('script[src*="checkout.razorpay.com"]');
    if (existing) {
      let checks = 0;
      const timer = window.setInterval(() => {
        checks += 1;
        if (window.Razorpay) {
          window.clearInterval(timer);
          resolve(true);
        } else if (checks >= 40) {
          window.clearInterval(timer);
          resolve(false);
        }
      }, 150);
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}

export async function fetchRazorpayConfig(): Promise<RazorpayPublicConfig> {
  const res = await fetch('/api/payments/config');
  const data = await res.json();
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Unable to load payment gateway configuration.');
  }
  return data as RazorpayPublicConfig;
}

export async function createRazorpayOrder(
  options: RazorpayCheckoutOptions
): Promise<RazorpayOrderResponse> {
  if (!Number.isFinite(options.amountInPaise) || options.amountInPaise < 100) {
    throw new Error('Minimum order amount is ₹1.00 (100 paise).');
  }

  const res = await fetch('/api/payments/create-order', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      amount: Math.round(options.amountInPaise),
      currency: options.currency || 'INR',
      receipt: options.receipt || `vrn_${Date.now()}`,
      description: options.description || options.name || 'Vernunt Checkout',
      channel: options.channel || 'general',
      notes: options.notes || {},
      customer: options.customer,
      splitPayment: options.splitPayment,
    }),
  });

  const data = await res.json();
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Could not initiate Razorpay order.');
  }
  return data as RazorpayOrderResponse;
}

export async function verifyRazorpayPayment(
  payload: RazorpaySuccessResponse
): Promise<RazorpayVerifyResponse> {
  const res = await fetch('/api/payments/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      razorpay_order_id: payload.razorpay_order_id,
      razorpay_payment_id: payload.razorpay_payment_id,
      razorpay_signature: payload.razorpay_signature,
    }),
  });

  const data = await res.json();
  if (res.status === 202 && data?.pending) {
    return data as RazorpayVerifyResponse;
  }
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Payment verification failed. Order was not confirmed.');
  }
  return data as RazorpayVerifyResponse;
}

export async function fetchRazorpayOrderStatus(orderId: string): Promise<RazorpayOrderStatusResponse> {
  const res = await fetch(`/api/payments/status/${encodeURIComponent(orderId)}`);
  const data = await res.json();
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Could not fetch payment status.');
  }
  return data as RazorpayOrderStatusResponse;
}

/**
 * Build Razorpay Checkout display config:
 * - Primary mode: Google Pay prioritized first, followed by other UPI apps
 * - Fallback mode: PhonePe, Paytm & BHIM prioritized first after a Google Pay technical failure
 */
function buildRazorpayDisplayConfig(mode: 'google_pay_first' | 'other_upi_fallback') {
  if (mode === 'other_upi_fallback') {
    return {
      display: {
        blocks: {
          other_upi_apps: {
            name: 'Pay via Other UPI Apps (PhonePe, Paytm, BHIM)',
            instruments: [
              {
                method: 'upi',
                flows: ['intent', 'qr', 'collect'],
                apps: ['phonepe', 'paytm', 'bhim', 'google_pay'],
              },
            ],
          },
        },
        sequence: ['block.other_upi_apps'],
        preferences: {
          show_default_blocks: true,
        },
      },
    };
  }

  return {
    display: {
      blocks: {
        gpay_upi_priority: {
          name: 'Pay with Google Pay & UPI',
          instruments: [
            {
              method: 'upi',
              flows: ['intent', 'qr', 'collect'],
              apps: ['google_pay', 'phonepe', 'paytm', 'bhim'],
            },
          ],
        },
      },
      sequence: ['block.gpay_upi_priority'],
      preferences: {
        show_default_blocks: true,
      },
    },
  };
}

/**
 * Execute full Bank-Verified Razorpay Checkout lifecycle
 * - Google Pay / UPI prioritized on launch
 * - Dual verification (HMAC + live Razorpay capture check)
 * - Pending confirmation polling (>30s bank delay)
 * - Automatic Other UPI Apps fallback retry on technical failure using the same Razorpay order_id
 */
export async function openRazorpayCheckout(options: RazorpayCheckoutOptions): Promise<void> {
  try {
    const [scriptLoaded, config] = await Promise.all([
      loadRazorpayScript(),
      fetchRazorpayConfig(),
    ]);

    if (!config.configured || !config.key_id) {
      throw new Error(
        'Razorpay live credentials (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET) are not configured yet. Add them in Settings → Secrets to accept live payments.'
      );
    }

    if (!scriptLoaded || !window.Razorpay) {
      throw new Error('Unable to load Razorpay Checkout. Please check your internet connection and retry.');
    }

    const orderData = await createRazorpayOrder(options);
    if (!orderData?.order_id) {
      throw new Error(orderData?.error || 'Could not initiate Razorpay order.');
    }

    let orderCompleted = false;

    const completeVerifiedCheckout = (
      verifyResult: RazorpayVerifyResponse,
      paymentResponse: RazorpaySuccessResponse
    ) => {
      if (orderCompleted) return;
      orderCompleted = true;

      setOverlayState({
        phase: 'confirmed',
        orderId: orderData.order_id,
        amountRupees: orderData.amount_rupees,
        description: options.description || options.name || 'Vernunt Checkout',
        merchantName: options.name || 'Vernunt',
        paymentId: paymentResponse.razorpay_payment_id,
        bankRrn: verifyResult.bank_rrn || paymentResponse.bank_rrn,
        upiApp: verifyResult.upi_app || paymentResponse.upi_app,
        startedAt: Date.now(),
      });

      window.setTimeout(() => {
        dismissRazorpayStatusOverlay();
        options.onSuccess(verifyResult, paymentResponse);
      }, 900);
    };

    const launchRazorpaySheet = (displayMode: 'google_pay_first' | 'other_upi_fallback') => {
      if (!window.Razorpay) return;
      dismissRazorpayStatusOverlay();

      let paymentFailedHandled = false;

      const rzpOptions: Record<string, any> = {
        key: config.key_id,
        amount: orderData.amount,
        currency: orderData.currency,
        name: options.name || 'Vernunt',
        description: options.description || 'Vernunt Order Payment',
        image: options.image || '/icon.svg',
        order_id: orderData.order_id,
        prefill: {
          name: options.customer?.name || '',
          email: options.customer?.email || '',
          contact: options.customer?.contact || '',
        },
        notes: {
          ...options.notes,
          channel: options.channel || 'general',
        },
        config: buildRazorpayDisplayConfig(displayMode),
        theme: {
          color: options.themeColor || '#be123c',
        },
        retry: {
          enabled: true,
          max_count: 3,
        },
        modal: {
          confirm_close: true,
          ondismiss: () => {
            if (!orderCompleted && !paymentFailedHandled && !currentStatusState) {
              if (options.onDismiss) {
                options.onDismiss();
              }
            }
          },
        },
        handler: async (response: RazorpaySuccessResponse) => {
          const startedAt = Date.now();
          setOverlayState({
            phase: 'verifying_bank',
            orderId: orderData.order_id,
            amountRupees: orderData.amount_rupees,
            description: options.description || options.name || 'Vernunt Checkout',
            merchantName: options.name || 'Vernunt',
            paymentId: response.razorpay_payment_id,
            startedAt,
            onConfirmed: (status) => {
              completeVerifiedCheckout(
                {
                  success: true,
                  verified: true,
                  status: 'captured',
                  order_id: status.order_id,
                  payment_id: status.payment_id || response.razorpay_payment_id,
                  method: status.method,
                  upi_app: status.upi_app,
                  bank_rrn: status.bank_rrn,
                  timestamp: status.captured_at,
                },
                {
                  ...response,
                  method: status.method,
                  upi_app: status.upi_app,
                  bank_rrn: status.bank_rrn,
                }
              );
            },
            onRetryOtherUpi: () => launchRazorpaySheet('other_upi_fallback'),
            onRetryGooglePay: () => launchRazorpaySheet('google_pay_first'),
            onClose: () => {
              dismissRazorpayStatusOverlay();
              if (!orderCompleted && options.onDismiss) {
                options.onDismiss();
              }
            },
          });

          try {
            const verifyResult = await verifyRazorpayPayment(response);

            if (verifyResult.verified && verifyResult.status === 'captured') {
              completeVerifiedCheckout(verifyResult, {
                ...response,
                method: verifyResult.method,
                upi_app: verifyResult.upi_app,
                bank_rrn: verifyResult.bank_rrn,
              });
              return;
            }

            if (verifyResult.pending) {
              setOverlayState({
                phase: 'pending_bank_confirmation',
                orderId: orderData.order_id,
                amountRupees: orderData.amount_rupees,
                description: options.description || options.name || 'Vernunt Checkout',
                merchantName: options.name || 'Vernunt',
                paymentId: response.razorpay_payment_id,
                startedAt,
                onConfirmed: (status) => {
                  completeVerifiedCheckout(
                    {
                      success: true,
                      verified: true,
                      status: 'captured',
                      order_id: status.order_id,
                      payment_id: status.payment_id || response.razorpay_payment_id,
                      method: status.method,
                      upi_app: status.upi_app,
                      bank_rrn: status.bank_rrn,
                      timestamp: status.captured_at,
                    },
                    {
                      ...response,
                      method: status.method,
                      upi_app: status.upi_app,
                      bank_rrn: status.bank_rrn,
                    }
                  );
                },
                onRetryOtherUpi: () => launchRazorpaySheet('other_upi_fallback'),
                onRetryGooglePay: () => launchRazorpaySheet('google_pay_first'),
                onClose: () => {
                  dismissRazorpayStatusOverlay();
                  if (!orderCompleted && options.onDismiss) {
                    options.onDismiss();
                  }
                },
              });
            }
          } catch (verifyErr: any) {
            setOverlayState({
              phase: 'failed_retry_other_upi',
              orderId: orderData.order_id,
              amountRupees: orderData.amount_rupees,
              description: options.description || options.name || 'Vernunt Checkout',
              merchantName: options.name || 'Vernunt',
              failureReason:
                verifyErr?.message ||
                'Bank could not confirm this payment. You can retry via another UPI app below.',
              startedAt,
              onRetryOtherUpi: () => launchRazorpaySheet('other_upi_fallback'),
              onRetryGooglePay: () => launchRazorpaySheet('google_pay_first'),
              onClose: () => {
                dismissRazorpayStatusOverlay();
                if (!orderCompleted && options.onError) {
                  options.onError(verifyErr);
                }
              },
            });
          }
        },
      };

      const rzpInstance = new window.Razorpay(rzpOptions);

      rzpInstance.on('payment.failed', (failureResp: any) => {
        paymentFailedHandled = true;
        const reason =
          failureResp?.error?.description ||
          failureResp?.error?.reason ||
          'Google Pay or the issuing bank reported a technical issue. Try completing this order with another UPI app.';

        setOverlayState({
          phase: 'failed_retry_other_upi',
          orderId: orderData.order_id,
          amountRupees: orderData.amount_rupees,
          description: options.description || options.name || 'Vernunt Checkout',
          merchantName: options.name || 'Vernunt',
          failureReason: reason,
          startedAt: Date.now(),
          onRetryOtherUpi: () => launchRazorpaySheet('other_upi_fallback'),
          onRetryGooglePay: () => launchRazorpaySheet('google_pay_first'),
          onClose: () => {
            dismissRazorpayStatusOverlay();
            if (!orderCompleted && options.onError) {
              options.onError(failureResp?.error || new Error(reason));
            }
          },
        });
      });

      rzpInstance.open();
    };

    launchRazorpaySheet('google_pay_first');
  } catch (err: any) {
    console.error('[Razorpay] Checkout launch error:', err);
    if (options.onError) {
      options.onError(err instanceof Error ? err : new Error(err?.message || 'Unable to launch checkout.'));
    }
  }
}

export interface RazorpaySubscriptionSuccessResponse {
  razorpay_payment_id: string;
  razorpay_subscription_id: string;
  razorpay_signature: string;
}

export interface RazorpaySubscriptionCheckoutOptions {
  keyId: string;
  subscriptionId: string;
  name?: string;
  description: string;
  customer?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  themeColor?: string;
  notes?: Record<string, string>;
  onSuccess: (response: RazorpaySubscriptionSuccessResponse) => Promise<void> | void;
  onError?: (error: Error | { code?: string; description?: string; reason?: string; message?: string }) => void;
  onDismiss?: () => void;
}

/**
 * Opens Razorpay Standard Web Checkout in Monthly Auto-Pay Subscription mode (`subscription_id`).
 * Supports UPI AutoPay (Google Pay / PhonePe / Paytm), Cards Auto-Pay, and NetBanking eMandate.
 */
export async function openRazorpaySubscriptionCheckout(
  options: RazorpaySubscriptionCheckoutOptions
): Promise<void> {
  try {
    const scriptLoaded = await loadRazorpayScript();
    if (!scriptLoaded || !window.Razorpay) {
      throw new Error('Unable to load Razorpay Checkout. Please check your internet connection and retry.');
    }
    if (!options.keyId || !options.subscriptionId) {
      throw new Error('Missing Razorpay subscription details.');
    }

    let handled = false;
    const rzpOptions: Record<string, any> = {
      key: options.keyId,
      subscription_id: options.subscriptionId,
      name: options.name || 'Vernunt',
      description: options.description,
      recurring: true,
      prefill: {
        name: options.customer?.name || '',
        email: options.customer?.email || '',
        contact: options.customer?.contact || '',
      },
      notes: options.notes || {},
      theme: {
        color: options.themeColor || '#047857',
      },
      modal: {
        confirm_close: true,
        ondismiss: () => {
          if (!handled && options.onDismiss) {
            options.onDismiss();
          }
        },
      },
      handler: async (response: RazorpaySubscriptionSuccessResponse) => {
        handled = true;
        try {
          await options.onSuccess(response);
        } catch (err: any) {
          if (options.onError) {
            options.onError(
              err instanceof Error ? err : new Error(err?.message || 'Subscription verification failed.')
            );
          }
        }
      },
    };

    const rzpInstance = new window.Razorpay(rzpOptions);
    rzpInstance.on('payment.failed', (failureResp: any) => {
      handled = true;
      const reason =
        failureResp?.error?.description ||
        failureResp?.error?.reason ||
        'Monthly auto-pay authorization failed at the bank. Please try another UPI app or card.';
      if (options.onError) {
        options.onError(failureResp?.error || new Error(reason));
      }
    });
    rzpInstance.open();
  } catch (err: any) {
    console.error('[Razorpay Subscription] Checkout launch error:', err);
    if (options.onError) {
      options.onError(err instanceof Error ? err : new Error(err?.message || 'Unable to launch subscription checkout.'));
    }
  }
}

export async function fetchAdminRazorpaySettlements(): Promise<AdminRazorpaySettlementsData> {
  const res = await authFetch('/api/payments/admin/settlements');
  const data = await res.json();
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Could not load Razorpay settlements.');
  }
  return data as AdminRazorpaySettlementsData;
}
