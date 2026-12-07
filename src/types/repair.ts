export type AppState =
  | 'idle'
  | 'selected'
  | 'rejected'
  | 'validating'
  | 'scanning'
  | 'ready_to_repair'
  | 'repairing'
  | 'validating_output'
  | 'preview_ready'
  | 'partial'
  | 'failed';

export type Severity = 'critical' | 'high' | 'medium' | 'low';

export type OverallRepairStatus =
  | 'no_repair_needed'
  | 'repaired'
  | 'partially_recovered'
  | 'unable_to_repair'
  | 'unsupported'
  | 'rejected'
  | 'failed';

export type SupportedExtension = '.xlsx' | '.xlsm' | '.xltx' | '.xltm';
export type KnownExtension = SupportedExtension | '.xls' | '.xlsb' | '.csv';

export interface FormatInfo {
  extension: string;
  label: string;
  supportLevel: 'full' | 'conditional' | 'phase2' | 'not_supported';
  notes: string;
}

export interface ValidationCheckItem {
  id: 'size' | 'type' | 'signature' | 'encryption' | 'readability';
  label: string;
  status: 'passed' | 'warning' | 'failed' | 'pending';
  detail: string;
}

export interface FileValidationResult {
  valid: boolean;
  canProceedToScan: boolean;
  fileName: string;
  extension: string;
  fileSizeBytes: number;
  detectedFormat: string;
  signatureType: 'zip_ooxml' | 'ole2_compound' | 'ole2_damaged_header' | 'pdf' | 'text' | 'unknown';
  isEncrypted: boolean;
  checks: ValidationCheckItem[];
  errorTitle?: string;
  errorMessage?: string;
  nextAction?: string;
  rejectionReason?:
    | 'file_too_large'
    | 'unsupported_format'
    | 'encrypted_workbook'
    | 'invalid_signature'
    | 'empty_file';
}

export interface DiagnosticRecord {
  code: string;
  severity: Severity;
  component: string;
  part: string;
  message: string;
  repairable: boolean;
  action: string;
  evidence: string;
}

export interface SeverityCounts {
  critical: number;
  high: number;
  medium: number;
  low: number;
}

export interface RepairActionLog {
  ruleId: string;
  part: string;
  description: string;
  outcome: 'applied' | 'skipped' | 'failed';
  detail: string;
}

export interface PreviewCell {
  ref: string;
  row: number; // 1-based
  col: number; // 1-based
  displayValue: string;
  rawValue?: string;
  formula?: string;
  dataType: 'number' | 'string' | 'boolean' | 'error' | 'formula' | 'empty';
  warning?: string;
}

export interface PreviewSheet {
  name: string;
  partPath: string;
  status: 'recovered' | 'partial' | 'omitted';
  rowCount: number;
  colCount: number;
  cells: PreviewCell[];
  warnings: string[];
}

export interface PreviewWorkbook {
  sheets: PreviewSheet[];
  totalRecoveredCells: number;
  omittedSheets: string[];
}

export interface RepairReport {
  schemaVersion: '1.0';
  jobId: string;
  originalFilename: string;
  detectedFormat: string;
  fileSizeBytes: number;
  scanTimestamp: string;
  overallStatus: OverallRepairStatus;
  noRepairNeeded: boolean;
  issuesFound: DiagnosticRecord[];
  severityCounts: SeverityCounts;
  componentsAffected: string[];
  repairActionsAttempted: RepairActionLog[];
  recoveredWorksheets: string[];
  recoveredCellCount: number;
  omittedItems: string[];
  warnings: string[];
  compatibilityCaveats: string[];
  outputFilename: string | null;
  validationResult: {
    passed: boolean;
    summary: string;
    checksPassed: number;
    checksTotal: number;
  };
}

export type ScanPhase =
  | 'Reading package'
  | 'Checking workbook structure'
  | 'Checking worksheets'
  | 'Checking relationships'
  | 'Preparing repair plan';

export type RepairPhase =
  | 'Creating working copy'
  | 'Repairing workbook structure'
  | 'Recovering worksheets'
  | 'Validating output';

export type WorkerRequest =
  | {
      type: 'SCAN_FILE';
      jobId: string;
      fileName: string;
      buffer: ArrayBuffer;
    }
  | {
      type: 'START_REPAIR';
      jobId: string;
      fileName: string;
      buffer: ArrayBuffer;
    }
  | {
      type: 'CANCEL';
      jobId: string;
    };

export type WorkerResponse =
  | {
      type: 'PROGRESS';
      jobId: string;
      stage: 'scan' | 'repair';
      phase: ScanPhase | RepairPhase;
      completed?: number;
      total?: number;
    }
  | {
      type: 'DIAGNOSIS';
      jobId: string;
      findings: DiagnosticRecord[];
      severityCounts: SeverityCounts;
      componentsAffected: string[];
      canRepair: boolean;
      noRepairNeeded: boolean;
      summaryMessage: string;
    }
  | {
      type: 'RESULT';
      jobId: string;
      status: OverallRepairStatus;
      outputBuffer: ArrayBuffer | null;
      preview: PreviewWorkbook;
      beforePreview?: PreviewWorkbook;
      report: RepairReport;
    }
  | {
      type: 'ERROR';
      jobId: string;
      code: string;
      userMessage: string;
      nextAction: string;
    };
