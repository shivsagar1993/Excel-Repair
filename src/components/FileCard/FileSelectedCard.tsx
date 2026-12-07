import React, { useRef, useState } from 'react';
import {
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Trash2,
  RefreshCw,
  ArrowRight,
  ChevronDown,
  ShieldCheck,
} from 'lucide-react';
import { FileValidationResult } from '../../types/repair';
import { formatBytes } from '../../engine/validation';

interface FileSelectedCardProps {
  validation: FileValidationResult;
  onStartScan: () => void;
  onChangeFile: (file: File) => void;
  onRemoveFile: () => void;
}

export const FileSelectedCard: React.FC<FileSelectedCardProps> = ({
  validation,
  onStartScan,
  onChangeFile,
  onRemoveFile,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showChecks, setShowChecks] = useState(false);

  const extLabel = validation.extension.replace('.', '').toUpperCase() || 'XLSX';

  return (
    <div className="max-w-2xl mx-auto animate-fade-up">
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xlsm,.xltx,.xltm,.xls,.xlsb"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onChangeFile(e.target.files[0]);
          }
          e.target.value = '';
        }}
      />

      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_12px_36px_-12px_rgba(15,23,42,0.08)] p-5 sm:p-7 space-y-6">
        {/* Top File Identity Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-[#EEF2FF] border border-[#E0E7FF] text-[#4F46E5] flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-6 h-6" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-semibold text-[#172033] truncate max-w-[260px] sm:max-w-[360px]">
                  {validation.fileName}
                </h2>
                <span className="px-2 py-0.5 rounded-md bg-[#F1F5F9] border border-[#E2E8F0] text-[11px] font-mono font-semibold text-[#475569]">
                  .{extLabel}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[#64748B] mt-0.5 tabular-nums">
                {validation.detectedFormat} • {formatBytes(validation.fileSizeBytes)}
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#DCFCE7] text-[#16A34A] text-xs font-semibold shrink-0 self-start sm:self-center">
            <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={2} />
            Ready to scan
          </span>
        </div>

        {/* Compact Info Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] p-3.5 text-xs">
          <div>
            <span className="text-[#64748B] block">File Extension</span>
            <span className="font-semibold text-[#172033] font-mono mt-0.5 block">
              {validation.extension || 'Unknown'}
            </span>
          </div>
          <div>
            <span className="text-[#64748B] block">File Size</span>
            <span className="font-semibold text-[#172033] tabular-nums mt-0.5 block">
              {formatBytes(validation.fileSizeBytes)}
            </span>
          </div>
          <div>
            <span className="text-[#64748B] block">Upload Status</span>
            <span className="font-semibold text-[#16A34A] mt-0.5 block">
              Validated locally
            </span>
          </div>
        </div>

        {/* Collapsible Preflight Checks */}
        <div className="border border-[#E2E8F0] rounded-xl overflow-hidden">
          <button
            type="button"
            onClick={() => setShowChecks((s) => !s)}
            className="w-full px-4 py-3 bg-[#F8FAFC] flex items-center justify-between text-xs font-semibold text-[#172033] hover:bg-[#F1F5F9] transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#16A34A]" />
              Preflight Validation Checks ({validation.checks.length} passed)
            </span>
            <ChevronDown
              className={`w-4 h-4 text-[#64748B] transition-transform ${
                showChecks ? 'rotate-180' : ''
              }`}
            />
          </button>
          {showChecks && (
            <div className="divide-y divide-[#E2E8F0] bg-white">
              {validation.checks.map((chk) => (
                <div key={chk.id} className="flex items-start gap-3 px-4 py-2.5 text-xs">
                  {chk.status === 'passed' && (
                    <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
                  )}
                  {chk.status === 'warning' && (
                    <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
                  )}
                  {chk.status === 'failed' && (
                    <XCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="font-semibold text-[#172033]">{chk.label}</div>
                    <div className="text-[#64748B] mt-0.5">{chk.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRemoveFile}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] text-[#64748B] hover:text-[#DC2626] hover:border-[#FECACA] hover:bg-[#FEF2F2] text-sm font-medium transition-colors"
            >
              <Trash2 className="w-4 h-4" strokeWidth={1.75} />
              Remove File
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] text-[#172033] hover:bg-[#F8FAFC] text-sm font-medium transition-colors"
            >
              <RefreshCw className="w-4 h-4 text-[#64748B]" strokeWidth={1.75} />
              Change File
            </button>
          </div>

          <button
            type="button"
            onClick={onStartScan}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-sm font-semibold shadow-sm transition-all active:scale-[0.98]"
          >
            Start Scan
            <ArrowRight className="w-4 h-4" strokeWidth={2} />
          </button>
        </div>
      </div>
    </div>
  );
};
