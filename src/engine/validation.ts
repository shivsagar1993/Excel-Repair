import { FileValidationResult, FormatInfo, ValidationCheckItem } from '../types/repair';

export const MAX_FILE_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB inclusive

export const FORMAT_MATRIX: FormatInfo[] = [
  {
    extension: '.xlsx',
    label: 'Office Open XML workbook',
    supportLevel: 'full',
    notes: 'Full MVP priority. ZIP package containing XML parts.',
  },
  {
    extension: '.xlsm',
    label: 'Macro-enabled workbook',
    supportLevel: 'conditional',
    notes: 'Preserves VBA binary parts untouched; macros are never executed.',
  },
  {
    extension: '.xltx',
    label: 'Excel template',
    supportLevel: 'conditional',
    notes: 'Handled as an OOXML workbook package with template semantics.',
  },
  {
    extension: '.xltm',
    label: 'Macro-enabled template',
    supportLevel: 'conditional',
    notes: 'Preserves macro parts untouched; template relationships preserved.',
  },
  {
    extension: '.xlsb',
    label: 'Binary workbook (BIFF12)',
    supportLevel: 'conditional',
    notes: 'Parsed via browser binary reader; recovered data exports as .xlsx.',
  },
  {
    extension: '.xls',
    label: 'Excel 97–2003 BIFF',
    supportLevel: 'conditional',
    notes: 'Parsed via browser binary reader; recovered data exports as .xlsx.',
  },
  {
    extension: '.csv',
    label: 'Comma-separated text',
    supportLevel: 'not_supported',
    notes: 'Plain text format; open or import directly in Excel.',
  },
  {
    extension: '.xlam',
    label: 'Excel Add-in',
    supportLevel: 'not_supported',
    notes: 'Executable add-in package; open or manage in desktop Excel.',
  },
];

export const SUPPORTED_OOXML_EXTENSIONS = new Set(['.xlsx', '.xlsm', '.xltx', '.xltm']);
export const SUPPORTED_BINARY_EXTENSIONS = new Set(['.xls', '.xlsb']);

export function getFileExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  if (idx <= 0 || idx === fileName.length - 1) return '';
  return fileName.slice(idx).toLowerCase();
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function detectSignature(headerBytes: Uint8Array): FileValidationResult['signatureType'] {
  if (headerBytes.length >= 4) {
    // ZIP / OOXML: PK\x03\x04 or PK\x05\x06 (empty zip) or PK\x07\x08
    if (
      headerBytes[0] === 0x50 &&
      headerBytes[1] === 0x4b &&
      (headerBytes[2] === 0x03 || headerBytes[2] === 0x05 || headerBytes[2] === 0x07) &&
      (headerBytes[3] === 0x04 || headerBytes[3] === 0x06 || headerBytes[3] === 0x08)
    ) {
      return 'zip_ooxml';
    }

    // OLE2 Compound Document: D0 CF 11 E0 A1 B1 1A E1
    if (
      headerBytes[0] === 0xd0 &&
      headerBytes[1] === 0xcf &&
      headerBytes[2] === 0x11 &&
      headerBytes[3] === 0xe0
    ) {
      return 'ole2_compound';
    }

    // Damaged OLE2 Compound Document header (e.g. 00 00 11 E0 A1 B1 1A E1 or 00 00 00 00 A1 B1 1A E1)
    if (
      headerBytes.length >= 8 &&
      headerBytes[4] === 0xa1 &&
      headerBytes[5] === 0xb1 &&
      headerBytes[6] === 0x1a &&
      headerBytes[7] === 0xe1 &&
      (headerBytes[0] !== 0xd0 ||
        headerBytes[1] !== 0xcf ||
        headerBytes[2] !== 0x11 ||
        headerBytes[3] !== 0xe0)
    ) {
      return 'ole2_damaged_header';
    }

    // PDF: %PDF
    if (
      headerBytes[0] === 0x25 &&
      headerBytes[1] === 0x50 &&
      headerBytes[2] === 0x44 &&
      headerBytes[3] === 0x46
    ) {
      return 'pdf';
    }
  }

  // Heuristic for plain text (e.g. CSV)
  if (headerBytes.length > 0) {
    let printable = 0;
    const sampleLen = Math.min(headerBytes.length, 64);
    for (let i = 0; i < sampleLen; i++) {
      const b = headerBytes[i];
      if ((b >= 32 && b <= 126) || b === 9 || b === 10 || b === 13) {
        printable++;
      }
    }
    if (printable === sampleLen) {
      return 'text';
    }
  }

  return 'unknown';
}

/**
 * Preflight validation using File metadata and header bytes (first 4 KB)
 * before reading the full file into memory.
 */
export function validateFilePreflight(
  fileName: string,
  fileSizeBytes: number,
  headerBytes: Uint8Array
): FileValidationResult {
  const extension = getFileExtension(fileName);
  const signatureType = detectSignature(headerBytes);
  const checks: ValidationCheckItem[] = [];

  // 1. Size check
  if (fileSizeBytes === 0) {
    checks.push({
      id: 'size',
      label: 'File size',
      status: 'failed',
      detail: 'File is empty (0 bytes).',
    });
    return {
      valid: false,
      canProceedToScan: false,
      fileName,
      extension,
      fileSizeBytes,
      detectedFormat: extension || 'Unknown',
      signatureType,
      isEncrypted: false,
      checks,
      rejectionReason: 'empty_file',
      errorTitle: 'File is empty',
      errorMessage: 'The selected file contains 0 bytes and has no workbook data to inspect.',
      nextAction: 'Select a valid Excel workbook or check your backup copy.',
    };
  }

  if (fileSizeBytes > MAX_FILE_SIZE_BYTES) {
    checks.push({
      id: 'size',
      label: 'File size',
      status: 'failed',
      detail: `${formatBytes(fileSizeBytes)} exceeds the 100 MB browser processing limit.`,
    });
    return {
      valid: false,
      canProceedToScan: false,
      fileName,
      extension,
      fileSizeBytes,
      detectedFormat: extension || 'Unknown',
      signatureType,
      isEncrypted: false,
      checks,
      rejectionReason: 'file_too_large',
      errorTitle: 'File exceeds 100 MB limit',
      errorMessage: `This file is ${formatBytes(fileSizeBytes)}. Browser-based repair supports files up to 100 MB to prevent browser memory exhaustion.`,
      nextAction: 'Choose a file of 100 MB or less, or split large workbooks before repairing.',
    };
  }

  checks.push({
    id: 'size',
    label: 'File size',
    status: 'passed',
    detail: `${formatBytes(fileSizeBytes)} (within 100 MB limit)`,
  });

  // 2. Extension / format check
  if (extension === '.xls') {
    if (signatureType !== 'ole2_compound' && signatureType !== 'ole2_damaged_header') {
      checks.push({
        id: 'type',
        label: 'File type',
        status: 'warning',
        detail: 'Excel 97–2003 (.xls) extension detected.',
      });
      checks.push({
        id: 'signature',
        label: 'Package signature',
        status: 'failed',
        detail: 'File does not start with a valid OLE2 binary workbook header (D0 CF 11 E0).',
      });
      return {
        valid: false,
        canProceedToScan: false,
        fileName,
        extension,
        fileSizeBytes,
        detectedFormat: 'Invalid .xls file',
        signatureType,
        isEncrypted: false,
        checks,
        rejectionReason: 'invalid_signature',
        errorTitle: 'Invalid or unrecognizable .xls signature',
        errorMessage:
          'This file has a .xls extension, but its header does not match an Excel 97–2003 binary workbook.',
        nextAction: 'Verify the file is a genuine .xls workbook or try a backup copy.',
      };
    }

    checks.push({
      id: 'type',
      label: 'File type',
      status: 'warning',
      detail: 'Legacy Excel 97–2003 (.xls) — recovered data will be exported as .xlsx.',
    });
    checks.push({
      id: 'signature',
      label: 'Package signature',
      status: signatureType === 'ole2_damaged_header' ? 'warning' : 'passed',
      detail:
        signatureType === 'ole2_damaged_header'
          ? 'Damaged OLE2 binary header detected (corrupted magic bytes) — repairable on working copy'
          : 'Valid OLE2 compound binary header',
    });
    checks.push({
      id: 'encryption',
      label: 'Encryption check',
      status: 'passed',
      detail: 'Checked during binary scan',
    });
    checks.push({
      id: 'readability',
      label: 'Package readability',
      status: 'passed',
      detail: 'Ready for browser binary inspection',
    });

    return {
      valid: true,
      canProceedToScan: true,
      fileName,
      extension,
      fileSizeBytes,
      detectedFormat: 'Excel 97–2003 (.xls)',
      signatureType,
      isEncrypted: false,
      checks,
    };
  }

  if (extension === '.xlsb') {
    if (signatureType !== 'zip_ooxml') {
      checks.push({
        id: 'type',
        label: 'File type',
        status: 'warning',
        detail: 'Excel Binary Workbook (.xlsb) extension detected.',
      });
      checks.push({
        id: 'signature',
        label: 'Package signature',
        status: 'failed',
        detail: 'File does not start with a valid BIFF12 ZIP header (PK).',
      });
      return {
        valid: false,
        canProceedToScan: false,
        fileName,
        extension,
        fileSizeBytes,
        detectedFormat: 'Invalid .xlsb file',
        signatureType,
        isEncrypted: false,
        checks,
        rejectionReason: 'invalid_signature',
        errorTitle: 'Invalid or unrecognizable .xlsb signature',
        errorMessage:
          'This file has a .xlsb extension, but its header does not match a valid Excel Binary Workbook.',
        nextAction: 'Verify the file is a genuine .xlsb workbook or try a backup copy.',
      };
    }

    checks.push({
      id: 'type',
      label: 'File type',
      status: 'warning',
      detail: 'Excel Binary (.xlsb) — recovered data will be exported as .xlsx.',
    });
    checks.push({
      id: 'signature',
      label: 'Package signature',
      status: 'passed',
      detail: 'Valid BIFF12 ZIP signature (PK)',
    });
    checks.push({
      id: 'encryption',
      label: 'Encryption check',
      status: 'passed',
      detail: 'No Office encryption wrapper detected',
    });
    checks.push({
      id: 'readability',
      label: 'Package readability',
      status: 'passed',
      detail: 'Ready for browser binary inspection',
    });

    return {
      valid: true,
      canProceedToScan: true,
      fileName,
      extension,
      fileSizeBytes,
      detectedFormat: 'Excel Binary (.xlsb)',
      signatureType,
      isEncrypted: false,
      checks,
    };
  }

  if (extension === '.csv') {
    checks.push({
      id: 'type',
      label: 'File type',
      status: 'failed',
      detail: 'CSV is plain text, not an Excel workbook package.',
    });
    return {
      valid: false,
      canProceedToScan: false,
      fileName,
      extension,
      fileSizeBytes,
      detectedFormat: 'Comma-separated text (.csv)',
      signatureType,
      isEncrypted: false,
      checks,
      rejectionReason: 'unsupported_format',
      errorTitle: 'CSV files are not workbook packages',
      errorMessage:
        'CSV is a plain text format without worksheets, styles, or workbook XML structure.',
      nextAction: 'Open the CSV file directly in Excel or a text editor.',
    };
  }

  if (!SUPPORTED_OOXML_EXTENSIONS.has(extension)) {
    checks.push({
      id: 'type',
      label: 'File type',
      status: 'failed',
      detail: `Extension "${extension || 'none'}" is not in the supported OOXML list (.xlsx, .xlsm, .xltx, .xltm).`,
    });
    return {
      valid: false,
      canProceedToScan: false,
      fileName,
      extension,
      fileSizeBytes,
      detectedFormat: extension || 'Unknown',
      signatureType,
      isEncrypted: false,
      checks,
      rejectionReason: 'unsupported_format',
      errorTitle: 'Unsupported file format',
      errorMessage: `The file "${fileName}" does not have a supported Open XML Excel extension (.xlsx, .xlsm, .xltx, .xltm).`,
      nextAction: 'Choose a supported .xlsx, .xlsm, .xltx, or .xltm workbook.',
    };
  }

  checks.push({
    id: 'type',
    label: 'File type',
    status: extension === '.xlsx' ? 'passed' : 'warning',
    detail:
      extension === '.xlsx'
        ? 'Office Open XML workbook (.xlsx)'
        : `${extension} (conditional OOXML support; macros/template parts preserved untouched)`,
  });

  // 3. Signature & encryption check
  if (signatureType === 'ole2_compound') {
    // An .xlsx/.xlsm with an OLE2 compound header is typically a password-encrypted OOXML package!
    checks.push({
      id: 'signature',
      label: 'Package signature',
      status: 'warning',
      detail: 'OLE2 compound container detected instead of standard ZIP header.',
    });
    checks.push({
      id: 'encryption',
      label: 'Encryption check',
      status: 'failed',
      detail: 'Password-encrypted Office package detected (EncryptedPackage).',
    });
    return {
      valid: false,
      canProceedToScan: false,
      fileName,
      extension,
      fileSizeBytes,
      detectedFormat: `Encrypted ${extension} package`,
      signatureType,
      isEncrypted: true,
      checks,
      rejectionReason: 'encrypted_workbook',
      errorTitle: 'Password-encrypted workbook detected',
      errorMessage:
        'This workbook appears to be encrypted with a password. REA Excel Repair does not decrypt password-protected files or attempt brute-force recovery.',
      nextAction: 'Remove password protection in Excel using your password, then upload an unencrypted copy.',
    };
  }

  if (signatureType === 'pdf') {
    checks.push({
      id: 'signature',
      label: 'Package signature',
      status: 'failed',
      detail: 'File header matches a PDF document (%PDF), not an Excel ZIP package.',
    });
    return {
      valid: false,
      canProceedToScan: false,
      fileName,
      extension,
      fileSizeBytes,
      detectedFormat: 'PDF document renamed as Excel',
      signatureType,
      isEncrypted: false,
      checks,
      rejectionReason: 'invalid_signature',
      errorTitle: 'File is not an Excel package (PDF detected)',
      errorMessage: `Although named "${fileName}", the file's internal signature is a PDF document rather than an Excel workbook.`,
      nextAction: 'Open the file in a PDF viewer or select the original Excel workbook.',
    };
  }

  if (signatureType === 'text') {
    checks.push({
      id: 'signature',
      label: 'Package signature',
      status: 'failed',
      detail: 'File header appears to be plain text, not an Open XML ZIP package.',
    });
    return {
      valid: false,
      canProceedToScan: false,
      fileName,
      extension,
      fileSizeBytes,
      detectedFormat: 'Plain text renamed as Excel',
      signatureType,
      isEncrypted: false,
      checks,
      rejectionReason: 'invalid_signature',
      errorTitle: 'Invalid or unrecognizable file signature',
      errorMessage:
        'This file contains plain text rather than an Open XML ZIP package.',
      nextAction: 'Verify the file is a genuine Excel workbook or try a backup copy.',
    };
  }

  if (signatureType !== 'zip_ooxml') {
    // Allow unknown/damaged-header OOXML files to proceed to deep ZIP/local-header scan
    checks.push({
      id: 'signature',
      label: 'Package signature',
      status: 'warning',
      detail: 'Header does not start with standard PK signature; running deep scan for recoverable ZIP/XML parts.',
    });
  } else {
    checks.push({
      id: 'signature',
      label: 'Package signature',
      status: 'passed',
      detail: 'Valid Open XML ZIP signature (PK)',
    });
  }

  checks.push({
    id: 'encryption',
    label: 'Encryption check',
    status: 'passed',
    detail: 'No Office encryption wrapper detected',
  });

  checks.push({
    id: 'readability',
    label: 'Package readability',
    status: 'passed',
    detail: 'Ready for deep package & XML scan',
  });

  return {
    valid: true,
    canProceedToScan: true,
    fileName,
    extension,
    fileSizeBytes,
    detectedFormat: `Office Open XML (${extension})`,
    signatureType,
    isEncrypted: false,
    checks,
  };
}
