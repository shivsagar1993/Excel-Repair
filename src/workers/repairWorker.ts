import { recoverBinaryWorkbook, scanBinaryWorkbook } from '../engine/binaryRecovery';
import { runDiagnostics } from '../engine/diagnostics';
import { parseWorkbookPackage } from '../engine/ooxmlParser';
import { executeRepairPipeline } from '../engine/repairExecutor';
import { getFileExtension, SUPPORTED_BINARY_EXTENSIONS } from '../engine/validation';
import { readZipPackageSafely } from '../engine/zipAdapter';
import { WorkerRequest, WorkerResponse } from '../types/repair';

const cancelledJobs = new Set<string>();

function post(msg: WorkerResponse, transfer?: Transferable[]) {
  if (transfer && transfer.length > 0) {
    self.postMessage(msg, transfer);
  } else {
    self.postMessage(msg);
  }
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const req = event.data;

  if (req.type === 'CANCEL') {
    cancelledJobs.add(req.jobId);
    return;
  }

  const { jobId, fileName } = req;

  let workingBuffer: ArrayBuffer | null = req.buffer;

  if (cancelledJobs.has(jobId)) {
    cancelledJobs.delete(jobId);
    workingBuffer = null;
    return;
  }

  try {
    const ext = getFileExtension(fileName) || '.xlsx';
    const isBinaryFormat = SUPPORTED_BINARY_EXTENSIONS.has(ext);

    if (req.type === 'SCAN_FILE') {
      post({
        type: 'PROGRESS',
        jobId,
        stage: 'scan',
        phase: 'Reading package',
        completed: 1,
        total: 5,
      });

      if (isBinaryFormat) {
        post({
          type: 'PROGRESS',
          jobId,
          stage: 'scan',
          phase: 'Checking workbook structure',
          completed: 2,
          total: 5,
        });
        post({
          type: 'PROGRESS',
          jobId,
          stage: 'scan',
          phase: 'Checking worksheets',
          completed: 3,
          total: 5,
        });
        const binDiag = scanBinaryWorkbook(workingBuffer, ext);
        workingBuffer = null;
        post({
          type: 'PROGRESS',
          jobId,
          stage: 'scan',
          phase: 'Preparing repair plan',
          completed: 5,
          total: 5,
        });
        post({
          type: 'DIAGNOSIS',
          jobId,
          findings: binDiag.findings,
          severityCounts: binDiag.severityCounts,
          componentsAffected: binDiag.componentsAffected,
          canRepair: binDiag.canRepair,
          noRepairNeeded: binDiag.noRepairNeeded,
          summaryMessage: binDiag.summaryMessage,
        });
        return;
      }

      const zipPkg = await readZipPackageSafely(workingBuffer);
      workingBuffer = null;
      if (cancelledJobs.has(jobId)) return;

      if (zipPkg.securityRejection) {
        post({
          type: 'ERROR',
          jobId,
          code: zipPkg.securityRejection.code,
          userMessage: zipPkg.securityRejection.message,
          nextAction: 'Choose a valid, uncorrupted Excel workbook.',
        });
        return;
      }

      post({
        type: 'PROGRESS',
        jobId,
        stage: 'scan',
        phase: 'Checking workbook structure',
        completed: 2,
        total: 5,
      });

      const model = parseWorkbookPackage(zipPkg.entries, (done, total) => {
        if (cancelledJobs.has(jobId)) return;
        post({
          type: 'PROGRESS',
          jobId,
          stage: 'scan',
          phase: 'Checking worksheets',
          completed: done,
          total,
        });
      });
      if (cancelledJobs.has(jobId)) return;

      post({
        type: 'PROGRESS',
        jobId,
        stage: 'scan',
        phase: 'Checking worksheets',
        completed: 3,
        total: 5,
      });

      if (cancelledJobs.has(jobId)) return;

      post({
        type: 'PROGRESS',
        jobId,
        stage: 'scan',
        phase: 'Checking relationships',
        completed: 4,
        total: 5,
      });

      const diagnosis = runDiagnostics(zipPkg, model);
      if (cancelledJobs.has(jobId)) return;

      post({
        type: 'PROGRESS',
        jobId,
        stage: 'scan',
        phase: 'Preparing repair plan',
        completed: 5,
        total: 5,
      });

      post({
        type: 'DIAGNOSIS',
        jobId,
        findings: diagnosis.findings,
        severityCounts: diagnosis.severityCounts,
        componentsAffected: diagnosis.componentsAffected,
        canRepair: diagnosis.canRepair,
        noRepairNeeded: diagnosis.noRepairNeeded,
        summaryMessage: diagnosis.summaryMessage,
      });
      return;
    }

    if (req.type === 'START_REPAIR') {
      if (isBinaryFormat) {
        post({
          type: 'PROGRESS',
          jobId,
          stage: 'repair',
          phase: 'Creating working copy',
          completed: 1,
          total: 4,
        });
        post({
          type: 'PROGRESS',
          jobId,
          stage: 'repair',
          phase: 'Recovering worksheets',
          completed: 3,
          total: 4,
        });
        const binRes = await recoverBinaryWorkbook({
          jobId,
          fileName,
          extension: ext,
          fileSizeBytes: workingBuffer.byteLength,
          buffer: workingBuffer,
        });
        workingBuffer = null;
        post({
          type: 'PROGRESS',
          jobId,
          stage: 'repair',
          phase: 'Validating output',
          completed: 4,
          total: 4,
        });
        const transfer: Transferable[] = binRes.outputBuffer ? [binRes.outputBuffer] : [];
        post(
          {
            type: 'RESULT',
            jobId,
            status: binRes.status,
            outputBuffer: binRes.outputBuffer,
            preview: binRes.preview,
            report: binRes.report,
          },
          transfer
        );
        return;
      }

      post({
        type: 'PROGRESS',
        jobId,
        stage: 'repair',
        phase: 'Creating working copy',
        completed: 1,
        total: 4,
      });

      const inputByteLength = workingBuffer.byteLength;
      const zipPkg = await readZipPackageSafely(workingBuffer);
      workingBuffer = null;
      if (cancelledJobs.has(jobId)) return;

      if (zipPkg.securityRejection) {
        post({
          type: 'ERROR',
          jobId,
          code: zipPkg.securityRejection.code,
          userMessage: zipPkg.securityRejection.message,
          nextAction: 'Choose another file.',
        });
        return;
      }

      const model = parseWorkbookPackage(zipPkg.entries, (done, total) => {
        if (cancelledJobs.has(jobId)) return;
        post({
          type: 'PROGRESS',
          jobId,
          stage: 'repair',
          phase: 'Creating working copy',
          completed: done,
          total,
        });
      });
      const diagnosis = runDiagnostics(zipPkg, model);
      if (cancelledJobs.has(jobId)) return;

      const result = await executeRepairPipeline({
        jobId,
        fileName,
        extension: ext,
        detectedFormat: `Office Open XML (${ext})`,
        fileSizeBytes: inputByteLength,
        entries: zipPkg.entries,
        model,
        diagnosis,
        onProgress: (phase) => {
          if (cancelledJobs.has(jobId)) return;
          const phaseOrder = {
            'Creating working copy': 1,
            'Repairing workbook structure': 2,
            'Recovering worksheets': 3,
            'Validating output': 4,
          };
          post({
            type: 'PROGRESS',
            jobId,
            stage: 'repair',
            phase,
            completed: phaseOrder[phase],
            total: 4,
          });
        },
      });

      if (cancelledJobs.has(jobId)) return;

      const transfer: Transferable[] = result.outputBuffer ? [result.outputBuffer] : [];
      post(
        {
          type: 'RESULT',
          jobId,
          status: result.status,
          outputBuffer: result.outputBuffer,
          preview: result.preview,
          beforePreview: result.beforePreview,
          report: result.report,
        },
        transfer
      );
    }
  } catch (err) {
    workingBuffer = null;
    const rawMessage =
      err instanceof Error
        ? err.message
        : 'An unexpected browser error occurred while inspecting the workbook.';
    const isMemoryError =
      err instanceof RangeError ||
      /memory|allocation|oom|out of memory|invalid typed array|array buffer/i.test(rawMessage);
    post({
      type: 'ERROR',
      jobId,
      code: isMemoryError ? 'MEMORY_LIMIT_EXCEEDED' : 'WORKER_PROCESSING_ERROR',
      userMessage: isMemoryError
        ? 'Browser memory limit reached while processing this workbook.'
        : rawMessage,
      nextAction: isMemoryError
        ? 'Close unused browser tabs to free memory, or try a smaller workbook.'
        : 'Try another copy of the workbook or refresh the page to free browser memory.',
    });
  } finally {
    cancelledJobs.delete(jobId);
  }
};
