import { COOKIE_CONSENT_KEY } from '../components/CookieBanner';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

let gaInitialized = false;

function getGaId(): string | undefined {
  const id = (import.meta as unknown as { env?: Record<string, string> }).env
    ?.VITE_GA_MEASUREMENT_ID;
  return id && id.trim() ? id.trim() : undefined;
}

export function hasAnalyticsConsent(): boolean {
  try {
    const raw = window.localStorage.getItem(COOKIE_CONSENT_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { preference?: string };
    return parsed.preference === 'all';
  } catch {
    return false;
  }
}

export function initGoogleAnalytics(): void {
  const gaId = getGaId();
  if (!gaId) return;

  const granted = hasAnalyticsConsent();

  if (gaInitialized) {
    window.gtag?.('consent', 'update', {
      analytics_storage: granted ? 'granted' : 'denied',
    });
    return;
  }

  gaInitialized = true;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag(...args: unknown[]) {
    window.dataLayer?.push(args);
  };

  window.gtag('consent', 'default', {
    analytics_storage: granted ? 'granted' : 'denied',
    ad_storage: 'denied',
  });
  window.gtag('js', new Date());
  window.gtag('config', gaId, { anonymize_ip: true });

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`;
  document.head.appendChild(script);
}

export function trackPageView(path: string, title?: string): void {
  const gaId = getGaId();
  if (!gaId || !gaInitialized || !window.gtag) return;
  window.gtag('event', 'page_view', {
    page_path: path,
    page_title: title || document.title,
  });
}

export function trackEvent(name: string, params?: Record<string, string | number | boolean>): void {
  const gaId = getGaId();
  if (!gaId || !gaInitialized || !window.gtag) return;
  window.gtag('event', name, params);
}
