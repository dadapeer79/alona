import api from './api';

const VISITOR_KEY = 'alona-visitor-id';
const SESSION_KEY = 'alona-analytics-session-id';

export const getVisitorId = () => {
  if (typeof window === 'undefined') return null;

  let visitorId = localStorage.getItem(VISITOR_KEY);
  if (!visitorId) {
    visitorId = `v_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(VISITOR_KEY, visitorId);
  }

  return visitorId;
};

export const getSessionId = () => {
  if (typeof window === 'undefined') return null;

  let sessionId = sessionStorage.getItem(SESSION_KEY);
  if (!sessionId) {
    sessionId = `s_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(SESSION_KEY, sessionId);
  }

  return sessionId;
};

export const trackEvent = async (eventType, payload = {}) => {
  if (typeof window === 'undefined') return;

  try {
    await api.post('/analytics/track', {
      eventType,
      visitorId: getVisitorId(),
      sessionId: getSessionId(),
      page: window.location.pathname,
      referrer: document.referrer || null,
      ...payload,
    });
  } catch (_error) {
    // Ignore analytics failures to never affect user experience
  }
};

export const trackPageView = async (path) => {
  if (typeof window === 'undefined') return;

  // Strip query parameters & hashes so guest order tokens (?token=...) never enter analytics payloads
  const cleanPath = String(path || '').split('?')[0].split('#')[0] || '/';
  await trackEvent('page_view', {
    page: cleanPath,
    endpoint: cleanPath,
    method: 'GET',
  });
};
