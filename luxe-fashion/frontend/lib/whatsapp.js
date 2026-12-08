// ============================================
// CLIENT-SIDE SHARED WHATSAPP HELPERS
// Single source of truth: /api/settings/public -> Supabase `settings` (id = 'global')
// Uses shared builders from ./whatsappMessages.js. Never fakes delivery status.
// ============================================
import { useEffect } from 'react';
import { create } from 'zustand';
import toast from 'react-hot-toast';
import {
  SETTINGS_ROW_ID,
  validateAndNormalizeWhatsAppNumber,
  buildWhatsAppUrl,
} from './whatsappValidation';
import {
  prepareWhatsAppLink,
  buildOrderWhatsAppText,
  buildEnquiryWhatsAppText,
  buildPaymentReferenceWhatsAppText,
  buildSellerApplicationWhatsAppText,
  buildProductPageUrl,
  resolvePublicProductImageUrl,
} from './whatsappMessages';

export {
  SETTINGS_ROW_ID,
  validateAndNormalizeWhatsAppNumber,
  buildWhatsAppUrl,
  prepareWhatsAppLink,
  buildOrderWhatsAppText,
  buildEnquiryWhatsAppText,
  buildPaymentReferenceWhatsAppText,
  buildSellerApplicationWhatsAppText,
  buildProductPageUrl,
  resolvePublicProductImageUrl,
};

let inFlightFetch = null;

// In-memory store (never persisted to localStorage) so Supabase remains single source of truth
export const useWhatsAppStore = create((set, get) => ({
  whatsappNumber: null,
  status: 'idle', // 'idle' | 'loading' | 'ready' | 'error'
  error: null,

  setWhatsAppNumber: (rawNumber) => {
    const res = validateAndNormalizeWhatsAppNumber(rawNumber);
    if (res.valid) {
      set({ whatsappNumber: res.number, status: 'ready', error: null });
    } else {
      set({ whatsappNumber: null, status: 'error', error: res.error });
    }
  },

  fetchWhatsAppNumber: async (force = false) => {
    const state = get();
    if (!force && state.status === 'ready' && state.whatsappNumber) {
      return state.whatsappNumber;
    }
    if (inFlightFetch) {
      return inFlightFetch;
    }

    set({ status: 'loading', error: null });

    inFlightFetch = (async () => {
      try {
        const res = await fetch('/api/settings/public', { cache: 'no-store' });
        const data = await res.json().catch(() => null);

        if (!res.ok || !data) {
          const msg = data?.error || 'Website WhatsApp settings not found.';
          set({ whatsappNumber: null, status: 'error', error: msg });
          return null;
        }

        const validation = validateAndNormalizeWhatsAppNumber(data.whatsapp_number);
        if (!validation.valid) {
          set({
            whatsappNumber: null,
            status: 'error',
            error: validation.error || 'Configured WhatsApp number is invalid.',
          });
          return null;
        }

        set({ whatsappNumber: validation.number, status: 'ready', error: null });
        return validation.number;
      } catch (err) {
        set({
          whatsappNumber: null,
          status: 'error',
          error: err?.message || 'Unable to load WhatsApp settings.',
        });
        return null;
      } finally {
        inFlightFetch = null;
      }
    })();

    return inFlightFetch;
  },

  resolveWhatsAppNumber: async () => {
    const { status, whatsappNumber, fetchWhatsAppNumber } = get();
    if (status === 'ready' && whatsappNumber) {
      return whatsappNumber;
    }
    return fetchWhatsAppNumber(true);
  },
}));

/**
 * Opens a pre-built https://wa.me/... URL directly in a new tab.
 * Returns { opened: boolean, popupBlocked: boolean }. Does NOT claim message was sent.
 */
export function launchPreparedWhatsAppUrl(url) {
  if (!url || typeof window === 'undefined') {
    return { opened: false, popupBlocked: false };
  }
  const popup = window.open(url, '_blank', 'noopener,noreferrer');
  if (!popup) {
    return { opened: false, popupBlocked: true };
  }
  return { opened: true, popupBlocked: false };
}

/**
 * Safely opens WhatsApp using a pre-prepared server URL or builds one from settings.whatsapp_number.
 * Never invents numbers and never claims the message was delivered.
 */
export async function openWhatsApp({ whatsappUrl = '', rawText = '', encodedText = '', onError } = {}) {
  if (whatsappUrl) {
    return launchPreparedWhatsAppUrl(whatsappUrl);
  }

  const unavailableMessage =
    'WhatsApp is temporarily unavailable because the ALONA WhatsApp number could not be loaded.';

  const encoded = encodedText || (rawText ? encodeURIComponent(rawText) : '');
  const store = useWhatsAppStore.getState();

  if (store.status === 'ready' && store.whatsappNumber) {
    const url = buildWhatsAppUrl(store.whatsappNumber, encoded);
    if (url) {
      return launchPreparedWhatsAppUrl(url);
    }
  }

  const number = await store.resolveWhatsAppNumber();
  const url = buildWhatsAppUrl(number, encoded);

  if (!url) {
    toast.error(unavailableMessage);
    if (onError) onError(unavailableMessage);
    return { opened: false, popupBlocked: false };
  }

  return launchPreparedWhatsAppUrl(url);
}

/**
 * React hook for components/pages that need reactive access to the live central WhatsApp URL.
 */
export function useWhatsAppSettings() {
  const whatsappNumber = useWhatsAppStore((s) => s.whatsappNumber);
  const status = useWhatsAppStore((s) => s.status);
  const error = useWhatsAppStore((s) => s.error);
  const fetchWhatsAppNumber = useWhatsAppStore((s) => s.fetchWhatsAppNumber);

  useEffect(() => {
    if (status === 'idle') {
      fetchWhatsAppNumber();
    }
  }, [status, fetchWhatsAppNumber]);

  const whatsappUrl = buildWhatsAppUrl(whatsappNumber);
  return {
    whatsappNumber,
    whatsappUrl,
    status,
    error,
    isReady: status === 'ready' && Boolean(whatsappUrl),
    openWhatsApp,
  };
}
