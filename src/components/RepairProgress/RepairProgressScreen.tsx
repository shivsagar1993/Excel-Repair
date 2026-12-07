import React from 'react';
import {
  FileSpreadsheet,
  CheckCircle2,
  Loader2,
  Circle,
  Clock,
  X,
  Wrench,
} from 'lucide-react';
import { RepairPhase, ScanPhase } from '../../types/repair';
import { formatBytes } from '../../engine/validation';

interface RepairProgressScreenProps {
  fileName: string;
  fileSizeBytes?: number;
  currentPhase: RepairPhase | ScanPhase | string;
  completed?: number;
  total?: number;
  elapsedSeconds: number;
  onCancel: () => void;
}

const REPAIR_STAGES = [
  { id: 'structure', label: 'Recovering workbook structure' },
  { id: 'rels', label: 'Rebuilding worksheet relationships' },
  { id: 'data', label: 'Recovering spreadsheet data' },
  { id: 'formulas', label: 'Recovering formulas' },
  { id: 'styles', label: 'Restoring formatting where possible' },
  { id: 'validate', label: 'Validating repaired workbook' },
] as const;

function mapRepairPhaseToIndex(phase: string): number {
  switch (phase) {
    case 'Creating working copy':
      return 0;
    case 'Repairing workbook structure':
      return 1;
    case 'Checking worksheets':
    case 'Recovering worksheets':
      return 2;
    case 'Validating output':
      return 5;
    default:
      return 0;
  }
}

function formatElapsed(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const RepairProgressScreen: React.FC<RepairProgressScreenProps> = ({
  fileName,
  fileSizeBytes,
  currentPhase,
  completed,
  total,
  elapsedSeconds,
  onCancel,
}) => {
  const activeIdx = mapRepairPhaseToIndex(currentPhase);
  const pct =
    completed !== undefined && total && total > 0
      ? Math.min(99, Math.max(12, Math.round((completed / total) * 100)))
      : Math.min(95, Math.round(((activeIdx + 1) / REPAIR_STAGES.length) * 100));

  const completedTasks = REPAIR_STAGES.slice(0, activeIdx);
  const remainingTasks = REPAIR_STAGES.slice(activeIdx + 1);

  return (
    <div className="max-w-2xl mx-auto animate-fade-up">
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_12px_36px_-12px_rgba(15,23,42,0.08)] p-5 sm:p-8 space-y-6">
        {/* Top Header + Animated Excel Illustration */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            {/* Animated Excel Document Illustration */}
            <div className="relative w-14 h-14 rounded-2xl bg-[#EEF2FF] border border-[#E0E7FF] text-[#4F46E5] flex items-center justify-center shrink-0 animate-scan-float">
              <FileSpreadsheet className="w-7 h-7" strokeWidth={1.75} />
              <div className="absolute -bottom-1.5 -right-1.5 w-6 h-6 rounded-full bg-[#4F46E5] text-white flex items-center justify-center shadow-sm">
                <Wrench className="w-3 h-3" />
              </div>
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-[#172033]">
                Repairing Your Excel File
              </h2>
              <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
                REA is attempting to recover your workbook and restore accessible spreadsheet data.
              </p>
            </div>
          </div>

          <div className="text-left sm:text-right shrink-0">
            <div className="text-3xl sm:text-4xl font-bold font-mono text-[#4F46E5] tabular-nums">
              {pct}%
            </div>
            <div className="text-[11px] font-medium text-[#64748B]">Overall progress</div>
          </div>
        </div>

        {/* File Info & Elapsed */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs sm:text-sm">
          <div className="flex items-center gap-2 min-w-0">
            <FileSpreadsheet className="w-4 h-4 text-[#4F46E5] shrink-0" />
            <span className="font-semibold text-[#172033] truncate max-w-[220px] sm:max-w-[320px]">
              {fileName}
            </span>
            {fileSizeBytes !== undefined && (
              <span className="text-[#64748B] text-xs tabular-nums">
                ({formatBytes(fileSizeBytes)})
              </span>
            )}
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-[#64748B] tabular-nums">
            <Clock className="w-3.5 h-3.5 text-[#4F46E5]" />
            <span>{formatElapsed(elapsedSeconds)}</span>
          </div>
        </div>

        {/* Animated Progress Bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#64748B]">
              Current stage: <span className="font-semibold text-[#172033]">{currentPhase}</span>
            </span>
            <span className="font-semibold text-[#4F46E5]">
              {completedTasks.length} of {REPAIR_STAGES.length} steps
            </span>
          </div>
          <div className="w-full h-3 rounded-full bg-[#E2E8F0] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#4F46E5] animate-progress-stripes transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        {/* Completed, Active & Remaining Repair Tasks */}
        <div className="border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0] bg-white">
          {REPAIR_STAGES.map((stage, idx) => {
            const isDone = idx < activeIdx;
            const isActive = idx === activeIdx;

            return (
              <div
                key={stage.id}
                className={`flex items-center justify-between px-4 py-3 text-xs sm:text-sm ${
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
                    <span className="text-[#16A34A]">Completed</span>
                  ) : isActive ? (
                    <span className="text-[#4F46E5]">In progress</span>
                  ) : (
                    <span className="text-[#94A3B8]">Remaining ({remainingTasks.length > 0 ? 'Queued' : 'Next'})</span>
                  )}
                </span>
              </div>
            );
          })}
        </div>

        {/* Cancel */}
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E2E8F0] text-xs sm:text-sm font-medium text-[#64748B] hover:text-[#172033] hover:bg-[#F8FAFC] transition-colors"
          >
            <X className="w-4 h-4" />
            Cancel Repair
          </button>
        </div>
      </div>
    </div>
  );
};
