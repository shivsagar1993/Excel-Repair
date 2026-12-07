import React from 'react';
import {
  FileSearch,
  CheckCircle2,
  Loader2,
  Circle,
  FileSpreadsheet,
  Clock,
  X,
} from 'lucide-react';
import { ScanPhase } from '../../types/repair';
import { formatBytes } from '../../engine/validation';

interface ScanningScreenProps {
  fileName: string;
  fileSizeBytes?: number;
  currentPhase: ScanPhase | string;
  completed?: number;
  total?: number;
  elapsedSeconds: number;
  onCancel: () => void;
}

const SCANNING_STAGES = [
  { id: 'format', label: 'Validating file format' },
  { id: 'integrity', label: 'Checking file integrity' },
  { id: 'structure', label: 'Inspecting workbook structure' },
  { id: 'worksheets', label: 'Analyzing worksheets' },
  { id: 'formulas', label: 'Checking formulas and cell data' },
  { id: 'corrupted', label: 'Identifying corrupted elements' },
] as const;

function mapPhaseToStageIndex(phase: string): number {
  switch (phase) {
    case 'Reading package':
      return 1; // format done, checking integrity active
    case 'Checking workbook structure':
      return 2; // inspecting workbook structure active
    case 'Checking worksheets':
      return 3; // analyzing worksheets active
    case 'Checking relationships':
      return 4; // checking formulas & cell data active
    case 'Preparing repair plan':
      return 5; // identifying corrupted elements active
    default:
      return 0;
  }
}

function formatElapsed(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const ScanningScreen: React.FC<ScanningScreenProps> = ({
  fileName,
  fileSizeBytes,
  currentPhase,
  completed,
  total,
  elapsedSeconds,
  onCancel,
}) => {
  const activeStageIdx = mapPhaseToStageIndex(currentPhase);

  // Compute real progress percentage from worker completed/total or stage index
  const pct =
    completed !== undefined && total && total > 0
      ? Math.min(98, Math.max(8, Math.round((completed / total) * 100)))
      : Math.min(95, Math.round(((activeStageIdx + 1) / SCANNING_STAGES.length) * 100));

  return (
    <div className="max-w-2xl mx-auto animate-fade-up">
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_12px_36px_-12px_rgba(15,23,42,0.08)] p-5 sm:p-8 space-y-6">
        {/* Header with Animated Scanning Icon */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-[#EEF2FF] border border-[#E0E7FF] text-[#4F46E5] flex items-center justify-center shrink-0 animate-scan-float">
              <FileSearch className="w-6 h-6" strokeWidth={1.75} />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-[#172033]">
                Analyzing Your Excel File
              </h2>
              <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
                Please wait while REA checks your workbook structure and identifies possible
                corruption.
              </p>
            </div>
          </div>
        </div>

        {/* File & Elapsed Time Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs sm:text-sm">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileSpreadsheet className="w-4 h-4 text-[#4F46E5] shrink-0" />
            <span className="font-semibold text-[#172033] truncate max-w-[220px] sm:max-w-[320px]">
              {fileName}
            </span>
            {fileSizeBytes !== undefined && (
              <span className="text-[#64748B] text-xs tabular-nums shrink-0">
                ({formatBytes(fileSizeBytes)})
              </span>
            )}
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-[#64748B] tabular-nums">
            <Clock className="w-3.5 h-3.5 text-[#4F46E5]" />
            <span>Elapsed {formatElapsed(elapsedSeconds)}</span>
          </div>
        </div>

        {/* Progress Bar & Percentage Counter */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs sm:text-sm">
            <span className="font-medium text-[#172033]">
              Current operation:{' '}
              <span className="text-[#4F46E5] font-semibold">{currentPhase}</span>
            </span>
            <span className="font-mono font-bold text-[#4F46E5] tabular-nums">{pct}%</span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-[#E2E8F0] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#4F46E5] animate-progress-stripes transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        {/* 6-Stage Scanning Checklist */}
        <div className="border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0] bg-white">
          {SCANNING_STAGES.map((stage, idx) => {
            const isDone = idx < activeStageIdx;
            const isActive = idx === activeStageIdx;

            return (
              <div
                key={stage.id}
                className={`flex items-center justify-between px-4 py-3 text-xs sm:text-sm transition-colors ${
                  isActive ? 'bg-[#EEF2FF]/50' : ''
                }`}
              >
                <div className="flex items-center gap-3">
                  {isDone ? (
                    <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" strokeWidth={2} />
                  ) : isActive ? (
                    <Loader2
                      className="w-4 h-4 text-[#4F46E5] animate-spin shrink-0"
                      strokeWidth={2}
                    />
                  ) : (
                    <Circle className="w-4 h-4 text-[#CBD5E1] shrink-0" strokeWidth={1.75} />
                  )}
                  <span
                    className={
                      isDone
                        ? 'text-[#172033] font-medium'
                        : isActive
                          ? 'text-[#4F46E5] font-semibold'
                          : 'text-[#94A3B8]'
                    }
                  >
                    {stage.label}
                  </span>
                </div>
                <span className="text-[11px] font-medium shrink-0">
                  {isDone ? (
                    <span className="text-[#16A34A]">Done</span>
                  ) : isActive ? (
                    <span className="text-[#4F46E5]">Scanning...</span>
                  ) : (
                    <span className="text-[#94A3B8]">Pending</span>
                  )}
                </span>
              </div>
            );
          })}
        </div>

        {/* Cancel Action */}
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E2E8F0] text-xs sm:text-sm font-medium text-[#64748B] hover:text-[#172033] hover:bg-[#F8FAFC] transition-colors"
          >
            <X className="w-4 h-4" />
            Cancel Scan
          </button>
        </div>
      </div>
    </div>
  );
};
