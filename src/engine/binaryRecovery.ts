import * as XLSX from 'xlsx';
import {
  DiagnosticRecord,
  PreviewCell,
  PreviewSheet,
  PreviewWorkbook,
  RepairActionLog,
  RepairReport,
  SeverityCounts,
} from '../types/repair';
import { validateOutputPackage } from './outputValidator';
import { readZipPackageSafely, writeZipPackage } from './zipAdapter';

export interface BinaryScanResult {
  findings: DiagnosticRecord[];
  severityCounts: SeverityCounts;
  componentsAffected: string[];
  canRepair: boolean;
  noRepairNeeded: boolean;
  summaryMessage: string;
}

export interface BinaryRecoveryResult {
  status: 'repaired' | 'partially_recovered' | 'unable_to_repair' | 'failed';
  outputBuffer: ArrayBuffer | null;
  preview: PreviewWorkbook;
  report: RepairReport;
}

function colLettersToNumber(letters: string): number {
  let num = 0;
  for (let i = 0; i < letters.length; i++) {
    num = num * 26 + (letters.charCodeAt(i) - 64);
  }
  return num;
}

function parseRef(ref: string): { row: number; col: number } {
  const m = /^([A-Z]+)(\d+)$/i.exec(ref);
  if (!m) return { row: 1, col: 1 };
  return { col: colLettersToNumber(m[1].toUpperCase()), row: parseInt(m[2], 10) };
}

function normalizeBinaryHeader(buffer: ArrayBuffer): {
  bytes: Uint8Array;
  repairedOle2Header: boolean;
} {
  const bytes = new Uint8Array(buffer.byteLength);
  bytes.set(new Uint8Array(buffer));

  if (
    bytes.length >= 8 &&
    bytes[4] === 0xa1 &&
    bytes[5] === 0xb1 &&
    bytes[6] === 0x1a &&
    bytes[7] === 0xe1 &&
    (bytes[0] !== 0xd0 || bytes[1] !== 0xcf || bytes[2] !== 0x11 || bytes[3] !== 0xe0)
  ) {
    bytes[0] = 0xd0;
    bytes[1] = 0xcf;
    bytes[2] = 0x11;
    bytes[3] = 0xe0;
    return { bytes, repairedOle2Header: true };
  }

  return { bytes, repairedOle2Header: false };
}

async function tryRepairXlsbZipContainer(buffer: ArrayBuffer): Promise<Uint8Array | null> {
  try {
    const pkg = await readZipPackageSafely(buffer);
    if (pkg.securityRejection || pkg.entries.size === 0) return null;
    const rebuilt = await writeZipPackage(pkg.entries);
    return new Uint8Array(rebuilt);
  } catch {
    return null;
  }
}

export function scanBinaryWorkbook(
  buffer: ArrayBuffer,
  extension: string
): BinaryScanResult {
  try {
    const { bytes, repairedOle2Header } = normalizeBinaryHeader(buffer);
    const wb = XLSX.read(bytes, { type: 'array', bookSheets: true });
    const sheetNames = wb.SheetNames || [];

    if (sheetNames.length === 0) {
      return {
        findings: [
          {
            code: 'BINARY_NO_SHEETS',
            severity: 'critical',
            component: 'Binary workbook',
            part: '<binary>',
            message: `No readable worksheets were found in this ${extension} file.`,
            repairable: false,
            action: 'stop_safely',
            evidence: 'SheetNames is empty',
          },
        ],
        severityCounts: { critical: 1, high: 0, medium: 0, low: 0 },
        componentsAffected: ['Binary workbook'],
        canRepair: false,
        noRepairNeeded: false,
        summaryMessage: `No readable worksheets could be found in this ${extension} file.`,
      };
    }

    const findings: DiagnosticRecord[] = [];
    if (repairedOle2Header) {
      findings.push({
        code: 'BINARY_OLE2_HEADER_DAMAGED',
        severity: 'high',
        component: 'OLE2 binary header',
        part: '<header>',
        message:
          'The OLE2 compound document header bytes (D0 CF) were corrupted. REA can restore the header on a working copy and extract all readable sheets.',
        repairable: true,
        action: 'restore_ole2_header',
        evidence: 'bytes[2..7] match OLE2 signature 11 E0 A1 B1 1A E1 with damaged prefix',
      });
    }
    findings.push({
      code: 'BINARY_FORMAT_CONVERSION',
      severity: 'low',
      component: `Legacy binary format (${extension})`,
      part: '<binary>',
      message: `Found ${sheetNames.length} worksheet(s). REA will extract readable data and formulas and export a converted .xlsx copy (original ${extension} binary features such as macros/print settings are not preserved).`,
      repairable: true,
      action: 'recover_binary_to_xlsx',
      evidence: `sheets=${sheetNames.length}, output_format=.xlsx`,
    });

    return {
      findings,
      severityCounts: {
        critical: 0,
        high: repairedOle2Header ? 1 : 0,
        medium: 0,
        low: 1,
      },
      componentsAffected: repairedOle2Header
        ? ['OLE2 binary header', `Legacy binary format (${extension})`]
        : [`Legacy binary format (${extension})`],
      canRepair: true,
      noRepairNeeded: false,
      summaryMessage: repairedOle2Header
        ? `We found a damaged OLE2 header in this ${extension} workbook and can recover ${sheetNames.length} worksheet(s).`
        : `Ready to recover ${sheetNames.length} worksheet(s) from ${extension} workbook.`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isEncrypted = /password|encrypt/i.test(msg);
    return {
      findings: [
        {
          code: isEncrypted ? 'BINARY_ENCRYPTED' : 'BINARY_PARSE_ERROR',
          severity: 'critical',
          component: 'Binary workbook',
          part: '<binary>',
          message: isEncrypted
            ? 'This binary workbook is password-encrypted and cannot be decrypted.'
            : `The ${extension} binary structure could not be parsed safely: ${msg}`,
          repairable: false,
          action: 'stop_safely',
          evidence: msg,
        },
      ],
      severityCounts: { critical: 1, high: 0, medium: 0, low: 0 },
      componentsAffected: ['Binary workbook'],
      canRepair: false,
      noRepairNeeded: false,
      summaryMessage: isEncrypted
        ? 'Password-encrypted workbook detected.'
        : `This ${extension} file could not be safely parsed.`,
    };
  }
}

export async function recoverBinaryWorkbook(params: {
  jobId: string;
  fileName: string;
  extension: string;
  fileSizeBytes: number;
  buffer: ArrayBuffer;
}): Promise<BinaryRecoveryResult> {
  const { jobId, fileName, extension, fileSizeBytes, buffer } = params;
  let scan = scanBinaryWorkbook(buffer, extension);
  let workingBytes: Uint8Array | null = null;
  let repairedOle2Header = false;
  let repairedXlsbZip = false;

  if (!scan.canRepair && extension === '.xlsb') {
    const repairedZipBytes = await tryRepairXlsbZipContainer(buffer);
    if (repairedZipBytes) {
      const retryScan = scanBinaryWorkbook(
        repairedZipBytes.buffer.slice(
          repairedZipBytes.byteOffset,
          repairedZipBytes.byteOffset + repairedZipBytes.byteLength
        ) as ArrayBuffer,
        extension
      );
      if (retryScan.canRepair) {
        scan = retryScan;
        workingBytes = repairedZipBytes;
        repairedXlsbZip = true;
      }
    }
  }

  const detectedFormatLabel =
    extension === '.xlsb' ? 'Excel Binary (.xlsb)' : 'Excel 97–2003 (.xls)';

  const caveats = [
    `Converted from ${extension} to .xlsx. Binary-only features (such as legacy macros, ActiveX controls, or binary print settings) are not preserved in the converted .xlsx output.`,
    'Formulas are preserved as text with their last cached values; REA does not recalculate formulas in the browser.',
  ];

  if (!scan.canRepair) {
    return {
      status: 'unable_to_repair',
      outputBuffer: null,
      preview: { sheets: [], totalRecoveredCells: 0, omittedSheets: [] },
      report: {
        schemaVersion: '1.0',
        jobId,
        originalFilename: fileName,
        detectedFormat: detectedFormatLabel,
        fileSizeBytes,
        scanTimestamp: new Date().toISOString(),
        overallStatus: 'unable_to_repair',
        noRepairNeeded: false,
        issuesFound: scan.findings,
        severityCounts: scan.severityCounts,
        componentsAffected: scan.componentsAffected,
        repairActionsAttempted: [],
        recoveredWorksheets: [],
        recoveredCellCount: 0,
        omittedItems: ['Entire workbook'],
        warnings: [scan.summaryMessage],
        compatibilityCaveats: caveats,
        outputFilename: null,
        validationResult: {
          passed: false,
          summary: scan.summaryMessage,
          checksPassed: 0,
          checksTotal: 1,
        },
      },
    };
  }

  if (!workingBytes) {
    const norm = normalizeBinaryHeader(buffer);
    workingBytes = norm.bytes;
    repairedOle2Header = norm.repairedOle2Header;
  }

  const wb = XLSX.read(workingBytes, {
    type: 'array',
    cellFormula: true,
    cellNF: true,
    cellStyles: true,
  });
  workingBytes = null;

  const previewSheets: PreviewSheet[] = [];
  const omittedSheets: string[] = [];
  let totalRecoveredCells = 0;

  for (let i = 0; i < wb.SheetNames.length; i++) {
    const name = wb.SheetNames[i];
    const ws = wb.Sheets[name];
    const cells: PreviewCell[] = [];
    let sheetCellCount = 0;
    let maxRow = 0;
    let maxCol = 0;

    if (ws) {
      for (const key of Object.keys(ws)) {
        if (key.startsWith('!')) continue;
        const cellObj = ws[key] as XLSX.CellObject;
        const { row, col } = parseRef(key);
        if (row > maxRow) maxRow = row;
        if (col > maxCol) maxCol = col;
        sheetCellCount++;

        if (cells.length < 4500 || (row <= 150 && col <= 30 && cells.length < 9000)) {
          let dataType: PreviewCell['dataType'] = 'string';
          if (cellObj.t === 'n') dataType = 'number';
          else if (cellObj.t === 'b') dataType = 'boolean';
          else if (cellObj.t === 'e') dataType = 'error';
          if (cellObj.f) dataType = 'formula';

          const displayValue =
            cellObj.w !== undefined
              ? String(cellObj.w)
              : cellObj.v !== undefined
              ? String(cellObj.v)
              : cellObj.f
              ? `=${cellObj.f}`
              : '';

          cells.push({
            ref: key,
            row,
            col,
            displayValue,
            rawValue: cellObj.v !== undefined ? String(cellObj.v) : undefined,
            formula: cellObj.f,
            dataType,
          });
        }
      }
    } else {
      omittedSheets.push(name);
    }

    totalRecoveredCells += sheetCellCount;
    previewSheets.push({
      name,
      partPath: `binary/sheet${i + 1}`,
      status: ws ? 'partial' : 'omitted',
      rowCount: maxRow,
      colCount: maxCol,
      cells: cells.slice(0, 4500),
      warnings: [
        `Recovered from ${extension} and converted to .xlsx; binary-only formatting or macros may not be preserved.`,
      ],
    });
  }

  const rawOut = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  const outUint8 = rawOut instanceof Uint8Array ? rawOut : new Uint8Array(rawOut);
  const outputBuffer = outUint8.buffer.slice(
    outUint8.byteOffset,
    outUint8.byteOffset + outUint8.byteLength
  ) as ArrayBuffer;

  const validation = await validateOutputPackage(outputBuffer);
  const reportValidation: RepairReport['validationResult'] = {
    passed: validation.passed,
    summary: validation.summary,
    checksPassed: validation.checksPassed,
    checksTotal: validation.checksTotal,
  };
  if (!validation.passed) {
    return {
      status: 'failed',
      outputBuffer: null,
      preview: { sheets: [], totalRecoveredCells: 0, omittedSheets: [] },
      report: {
        schemaVersion: '1.0',
        jobId,
        originalFilename: fileName,
        detectedFormat: detectedFormatLabel,
        fileSizeBytes,
        scanTimestamp: new Date().toISOString(),
        overallStatus: 'failed',
        noRepairNeeded: false,
        issuesFound: scan.findings,
        severityCounts: scan.severityCounts,
        componentsAffected: scan.componentsAffected,
        repairActionsAttempted: [],
        recoveredWorksheets: [],
        recoveredCellCount: 0,
        omittedItems: [],
        warnings: [`Post-recovery validation failed: ${validation.summary}`],
        compatibilityCaveats: caveats,
        outputFilename: null,
        validationResult: reportValidation,
      },
    };
  }

  const dotIdx = fileName.lastIndexOf('.');
  const base = dotIdx > 0 ? fileName.slice(0, dotIdx) : fileName;
  const outputFilename = `${base}_recovered.xlsx`;

  const actions: RepairActionLog[] = [];
  if (repairedOle2Header) {
    actions.push({
      ruleId: 'RESTORE_OLE2_HEADER',
      part: '<header>',
      description: 'Restored corrupted OLE2 compound document magic bytes (D0 CF 11 E0) on working copy.',
      outcome: 'applied',
      detail: 'Original file bytes were not modified.',
    });
  }
  if (repairedXlsbZip) {
    actions.push({
      ruleId: 'REPAIR_XLSB_ZIP_CONTAINER',
      part: '<package>',
      description: 'Repaired damaged .xlsb ZIP container before extracting BIFF12 worksheets.',
      outcome: 'applied',
      detail: 'Rebuilt ZIP central directory from intact entries.',
    });
  }
  actions.push({
    ruleId: 'RECOVER_BINARY_TO_XLSX',
    part: '<binary>',
    description: `Extracted ${previewSheets.length} worksheet(s) from ${extension} and converted to .xlsx.`,
    outcome: 'applied',
    detail: `Recovered ${totalRecoveredCells} cell(s). Output format converted to .xlsx.`,
  });

  const omittedItems = [
    `Original ${extension} binary container (output converted to .xlsx; binary-only macros/settings not transferred)`,
    ...omittedSheets.map((s) => `Sheet "${s}" (unreadable in binary stream)`),
  ];

  return {
    status: 'partially_recovered',
    outputBuffer,
    preview: {
      sheets: previewSheets,
      totalRecoveredCells,
      omittedSheets,
    },
    report: {
      schemaVersion: '1.0',
      jobId,
      originalFilename: fileName,
      detectedFormat: detectedFormatLabel,
      fileSizeBytes,
      scanTimestamp: new Date().toISOString(),
      overallStatus: 'partially_recovered',
      noRepairNeeded: false,
      issuesFound: scan.findings,
      severityCounts: scan.severityCounts,
      componentsAffected: scan.componentsAffected,
      repairActionsAttempted: actions,
      recoveredWorksheets: previewSheets.filter((s) => s.status !== 'omitted').map((s) => s.name),
      recoveredCellCount: totalRecoveredCells,
      omittedItems,
      warnings: [
        `Workbook was converted from ${extension} to .xlsx for safe opening. Binary-only features (such as macros or legacy print settings) are not preserved in .xlsx.`,
      ],
      compatibilityCaveats: caveats,
      outputFilename,
      validationResult: reportValidation,
    },
  };
}
