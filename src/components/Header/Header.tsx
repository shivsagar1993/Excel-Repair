import React, { useState } from 'react';
import { FileSpreadsheet, Menu, X, ShieldCheck, ArrowRight } from 'lucide-react';

interface HeaderProps {
  isIdle: boolean;
  onReset: () => void;
  onGetStarted: () => void;
  onOpenSignIn: () => void;
  onOpenInfo: (tab: 'how-it-works' | 'formats' | 'faqs' | 'privacy') => void;
}

export const Header: React.FC<HeaderProps> = ({
  isIdle,
  onReset,
  onGetStarted,
  onOpenSignIn,
  onOpenInfo,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNavClick = (sectionId: string, fallbackTab: 'how-it-works' | 'formats' | 'faqs') => {
    setMobileOpen(false);
    if (isIdle) {
      const el = document.getElementById(sectionId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }
    onOpenInfo(fallbackTab);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0]">
      <div className="app-container h-16 flex items-center justify-between gap-4">
        {/* Left: REA Logo + Brand Name */}
        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            onReset();
          }}
          className="flex items-center gap-2.5 text-left rounded-lg py-1 pr-2 focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/40 transition-colors"
        >
          <div className="w-9 h-9 rounded-xl bg-[#4F46E5] text-white flex items-center justify-center shadow-sm">
            <FileSpreadsheet className="w-5 h-5" strokeWidth={1.75} />
          </div>
          <div className="flex items-center gap-2">
            <span className="font-bold text-[#172033] text-base sm:text-lg tracking-tight">
              REA
            </span>
            <span className="hidden xs:inline-block text-xs font-semibold px-2 py-0.5 rounded-md bg-[#EEF2FF] text-[#4F46E5] border border-[#E0E7FF]">
              Excel Repair
            </span>
          </div>
        </button>

        {/* Center: Desktop Navigation */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#64748B]">
          <button
            type="button"
            onClick={() => {
              if (isIdle) window.scrollTo({ top: 0, behavior: 'smooth' });
              else onReset();
            }}
            className="hover:text-[#172033] transition-colors"
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('how-it-works', 'how-it-works')}
            className="hover:text-[#172033] transition-colors"
          >
            How It Works
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('features', 'formats')}
            className="hover:text-[#172033] transition-colors"
          >
            Features
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('faq', 'faqs')}
            className="hover:text-[#172033] transition-colors"
          >
            FAQ
          </button>
        </nav>

        {/* Right: Sign In + Get Started */}
        <div className="hidden md:flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenSignIn}
            className="px-3.5 py-2 rounded-lg text-sm font-medium text-[#64748B] hover:text-[#172033] hover:bg-[#F1F5F9] transition-colors"
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={onGetStarted}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-white text-sm font-semibold shadow-sm transition-all active:scale-[0.98]"
          >
            Get Started
            <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        {/* Mobile Hamburger */}
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="md:hidden p-2 rounded-lg text-[#172033] hover:bg-[#F1F5F9] transition-colors"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#E2E8F0] bg-white px-4 py-4 space-y-3 animate-fade-up">
          <div className="flex flex-col space-y-1 text-sm font-medium text-[#172033]">
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onReset();
              }}
              className="text-left px-3 py-2.5 rounded-lg hover:bg-[#F8FAFC]"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('how-it-works', 'how-it-works')}
              className="text-left px-3 py-2.5 rounded-lg hover:bg-[#F8FAFC]"
            >
              How It Works
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('features', 'formats')}
              className="text-left px-3 py-2.5 rounded-lg hover:bg-[#F8FAFC]"
            >
              Features
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('faq', 'faqs')}
              className="text-left px-3 py-2.5 rounded-lg hover:bg-[#F8FAFC]"
            >
              FAQ
            </button>
          </div>
          <div className="pt-3 border-t border-[#E2E8F0] flex flex-col gap-2">
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenSignIn();
              }}
              className="w-full py-2.5 rounded-lg border border-[#E2E8F0] text-sm font-medium text-[#172033] hover:bg-[#F8FAFC]"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onGetStarted();
              }}
              className="w-full py-2.5 rounded-lg bg-[#4F46E5] text-white text-sm font-semibold hover:bg-[#4338CA]"
            >
              Get Started
            </button>
          </div>
          <div className="flex items-center justify-center gap-1.5 text-xs text-[#64748B] pt-1">
            <ShieldCheck className="w-3.5 h-3.5 text-[#16A34A]" />
            <span>100% private browser processing</span>
          </div>
        </div>
      )}
    </header>
  );
};
