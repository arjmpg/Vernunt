import React, { useState } from 'react';
import { Lock, ShieldCheck, CheckCircle2, AlertCircle, Smartphone } from 'lucide-react';
import {
  openRazorpayCheckout,
  type RazorpaySuccessResponse,
  type RazorpayVerifyResponse,
} from '../../utils/razorpayCheckout.ts';

export interface RazorpayCheckoutButtonProps {
  amountInRupees?: number;
  amountInPaise?: number;
  receipt?: string;
  channel?: 'store' | 'events' | 'wallet' | 'specialists' | 'vip' | 'general';
  name?: string;
  description?: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  notes?: Record<string, string>;
  buttonText?: string;
  className?: string;
  disabled?: boolean;
  onSuccess?: (verifyResult: RazorpayVerifyResponse, paymentResponse: RazorpaySuccessResponse) => void;
  onError?: (error: any) => void;
  onDismiss?: () => void;
  showIcon?: boolean;
}

export const RazorpayCheckoutButton: React.FC<RazorpayCheckoutButtonProps> = ({
  amountInRupees,
  amountInPaise,
  receipt,
  channel = 'general',
  name = 'Vernunt',
  description = 'Verified Child Products & Playtime',
  customerName,
  customerEmail,
  customerPhone,
  notes,
  buttonText,
  className,
  disabled = false,
  onSuccess,
  onError,
  onDismiss,
  showIcon = true,
}) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const finalPaise =
    amountInPaise !== undefined ? Math.round(amountInPaise) : Math.round((amountInRupees || 1) * 100);

  const displayAmount = (finalPaise / 100).toLocaleString('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  });

  const handleCheckoutClick = async () => {
    if (disabled || isProcessing) return;

    if (finalPaise < 100) {
      setStatusMessage({
        type: 'error',
        text: 'Minimum payment amount is ₹1.00.',
      });
      return;
    }

    setIsProcessing(true);
    setStatusMessage(null);

    await openRazorpayCheckout({
      amountInPaise: finalPaise,
      currency: 'INR',
      channel,
      name,
      description: `${description} (${displayAmount})`,
      receipt: receipt || `vrn_${Date.now()}`,
      notes: notes || {},
      customer: {
        name: customerName,
        email: customerEmail,
        contact: customerPhone,
      },
      onSuccess: (verifyResult, paymentResponse) => {
        setIsProcessing(false);
        setStatusMessage({
          type: 'success',
          text: `Payment confirmed! Ref: ${paymentResponse.razorpay_payment_id}`,
        });
        if (onSuccess) {
          onSuccess(verifyResult, paymentResponse);
        }
      },
      onError: (err) => {
        setIsProcessing(false);
        const errorText = err?.description || err?.message || 'Payment could not be completed.';
        setStatusMessage({
          type: 'error',
          text: errorText,
        });
        if (onError) {
          onError(err);
        }
      },
      onDismiss: () => {
        setIsProcessing(false);
        if (onDismiss) {
          onDismiss();
        }
      },
    });
  };

  return (
    <div className="w-full space-y-2">
      <button
        type="button"
        disabled={disabled || isProcessing}
        onClick={handleCheckoutClick}
        className={
          className ||
          'w-full py-3 px-4 bg-slate-950 hover:bg-black text-white font-semibold text-xs rounded-xl shadow-sm transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50'
        }
      >
        {isProcessing ? (
          <>
            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin shrink-0" />
            <span>Opening Checkout...</span>
          </>
        ) : (
          <>
            {showIcon && <Smartphone className="w-4 h-4 text-emerald-400 shrink-0" />}
            <span>{buttonText || `Pay with Google Pay / UPI • ${displayAmount}`}</span>
            <Lock className="w-3.5 h-3.5 ml-1 text-white/75 shrink-0" />
          </>
        )}
      </button>

      <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
        <span>Google Pay · Google Wallet · UPI &amp; Cards · Verified via Razorpay</span>
      </div>

      {statusMessage && (
        <div
          className={`p-2.5 rounded-xl text-xs font-medium flex items-center gap-2 ${
            statusMessage.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
              : 'bg-rose-50 text-rose-900 border border-rose-200'
          }`}
        >
          {statusMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span className="leading-snug">{statusMessage.text}</span>
        </div>
      )}
    </div>
  );
};
