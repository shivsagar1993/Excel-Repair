import React from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Loader2,
  FileSpreadsheet,
  ArrowRight,
} from 'lucide-react';
import { FileValidationResult, RepairPhase, ScanPhase } from '../types/repair';
import { formatBytes } from '../engine/validation';

interface ValidationScreenProps {
  validation: FileValidationResult;
  onContinue: () => void;
  onReset: () => void;
}

export const ValidationScreen: React.FC<ValidationScreenProps> = ({
  validation,
  onContinue,
}) => {
  return (
    <div className="w-full space-y-6">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 p-4 rounded-xl bg-[#1b1f1d] border border-white/[0.08]">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-lg bg-[#16a34a]/15 border border-[#22c55e]/30 text-[#22c55e] flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-6 h-6" strokeWidth={1.5} />
          </div>
          <div className="min-w-0 max-w-[24ch]">
            <h2
              className="text-base sm:text-lg font-semibold text-white truncate"
              title={validation.fileName}
            >
              {validation.fileName}
            </h2>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#22c55e] mt-0.5">
              <span className="w-2 h-2 rounded-full bg-[#22c55e]" />
              Preflight passed
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs tabular-nums">
          <div>
            <div className="text-slate-500">File size</div>
            <div className="text-slate-200 font-medium mt-0.5">
              {formatBytes(validation.fileSizeBytes)}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Format</div>
            <div className="text-slate-200 font-medium mt-0.5">{validation.detectedFormat}</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onContinue}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#16a34a] text-white font-semibold text-base hover:bg-[#15803d] focus:outline-none focus:ring-2 focus:ring-[#facc15] focus:ring-offset-2 focus:ring-offset-[#141715] transition-colors"
          >
            Scan workbook
            <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      </div>

      <div className="border border-white/[0.08] bg-[#1b1f1d] rounded-xl divide-y divide-white/[0.06]">
        {validation.checks.map((chk) => (
          <div key={chk.id} className="flex items-start gap-3 px-4 py-3 text-sm">
            {chk.status === 'passed' && (
              <CheckCircle2 className="w-4 h-4 text-[#22c55e] shrink-0 mt-0.5" strokeWidth={1.5} />
            )}
            {chk.status === 'warning' && (
              <AlertTriangle className="w-4 h-4 text-[#facc15] shrink-0 mt-0.5" strokeWidth={1.5} />
            )}
            {chk.status === 'failed' && (
              <XCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" strokeWidth={1.5} />
            )}
            {chk.status === 'pending' && (
              <Loader2 className="w-4 h-4 text-[#facc15] animate-spin shrink-0 mt-0.5" strokeWidth={1.5} />
            )}
            <div>
              <div className="font-medium text-white">{chk.label}</div>
              <div className="text-slate-400 text-xs">{chk.detail}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

interface ProgressScreenProps {
  mode: 'upload' | 'scan' | 'repair';
  fileName: string;
  fileSizeBytes?: number;
  fileFormat?: string;
  currentPhase: ScanPhase | RepairPhase;
  completed?: number;
  total?: number;
  uploadProgress?: number;
  onCancel: () => void;
}

const UPLOAD_PHASES = [
  'Reading file',
  'Checking file signature',
  'Preparing validation',
] as const;

const SCAN_PHASES: ScanPhase[] = [
  'Reading package',
  'Checking workbook structure',
  'Checking worksheets',
  'Checking relationships',
  'Preparing repair plan',
];

const REPAIR_PHASES: RepairPhase[] = [
  'Creating working copy',
  'Repairing workbook structure',
  'Recovering worksheets',
  'Validating output',
];

export const ProgressScreen: React.FC<ProgressScreenProps> = ({
  mode,
  fileName,
  fileSizeBytes = 0,
  fileFormat,
  currentPhase,
  completed,
  total,
  uploadProgress = 25,
}) => {
  const phases: readonly string[] =
    mode === 'upload' ? UPLOAD_PHASES : mode === 'scan' ? SCAN_PHASES : REPAIR_PHASES;
  const activeIdx =
    mode === 'upload'
      ? uploadProgress >= 100
        ? 2
        : uploadProgress >= 50
        ? 1
        : 0
      : Math.max(0, phases.indexOf(currentPhase));
  const progressWidth = (() => {
    if (mode === 'upload') {
      return Math.min(100, Math.max(10, uploadProgress));
    }
    const basePct = (activeIdx / phases.length) * 100;
    const stepPct = 100 / phases.length;
    if (
      mode === 'scan' &&
      currentPhase === 'Checking worksheets' &&
      completed &&
      total &&
      total > 0
    ) {
      return Math.min(100, Math.round(basePct + stepPct * (completed / total)));
    }
    return Math.round(((activeIdx + 1) / phases.length) * 100);
  })();
  const isLargeFile = fileSizeBytes >= 5 * 1024 * 1024;

  return (
    <div
      className="w-full space-y-6"
      role="status"
      aria-live="polite"
    >
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 p-4 rounded-xl bg-[#1b1f1d] border border-white/[0.08]">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-lg bg-[#16a34a]/15 border border-[#22c55e]/30 text-[#22c55e] flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-6 h-6" strokeWidth={1.5} />
          </div>
          <div className="min-w-0 max-w-[24ch]">
            <h2
              className="text-base sm:text-lg font-semibold text-white truncate"
              title={fileName}
            >
              {fileName}
            </h2>
            <p className="text-xs text-[#facc15] font-medium mt-0.5">
              {mode === 'upload'
                ? 'Uploading workbook'
                : mode === 'scan'
                ? 'Scanning workbook'
                : 'Repairing workbook'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs tabular-nums">
          <div>
            <div className="text-slate-500">File size</div>
            <div className="text-slate-200 font-medium mt-0.5">
              {fileSizeBytes > 0 ? formatBytes(fileSizeBytes) : '—'}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Format</div>
            <div className="text-slate-200 font-medium mt-0.5">{fileFormat ?? '—'}</div>
          </div>
        </div>

        <button
          type="button"
          disabled
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#16a34a]/20 border border-[#22c55e]/30 text-[#22c55e] text-base font-semibold shrink-0 self-start xl:self-center cursor-default"
        >
          <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} />
          {mode === 'upload'
            ? 'Uploading...'
            : mode === 'scan'
            ? 'Scanning...'
            : 'Repairing...'}
        </button>
      </div>

      {isLargeFile && (
        <div className="px-3.5 py-2.5 rounded-xl bg-[#1b1f1d] border border-white/[0.08] text-xs text-slate-300">
          <span className="font-semibold text-[#facc15]">Deep scan mode:</span> Inspecting all
          worksheets, formatting, and links locally inside your browser.
        </div>
      )}

      {/* Animated progress bar with single current phase below */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between text-xs font-medium text-slate-400 tabular-nums">
          <span>
            Stage {activeIdx + 1} of {phases.length}
          </span>
          <span className="text-[#facc15] font-semibold">{progressWidth}%</span>
        </div>
        <div className="w-full h-2.5 bg-[#1b1f1d] rounded-full overflow-hidden border border-white/[0.08]">
          <div
            className="h-full animate-scan-bar transition-transform duration-500 ease-out rounded-full"
            style={{ width: `${progressWidth}%` }}
          />
        </div>
        <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-300 tabular-nums pt-0.5">
          <Loader2 className="w-3.5 h-3.5 text-[#facc15] animate-spin shrink-0" strokeWidth={1.75} />
          <span className="font-medium text-white">
            {mode === 'upload' ? UPLOAD_PHASES[activeIdx] : currentPhase}
            {mode === 'scan' && currentPhase === 'Checking worksheets' && completed && total
              ? ` (sheet ${completed} of ${total})`
              : ''}
          </span>
        </div>
      </div>
    </div>
  );
};
