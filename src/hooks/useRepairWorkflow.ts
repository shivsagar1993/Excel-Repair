import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  DiagnosticRecord,
  FileValidationResult,
  PreviewWorkbook,
  RepairPhase,
  RepairReport,
  ScanPhase,
  SeverityCounts,
  WorkerResponse,
} from '../types/repair';
import { validateFilePreflight } from '../engine/validation';
import { createDemoFixtureFile } from '../utils/demoFixtures';

export type ErrorCategory =
  | 'unsupported_format'
  | 'file_too_large'
  | 'invalid_file'
  | 'encrypted_file'
  | 'severely_corrupted'
  | 'repair_failed'
  | 'memory_issue'
  | 'generic';

export interface AppErrorState {
  category: ErrorCategory;
  title: string;
  message: string;
  nextAction: string;
  canRetry: boolean;
}

export interface DiagnosisState {
  findings: DiagnosticRecord[];
  severityCounts: SeverityCounts;
  componentsAffected: string[];
  canRepair: boolean;
  noRepairNeeded: boolean;
  summaryMessage: string;
}

export interface RepairResultState {
  outputBuffer: ArrayBuffer | null;
  preview: PreviewWorkbook;
  beforePreview?: PreviewWorkbook;
  report: RepairReport;
}

function mapRejectionToError(preflight: FileValidationResult): AppErrorState {
  switch (preflight.rejectionReason) {
    case 'unsupported_format':
      return {
        category: 'unsupported_format',
        title: 'This file format is not supported.',
        message:
          preflight.errorMessage ??
          `REA supports .xlsx, .xlsm, .xltx, .xltm, .xls, and .xlsb workbooks.`,
        nextAction: preflight.nextAction ?? 'Select a supported Excel workbook file.',
        canRetry: false,
      };
    case 'file_too_large':
      return {
        category: 'file_too_large',
        title: 'Your file exceeds the maximum upload limit of 100 MB.',
        message:
          preflight.errorMessage ??
          'Large workbooks over 100 MB cannot be processed safely in browser memory.',
        nextAction: preflight.nextAction ?? 'Choose a smaller workbook under 100 MB.',
        canRetry: false,
      };
    case 'encrypted_workbook':
      return {
        category: 'encrypted_file',
        title: 'Password-protected workbooks cannot be repaired.',
        message:
          preflight.errorMessage ??
          'This workbook is encrypted. REA does not bypass or brute-force passwords.',
        nextAction:
          preflight.nextAction ??
          'Remove password protection in Microsoft Excel and upload an unencrypted copy.',
        canRetry: false,
      };
    case 'invalid_signature':
    case 'empty_file':
      return {
        category: 'invalid_file',
        title: "We couldn't recognize this as a valid Excel workbook.",
        message:
          preflight.errorMessage ??
          'The file header does not match a valid Excel OOXML or BIFF/OLE2 structure.',
        nextAction:
          preflight.nextAction ?? 'Verify the file is not empty or renamed from another format.',
        canRetry: false,
      };
    default:
      return {
        category: 'generic',
        title: preflight.errorTitle ?? 'File validation failed',
        message: preflight.errorMessage ?? 'This file cannot be processed.',
        nextAction: preflight.nextAction ?? 'Choose another Excel workbook.',
        canRetry: false,
      };
  }
}

export function useRepairWorkflow() {
  const [appState, setAppState] = useState<AppState>('idle');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [validation, setValidation] = useState<FileValidationResult | null>(null);

  const [progressStage, setProgressStage] = useState<'upload' | 'scan' | 'repair'>('scan');
  const [progressPhase, setProgressPhase] = useState<ScanPhase | RepairPhase>('Reading package');
  const [progressDetail, setProgressDetail] = useState<{ completed?: number; total?: number }>({});
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);

  const [diagnosis, setDiagnosis] = useState<DiagnosisState | null>(null);
  const [resultData, setResultData] = useState<RepairResultState | null>(null);
  const [errorState, setErrorState] = useState<AppErrorState | null>(null);
  const [showSuccessModal, setShowSuccessModal] = useState<boolean>(false);
  const [showPartialModal, setShowPartialModal] = useState<boolean>(false);

  const workerRef = useRef<Worker | null>(null);
  const activeJobIdRef = useRef<string>('');
  const lastModeRef = useRef<'SCAN_FILE' | 'START_REPAIR'>('SCAN_FILE');
  const fileSelectionSeqRef = useRef<number>(0);
  const jobTimeoutRef = useRef<number | null>(null);

  const clearJobTimeout = useCallback(() => {
    if (jobTimeoutRef.current !== null) {
      window.clearTimeout(jobTimeoutRef.current);
      jobTimeoutRef.current = null;
    }
  }, []);

  const getMinStageMs = (fileSizeBytes: number): number => {
    const mb = Math.min(100, Math.max(0, fileSizeBytes / (1024 * 1024)));
    return Math.round(2000 + (mb / 100) * 1000); // 2s – 3s scaled by file size
  };

  const getMaxJobTimeoutMs = (fileSizeBytes: number): number => {
    const mb = Math.min(100, Math.max(0, fileSizeBytes / (1024 * 1024)));
    return Math.round(30_000 + (mb / 100) * 90_000); // 30s – 120s max timeout scaled by file size
  };

  const terminateWorker = useCallback(() => {
    clearJobTimeout();
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
  }, [clearJobTimeout]);

  useEffect(() => {
    return () => {
      terminateWorker();
    };
  }, [terminateWorker]);

  // Live elapsed timer during scanning & repair
  useEffect(() => {
    const isProcessing =
      appState === 'scanning' ||
      appState === 'repairing' ||
      appState === 'validating_output';

    if (!isProcessing) return;

    setElapsedSeconds(0);
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    return () => window.clearInterval(timer);
  }, [appState]);

  const handleReset = useCallback(() => {
    fileSelectionSeqRef.current += 1;
    if (workerRef.current && activeJobIdRef.current) {
      workerRef.current.postMessage({ type: 'CANCEL', jobId: activeJobIdRef.current });
    }
    terminateWorker();
    activeJobIdRef.current = '';
    setSelectedFile(null);
    setValidation(null);
    setDiagnosis(null);
    setResultData(null);
    setErrorState(null);
    setShowSuccessModal(false);
    setShowPartialModal(false);
    setUploadProgress(0);
    setElapsedSeconds(0);
    setAppState('idle');
  }, [terminateWorker]);

  const handleCancel = useCallback(() => {
    if (workerRef.current && activeJobIdRef.current) {
      workerRef.current.postMessage({ type: 'CANCEL', jobId: activeJobIdRef.current });
    }
    terminateWorker();
    activeJobIdRef.current = '';
    setErrorState(null);

    if ((appState === 'repairing' || appState === 'validating_output') && diagnosis) {
      setAppState('ready_to_repair');
    } else if (appState === 'scanning' && validation?.canProceedToScan) {
      setAppState('selected');
    } else {
      handleReset();
    }
  }, [appState, diagnosis, handleReset, terminateWorker, validation]);

  const runWorkerJob = useCallback(
    async (file: File, mode: 'SCAN_FILE' | 'START_REPAIR') => {
      const currentJobId = `job_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      activeJobIdRef.current = currentJobId;
      lastModeRef.current = mode;
      setErrorState(null);
      setProgressDetail({});

      if (mode === 'SCAN_FILE') {
        setProgressStage('scan');
        setProgressPhase('Reading package');
        setAppState('scanning');
      } else {
        setProgressStage('repair');
        setProgressPhase('Creating working copy');
        setAppState('repairing');
      }

      try {
        const jobStartedAt = Date.now();
        const transferBuffer = await file.arrayBuffer();
        if (activeJobIdRef.current !== currentJobId) return;

        terminateWorker();
        const worker = new Worker(new URL('../workers/repairWorker.ts', import.meta.url), {
          type: 'module',
        });
        workerRef.current = worker;

        const maxTimeoutMs = getMaxJobTimeoutMs(file.size);
        jobTimeoutRef.current = window.setTimeout(() => {
          if (activeJobIdRef.current !== currentJobId) return;
          activeJobIdRef.current = '';
          terminateWorker();
          setErrorState({
            category: 'repair_failed',
            title: 'Processing timed out for this workbook.',
            message: `Inspection exceeded the ${Math.round(maxTimeoutMs / 1000)}s limit for a file of this size.`,
            nextAction: 'Retry the operation or try a smaller copy of the workbook.',
            canRetry: true,
          });
          setAppState('failed');
        }, maxTimeoutMs);

        worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
          const msg = e.data;
          if (msg.jobId !== currentJobId || activeJobIdRef.current !== currentJobId) return;

          if (msg.type === 'PROGRESS') {
            setProgressStage(msg.stage);
            setProgressPhase(msg.phase);
            setProgressDetail({ completed: msg.completed, total: msg.total });
            if (msg.phase === 'Validating output') {
              setAppState('validating_output');
            }
          } else if (msg.type === 'DIAGNOSIS') {
            clearJobTimeout();
            const minScanMs = getMinStageMs(file.size);
            const remainingMs = Math.max(0, minScanMs - (Date.now() - jobStartedAt));
            const applyDiagnosis = () => {
              if (activeJobIdRef.current !== currentJobId) return;
              setDiagnosis({
                findings: msg.findings,
                severityCounts: msg.severityCounts,
                componentsAffected: msg.componentsAffected,
                canRepair: msg.canRepair,
                noRepairNeeded: msg.noRepairNeeded,
                summaryMessage: msg.summaryMessage,
              });
              setAppState('ready_to_repair');
            };
            if (remainingMs > 0) {
              window.setTimeout(applyDiagnosis, remainingMs);
            } else {
              applyDiagnosis();
            }
          } else if (msg.type === 'RESULT') {
            clearJobTimeout();
            setResultData({
              outputBuffer: msg.outputBuffer,
              preview: msg.preview,
              beforePreview: msg.beforePreview,
              report: msg.report,
            });
            if (msg.status === 'failed' || msg.status === 'unable_to_repair') {
              setAppState('failed');
              setShowSuccessModal(false);
              setErrorState({
                category: 'repair_failed',
                title: "We couldn't repair this file. Your original file remains unchanged.",
                message:
                  msg.report.validationResult.summary ||
                  msg.report.warnings[msg.report.warnings.length - 1] ||
                  'No safe usable output could be generated from this file.',
                nextAction: 'Keep your original file as a backup or try another copy.',
                canRetry: true,
              });
            } else if (msg.status === 'partially_recovered') {
              setAppState('partial');
              setShowSuccessModal(false);
              setShowPartialModal(true);
            } else {
              setAppState('preview_ready');
              if (msg.outputBuffer !== null && msg.report.validationResult.passed) {
                setShowSuccessModal(true);
              }
            }
          } else if (msg.type === 'ERROR') {
            clearJobTimeout();
            const lowerMsg = msg.userMessage.toLowerCase();
            const isMem =
              lowerMsg.includes('memory') ||
              lowerMsg.includes('allocation') ||
              lowerMsg.includes('out of memory');
            setErrorState({
              category: isMem ? 'memory_issue' : 'repair_failed',
              title: isMem
                ? 'Your browser does not have enough available memory to process this file.'
                : "We couldn't repair this file. Your original file remains unchanged.",
              message: msg.userMessage,
              nextAction: msg.nextAction,
              canRetry: true,
            });
            setAppState('failed');
          }
        };

        worker.onerror = () => {
          clearJobTimeout();
          setErrorState({
            category: 'memory_issue',
            title: 'Your browser does not have enough available memory to process this file.',
            message: 'The background repair worker encountered an unexpected error.',
            nextAction: 'Close unused tabs, choose a smaller file, or refresh the page.',
            canRetry: true,
          });
          setAppState('failed');
        };

        worker.postMessage(
          {
            type: mode,
            jobId: currentJobId,
            fileName: file.name,
            buffer: transferBuffer,
          },
          [transferBuffer]
        );
      } catch {
        clearJobTimeout();
        setErrorState({
          category: 'memory_issue',
          title: 'Your browser does not have enough available memory to process this file.',
          message: 'Could not allocate enough browser memory to process this file.',
          nextAction: 'Close other browser tabs or try a smaller workbook.',
          canRetry: true,
        });
        setAppState('failed');
      }
    },
    [clearJobTimeout, terminateWorker]
  );

  const startWorkerJob = useCallback(
    async (mode: 'SCAN_FILE' | 'START_REPAIR') => {
      if (!selectedFile) return;
      await runWorkerJob(selectedFile, mode);
    },
    [runWorkerJob, selectedFile]
  );

  const handleFileChosen = useCallback(
    async (file: File) => {
      const seq = ++fileSelectionSeqRef.current;
      if (workerRef.current && activeJobIdRef.current) {
        workerRef.current.postMessage({ type: 'CANCEL', jobId: activeJobIdRef.current });
      }
      terminateWorker();
      activeJobIdRef.current = '';
      setDiagnosis(null);
      setResultData(null);
      setErrorState(null);
      setShowSuccessModal(false);
      setShowPartialModal(false);

      setSelectedFile(file);
      setProgressStage('upload');
      setUploadProgress(20);
      setAppState('validating');

      try {
        const uploadStartedAt = Date.now();
        const headerSlice = file.slice(0, 4096);
        const headerBuf = await headerSlice.arrayBuffer();
        if (fileSelectionSeqRef.current !== seq) return;
        const headerBytes = new Uint8Array(headerBuf);

        await new Promise((r) => setTimeout(r, 850));
        if (fileSelectionSeqRef.current !== seq) return;
        setUploadProgress(65);

        const preflight = validateFilePreflight(file.name, file.size, headerBytes);
        setValidation(preflight);

        const elapsedUpload = Date.now() - uploadStartedAt;
        const minUploadMs = getMinStageMs(file.size);
        const waitBeforeComplete = Math.max(400, minUploadMs - elapsedUpload - 350);
        await new Promise((r) => setTimeout(r, waitBeforeComplete));
        if (fileSelectionSeqRef.current !== seq) return;

        setUploadProgress(100);
        await new Promise((r) => setTimeout(r, 350));
        if (fileSelectionSeqRef.current !== seq) return;

        if (!preflight.canProceedToScan) {
          setErrorState(mapRejectionToError(preflight));
          setAppState('rejected');
        } else {
          // Upload validation succeeded — automatically start scanning immediately
          await runWorkerJob(file, 'SCAN_FILE');
        }
      } catch {
        setErrorState({
          category: 'invalid_file',
          title: "We couldn't recognize this as a valid Excel workbook.",
          message: 'The browser could not read the selected file.',
          nextAction: 'Check file permissions and try selecting the file again.',
          canRetry: true,
        });
        setAppState('failed');
      }
    },
    [runWorkerJob, terminateWorker]
  );

  const handleDemoSelect = useCallback(
    async (fixtureId: string) => {
      const demoFile = await createDemoFixtureFile(fixtureId);
      await handleFileChosen(demoFile);
    },
    [handleFileChosen]
  );

  const triggerDownload = (blob: Blob, fileName: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const getWorkbookMimeType = (fileName: string): string => {
    const lower = fileName.toLowerCase();
    if (lower.endsWith('.xlsm')) {
      return 'application/vnd.ms-excel.sheet.macroEnabled.12';
    }
    if (lower.endsWith('.xltx')) {
      return 'application/vnd.openxmlformats-officedocument.spreadsheetml.template';
    }
    if (lower.endsWith('.xltm')) {
      return 'application/vnd.ms-excel.template.macroEnabled.12';
    }
    return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  };

  const handleDownloadWorkbook = useCallback(async () => {
    if (!resultData?.outputBuffer || !resultData.report.outputFilename) return;
    const fileName = resultData.report.outputFilename;
    const mimeType = getWorkbookMimeType(fileName);
    const blob = new Blob([resultData.outputBuffer], { type: mimeType });

    const picker = (
      window as unknown as {
        showSaveFilePicker?: (opts: {
          suggestedName?: string;
          types?: Array<{ description: string; accept: Record<string, string[]> }>;
        }) => Promise<{
          createWritable: () => Promise<{
            write: (data: Blob) => Promise<void>;
            close: () => Promise<void>;
          }>;
        }>;
      }
    ).showSaveFilePicker;

    if (typeof picker === 'function') {
      try {
        const ext = fileName.slice(fileName.lastIndexOf('.')).toLowerCase() || '.xlsx';
        const handle = await picker({
          suggestedName: fileName,
          types: [{ description: 'Excel Workbook', accept: { [mimeType]: [ext] } }],
        });
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
      }
    }

    triggerDownload(blob, fileName);
  }, [resultData]);

  const handleDownloadReport = useCallback(() => {
    if (!resultData?.report) return;
    const json = JSON.stringify(resultData.report, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const baseName = resultData.report.originalFilename.replace(/\.[^.]+$/, '');
    triggerDownload(blob, `${baseName}_repair_report.json`);
  }, [resultData]);

  return {
    appState,
    selectedFile,
    validation,
    progressStage,
    progressPhase,
    progressDetail,
    uploadProgress,
    elapsedSeconds,
    diagnosis,
    resultData,
    errorState,
    showSuccessModal,
    setShowSuccessModal,
    showPartialModal,
    setShowPartialModal,
    handleReset,
    handleCancel,
    handleFileChosen,
    handleDemoSelect,
    startWorkerJob,
    retryLastJob: () => startWorkerJob(lastModeRef.current),
    handleDownloadWorkbook,
    handleDownloadReport,
  };
}
