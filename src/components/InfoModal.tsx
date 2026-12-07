import React from 'react';
import { X, ShieldCheck, FileSpreadsheet, HelpCircle, CheckCircle2, Lock } from 'lucide-react';
import { FORMAT_MATRIX } from '../engine/validation';

export type InfoTab = 'how-it-works' | 'formats' | 'faqs' | 'privacy' | 'signin';

interface InfoModalProps {
  activeTab: InfoTab | null;
  onClose: () => void;
  onSwitchTab: (tab: InfoTab) => void;
}

export const InfoModal: React.FC<InfoModalProps> = ({
  activeTab,
  onClose,
  onSwitchTab,
}) => {
  if (!activeTab) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-2xl bg-white rounded-2xl border border-[#E2E8F0] shadow-2xl overflow-hidden animate-modal-in">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between bg-[#F8FAFC]">
          <div className="flex items-center gap-2 overflow-x-auto">
            {(
              [
                { id: 'how-it-works', label: 'How It Works' },
                { id: 'formats', label: 'Formats' },
                { id: 'faqs', label: 'FAQ' },
                { id: 'privacy', label: 'Privacy' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSwitchTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  activeTab === tab.id
                    ? 'bg-[#4F46E5] text-white'
                    : 'text-[#64748B] hover:text-[#172033] hover:bg-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#172033] hover:bg-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 max-h-[70vh] overflow-y-auto preview-scroll text-sm text-[#172033] space-y-4">
          {activeTab === 'how-it-works' && (
            <div className="space-y-4">
              <h3 className="text-lg font-bold">How REA Excel Repair Works</h3>
              <p className="text-[#64748B]">
                REA runs a multi-stage OOXML and binary diagnostic pipeline inside a local Web
                Worker so your spreadsheet data never leaves your browser.
              </p>
              <ol className="space-y-2.5 text-xs sm:text-sm">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
                  <span>
                    <strong>1. Preflight Validation:</strong> Inspects file size (up to 100 MB) and
                    binary/ZIP headers before loading into memory.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
                  <span>
                    <strong>2. Structural Diagnosis:</strong> Checks workbook.xml, worksheet XML,
                    shared strings, styles, and relationships.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
                  <span>
                    <strong>3. Safe Reconstruction &amp; Validation:</strong> Rebuilds damaged XML
                    parts and validates the repaired workbook before enabling download.
                  </span>
                </li>
              </ol>
            </div>
          )}

          {activeTab === 'formats' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-[#4F46E5]" />
                <h3 className="text-lg font-bold">Supported Excel Formats</h3>
              </div>
              <div className="border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0]">
                {FORMAT_MATRIX.filter((f) => f.supportLevel !== 'not_supported').map((fmt) => (
                  <div key={fmt.extension} className="p-3.5 flex items-start justify-between gap-3">
                    <div>
                      <div className="font-semibold text-[#172033]">
                        <span className="font-mono text-[#4F46E5]">{fmt.extension}</span> —{' '}
                        {fmt.label}
                      </div>
                      <div className="text-xs text-[#64748B] mt-0.5">{fmt.notes}</div>
                    </div>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                        fmt.supportLevel === 'full'
                          ? 'bg-[#DCFCE7] text-[#16A34A]'
                          : 'bg-[#EEF2FF] text-[#4F46E5]'
                      }`}
                    >
                      {fmt.supportLevel === 'full' ? 'Full' : 'Supported'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'faqs' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <HelpCircle className="w-5 h-5 text-[#4F46E5]" />
                <h3 className="text-lg font-bold">Frequently Asked Questions</h3>
              </div>
              <div className="space-y-3 text-xs sm:text-sm text-[#64748B]">
                <div>
                  <div className="font-semibold text-[#172033]">
                    Does REA upload my file to a server?
                  </div>
                  <p className="mt-0.5">
                    No. Every scan and repair happens locally in your browser.
                  </p>
                </div>
                <div>
                  <div className="font-semibold text-[#172033]">
                    What if a file is partially recovered?
                  </div>
                  <p className="mt-0.5">
                    REA shows a partial recovery warning and lets you inspect every recovered sheet
                    before downloading.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'privacy' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#16A34A]" />
                <h3 className="text-lg font-bold">Local Browser Privacy</h3>
              </div>
              <p className="text-[#64748B]">
                REA Excel Repair executes 100% client-side in your browser using Web Workers. Your
                workbooks are never transmitted over the network, and your original file is never
                modified.
              </p>
            </div>
          )}

          {activeTab === 'signin' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#EEF2FF] text-[#4F46E5] flex items-center justify-center">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold">No Account Required</h3>
                  <p className="text-xs text-[#64748B]">
                    Instant access with 100% local browser processing
                  </p>
                </div>
              </div>
              <p className="text-sm text-[#64748B]">
                All REA Excel Repair tools—file validation, structural diagnosis, repair, and
                spreadsheet preview—work immediately without signing in or uploading files to the
                cloud.
              </p>
            </div>
          )}
        </div>

        <div className="px-5 sm:px-6 py-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs sm:text-sm font-semibold"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};
