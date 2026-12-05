// ============================================
// CENTRALIZED WHATSAPP SETTINGS & LINK HELPER
// Single source of truth: /api/settings/public -> Supabase `settings` (id = 'global')
// ============================================
import { useEffect } from 'react';
import { create } from 'zustand';
import toast from 'react-hot-toast';
import {
  SETTINGS_ROW_ID,
  validateAndNormalizeWhatsAppNumber,
  buildWhatsAppUrl,
} from './whatsappValidation';

export { SETTINGS_ROW_ID, validateAndNormalizeWhatsAppNumber, buildWhatsAppUrl };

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
 * Safely opens a WhatsApp URL using the saved Supabase Website Settings number.
 * Never falls back to a hardcoded number if settings cannot be loaded.
 */
export async function openWhatsApp({ encodedText = '', onError } = {}) {
  const unavailableMessage =
    'WhatsApp ordering is temporarily unavailable because the store WhatsApp number could not be loaded.';

  const store = useWhatsAppStore.getState();

  // Synchronous path when already loaded to satisfy browser popup blockers
  if (store.status === 'ready' && store.whatsappNumber) {
    const url = buildWhatsAppUrl(store.whatsappNumber, encodedText);
    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
      return true;
    }
  }

  // Otherwise attempt live fetch/retry from Supabase
  const number = await store.resolveWhatsAppNumber();
  const url = buildWhatsAppUrl(number, encodedText);

  if (!url) {
    toast.error(unavailableMessage);
    if (onError) onError(unavailableMessage);
    return false;
  }

  const popup = window.open(url, '_blank', 'noopener,noreferrer');
  if (!popup) {
    window.location.href = url;
  }
  return true;
}

/**
 * React hook for components/pages that need reactive access to the live WhatsApp URL.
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
