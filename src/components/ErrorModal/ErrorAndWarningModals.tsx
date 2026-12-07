import React, { useState } from 'react';
import {
  XCircle,
  AlertTriangle,
  FileWarning,
  HardDrive,
  Lock,
  RotateCcw,
  Copy,
  Check,
  X,
} from 'lucide-react';
import { AppErrorState } from '../../hooks/useRepairWorkflow';
import { ValidationCheckItem } from '../../types/repair';

interface ErrorScreenCardProps {
  error: AppErrorState;
  checks?: ValidationCheckItem[];
  onTryAgain?: () => void;
  onReset: () => void;
}

export const ErrorScreenCard: React.FC<ErrorScreenCardProps> = ({
  error,
  checks,
  onTryAgain,
  onReset,
}) => {
  const [copied, setCopied] = useState(false);

  const icon = (() => {
    switch (error.category) {
      case 'file_too_large':
      case 'memory_issue':
        return <HardDrive className="w-6 h-6" />;
      case 'encrypted_file':
        return <Lock className="w-6 h-6" />;
      case 'unsupported_format':
      case 'invalid_file':
        return <FileWarning className="w-6 h-6" />;
      default:
        return <XCircle className="w-6 h-6" />;
    }
  })();

  return (
    <div className="max-w-2xl mx-auto animate-fade-up">
      <div className="bg-white rounded-2xl border border-[#FECACA] shadow-[0_12px_36px_-12px_rgba(220,38,38,0.12)] p-6 sm:p-8 space-y-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-[#FEE2E2] text-[#DC2626] flex items-center justify-center shrink-0">
            {icon}
          </div>
          <div>
            <span className="inline-block text-[11px] font-semibold uppercase tracking-wider text-[#DC2626] mb-1">
              {error.category.replace('_', ' ')}
            </span>
            <h2 className="text-lg sm:text-xl font-bold text-[#172033]">{error.title}</h2>
            <p className="text-sm text-[#64748B] mt-1">{error.message}</p>
          </div>
        </div>

        {checks && checks.length > 0 && (
          <div className="border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0] bg-[#F8FAFC]">
            {checks.map((chk) => (
              <div key={chk.id} className="flex items-start gap-3 px-4 py-2.5 text-xs">
                <span
                  className={`mt-1 w-2 h-2 rounded-full shrink-0 ${
                    chk.status === 'passed'
                      ? 'bg-[#16A34A]'
                      : chk.status === 'warning'
                        ? 'bg-[#F59E0B]'
                        : 'bg-[#DC2626]'
                  }`}
                />
                <div>
                  <div className="font-semibold text-[#172033]">{chk.label}</div>
                  <div className="text-[#64748B]">{chk.detail}</div>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="p-4 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-xs sm:text-sm text-[#92400E]">
          <span className="font-semibold">Suggested action: </span>
          {error.nextAction}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={async () => {
              const text = `${error.title}\n${error.message}\nSuggested action: ${error.nextAction}`;
              try {
                await navigator.clipboard.writeText(text);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              } catch {
                // Ignore clipboard errors
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E8F0] text-xs font-medium text-[#64748B] hover:text-[#172033]"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                Copied details
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copy details
              </>
            )}
          </button>

          <div className="flex items-center gap-2.5">
            {error.canRetry && onTryAgain && (
              <button
                type="button"
                onClick={onTryAgain}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-sm font-semibold text-[#172033]"
              >
                <RotateCcw className="w-4 h-4" />
                Try Again
              </button>
            )}
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-sm font-semibold shadow-xs"
            >
              Choose Another File
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface PartialRecoveryModalProps {
  isOpen: boolean;
  fileName: string;
  omittedCount: number;
  onClose: () => void;
}

export const PartialRecoveryModal: React.FC<PartialRecoveryModalProps> = ({
  isOpen,
  fileName,
  omittedCount,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="partial-modal-title"
    >
      <div className="w-full max-w-md bg-white rounded-2xl border border-[#FDE68A] shadow-2xl p-6 relative animate-modal-in">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close warning modal"
          className="absolute top-4 right-4 p-1.5 rounded-lg text-[#64748B] hover:text-[#172033] hover:bg-[#F1F5F9]"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="w-12 h-12 mx-auto rounded-full bg-[#FEF3C7] text-[#D97706] flex items-center justify-center mb-4">
          <AlertTriangle className="w-6 h-6" />
        </div>

        <div className="text-center space-y-2">
          <h3 id="partial-modal-title" className="text-lg font-bold text-[#172033]">
            Partial Recovery Completed
          </h3>
          <p className="text-sm text-[#64748B]">
            Your file was partially recovered. Some workbook elements may be missing.
          </p>
        </div>

        <div className="mt-4 p-3.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E] space-y-1">
          <div className="font-semibold truncate">{fileName}</div>
          <div>
            {omittedCount > 0
              ? `${omittedCount} damaged element(s) could not be recovered and were safely omitted.`
              : 'Review the recovered sheets in the preview grid before downloading.'}
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full py-2.5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-white text-sm font-semibold transition-colors"
        >
          Inspect Recovered Data
        </button>
      </div>
    </div>
  );
};
