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

  await trackEvent('page_view', {
    page: path,
    endpoint: path,
    method: 'GET',
  });
};
