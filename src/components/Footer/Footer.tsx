import React from 'react';
import { FileSpreadsheet, ShieldCheck } from 'lucide-react';

interface FooterProps {
  onOpenInfo: (tab: 'how-it-works' | 'formats' | 'faqs' | 'privacy') => void;
}

export const Footer: React.FC<FooterProps> = ({ onOpenInfo }) => {
  return (
    <footer className="bg-white border-t border-[#E2E8F0] py-8 mt-auto">
      <div className="app-container flex flex-col sm:flex-row items-center justify-between gap-4 text-xs sm:text-sm text-[#64748B]">
        <div className="flex items-center gap-2.5">
          <div className="w-6 h-6 rounded-md bg-[#4F46E5] text-white flex items-center justify-center">
            <FileSpreadsheet className="w-3.5 h-3.5" strokeWidth={1.75} />
          </div>
          <span className="font-semibold text-[#172033]">REA Excel Repair</span>
          <span className="hidden sm:inline text-[#CBD5E1]">•</span>
          <span className="hidden sm:inline-flex items-center gap-1 text-[#64748B]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#16A34A]" />
            Local browser-only recovery
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-5">
          <button
            type="button"
            onClick={() => onOpenInfo('how-it-works')}
            className="hover:text-[#172033] transition-colors"
          >
            How It Works
          </button>
          <button
            type="button"
            onClick={() => onOpenInfo('formats')}
            className="hover:text-[#172033] transition-colors"
          >
            Supported Formats
          </button>
          <button
            type="button"
            onClick={() => onOpenInfo('faqs')}
            className="hover:text-[#172033] transition-colors"
          >
            FAQ
          </button>
          <button
            type="button"
            onClick={() => onOpenInfo('privacy')}
            className="hover:text-[#172033] transition-colors"
          >
            Privacy
          </button>
        </div>
      </div>
    </footer>
  );
};
