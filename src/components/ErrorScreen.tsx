import React, { useState } from 'react';
import { XCircle, AlertTriangle, CheckCircle2, RotateCcw, Copy, Check, Download } from 'lucide-react';
import { ValidationCheckItem } from '../types/repair';

interface ErrorScreenProps {
  title: string;
  message: string;
  nextAction: string;
  checks?: ValidationCheckItem[];
  onRetry?: () => void;
  onReset: () => void;
}

export const ErrorScreen: React.FC<ErrorScreenProps> = ({
  title,
  message,
  nextAction,
  checks,
  onRetry,
  onReset,
}) => {
  const [copied, setCopied] = useState(false);

  return (
    <div className="w-full space-y-6">
      <div className="flex items-start gap-4">
        <div className="w-10 h-10 rounded-xl bg-red-500/15 border border-red-500/30 text-red-400 flex items-center justify-center shrink-0">
          <XCircle className="w-5 h-5" strokeWidth={1.5} />
        </div>
        <div>
          <h2 className="text-lg sm:text-xl font-semibold text-white">{title}</h2>
          <p className="text-sm text-slate-300 mt-1">{message}</p>
        </div>
      </div>

      {checks && checks.length > 0 && (
        <div className="border border-white/[0.08] bg-[#1b1f1d] rounded-xl divide-y divide-white/[0.06]">
          {checks.map((chk) => (
            <div key={chk.id} className="flex items-start gap-3 px-4 py-3 text-sm">
              {chk.status === 'passed' && (
                <CheckCircle2 className="w-5 h-5 text-[#22c55e] shrink-0 mt-0.5" />
              )}
              {chk.status === 'warning' && (
                <AlertTriangle className="w-5 h-5 text-[#facc15] shrink-0 mt-0.5" />
              )}
              {chk.status === 'failed' && (
                <XCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
              )}
              <div>
                <div className="font-semibold text-white">{chk.label}</div>
                <div className="text-slate-400 text-xs sm:text-sm">{chk.detail}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="p-4 rounded-xl bg-[#1b1f1d] border border-[#facc15]/25 text-sm text-slate-200">
        <span className="font-semibold text-[#facc15]">Recommended next step: </span>
        {nextAction}
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          onClick={async () => {
            const lines = [
              `Error: ${title}`,
              `Message: ${message}`,
              `Next action: ${nextAction}`,
              ...(checks ?? []).map((c) => `- [${c.status.toUpperCase()}] ${c.label}: ${c.detail}`),
            ];
            try {
              await navigator.clipboard.writeText(lines.join('\n'));
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            } catch {
              // Ignore clipboard errors
            }
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-white/15 text-slate-200 font-medium text-sm hover:bg-[#1b1f1d]"
        >
          {copied ? (
            <>
              <Check className="w-4 h-4 text-[#22c55e]" />
              Copied
            </>
          ) : (
            <>
              <Copy className="w-4 h-4" />
              Copy error details
            </>
          )}
        </button>
        <button
          type="button"
          onClick={() => {
            const report = {
              schemaVersion: '1.0',
              timestamp: new Date().toISOString(),
              overallStatus: 'rejected_or_failed',
              errorTitle: title,
              reason: message,
              recommendedSolution: nextAction,
              checks: checks ?? [],
            };
            const blob = new Blob([JSON.stringify(report, null, 2)], {
              type: 'application/json',
            });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'excel_repair_error_report.json';
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-white/15 text-slate-200 font-medium text-sm hover:bg-[#1b1f1d]"
        >
          <Download className="w-4 h-4" />
          Download report (.json)
        </button>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-white/15 text-slate-200 font-medium text-sm hover:bg-[#1b1f1d]"
          >
            <RotateCcw className="w-4 h-4" strokeWidth={1.5} />
            Retry
          </button>
        )}
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#16a34a] text-white font-medium text-sm hover:bg-[#15803d] focus:outline-none focus:ring-2 focus:ring-[#facc15] focus:ring-offset-2 focus:ring-offset-[#141715] transition-colors"
        >
          <RotateCcw className="w-4 h-4" strokeWidth={1.5} />
          Choose another file
        </button>
      </div>
    </div>
  );
};
