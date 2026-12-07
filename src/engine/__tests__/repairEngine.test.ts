import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import { validateFilePreflight, MAX_FILE_SIZE_BYTES } from '../validation';
import { readZipPackageSafely } from '../zipAdapter';
import { parseWorkbookPackage } from '../ooxmlParser';
import { runDiagnostics } from '../diagnostics';
import { executeRepairPipeline } from '../repairExecutor';
import { checkXmlSafety } from '../xmlSafety';
import { recoverBinaryWorkbook } from '../binaryRecovery';

async function makeZipBuffer(files: Record<string, string | Uint8Array>): Promise<ArrayBuffer> {
  const zip = new JSZip();
  for (const [k, v] of Object.entries(files)) {
    zip.file(k, v);
  }
  return zip.generateAsync({ type: 'arraybuffer' });
}

const BASE_CT = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`;

const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

const MINIMAL_STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellXfs>
</styleSheet>`;

describe('REA Excel Repair — Preflight Validation (SC-10, SC-11, SC-12)', () => {
  it('SC-11: rejects files over 100 MB before full read', () => {
    const res = validateFilePreflight(
      'huge.xlsx',
      MAX_FILE_SIZE_BYTES + 1,
      new Uint8Array([0x50, 0x4b, 0x03, 0x04])
    );
    expect(res.valid).toBe(false);
    expect(res.rejectionReason).toBe('file_too_large');
  });

  it('SC-10: detects password-encrypted OLE2 Office package and blocks without brute-force', () => {
    const oleHeader = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    const res = validateFilePreflight('Encrypted_Finance.xlsx', 4096, oleHeader);
    expect(res.valid).toBe(false);
    expect(res.isEncrypted).toBe(true);
    expect(res.rejectionReason).toBe('encrypted_workbook');
  });

  it('SC-12: rejects PDF renamed as .xlsx', () => {
    const pdfHeader = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]); // %PDF-1.7
    const res = validateFilePreflight('report.xlsx', 2048, pdfHeader);
    expect(res.valid).toBe(false);
    expect(res.rejectionReason).toBe('invalid_signature');
  });

  it('accepts genuine .xlsb binary workbook with ZIP signature for binary recovery', () => {
    const res = validateFilePreflight('genuine.xlsb', 1024, new Uint8Array([0x50, 0x4b, 0x03, 0x04]));
    expect(res.valid).toBe(true);
    expect(res.canProceedToScan).toBe(true);
  });

  it('recovers genuine .xls BIFF8 workbook and exports validated .xlsx', async () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ['Product', 'Amount'],
      ['Widget', 150],
    ]);
    XLSX.utils.book_append_sheet(wb, ws, 'LegacySheet');
    const rawXls = XLSX.write(wb, { type: 'array', bookType: 'xls' });
    const xlsBytes = rawXls instanceof Uint8Array ? rawXls : new Uint8Array(rawXls);
    const ab = xlsBytes.buffer.slice(xlsBytes.byteOffset, xlsBytes.byteOffset + xlsBytes.byteLength) as ArrayBuffer;

    const preflight = validateFilePreflight('legacy.xls', ab.byteLength, new Uint8Array(ab.slice(0, 64)));
    expect(preflight.valid).toBe(true);

    const recovered = await recoverBinaryWorkbook({
      jobId: 'test-xls',
      fileName: 'legacy.xls',
      extension: '.xls',
      fileSizeBytes: ab.byteLength,
      buffer: ab,
    });

    expect(recovered.outputBuffer).not.toBeNull();
    expect(recovered.report.validationResult.passed).toBe(true);
    expect(recovered.report.outputFilename).toBe('legacy_recovered.xlsx');
    expect(recovered.preview.sheets[0].name).toBe('LegacySheet');
    expect(recovered.preview.sheets[0].cells.some((c) => c.displayValue === 'Widget')).toBe(true);
  });

  it('recovers .xls with corrupted OLE2 header bytes (00 00 11 E0 A1 B1 1A E1)', async () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([['Task', 'Hours'], ['Audit', 8]]);
    XLSX.utils.book_append_sheet(wb, ws, 'Timesheet');
    const rawXls = XLSX.write(wb, { type: 'array', bookType: 'xls' });
    const xlsBytes = rawXls instanceof Uint8Array ? new Uint8Array(rawXls) : new Uint8Array(rawXls);
    // Corrupt first 2 bytes like real-world damaged .xls files
    xlsBytes[0] = 0x00;
    xlsBytes[1] = 0x00;
    const ab = xlsBytes.buffer.slice(xlsBytes.byteOffset, xlsBytes.byteOffset + xlsBytes.byteLength) as ArrayBuffer;

    const preflight = validateFilePreflight('Timesheet.xls', ab.byteLength, new Uint8Array(ab.slice(0, 64)));
    expect(preflight.valid).toBe(true);
    expect(preflight.signatureType).toBe('ole2_damaged_header');

    const recovered = await recoverBinaryWorkbook({
      jobId: 'test-xls-damaged-hdr',
      fileName: 'Timesheet.xls',
      extension: '.xls',
      fileSizeBytes: ab.byteLength,
      buffer: ab,
    });

    expect(recovered.outputBuffer).not.toBeNull();
    expect(recovered.report.validationResult.passed).toBe(true);
    expect(recovered.report.repairActionsAttempted.some((a) => a.ruleId === 'RESTORE_OLE2_HEADER')).toBe(true);
    expect(recovered.preview.sheets[0].cells.some((c) => c.displayValue === 'Audit')).toBe(true);
  });
});

describe('REA Excel Repair — Security Defenses (SC-15)', () => {
  it('SC-15a: rejects ZIP entries with path traversal names', async () => {
    const buf = await makeZipBuffer({
      '../evil.xml': '<data/>',
      'xl/workbook.xml': '<workbook/>',
    });
    const zipPkg = await readZipPackageSafely(buf);
    expect(zipPkg.securityRejection?.code).toBe('ZIP_UNSAFE_PATH');
  });

  it('SC-15b: rejects XML with DOCTYPE / ENTITY declarations', () => {
    const xxe = `<?xml version="1.0"?><!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><worksheet/>`;
    const check = checkXmlSafety(xxe);
    expect(check.safe).toBe(false);
    expect(check.securityIssue).toContain('DOCTYPE');
  });

  it('allows 500+ self-closing tags with attributes without false nesting depth overflow', () => {
    const cells = Array.from({ length: 500 }, (_, i) => `<c r="A${i + 1}" s="1"/>`).join('');
    const xml = `<?xml version="1.0"?><worksheet><sheetData><row r="1">${cells}</row></sheetData></worksheet>`;
    const check = checkXmlSafety(xml);
    expect(check.safe).toBe(true);
    expect(check.wellFormed).toBe(true);
  });
});

describe('REA Excel Repair — Repair Pipeline Scenarios', () => {
  it('SC-01: Clean workbook passes with no_repair_needed and preserves content', async () => {
    const buf = await makeZipBuffer({
      '[Content_Types].xml': BASE_CT,
      '_rels/.rels': ROOT_RELS,
      'xl/styles.xml': MINIMAL_STYLES,
      'xl/workbook.xml':
        '<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Overview" sheetId="1" r:id="rId1"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels':
        '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
      'xl/worksheets/sheet1.xml':
        '<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1"><v>100</v></c></row></sheetData></worksheet>',
    });

    const zipPkg = await readZipPackageSafely(buf);
    const model = parseWorkbookPackage(zipPkg.entries);
    const diag = runDiagnostics(zipPkg, model);
    expect(diag.noRepairNeeded).toBe(true);

    const res = await executeRepairPipeline({
      jobId: 'test-sc01',
      fileName: 'Clean_Control.xlsx',
      extension: '.xlsx',
      detectedFormat: 'Office Open XML (.xlsx)',
      fileSizeBytes: buf.byteLength,
      entries: zipPkg.entries,
      model,
      diagnosis: diag,
    });

    expect(res.status).toBe('no_repair_needed');
    expect(res.outputBuffer).not.toBeNull();
    expect(res.preview.sheets[0].cells[0].displayValue).toBe('100');
  });

  it('SC-04: Malformed worksheet XML recovers intact rows and flags omitted fragment', async () => {
    const buf = await makeZipBuffer({
      '[Content_Types].xml': BASE_CT,
      '_rels/.rels': ROOT_RELS,
      'xl/styles.xml': MINIMAL_STYLES,
      'xl/workbook.xml':
        '<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Inventory" sheetId="1" r:id="rId1"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels':
        '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
      'xl/worksheets/sheet1.xml':
        '<?xml version="1.0"?><worksheet><sheetData><row r="1"><c r="A1"><v>42</v></c></row><row r="2"><c r="A2"><v>BROKEN</row></sheetData></worksheet>',
    });

    const zipPkg = await readZipPackageSafely(buf);
    const model = parseWorkbookPackage(zipPkg.entries);
    const diag = runDiagnostics(zipPkg, model);
    expect(diag.findings.some((f) => f.code === 'OOXML_WORKSHEET_MALFORMED')).toBe(true);

    const res = await executeRepairPipeline({
      jobId: 'test-sc04',
      fileName: 'Inventory_Broken.xlsx',
      extension: '.xlsx',
      detectedFormat: 'Office Open XML (.xlsx)',
      fileSizeBytes: buf.byteLength,
      entries: zipPkg.entries,
      model,
      diagnosis: diag,
    });

    expect(res.status).toBe('partially_recovered');
    expect(res.outputBuffer).not.toBeNull();
    expect(res.preview.sheets[0].cells[0].displayValue).toBe('42');
  });

  it('SC-06: Invalid style index is mapped to default style 0 while preserving values & formulas', async () => {
    const buf = await makeZipBuffer({
      '[Content_Types].xml': BASE_CT,
      '_rels/.rels': ROOT_RELS,
      'xl/styles.xml': MINIMAL_STYLES,
      'xl/workbook.xml':
        '<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Budget" sheetId="1" r:id="rId1"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels':
        '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
      'xl/worksheets/sheet1.xml':
        '<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" s="99"><v>500</v></c></row></sheetData></worksheet>',
    });

    const zipPkg = await readZipPackageSafely(buf);
    const model = parseWorkbookPackage(zipPkg.entries);
    const diag = runDiagnostics(zipPkg, model);
    expect(diag.findings.some((f) => f.code === 'OOXML_INVALID_STYLE_INDEX')).toBe(true);

    const res = await executeRepairPipeline({
      jobId: 'test-sc06',
      fileName: 'Budget_Styles.xlsx',
      extension: '.xlsx',
      detectedFormat: 'Office Open XML (.xlsx)',
      fileSizeBytes: buf.byteLength,
      entries: zipPkg.entries,
      model,
      diagnosis: diag,
    });

    expect(res.status).toBe('repaired');
    expect(res.report.validationResult.passed).toBe(true);
    expect(res.preview.sheets[0].cells[0].displayValue).toBe('500');
  });

  it('SC-09: Damaged chart part and broken sheet relationship are omitted while sheet data is preserved', async () => {
    const buf = await makeZipBuffer({
      '[Content_Types].xml': BASE_CT,
      '_rels/.rels': ROOT_RELS,
      'xl/styles.xml': MINIMAL_STYLES,
      'xl/workbook.xml':
        '<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sales" sheetId="1" r:id="rId1"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels':
        '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
      'xl/worksheets/sheet1.xml':
        '<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetData><row r="1"><c r="A1"><v>999</v></c></row></sheetData><drawing r:id="rId1"/></worksheet>',
      'xl/worksheets/_rels/sheet1.xml.rels':
        '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/missing.xml"/></Relationships>',
      'xl/charts/chart1.xml': '<chartSpace><broken>',
    });

    const zipPkg = await readZipPackageSafely(buf);
    const model = parseWorkbookPackage(zipPkg.entries);
    const diag = runDiagnostics(zipPkg, model);
    expect(diag.findings.some((f) => f.code === 'OOXML_CHART_CORRUPT')).toBe(true);

    const res = await executeRepairPipeline({
      jobId: 'test-sc09',
      fileName: 'Sales_Chart.xlsx',
      extension: '.xlsx',
      detectedFormat: 'Office Open XML (.xlsx)',
      fileSizeBytes: buf.byteLength,
      entries: zipPkg.entries,
      model,
      diagnosis: diag,
    });

    expect(res.status).toBe('partially_recovered');
    expect(res.outputBuffer).not.toBeNull();
    expect(res.preview.sheets[0].cells[0].displayValue).toBe('999');
  });

  it('SC-13: Preserves VBA binary untouched in .xlsm workbooks', async () => {
    const vbaBytes = new Uint8Array([0x01, 0x02, 0x03, 0x04, 0xfe, 0xed]);
    const buf = await makeZipBuffer({
      '[Content_Types].xml': BASE_CT,
      '_rels/.rels': ROOT_RELS,
      'xl/styles.xml': MINIMAL_STYLES,
      'xl/vbaProject.bin': vbaBytes,
      'xl/workbook.xml':
        '<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Macros" sheetId="1" r:id="rId1"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels':
        '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
      'xl/worksheets/sheet1.xml':
        '<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1"><v>77</v></c></row></sheetData></worksheet>',
    });

    const zipPkg = await readZipPackageSafely(buf);
    const model = parseWorkbookPackage(zipPkg.entries);
    const diag = runDiagnostics(zipPkg, model);

    const res = await executeRepairPipeline({
      jobId: 'test-sc13',
      fileName: 'MacroBook.xlsm',
      extension: '.xlsm',
      detectedFormat: 'Office Open XML (.xlsm)',
      fileSizeBytes: buf.byteLength,
      entries: zipPkg.entries,
      model,
      diagnosis: diag,
    });

    expect(res.outputBuffer).not.toBeNull();
    expect(res.report.outputFilename).toBe('MacroBook_repaired.xlsm');
    const outZip = await readZipPackageSafely(res.outputBuffer!);
    expect(outZip.entries.get('xl/vbaProject.bin')).toEqual(vbaBytes);
  });

  it('Parses and repairs namespace-prefixed OOXML (<x:workbook>, <x:worksheet>) with damaged EOCD', async () => {
    const buf = await makeZipBuffer({
      '[Content_Types].xml': BASE_CT,
      '_rels/.rels': ROOT_RELS,
      'xl/styles.xml':
        '<?xml version="1.0" encoding="utf-8"?><x:styleSheet xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><x:cellXfs count="1"><x:xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></x:cellXfs></x:styleSheet>',
      'xl/sharedStrings.xml':
        '<?xml version="1.0" encoding="utf-8"?><x:sst xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="1" uniqueCount="1"><x:si><x:t>Northstar</x:t></x:si></x:sst>',
      'xl/workbook.xml':
        '<?xml version="1.0" encoding="utf-8"?><x:workbook xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><x:sheets><x:sheet name="Dashboard" sheetId="1" r:id="rId1" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/></x:sheets></x:workbook>',
      'xl/_rels/workbook.xml.rels':
        '<?xml version="1.0" encoding="utf-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="/xl/worksheets/sheet1.xml"/></Relationships>',
      'xl/worksheets/sheet1.xml':
        '<?xml version="1.0" encoding="utf-8"?><x:worksheet xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><x:dimension ref="A1:B1"/><x:sheetData><x:row r="1"><x:c r="A1" t="s"><x:v>0</x:v></x:c><x:c r="B1"><x:v>42</x:v></x:c></x:row></x:sheetData></x:worksheet>',
    });

    // Corrupt EOCD signature byte (PK\x05\x06 -> QK\x05\x06)
    const bytes = new Uint8Array(buf);
    for (let i = bytes.length - 22; i >= 0; i--) {
      if (bytes[i] === 0x50 && bytes[i + 1] === 0x4b && bytes[i + 2] === 0x05 && bytes[i + 3] === 0x06) {
        bytes[i] = 0x51;
        break;
      }
    }

    const zipPkg = await readZipPackageSafely(bytes.buffer);
    const model = parseWorkbookPackage(zipPkg.entries);
    expect(model.sheets.length).toBe(1);
    expect(model.sheets[0].name).toBe('Dashboard');

    const diag = runDiagnostics(zipPkg, model);
    expect(diag.canRepair).toBe(true);

    const res = await executeRepairPipeline({
      jobId: 'test-ns-prefix',
      fileName: 'Prefixed.xlsx',
      extension: '.xlsx',
      detectedFormat: 'Office Open XML (.xlsx)',
      fileSizeBytes: bytes.byteLength,
      entries: zipPkg.entries,
      model,
      diagnosis: diag,
    });

    expect(res.status).toBe('repaired');
    expect(res.report.validationResult.passed).toBe(true);
    expect(res.preview.sheets[0].name).toBe('Dashboard');
    expect(res.preview.sheets[0].cells.some((c) => c.displayValue === 'Northstar')).toBe(true);
  });

  it('Allows .xlsx with damaged/unknown header bytes into deep scan instead of blocking upload', () => {
    const damagedHeader = new Uint8Array([0xae, 0xc7, 0xe8, 0x51, 0x42, 0xfb, 0xbc, 0xc5]);
    const res = validateFilePreflight('DamagedHeader.xlsx', 4096, damagedHeader);
    expect(res.valid).toBe(true);
    expect(res.canProceedToScan).toBe(true);
    expect(res.checks.some((c) => c.id === 'signature' && c.status === 'warning')).toBe(true);
  });
});
