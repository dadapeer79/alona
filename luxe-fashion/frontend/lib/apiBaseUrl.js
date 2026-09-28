export const getApiBaseUrl = () => {
  const configuredUrl = process.env.NEXT_PUBLIC_API_URL;

  if (configuredUrl) {
    return configuredUrl.replace(/\/$/, '');
  }

  if (typeof window !== 'undefined') {
    const { protocol, hostname } = window.location;
    const apiProtocol = protocol === 'https:' ? 'https:' : 'http:';
    const apiHost = ['localhost', '127.0.0.1'].includes(hostname) ? 'localhost' : hostname;

    return `${apiProtocol}//${apiHost}:5000/api`;
  }

  return 'http://localhost:5000/api';
};