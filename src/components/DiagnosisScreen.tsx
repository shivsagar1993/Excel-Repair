import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Lightbulb,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import { DiagnosticRecord, SeverityCounts } from '../types/repair';
import { formatBytes } from '../engine/validation';

interface DiagnosisScreenProps {
  fileName: string;
  fileSizeBytes?: number;
  fileFormat?: string;
  summaryMessage: string;
  findings: DiagnosticRecord[];
  severityCounts: SeverityCounts;
  componentsAffected: string[];
  canRepair: boolean;
  noRepairNeeded: boolean;
  onStartRepair: () => void;
  onReset: () => void;
}

interface GroupedFinding {
  sample: DiagnosticRecord;
  count: number;
}

function getFailureGuidance(findings: DiagnosticRecord[]): {
  reasons: string[];
  solutions: string[];
} {
  const codes = new Set(findings.map((f) => f.code));
  const reasons: string[] = [];
  const solutions: string[] = [];

  const zipTrunc = findings.find((f) => f.code === 'ZIP_TRUNCATED_ARCHIVE');
  if (zipTrunc && zipTrunc.evidence?.includes('recovered_entries=0')) {
    if (zipTrunc.evidence.includes('pk_local_headers=0')) {
      reasons.push(
        'No ZIP file headers (PK) or XML parts were found anywhere in the file. The file is either encrypted/DRM-protected or its contents were completely overwritten.'
      );
      solutions.push(
        'If the file was encrypted or protected by a third-party tool, decrypt it first using the original password/tool, then upload the decrypted .xlsx.'
      );
    } else {
      reasons.push(
        'ZIP local headers were detected, but every entry was too damaged or truncated to decompress.'
      );
    }
    solutions.push(
      'Restore a previous uncorrupted version from OneDrive, SharePoint, Google Drive version history, or Windows Previous Versions (right-click file → Restore previous versions).'
    );
  }

  if (codes.has('BINARY_ENCRYPTED')) {
    reasons.push('The workbook is password-encrypted, and REA does not bypass or brute-force passwords.');
    solutions.push(
      'Open the file in Microsoft Excel with your password, remove password protection (File → Info → Protect Workbook), save an unencrypted copy, and upload it again.'
    );
  }

  if (codes.has('BINARY_PARSE_ERROR') || codes.has('BINARY_NO_SHEETS')) {
    reasons.push('The legacy binary (.xls/.xlsb) structure is too damaged to extract readable worksheets.');
    solutions.push(
      'Try Microsoft Excel’s built-in "Open and Repair" (File → Open → Browse → click the arrow next to Open → Open and Repair).'
    );
  }

  if (
    codes.has('ZIP_ENTRY_LIMIT_EXCEEDED') ||
    codes.has('ZIP_UNCOMPRESSED_LIMIT_EXCEEDED') ||
    codes.has('ZIP_EXPANSION_RATIO_EXCEEDED') ||
    codes.has('ZIP_UNSAFE_PATH')
  ) {
    reasons.push('The archive triggered a browser safety guard (excessive size, entry count, compression ratio, or unsafe entry path).');
    solutions.push(
      'Open the workbook in desktop Excel to split or re-save it cleanly, or verify the file comes from a trusted source.'
    );
  }

  if (reasons.length === 0) {
    reasons.push('Critical workbook structures (such as workbook.xml or all worksheet parts) are missing or unrecoverable.');
  }
  if (solutions.length === 0) {
    solutions.push(
      'Try Microsoft Excel’s built-in "Open and Repair" (File → Open → Browse → arrow next to Open → Open and Repair), or restore from a backup.'
    );
  }

  return { reasons, solutions };
}

export const DiagnosisScreen: React.FC<DiagnosisScreenProps> = ({
  fileName,
  fileSizeBytes,
  fileFormat,
  summaryMessage,
  findings,
  severityCounts,
  componentsAffected,
  canRepair,
  noRepairNeeded,
  onStartRepair,
}) => {
  const [copied, setCopied] = useState(false);
  const [showTechnical, setShowTechnical] = useState(false);

  // Collapse repeated identical findings (e.g. 60 damaged charts) into clean grouped rows
  const groupedFindings = useMemo(() => {
    const map = new Map<string, GroupedFinding>();
    for (const f of findings) {
      const key = `${f.code}::${f.component}::${f.message}`;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, { sample: f, count: 1 });
      }
    }
    return Array.from(map.values());
  }, [findings]);

  const severityDot = (sev: DiagnosticRecord['severity']) => {
    switch (sev) {
      case 'critical':
        return 'bg-red-600';
      case 'high':
        return 'bg-amber-600';
      case 'medium':
        return 'bg-amber-500';
      case 'low':
        return 'bg-sky-600';
    }
  };

  return (
    <div className="w-full space-y-6">
      {/* Clean Status Header + Metadata Columns + Top Actions */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 p-4 rounded-xl bg-[#1b1f1d] border border-white/[0.08]">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-lg bg-[#16a34a]/15 border border-[#22c55e]/30 text-[#22c55e] flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-6 h-6" strokeWidth={1.5} />
          </div>
          <div className="min-w-0 max-w-[24ch]">
            <h2 className="text-base sm:text-lg font-semibold text-white truncate" title={fileName}>
              {fileName}
            </h2>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs tabular-nums">
          <div>
            <div className="text-slate-500">File size</div>
            <div className="text-slate-200 font-medium mt-0.5">
              {fileSizeBytes !== undefined ? formatBytes(fileSizeBytes) : '—'}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Format</div>
            <div className="text-slate-200 font-medium mt-0.5">{fileFormat ?? '—'}</div>
          </div>
        </div>

        {canRepair && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onStartRepair}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#16a34a] text-white font-semibold text-base hover:bg-[#15803d] focus:outline-none focus:ring-2 focus:ring-[#facc15] focus:ring-offset-2 focus:ring-offset-[#141715] transition-colors"
            >
              <Wrench className="w-4 h-4" strokeWidth={1.75} />
              {noRepairNeeded ? 'Preview & save safe copy' : 'Repair'}
            </button>
          </div>
        )}
      </div>

      {/* Compact affected areas & optional technical controls */}
      {findings.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400 tabular-nums">
          <div className="text-slate-300">
            {componentsAffected.length} affected area(s)
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowTechnical((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-slate-300 hover:text-[#facc15] transition-colors"
            >
              {showTechnical ? (
                <>
                  <EyeOff className="w-3.5 h-3.5" strokeWidth={1.5} />
                  Hide technical details
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" strokeWidth={1.5} />
                  Show technical details
                </>
              )}
            </button>
            <button
              type="button"
              onClick={async () => {
                const lines = [
                  `File: ${fileName}`,
                  `Summary: ${summaryMessage}`,
                  `Severity: critical=${severityCounts.critical}, high=${severityCounts.high}, medium=${severityCounts.medium}, low=${severityCounts.low}`,
                  `Components: ${componentsAffected.join(', ')}`,
                  '',
                  ...findings.map(
                    (f, idx) =>
                      `[${idx + 1}] ${f.code} (${f.severity.toUpperCase()}) - ${f.component}\n` +
                      `    Part: ${f.part}\n` +
                      `    Message: ${f.message}\n` +
                      `    Reason: ${f.evidence ?? 'N/A'}\n` +
                      `    Action: ${f.action} (repairable=${f.repairable})`
                  ),
                ];
                try {
                  await navigator.clipboard.writeText(lines.join('\n'));
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                } catch {
                  // Ignore clipboard errors in restricted contexts
                }
              }}
              className="inline-flex items-center gap-1.5 text-slate-300 hover:text-[#facc15] transition-colors"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#22c55e]" strokeWidth={1.75} />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" strokeWidth={1.5} />
                  Copy details
                </>
              )}
            </button>
            {!canRepair && !noRepairNeeded && (
              <button
                type="button"
                onClick={() => {
                  const { reasons, solutions } = getFailureGuidance(findings);
                  const report = {
                    schemaVersion: '1.0',
                    originalFilename: fileName,
                    scanTimestamp: new Date().toISOString(),
                    overallStatus: 'unable_to_repair',
                    summaryMessage,
                    severityCounts,
                    componentsAffected,
                    issuesFound: findings,
                    failureReasons: reasons,
                    recommendedSolutions: solutions,
                  };
                  const blob = new Blob([JSON.stringify(report, null, 2)], {
                    type: 'application/json',
                  });
                  const baseName = fileName.replace(/\.[^.]+$/, '');
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${baseName}_diagnostic_report.json`;
                  document.body.appendChild(a);
                  a.click();
                  a.remove();
                  setTimeout(() => URL.revokeObjectURL(url), 1000);
                }}
                className="inline-flex items-center gap-1.5 text-slate-300 hover:text-[#facc15] transition-colors"
              >
                <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
                Report (.json)
              </button>
            )}
          </div>
        </div>
      )}

      {/* Clean grouped findings ledger */}
      {groupedFindings.length > 0 ? (
        <div className="border border-white/[0.08] bg-[#1b1f1d] rounded-xl divide-y divide-white/[0.06]">
          <div className="px-4 py-3.5 flex items-start justify-between gap-4">
            <div className="flex items-start gap-2.5 min-w-0">
              {noRepairNeeded ? (
                <CheckCircle2 className="w-4 h-4 text-[#22c55e] mt-0.5 shrink-0" strokeWidth={1.75} />
              ) : canRepair ? (
                <AlertTriangle className="w-4 h-4 text-[#facc15] mt-0.5 shrink-0" strokeWidth={1.75} />
              ) : (
                <ShieldAlert className="w-4 h-4 text-red-400 mt-0.5 shrink-0" strokeWidth={1.75} />
              )}
              <p className="text-sm font-medium text-white">{summaryMessage}</p>
            </div>
          </div>
          {groupedFindings.map(({ sample, count }, i) => (
            <div
              key={`${sample.code}-${i}`}
              className="px-4 py-3.5 flex items-start justify-between gap-4"
            >
              <div className="flex items-start gap-3 min-w-0">
                <span
                  className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${severityDot(sample.severity)}`}
                />
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-white">
                      {sample.component}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-[#141715] border border-white/10 text-[10px] uppercase tracking-wide font-semibold text-slate-300">
                      {sample.severity}
                    </span>
                    {showTechnical && (
                      <span className="px-1.5 py-0.5 rounded bg-[#141715] border border-white/10 font-mono text-[11px] text-[#facc15]">
                        {sample.code}
                      </span>
                    )}
                    {count > 1 && (
                      <span className="font-mono text-xs text-slate-400 tabular-nums">
                        ×{count}
                      </span>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm text-slate-300">{sample.message}</p>
                  {showTechnical && (sample.part || sample.evidence) && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-[11px] text-slate-400 font-mono">
                      {sample.part && <span>Part: {sample.part}</span>}
                      {sample.evidence && <span>Reason: {sample.evidence}</span>}
                    </div>
                  )}
                </div>
              </div>
              <span
                className={`text-xs font-medium shrink-0 px-2.5 py-1 rounded-full ${
                  sample.repairable
                    ? 'bg-[#16a34a]/15 text-[#22c55e]'
                    : 'bg-[#facc15]/15 text-[#facc15]'
                }`}
              >
                {sample.repairable ? 'Recoverable' : 'Will isolate'}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div className="p-4 rounded-xl bg-[#16a34a]/15 border border-[#22c55e]/30 text-sm text-[#dcfce7]">
          All workbook structure, worksheet data, formatting, and links passed inspection. You can preview the workbook and save a verified copy.
        </div>
      )}

      {/* Why it couldn't be repaired & how to recover */}
      {!canRepair && !noRepairNeeded && findings.length > 0 && (() => {
        const { reasons, solutions } = getFailureGuidance(findings);
        return (
          <div className="p-4 sm:p-5 rounded-xl bg-red-500/10 border border-red-500/30 space-y-3 text-sm">
            <div className="flex items-center gap-2 font-semibold text-red-400">
              <Lightbulb className="w-4 h-4 text-red-400 shrink-0" strokeWidth={1.5} />
              Why this file cannot be repaired &amp; how to fix it
            </div>
            <div className="space-y-1.5 text-xs sm:text-sm text-slate-300">
              <div className="font-medium text-white">Why it failed:</div>
              <ul className="list-disc pl-5 space-y-1">
                {reasons.map((r, idx) => (
                  <li key={idx}>{r}</li>
                ))}
              </ul>
            </div>
            <div className="space-y-1.5 text-xs sm:text-sm text-slate-300">
              <div className="font-medium text-white">Recommended solutions:</div>
              <ul className="list-disc pl-5 space-y-1">
                {solutions.map((s, idx) => (
                  <li key={idx}>{s}</li>
                ))}
              </ul>
            </div>
          </div>
        );
      })()}

    </div>
  );
};
