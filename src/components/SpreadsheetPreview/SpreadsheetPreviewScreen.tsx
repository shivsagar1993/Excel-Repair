import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  Download,
  FileText,
  RotateCcw,
  Table2,
  ClipboardList,
  ArrowLeftRight,
  FileSpreadsheet,
} from 'lucide-react';
import { PreviewCell, PreviewWorkbook, RepairReport } from '../../types/repair';
import { formatBytes } from '../../engine/validation';

interface SpreadsheetPreviewScreenProps {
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

export const SpreadsheetPreviewScreen: React.FC<SpreadsheetPreviewScreenProps> = ({
  preview,
  beforePreview,
  report,
  canDownload,
  onDownloadWorkbook,
  onDownloadReport,
  onReset,
}) => {
  const [activeTab, setActiveTab] = useState<'grid' | 'report'>('grid');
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

  const isPartial = report.overallStatus === 'partially_recovered';
  const recoveredActionsCount = report.repairActionsAttempted.filter(
    (a) => a.outcome === 'applied'
  ).length;
  const unrecoveredCount = report.omittedItems.length;

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Top Status & Action Header */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                isPartial
                  ? 'bg-[#FEF3C7] text-[#D97706]'
                  : 'bg-[#DCFCE7] text-[#16A34A]'
              }`}
            >
              {isPartial ? (
                <AlertTriangle className="w-5 h-5" strokeWidth={2} />
              ) : (
                <CheckCircle2 className="w-5 h-5" strokeWidth={2} />
              )}
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-[#172033]">
                {isPartial
                  ? 'Your File Was Partially Recovered'
                  : 'Your Repaired File Is Ready'}
              </h2>
              <p className="text-xs sm:text-sm text-[#64748B] mt-0.5 tabular-nums">
                {report.validationResult.summary} • {report.recoveredWorksheets.length} worksheet(s)
                recovered ({report.recoveredCellCount.toLocaleString()} cells)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {canDownload && report.outputFilename && (
              <button
                type="button"
                onClick={onDownloadWorkbook}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-sm font-semibold shadow-sm transition-all active:scale-[0.98]"
              >
                <Download className="w-4 h-4" />
                Download Repaired File
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab(activeTab === 'report' ? 'grid' : 'report')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[#172033] text-sm font-medium transition-colors"
            >
              <ClipboardList className="w-4 h-4 text-[#64748B]" />
              {activeTab === 'report' ? 'Back to Preview' : 'View Repair Report'}
            </button>
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[#64748B] hover:text-[#172033] text-sm font-medium transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Repair Another File
            </button>
          </div>
        </div>

        {/* Partial Recovery Warning Strip */}
        {isPartial && (
          <div className="mt-4 p-3.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-xs sm:text-sm text-[#92400E] flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
            <span>
              <strong>Partial recovery notice:</strong> Some damaged workbook elements could not be
              restored cleanly and were omitted to ensure the exported file opens safely in Excel.
            </span>
          </div>
        )}
      </div>

      {/* Main Two-Column Preview + Repair Summary Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left/Main: Spreadsheet Grid or Full Report */}
        <div className="lg:col-span-8 xl:col-span-9 bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
          {/* Toolbar */}
          <div className="px-4 py-3 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('grid')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  activeTab === 'grid'
                    ? 'bg-white text-[#4F46E5] border border-[#E2E8F0] shadow-xs'
                    : 'text-[#64748B] hover:text-[#172033]'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                Spreadsheet Preview
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('report')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  activeTab === 'report'
                    ? 'bg-white text-[#4F46E5] border border-[#E2E8F0] shadow-xs'
                    : 'text-[#64748B] hover:text-[#172033]'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                Repair Log ({report.repairActionsAttempted.length})
              </button>
            </div>

            {activeTab === 'grid' && beforePreview && (
              <div className="inline-flex items-center gap-1 bg-white border border-[#E2E8F0] rounded-lg p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setPreviewMode('after')}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                    previewMode === 'after'
                      ? 'bg-[#4F46E5] text-white'
                      : 'text-[#64748B] hover:text-[#172033]'
                  }`}
                >
                  Repaired
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('before')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium transition-colors ${
                    previewMode === 'before'
                      ? 'bg-[#F59E0B] text-white'
                      : 'text-[#64748B] hover:text-[#172033]'
                  }`}
                >
                  <ArrowLeftRight className="w-3 h-3" />
                  Before
                </button>
              </div>
            )}
          </div>

          {activeTab === 'grid' ? (
            <div>
              {/* Worksheet Tabs */}
              <div className="px-4 py-2.5 border-b border-[#E2E8F0] flex items-center gap-2 overflow-x-auto bg-white">
                {displayedWorkbook.sheets.map((sh, idx) => {
                  const isAct = idx === activeSheetIdx;
                  return (
                    <button
                      key={`${sh.partPath}-${idx}`}
                      type="button"
                      onClick={() => setActiveSheetIdx(idx)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                        isAct
                          ? 'bg-[#EEF2FF] text-[#4F46E5] border border-[#C7D2FE]'
                          : 'bg-[#F8FAFC] text-[#64748B] border border-[#E2E8F0] hover:text-[#172033]'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          sh.status === 'recovered'
                            ? 'bg-[#16A34A]'
                            : sh.status === 'partial'
                              ? 'bg-[#F59E0B]'
                              : 'bg-[#DC2626]'
                        }`}
                      />
                      {sh.name}
                    </button>
                  );
                })}
              </div>

              {/* Spreadsheet Grid */}
              {activeSheet && displayRows > 0 ? (
                <div className="preview-scroll overflow-auto max-h-[460px] bg-white">
                  <table className="border-collapse w-max min-w-full text-xs">
                    <thead className="sticky top-0 z-10 bg-[#F8FAFC]">
                      <tr>
                        <th className="w-11 min-w-11 px-2 py-2 border-b border-r border-[#E2E8F0] text-[#64748B] font-mono font-semibold text-center sticky left-0 bg-[#F8FAFC] z-20">
                          #
                        </th>
                        {Array.from({ length: displayCols }, (_, cIdx) => (
                          <th
                            key={cIdx}
                            className="min-w-[110px] px-3 py-2 border-b border-r border-[#E2E8F0] text-[#64748B] font-mono font-semibold text-center"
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
                          <tr key={rowNum} className="hover:bg-[#F8FAFC]/80">
                            <td className="px-2 py-1.5 border-b border-r border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] font-mono text-center sticky left-0 z-10 tabular-nums">
                              {rowNum}
                            </td>
                            {Array.from({ length: displayCols }, (_, cIdx) => {
                              const colNum = cIdx + 1;
                              const cell = cellLookup.get(`${rowNum}:${colNum}`);
                              const hasWarning = Boolean(cell?.warning);
                              const isFormula = cell?.dataType === 'formula' || Boolean(cell?.formula);

                              return (
                                <td
                                  key={colNum}
                                  title={
                                    cell?.formula
                                      ? `Formula: =${cell.formula}${cell.warning ? ` (${cell.warning})` : ''}`
                                      : cell?.warning
                                        ? cell.warning
                                        : cell?.displayValue || ''
                                  }
                                  className={`px-3 py-1.5 border-b border-r border-[#E2E8F0] max-w-[220px] truncate ${
                                    hasWarning
                                      ? 'bg-[#FFFBEB] text-[#92400E]'
                                      : isFormula
                                        ? 'bg-[#EEF2FF]/45 text-[#172033]'
                                        : 'text-[#172033]'
                                  } ${cell?.dataType === 'number' ? 'text-right tabular-nums' : 'text-left'}`}
                                >
                                  {cell?.displayValue ?? ''}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-8 text-center text-sm text-[#64748B]">
                  No readable cells were found in this worksheet.
                </div>
              )}

              {truncated && (
                <div className="px-4 py-2 bg-[#F8FAFC] border-t border-[#E2E8F0] text-[11px] text-[#64748B]">
                  Preview shows up to {MAX_PREVIEW_ROWS} rows and {MAX_PREVIEW_COLS} columns. Download
                  the repaired file to view the complete workbook.
                </div>
              )}
            </div>
          ) : (
            /* Repair Log Tab */
            <div className="p-5 space-y-4 max-h-[520px] overflow-y-auto preview-scroll">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#172033]">Repair Actions &amp; Audit Log</h3>
                <button
                  type="button"
                  onClick={onDownloadReport}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-semibold text-[#4F46E5] hover:bg-[#EEF2FF]"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download JSON Report
                </button>
              </div>
              <div className="border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0]">
                {report.repairActionsAttempted.map((act, idx) => (
                  <div key={`${act.ruleId}-${idx}`} className="p-3.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#172033]">{act.description}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          act.outcome === 'applied'
                            ? 'bg-[#DCFCE7] text-[#16A34A]'
                            : act.outcome === 'skipped'
                              ? 'bg-[#F1F5F9] text-[#64748B]'
                              : 'bg-[#FEE2E2] text-[#DC2626]'
                        }`}
                      >
                        {act.outcome}
                      </span>
                    </div>
                    <p className="text-[#64748B] mt-1">
                      {act.part} — {act.detail}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Repair Summary Sidebar */}
        <aside className="lg:col-span-4 xl:col-span-3 bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-5 space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-[#E2E8F0]">
            <FileSpreadsheet className="w-5 h-5 text-[#4F46E5]" />
            <h3 className="text-sm font-bold text-[#172033]">Repair Summary</h3>
          </div>

          <dl className="space-y-3 text-xs">
            <div>
              <dt className="text-[#64748B]">Original file name</dt>
              <dd className="font-semibold text-[#172033] truncate mt-0.5">
                {report.originalFilename}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Repaired file name</dt>
              <dd className="font-semibold text-[#4F46E5] truncate mt-0.5">
                {report.outputFilename ?? 'Not generated'}
              </dd>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <dt className="text-[#64748B]">Original size</dt>
                <dd className="font-semibold text-[#172033] tabular-nums mt-0.5">
                  {formatBytes(report.fileSizeBytes)}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Recovered sheets</dt>
                <dd className="font-semibold text-[#16A34A] tabular-nums mt-0.5">
                  {report.recoveredWorksheets.length}
                </dd>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <dt className="text-[#64748B]">Recovered elements</dt>
                <dd className="font-semibold text-[#172033] tabular-nums mt-0.5">
                  {recoveredActionsCount} fixes • {report.recoveredCellCount.toLocaleString()} cells
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Not recovered</dt>
                <dd
                  className={`font-semibold tabular-nums mt-0.5 ${
                    unrecoveredCount > 0 ? 'text-[#D97706]' : 'text-[#16A34A]'
                  }`}
                >
                  {unrecoveredCount}
                </dd>
              </div>
            </div>
          </dl>

          {report.warnings.length > 0 && (
            <div className="pt-3 border-t border-[#E2E8F0]">
              <h4 className="text-xs font-semibold text-[#172033] mb-1.5">Notes &amp; Caveats</h4>
              <ul className="space-y-1 text-[11px] text-[#64748B] list-disc pl-4">
                {report.warnings.slice(0, 4).map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {canDownload && report.outputFilename && (
            <button
              type="button"
              onClick={onDownloadWorkbook}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs sm:text-sm font-semibold shadow-xs transition-colors"
            >
              <Download className="w-4 h-4" />
              Download Repaired File
            </button>
          )}
        </aside>
      </div>
    </div>
  );
};
