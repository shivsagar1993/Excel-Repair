import React, { useEffect, useState } from 'react';
import { Cookie, X } from 'lucide-react';

export const COOKIE_CONSENT_KEY = 'rea_cookie_consent';

interface CookieBannerProps {
  forceOpen?: boolean;
  onDismiss?: () => void;
}

export const CookieBanner: React.FC<CookieBannerProps> = ({ forceOpen = false, onDismiss }) => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (forceOpen) {
      setVisible(true);
      return;
    }
    try {
      const saved = window.localStorage.getItem(COOKIE_CONSENT_KEY);
      if (!saved) {
        setVisible(true);
      }
    } catch {
      setVisible(true);
    }
  }, [forceOpen]);

  const handleChoice = (choice: 'essential' | 'all') => {
    try {
      window.localStorage.setItem(
        COOKIE_CONSENT_KEY,
        JSON.stringify({ preference: choice, updatedAt: new Date().toISOString() })
      );
      window.dispatchEvent(new CustomEvent('rea-cookie-consent-updated', { detail: choice }));
    } catch {
      // Ignore storage restrictions
    }
    setVisible(false);
    onDismiss?.();
  };

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label="Cookie consent"
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 sm:max-w-md z-50 rounded-2xl bg-[#141715] border border-white/[0.12] shadow-2xl p-5 space-y-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-[#facc15]/15 border border-[#facc15]/30 text-[#facc15] flex items-center justify-center shrink-0">
            <Cookie className="w-4 h-4" strokeWidth={1.75} />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-white">Cookie &amp; Storage Notice</h3>
            <p className="text-[11px] text-slate-400">100% local Excel processing</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => handleChoice('essential')}
          aria-label="Close cookie notice"
          className="text-slate-400 hover:text-white p-1 rounded-lg transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <p className="text-xs text-slate-300 leading-relaxed">
        We use essential browser storage to remember your preferences. Your Excel workbooks are
        processed locally in your browser and are never uploaded or tracked. Read our{' '}
        <a
          href="#/cookie-policy"
          className="text-[#facc15] hover:underline font-medium"
        >
          Cookie Policy
        </a>{' '}
        and{' '}
        <a
          href="#/privacy-policy"
          className="text-[#facc15] hover:underline font-medium"
        >
          Privacy Policy
        </a>
        .
      </p>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => handleChoice('essential')}
          className="px-3.5 py-2 rounded-lg border border-white/15 text-slate-200 text-xs font-medium hover:bg-[#1b1f1d] transition-colors"
        >
          Essential only
        </button>
        <button
          type="button"
          onClick={() => handleChoice('all')}
          className="px-4 py-2 rounded-lg bg-[#16a34a] text-white text-xs font-semibold hover:bg-[#15803d] transition-colors"
        >
          Accept all
        </button>
      </div>
    </div>
  );
};
