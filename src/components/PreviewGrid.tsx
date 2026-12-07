import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Download,
  FileText,
  RotateCcw,
  Table2,
  ClipboardList,
  Info,
  BarChart3,
  ArrowLeftRight,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
} from 'lucide-react';
import { PreviewCell, PreviewWorkbook, RepairReport } from '../types/repair';
import { formatBytes } from '../engine/validation';

interface PreviewGridProps {
  preview: PreviewWorkbook;
  beforePreview?: PreviewWorkbook;
  report: RepairReport;
  canDownload: boolean;
  onDownloadWorkbook: () => void;
  onDownloadReport: () => void;
  onReset: () => void;
}

function colNumberToLetters(col: number): string {
  let n = col;
  let letters = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters || 'A';
}

const MAX_PREVIEW_ROWS = 150;
const MAX_PREVIEW_COLS = 30;

export const PreviewGrid: React.FC<PreviewGridProps> = ({
  preview,
  beforePreview,
  report,
  canDownload,
  onDownloadWorkbook,
  onDownloadReport,
  onReset,
}) => {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [activeTab, setActiveTab] = useState<'chart' | 'report'>('chart');
  const [previewMode, setPreviewMode] = useState<'after' | 'before'>('after');
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);

  const displayedWorkbook =
    previewMode === 'before' && beforePreview ? beforePreview : preview;
  const activeSheet =
    displayedWorkbook.sheets[activeSheetIdx] ?? displayedWorkbook.sheets[0];

  const { displayRows, displayCols, cellLookup, truncated } = useMemo(() => {
    if (!activeSheet) {
      return {
        displayRows: 0,
        displayCols: 0,
        cellLookup: new Map<string, PreviewCell>(),
        truncated: false,
      };
    }

    const rCount = Math.min(Math.max(activeSheet.rowCount, 8), MAX_PREVIEW_ROWS);
    const cCount = Math.min(Math.max(activeSheet.colCount, 6), MAX_PREVIEW_COLS);
    const lookup = new Map<string, PreviewCell>();
    for (const cell of activeSheet.cells) {
      if (cell.row <= rCount && cell.col <= cCount) {
        lookup.set(`${cell.row}:${cell.col}`, cell);
      }
    }

    return {
      displayRows: rCount,
      displayCols: cCount,
      cellLookup: lookup,
      truncated: activeSheet.rowCount > MAX_PREVIEW_ROWS || activeSheet.colCount > MAX_PREVIEW_COLS,
    };
  }, [activeSheet]);

  const statusMeta = (() => {
    switch (report.overallStatus) {
      case 'no_repair_needed':
        return {
          label: 'No repair needed — workbook is healthy',
          dot: 'bg-[#22c55e]',
          icon: <CheckCircle2 className="w-5 h-5 text-[#22c55e] shrink-0" strokeWidth={1.5} />,
        };
      case 'repaired':
        return {
          label: 'Repaired — all validation checks passed',
          dot: 'bg-[#22c55e]',
          icon: <CheckCircle2 className="w-5 h-5 text-[#22c55e] shrink-0" strokeWidth={1.5} />,
        };
      case 'partially_recovered':
        return {
          label: 'Workbook repaired and validated (some damaged parts omitted)',
          dot: 'bg-[#facc15]',
          icon: <CheckCircle2 className="w-5 h-5 text-[#facc15] shrink-0" strokeWidth={1.5} />,
        };
      default:
        return {
          label: 'Unable to repair — no safe usable output generated',
          dot: 'bg-red-500',
          icon: <XCircle className="w-5 h-5 text-red-400 shrink-0" strokeWidth={1.5} />,
        };
    }
  })();

  return (
    <div className="w-full space-y-6">
      {/* Clean Header Wrapper Card */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 p-4 rounded-xl bg-[#1b1f1d] border border-white/[0.08]">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-lg bg-[#16a34a]/15 border border-[#22c55e]/30 text-[#22c55e] flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-6 h-6" strokeWidth={1.5} />
          </div>
          <div className="min-w-0 max-w-[24ch]">
            <h2
              className="text-base sm:text-lg font-semibold text-white truncate"
              title={report.outputFilename ?? report.originalFilename}
            >
              {report.outputFilename ?? report.originalFilename}
            </h2>
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 mt-0.5">
              {statusMeta.icon}
              <span className="truncate">{statusMeta.label}</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs tabular-nums">
          <div>
            <div className="text-slate-500">Worksheets</div>
            <div className="text-slate-200 font-medium mt-0.5">
              {report.recoveredWorksheets.length} sheet(s)
            </div>
          </div>
          <div>
            <div className="text-slate-500">Recovered cells</div>
            <div className="text-slate-200 font-medium mt-0.5">
              {report.recoveredCellCount.toLocaleString()}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {canDownload && report.outputFilename && (
            <button
              type="button"
              onClick={onDownloadWorkbook}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#16a34a] text-white font-semibold text-base hover:bg-[#15803d] focus:outline-none focus:ring-2 focus:ring-[#facc15] focus:ring-offset-2 focus:ring-offset-[#141715] transition-colors"
            >
              <Download className="w-4 h-4" strokeWidth={1.5} />
              {report.detectedFormat.startsWith('Binary Excel')
                ? 'Export (.xlsx)'
                : 'Download'}
            </button>
          )}
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-white/15 text-slate-200 font-medium text-base hover:bg-[#141715] transition-colors"
          >
            <RotateCcw className="w-4 h-4" strokeWidth={1.5} />
            New file
          </button>
        </div>
      </div>

      {/* Main Preview Panel */}
      <div className="bg-[#141715] rounded-2xl border border-white/[0.08] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-2.5 border-b border-white/[0.08] bg-[#1b1f1d]">
          <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[#facc15]">
            <Table2 className="w-4 h-4" strokeWidth={1.5} />
            Preview
          </div>

          {/* Before / After Preview Toggle */}
          <div className="flex items-center gap-2">
            <ArrowLeftRight className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.5} />
            <div className="inline-flex rounded-lg border border-white/15 bg-[#141715] p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => {
                  setPreviewMode('before');
                  setActiveSheetIdx(0);
                }}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  previewMode === 'before'
                    ? 'bg-[#facc15] text-[#0b0d0c] font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Before repair
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreviewMode('after');
                  setActiveSheetIdx(0);
                }}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  previewMode === 'after'
                    ? 'bg-[#16a34a] text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                After repair
              </button>
            </div>
          </div>
        </div>

        <div>
          <div
            className={`px-4 py-2 text-xs border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2 ${
              previewMode === 'before'
                ? 'bg-[#facc15]/10 text-[#facc15]'
                : 'bg-[#16a34a]/15 text-[#22c55e]'
            }`}
          >
            <span>
              {previewMode === 'before'
                ? 'Before repair: showing raw worksheets detected in the damaged file (before broken parts were fixed or isolated).'
                : 'After repair: showing the cleaned, validated worksheets that will be saved in your downloaded workbook.'}
            </span>
            <span className="font-mono text-[11px] opacity-90">
              {displayedWorkbook.sheets.length} sheet(s) •{' '}
              {displayedWorkbook.totalRecoveredCells.toLocaleString()} cells
            </span>
          </div>
          {displayedWorkbook.sheets.length > 0 ? (
              <>
                <div className="flex items-center gap-1.5 px-4 py-2 bg-[#1b1f1d] border-b border-white/[0.08] overflow-x-auto">
                  {displayedWorkbook.sheets.map((s, idx) => (
                    <button
                      key={`${s.partPath}-${idx}`}
                      type="button"
                      onClick={() => setActiveSheetIdx(idx)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                        idx === activeSheetIdx
                          ? 'bg-[#141715] text-[#facc15] border border-[#facc15]/30'
                          : 'text-slate-300 hover:bg-white/5'
                      }`}
                    >
                      <span>{s.name}</span>
                      {s.status === 'partial' && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#facc15]" />
                      )}
                      {s.status === 'omitted' && (
                        <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                      )}
                    </button>
                  ))}
                </div>

                {activeSheet?.warnings.length > 0 && (
                  <div className="px-4 py-2 bg-[#facc15]/10 border-b border-[#facc15]/25 text-xs text-[#facc15]">
                    {activeSheet.warnings.join(' ')}
                  </div>
                )}

                <div className="overflow-auto max-h-[460px] preview-scroll bg-white text-slate-900">
                  <table className="border-collapse text-xs w-full table-fixed">
                    <thead className="sticky top-0 z-10 bg-slate-100 text-slate-600 font-medium">
                      <tr>
                        <th className="w-12 min-w-[48px] px-2 py-1.5 border-b border-r border-slate-200 text-center bg-slate-200/60 sticky left-0 z-20 tabular-nums">
                          #
                        </th>
                        {Array.from({ length: displayCols }, (_, cIdx) => (
                          <th
                            key={cIdx}
                            className="w-32 min-w-[110px] px-2 py-1.5 border-b border-r border-slate-200 text-center"
                          >
                            {colNumberToLetters(cIdx + 1)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {Array.from({ length: displayRows }, (_, rIdx) => {
                        const rowNum = rIdx + 1;
                        return (
                          <tr key={rowNum} className="hover:bg-emerald-50/30">
                            <td className="px-2 py-1 border-b border-r border-slate-200 bg-slate-50 text-slate-500 font-mono text-center sticky left-0 tabular-nums">
                              {rowNum}
                            </td>
                            {Array.from({ length: displayCols }, (_, cIdx) => {
                              const colNum = cIdx + 1;
                              const cell = cellLookup.get(`${rowNum}:${colNum}`);
                              const isError = cell?.dataType === 'error';
                              const hasFormula = Boolean(cell?.formula);

                              return (
                                <td
                                  key={colNum}
                                  title={
                                    cell
                                      ? [
                                          cell.formula ? `Formula: =${cell.formula}` : '',
                                          cell.warning ? `Warning: ${cell.warning}` : '',
                                        ]
                                          .filter(Boolean)
                                          .join(' | ') || cell.displayValue
                                      : ''
                                  }
                                  className={`px-2 py-1 border-b border-r border-slate-200 truncate ${
                                    isError
                                      ? 'bg-red-50 text-red-800 font-medium'
                                      : cell?.dataType === 'number'
                                      ? 'text-right font-mono tabular-nums text-slate-900'
                                      : 'text-slate-900'
                                  }`}
                                >
                                  {cell ? (
                                    <span className="inline-flex items-center gap-1 max-w-full">
                                      {hasFormula && (
                                        <span className="text-[10px] font-mono px-1 rounded bg-emerald-50 text-[#107c41] shrink-0">
                                          fx
                                        </span>
                                      )}
                                      <span className="truncate">{cell.displayValue}</span>
                                    </span>
                                  ) : null}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {truncated && (
                  <div className="px-4 py-2 bg-slate-50 border-t border-black/[0.06] text-xs text-slate-500 tabular-nums">
                    Preview displays up to {MAX_PREVIEW_ROWS} rows and {MAX_PREVIEW_COLS} columns.
                    All {report.recoveredCellCount.toLocaleString()} recovered cells are included in
                    the downloaded workbook.
                  </div>
                )}
              </>
            ) : (
              <div className="p-8 text-center text-sm text-slate-500">
                No recoverable worksheets are available to preview.
              </div>
            )}
        </div>
      </div>

      {/* Bottom Advanced Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={() => setShowAdvanced((prev) => !prev)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1b1f1d] border border-white/15 text-slate-200 font-medium text-sm hover:bg-[#232825] transition-colors"
        >
          {showAdvanced ? (
            <ChevronUp className="w-4 h-4 text-[#facc15]" strokeWidth={1.75} />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#facc15]" strokeWidth={1.75} />
          )}
          {showAdvanced ? 'Hide advanced details' : 'Advanced'}
        </button>

        <button
          type="button"
          onClick={onDownloadReport}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1b1f1d] border border-white/15 text-slate-300 font-medium text-xs sm:text-sm hover:text-[#facc15] hover:bg-[#232825] transition-colors"
        >
          <FileText className="w-4 h-4" strokeWidth={1.5} />
          Repair report
        </button>
      </div>

      {/* Collapsible Advanced Section */}
      {showAdvanced && (
        <div className="space-y-4">
          {/* Output & Caveat Info */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-4 rounded-xl bg-[#1b1f1d] border border-white/[0.08] text-xs text-slate-400">
            <div>
              {report.outputFilename ? (
                <span>
                  Output: <span className="font-mono font-medium text-[#facc15]">{report.outputFilename}</span>{' '}
                  ({report.detectedFormat})
                </span>
              ) : (
                <span>No output file was produced because validation did not pass</span>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-slate-400">
              <Info className="w-3.5 h-3.5 shrink-0 text-[#22c55e]" strokeWidth={1.5} />
              <span>{report.compatibilityCaveats[0]}</span>
            </div>
          </div>

          {/* Before vs After Summary Comparison Banner */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="bg-[#1b1f1d] rounded-xl border border-white/[0.08] p-4 space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Package Status (Before → After)
              </div>
              <div className="flex items-center gap-2 text-xs sm:text-sm">
                <span className="px-2 py-0.5 rounded bg-[#facc15]/15 border border-[#facc15]/30 text-[#facc15] font-medium">
                  {report.issuesFound.length > 0
                    ? `${report.issuesFound.length} issue(s)`
                    : '0 issues'}
                </span>
                <span className="text-slate-500">→</span>
                <span
                  className={`px-2 py-0.5 rounded border font-medium ${
                    report.validationResult.passed
                      ? 'bg-[#16a34a]/20 border-[#22c55e]/30 text-[#22c55e]'
                      : 'bg-red-500/15 border-red-500/30 text-red-400'
                  }`}
                >
                  {report.validationResult.passed ? 'Valid for Excel' : 'Invalid'}
                </span>
              </div>
              <div className="text-xs text-slate-400">
                {report.validationResult.checksPassed}/{report.validationResult.checksTotal} integrity
                checks passed
              </div>
            </div>

            <div className="bg-[#1b1f1d] rounded-xl border border-white/[0.08] p-4 space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Worksheets (Before → After)
              </div>
              <div className="flex items-center gap-2 text-xs sm:text-sm tabular-nums">
                <span className="px-2 py-0.5 rounded bg-[#141715] border border-white/10 text-slate-200 font-medium">
                  {beforePreview ? beforePreview.sheets.length : preview.sheets.length} total
                  {beforePreview &&
                  beforePreview.sheets.filter((s) => s.status === 'omitted').length > 0
                    ? ` (${beforePreview.sheets.filter((s) => s.status === 'omitted').length} broken)`
                    : ''}
                </span>
                <span className="text-slate-500">→</span>
                <span className="px-2 py-0.5 rounded bg-[#16a34a]/20 border border-[#22c55e]/30 text-[#22c55e] font-medium">
                  {preview.sheets.length} intact
                </span>
              </div>
              <div className="text-xs text-slate-400 tabular-nums">
                {report.recoveredCellCount.toLocaleString()} cells preserved
              </div>
            </div>

            <div className="bg-[#1b1f1d] rounded-xl border border-white/[0.08] p-4 space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Repairs Applied
              </div>
              <div className="text-xs sm:text-sm font-medium text-white tabular-nums">
                {report.repairActionsAttempted.length} repair action(s) executed
              </div>
              <div className="text-xs text-[#facc15] font-mono truncate">
                {report.repairActionsAttempted.length > 0
                  ? report.repairActionsAttempted.map((a) => a.ruleId).join(', ')
                  : 'No structural modifications needed'}
              </div>
            </div>
          </div>

          {/* Warnings / Omitted items */}
          {(report.warnings.length > 0 || report.omittedItems.length > 0) && (
            <div className="bg-[#1b1f1d] rounded-xl border border-[#facc15]/30 p-4 space-y-2 text-sm">
              <div className="font-medium text-[#facc15] flex items-center gap-2 text-xs sm:text-sm">
                <AlertTriangle className="w-4 h-4 text-[#facc15] shrink-0" strokeWidth={1.5} />
                Recovery notes
              </div>
              {report.warnings.length > 0 && (
                <ul className="list-disc pl-5 text-slate-300 space-y-1 text-xs">
                  {report.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              )}
              {report.omittedItems.length > 0 && (
                <div className="text-xs text-slate-400 pt-1">
                  <span className="font-medium text-white">Omitted:</span>{' '}
                  {report.omittedItems.slice(0, 6).join(' • ')}
                  {report.omittedItems.length > 6
                    ? ` • +${report.omittedItems.length - 6} more`
                    : ''}
                </div>
              )}
            </div>
          )}

          {/* Chart / Report Tabs */}
          <div className="bg-[#141715] rounded-2xl border border-white/[0.08] overflow-hidden">
            <div className="flex gap-1 px-4 sm:px-6 border-b border-white/[0.08] bg-[#1b1f1d]">
              <button
                type="button"
                onClick={() => setActiveTab('chart')}
                className={`inline-flex items-center gap-2 px-4 py-3 text-xs sm:text-sm font-medium border-b-2 transition-colors ${
                  activeTab === 'chart'
                    ? 'border-[#facc15] text-[#facc15] bg-[#141715]'
                    : 'border-transparent text-slate-400 hover:text-white'
                }`}
              >
                <BarChart3 className="w-4 h-4" strokeWidth={1.5} />
                Recovery chart
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('report')}
                className={`inline-flex items-center gap-2 px-4 py-3 text-xs sm:text-sm font-medium border-b-2 transition-colors ${
                  activeTab === 'report'
                    ? 'border-[#facc15] text-[#facc15] bg-[#141715]'
                    : 'border-transparent text-slate-400 hover:text-white'
                }`}
              >
                <ClipboardList className="w-4 h-4" strokeWidth={1.5} />
                Repair report
              </button>
            </div>

        {activeTab === 'chart' && (
          <div className="p-6 space-y-6 text-sm">
            <div>
              <h3 className="font-semibold text-white text-base">
                Before and after repair comparison
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Readable worksheets and cells before and after automatic repair
              </p>
            </div>

            {(() => {
              const beforeCells = beforePreview?.totalRecoveredCells ?? 0;
              const afterCells = preview.totalRecoveredCells;
              const maxCells = Math.max(1, beforeCells, afterCells);

              const beforeSheets =
                beforePreview?.sheets.filter((s) => s.status !== 'omitted').length ?? 0;
              const afterSheets = preview.sheets.length;
              const maxSheets = Math.max(1, beforeSheets, afterSheets);

              return (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="p-4 rounded-xl border border-white/[0.08] bg-[#1b1f1d] space-y-4">
                    <div className="font-medium text-white">Readable cells</div>
                    <div className="space-y-3 tabular-nums">
                      <div>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-slate-300">Before repair</span>
                          <span className="font-mono font-medium text-[#facc15]">
                            {beforeCells.toLocaleString()}
                          </span>
                        </div>
                        <div className="w-full h-2.5 bg-[#141715] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#facc15] rounded-full transition-transform duration-500"
                            style={{ width: `${Math.round((beforeCells / maxCells) * 100)}%` }}
                          />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-slate-300">After repair</span>
                          <span className="font-mono font-medium text-[#22c55e]">
                            {afterCells.toLocaleString()}
                          </span>
                        </div>
                        <div className="w-full h-2.5 bg-[#141715] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#16a34a] rounded-full transition-transform duration-500"
                            style={{ width: `${Math.round((afterCells / maxCells) * 100)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl border border-white/[0.08] bg-[#1b1f1d] space-y-4">
                    <div className="font-medium text-white">Readable worksheets</div>
                    <div className="space-y-3 tabular-nums">
                      <div>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-slate-300">Before repair</span>
                          <span className="font-mono font-medium text-[#facc15]">
                            {beforeSheets}
                          </span>
                        </div>
                        <div className="w-full h-2.5 bg-[#141715] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#facc15] rounded-full transition-transform duration-500"
                            style={{ width: `${Math.round((beforeSheets / maxSheets) * 100)}%` }}
                          />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-slate-300">After repair</span>
                          <span className="font-mono font-medium text-[#22c55e]">
                            {afterSheets}
                          </span>
                        </div>
                        <div className="w-full h-2.5 bg-[#141715] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#16a34a] rounded-full transition-transform duration-500"
                            style={{ width: `${Math.round((afterSheets / maxSheets) * 100)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Per-worksheet Before -> After status breakdown */}
            <div className="border border-white/[0.08] rounded-xl overflow-hidden bg-[#1b1f1d]">
              <div className="px-4 py-2.5 bg-[#141715] border-b border-white/[0.08] text-xs font-semibold text-white">
                Worksheet-by-worksheet comparison (Before → After)
              </div>
              <div className="divide-y divide-white/[0.06]">
                {(beforePreview?.sheets ?? preview.sheets).map((bs, idx) => {
                  const afterMatch = preview.sheets.find(
                    (as) => as.partPath === bs.partPath || as.name === bs.name
                  );
                  return (
                    <div
                      key={`${bs.partPath}-${idx}`}
                      className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="font-medium text-white">{bs.name}</div>
                      <div className="flex items-center gap-2 font-mono tabular-nums">
                        <span
                          className={`px-2 py-0.5 rounded border ${
                            bs.status === 'omitted'
                              ? 'bg-red-500/15 border-red-500/30 text-red-400'
                              : bs.status === 'partial'
                              ? 'bg-[#facc15]/15 border-[#facc15]/30 text-[#facc15]'
                              : 'bg-[#141715] border-white/10 text-slate-300'
                          }`}
                        >
                          Before: {bs.status === 'omitted' ? 'Missing / Corrupt' : `${bs.rowCount.toLocaleString()} rows × ${bs.colCount.toLocaleString()} cols`}
                        </span>
                        <span className="text-slate-500">→</span>
                        <span
                          className={`px-2 py-0.5 rounded border ${
                            afterMatch
                              ? 'bg-[#16a34a]/20 border-[#22c55e]/30 text-[#22c55e]'
                              : 'bg-white/5 border-white/10 text-slate-400'
                          }`}
                        >
                          After: {afterMatch ? `${afterMatch.rowCount.toLocaleString()} rows × ${afterMatch.colCount.toLocaleString()} cols (${afterMatch.status})` : 'Omitted safely'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'report' && (
          <div className="p-6 space-y-6 text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
              <div className="p-3.5 rounded-xl bg-[#1b1f1d] border border-white/[0.08]">
                <div className="text-xs text-slate-400">Original filename</div>
                <div className="font-medium text-white truncate mt-0.5">
                  {report.originalFilename}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#1b1f1d] border border-white/[0.08]">
                <div className="text-xs text-slate-400">Format and size</div>
                <div className="font-medium text-white mt-0.5">
                  {report.detectedFormat} • {formatBytes(report.fileSizeBytes)}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#1b1f1d] border border-white/[0.08]">
                <div className="text-xs text-slate-400">Recovered data</div>
                <div className="font-medium text-[#22c55e] mt-0.5">
                  {report.recoveredWorksheets.length} sheet(s),{' '}
                  {report.recoveredCellCount.toLocaleString()} cell(s)
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#1b1f1d] border border-white/[0.08]">
                <div className="text-xs text-slate-400">Scan timestamp</div>
                <div className="font-mono text-xs text-[#facc15] mt-1">
                  {new Date(report.scanTimestamp).toLocaleString()}
                </div>
              </div>
            </div>

            <div>
              <h3 className="font-semibold text-white mb-2">Repair actions attempted</h3>
              {report.repairActionsAttempted.length > 0 ? (
                <div className="border border-white/[0.08] bg-[#1b1f1d] rounded-xl divide-y divide-white/[0.06]">
                  {report.repairActionsAttempted.map((act, idx) => (
                    <div
                      key={`${act.ruleId}-${idx}`}
                      className="p-3.5 flex items-start justify-between gap-4"
                    >
                      <div>
                        <div className="font-medium text-white text-xs sm:text-sm">
                          {act.description}
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5">
                          Part: <code className="text-[#facc15]">{act.part}</code> — {act.detail}
                        </div>
                      </div>
                      <span className="text-xs font-medium text-[#22c55e] shrink-0">
                        {act.outcome}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-slate-400 text-xs sm:text-sm">
                  No structural modifications were required.
                </p>
              )}
            </div>

            <div>
              <h3 className="font-semibold text-white mb-2">Compatibility caveats</h3>
              <ul className="list-disc pl-5 text-slate-300 space-y-1 text-xs sm:text-sm">
                {report.compatibilityCaveats.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
          </div>
        </div>
      )}
    </div>
  );
};
