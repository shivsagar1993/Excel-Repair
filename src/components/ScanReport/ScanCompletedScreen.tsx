import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Wrench,
  FileText,
  RotateCcw,
  Copy,
  Check,
  ChevronDown,
  FileSpreadsheet,
} from 'lucide-react';
import { DiagnosticRecord, SeverityCounts } from '../../types/repair';

interface ScanCompletedScreenProps {
  fileName: string;
  summaryMessage: string;
  findings: DiagnosticRecord[];
  severityCounts: SeverityCounts;
  componentsAffected: string[];
  canRepair: boolean;
  noRepairNeeded: boolean;
  onStartRepair: () => void;
  onReset: () => void;
}

interface CategoryGroup {
  category: string;
  items: DiagnosticRecord[];
  highestSeverity: 'critical' | 'high' | 'medium' | 'low';
}

function categorizeFinding(f: DiagnosticRecord): string {
  const comp = (f.component || '').toLowerCase();
  const part = (f.part || '').toLowerCase();
  const msg = (f.message || '').toLowerCase();

  if (comp.includes('relation') || part.includes('.rels') || msg.includes('relationship')) {
    return 'Relationship issue';
  }
  if (comp.includes('formula') || msg.includes('formula')) {
    return 'Formula issue';
  }
  if (comp.includes('style') || part.includes('styles.xml') || msg.includes('style')) {
    return 'Style or formatting issue';
  }
  if (part.includes('sheet') || comp.includes('worksheet')) {
    return 'Worksheet XML issue';
  }
  return 'Workbook structure issue';
}

export const ScanCompletedScreen: React.FC<ScanCompletedScreenProps> = ({
  fileName,
  summaryMessage,
  findings,
  severityCounts,
  componentsAffected,
  canRepair,
  noRepairNeeded,
  onStartRepair,
  onReset,
}) => {
  const [showFullReport, setShowFullReport] = useState(true);
  const [copied, setCopied] = useState(false);

  const recoverableCount = useMemo(
    () => findings.filter((f) => f.repairable).length,
    [findings]
  );

  const worksheetCount = useMemo(() => {
    const sheetParts = new Set(
      findings
        .map((f) => f.part)
        .filter((p) => p && p.toLowerCase().includes('worksheets/sheet'))
    );
    if (sheetParts.size > 0) return sheetParts.size;
    return componentsAffected.filter((c) => c.toLowerCase().includes('sheet')).length || 1;
  }, [findings, componentsAffected]);

  const groupedCategories = useMemo<CategoryGroup[]>(() => {
    const map = new Map<string, DiagnosticRecord[]>();
    for (const f of findings) {
      const cat = categorizeFinding(f);
      const list = map.get(cat) ?? [];
      list.push(f);
      map.set(cat, list);
    }

    const order: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
    return Array.from(map.entries()).map(([category, items]) => {
      let highest: 'critical' | 'high' | 'medium' | 'low' = 'low';
      for (const item of items) {
        if (order[item.severity] < order[highest]) {
          highest = item.severity;
        }
      }
      return { category, items, highestSeverity: highest };
    });
  }, [findings]);

  const handleCopyReport = async () => {
    const text = [
      `REA Scan Report — ${fileName}`,
      `Summary: ${summaryMessage}`,
      `Total issues: ${findings.length} (Critical: ${severityCounts.critical}, High: ${severityCounts.high}, Medium: ${severityCounts.medium}, Low: ${severityCounts.low})`,
      '',
      ...findings.map(
        (f) => `- [${f.severity.toUpperCase()}] ${f.code} (${f.part}): ${f.message}`
      ),
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5 animate-fade-up">
      {/* Main Scan Summary Card */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_12px_36px_-12px_rgba(15,23,42,0.08)] p-5 sm:p-7 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                !canRepair
                  ? 'bg-[#FEE2E2] text-[#DC2626]'
                  : noRepairNeeded
                    ? 'bg-[#DCFCE7] text-[#16A34A]'
                    : 'bg-[#FEF3C7] text-[#D97706]'
              }`}
            >
              {!canRepair ? (
                <ShieldAlert className="w-5 h-5" />
              ) : noRepairNeeded ? (
                <CheckCircle2 className="w-5 h-5" />
              ) : (
                <AlertTriangle className="w-5 h-5" />
              )}
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-[#172033]">Scan Completed</h2>
              <p className="text-xs sm:text-sm text-[#64748B] mt-1">{summaryMessage}</p>
              <div className="inline-flex items-center gap-1.5 mt-2 text-xs font-medium text-[#172033] bg-[#F8FAFC] px-2.5 py-1 rounded-md border border-[#E2E8F0]">
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#4F46E5]" />
                <span>{fileName}</span>
              </div>
            </div>
          </div>

          {/* Primary & Secondary CTAs */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowFullReport(true);
                document.getElementById('corruption-report')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[#172033] text-sm font-semibold transition-colors"
            >
              <FileText className="w-4 h-4 text-[#64748B]" />
              View Scan Report
            </button>

            {canRepair && (
              <button
                type="button"
                onClick={onStartRepair}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-sm font-semibold shadow-sm transition-all active:scale-[0.98]"
              >
                <Wrench className="w-4 h-4" />
                {noRepairNeeded ? 'Validate & Export' : 'Start Repair'}
              </button>
            )}
          </div>
        </div>

        {/* 4 Summary Stat Cards (Real Diagnostic Counts) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
            <span className="text-xs font-medium text-[#64748B]">Worksheets Inspected</span>
            <div className="text-2xl font-bold text-[#172033] mt-1 tabular-nums">
              {worksheetCount}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
            <span className="text-xs font-medium text-[#64748B]">Issues Detected</span>
            <div className="text-2xl font-bold text-[#172033] mt-1 tabular-nums">
              {findings.length}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0]">
            <span className="text-xs font-medium text-[#15803D]">Recoverable Elements</span>
            <div className="text-2xl font-bold text-[#16A34A] mt-1 tabular-nums">
              {recoverableCount}
            </div>
          </div>
          <div
            className={`p-4 rounded-xl border ${
              severityCounts.critical > 0
                ? 'bg-[#FEF2F2] border-[#FECACA]'
                : 'bg-[#F8FAFC] border-[#E2E8F0]'
            }`}
          >
            <span
              className={`text-xs font-medium ${
                severityCounts.critical > 0 ? 'text-[#B91C1C]' : 'text-[#64748B]'
              }`}
            >
              Critical Issues
            </span>
            <div
              className={`text-2xl font-bold mt-1 tabular-nums ${
                severityCounts.critical > 0 ? 'text-[#DC2626]' : 'text-[#172033]'
              }`}
            >
              {severityCounts.critical}
            </div>
          </div>
        </div>
      </div>

      {/* Corruption Report Section */}
      <div
        id="corruption-report"
        className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden"
      >
        <div className="px-5 sm:px-6 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#172033]">Corruption Diagnostic Report</h3>
            <p className="text-xs text-[#64748B]">
              Actual structural findings detected in {fileName}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyReport}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-medium text-[#172033] hover:bg-[#F8FAFC]"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#64748B]" />
                  Copy Report
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowFullReport((v) => !v)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-medium text-[#64748B] hover:text-[#172033]"
            >
              {showFullReport ? 'Collapse' : 'Expand'}
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${showFullReport ? 'rotate-180' : ''}`}
              />
            </button>
          </div>
        </div>

        {showFullReport && (
          <div className="p-5 sm:p-6 space-y-4">
            {groupedCategories.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-sm text-[#15803D] flex items-center gap-2.5">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <span>No corruption issues were detected. This workbook appears healthy.</span>
              </div>
            ) : (
              groupedCategories.map((group) => (
                <div
                  key={group.category}
                  className="border border-[#E2E8F0] rounded-xl overflow-hidden"
                >
                  <div className="px-4 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
                    <span className="text-xs sm:text-sm font-semibold text-[#172033]">
                      {group.category}
                    </span>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                        group.highestSeverity === 'critical'
                          ? 'bg-[#FEE2E2] text-[#DC2626]'
                          : group.highestSeverity === 'high'
                            ? 'bg-[#FEF3C7] text-[#D97706]'
                            : 'bg-[#EEF2FF] text-[#4F46E5]'
                      }`}
                    >
                      {group.items.length} {group.items.length === 1 ? 'issue' : 'issues'}
                    </span>
                  </div>
                  <div className="divide-y divide-[#E2E8F0]">
                    {group.items.map((f, idx) => (
                      <div key={`${f.code}-${idx}`} className="px-4 py-3 text-xs sm:text-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-[#172033]">{f.message}</span>
                          <span className="font-mono text-[11px] text-[#64748B] bg-[#F1F5F9] px-2 py-0.5 rounded">
                            {f.part || f.component}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-[#64748B]">
                          <span>Code: {f.code}</span>
                          <span>•</span>
                          <span>
                            {f.repairable ? (
                              <span className="text-[#16A34A] font-medium">Recoverable</span>
                            ) : (
                              <span className="text-[#DC2626] font-medium">Not recoverable</span>
                            )}
                          </span>
                          {f.action && (
                            <>
                              <span>•</span>
                              <span>Action: {f.action}</span>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Bottom Reset */}
      <div className="flex justify-start">
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-sm font-medium text-[#64748B] hover:text-[#172033] transition-colors"
        >
          <RotateCcw className="w-4 h-4" />
          Choose another file
        </button>
      </div>
    </div>
  );
};
