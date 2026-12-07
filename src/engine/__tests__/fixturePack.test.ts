import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { validateFilePreflight, getFileExtension } from '../validation';
import { readZipPackageSafely } from '../zipAdapter';
import { parseWorkbookPackage } from '../ooxmlParser';
import { runDiagnostics } from '../diagnostics';
import { executeRepairPipeline } from '../repairExecutor';

const FIXTURES_DIR = path.resolve(__dirname, '../../../REA_Excel_Repair_Test_Fixtures');

async function runFixture(fileName: string) {
  const fullPath = path.join(FIXTURES_DIR, fileName);
  const nodeBuf = fs.readFileSync(fullPath);
  const ab = nodeBuf.buffer.slice(nodeBuf.byteOffset, nodeBuf.byteOffset + nodeBuf.byteLength);
  const header = new Uint8Array(ab.slice(0, 4096));

  const preflight = validateFilePreflight(fileName, ab.byteLength, header);
  if (!preflight.canProceedToScan) {
    return { preflight, diagnosis: null, result: null };
  }

  const zipPkg = await readZipPackageSafely(ab);
  const model = parseWorkbookPackage(zipPkg.entries);
  const diagnosis = runDiagnostics(zipPkg, model);
  const ext = getFileExtension(fileName) || '.xlsx';

  const result = await executeRepairPipeline({
    jobId: `fixture_${fileName}`,
    fileName,
    extension: ext,
    detectedFormat: preflight.detectedFormat,
    fileSizeBytes: ab.byteLength,
    entries: zipPkg.entries,
    model,
    diagnosis,
  });

  return { preflight, diagnosis, result };
}

describe('REA_Excel_Repair_Test_Fixtures Pack', () => {
  it('01_clean_control.xlsx: scan succeeds, no repair needed', async () => {
    const { preflight, diagnosis, result } = await runFixture('01_clean_control.xlsx');
    expect(preflight.valid).toBe(true);
    expect(diagnosis?.noRepairNeeded).toBe(true);
    expect(result?.status).toBe('no_repair_needed');
    expect(result?.outputBuffer).not.toBeNull();
    expect(result?.preview.sheets.length).toBe(3);
  });

  it('02_corrupt_worksheet_xml.xlsx: detects XML parse error and recovers unaffected parts safely', async () => {
    const { preflight, diagnosis, result } = await runFixture('02_corrupt_worksheet_xml.xlsx');
    expect(preflight.valid).toBe(true);
    expect(diagnosis?.findings.some((f) => f.code === 'OOXML_WORKSHEET_MALFORMED')).toBe(true);
    expect(result?.status).toBe('partially_recovered');
    expect(result?.outputBuffer).not.toBeNull();
    expect(result?.report.validationResult.passed).toBe(true);
  });

  it('03_missing_worksheet_relationship.xlsx: detects dangling relationship and partially recovers', async () => {
    const { preflight, diagnosis, result } = await runFixture('03_missing_worksheet_relationship.xlsx');
    expect(preflight.valid).toBe(true);
    expect(diagnosis?.findings.some((f) => f.code === 'OOXML_REL_TARGET_MISSING')).toBe(true);
    expect(result?.status).toBe('partially_recovered');
    expect(result?.outputBuffer).not.toBeNull();
    expect(result?.report.validationResult.passed).toBe(true);
  });

  it('04_invalid_cell_style_index.xlsx: detects invalid style index and maps to safe default', async () => {
    const { preflight, diagnosis, result } = await runFixture('04_invalid_cell_style_index.xlsx');
    expect(preflight.valid).toBe(true);
    expect(diagnosis?.findings.some((f) => f.code === 'OOXML_INVALID_STYLE_INDEX')).toBe(true);
    expect(result?.status).toBe('repaired');
    expect(result?.outputBuffer).not.toBeNull();
    expect(result?.report.validationResult.passed).toBe(true);
  });

  it('05_corrupt_chart_xml.xlsx: recovers workbook data and reports chart omitted', async () => {
    const { preflight, diagnosis, result } = await runFixture('05_corrupt_chart_xml.xlsx');
    expect(preflight.valid).toBe(true);
    expect(diagnosis?.findings.some((f) => f.code === 'OOXML_CHART_CORRUPT')).toBe(true);
    expect(result?.status).toBe('partially_recovered');
    expect(result?.outputBuffer).not.toBeNull();
    expect(result?.report.validationResult.passed).toBe(true);
  });

  it('06_invalid_shared_string_reference.xlsx: flags unresolved text cell and recovers other cells', async () => {
    const { preflight, diagnosis, result } = await runFixture('06_invalid_shared_string_reference.xlsx');
    expect(preflight.valid).toBe(true);
    expect(diagnosis?.findings.some((f) => f.code === 'OOXML_UNRESOLVED_SHARED_STRINGS')).toBe(true);
    expect(result?.status).toBe('partially_recovered');
    expect(result?.outputBuffer).not.toBeNull();
    expect(result?.report.validationResult.passed).toBe(true);
  });

  it('07_truncated_zip_archive.xlsx: recovers intact rows via partial deflate stream and never claims full repair', async () => {
    const { preflight, diagnosis, result } = await runFixture('07_truncated_zip_archive.xlsx');
    expect(preflight.valid).toBe(true);
    expect(diagnosis?.findings.some((f) => f.code === 'ZIP_TRUNCATED_ARCHIVE')).toBe(true);
    expect(result?.status).toBe('partially_recovered');
    expect(result?.outputBuffer).not.toBeNull();
    expect(result?.report.validationResult.passed).toBe(true);
    expect(result?.preview.sheets[0].cells.length).toBeGreaterThan(0);
    expect(result?.preview.sheets[0].cells.some((c) => c.displayValue === 'Laptop')).toBe(true);
    expect(result?.preview.sheets[0].cells.some((c) => c.displayValue === 'Mouse')).toBe(true);
  });

  it('08_not_excel_renamed_as_xlsx.xlsx: rejects during signature validation', async () => {
    const { preflight } = await runFixture('08_not_excel_renamed_as_xlsx.xlsx');
    expect(preflight.valid).toBe(false);
    expect(preflight.rejectionReason).toBe('invalid_signature');
  });

  it('09_xlsm_extension_smoke_test.xlsm: handles .xlsm extension cleanly', async () => {
    const { preflight, result } = await runFixture('09_xlsm_extension_smoke_test.xlsm');
    expect(preflight.valid).toBe(true);
    expect(result?.outputBuffer).not.toBeNull();
    expect(result?.report.outputFilename).toBe('09_xlsm_extension_smoke_test_repaired.xlsm');
  });

  it('10_fake_xls_detection_only.xls: rejects fake .xls without OLE2 signature', async () => {
    const { preflight } = await runFixture('10_fake_xls_detection_only.xls');
    expect(preflight.valid).toBe(false);
    expect(preflight.rejectionReason).toBe('invalid_signature');
  });

  it('11_fake_xlsb_detection_only.xlsb: rejects fake .xlsb without ZIP signature', async () => {
    const { preflight } = await runFixture('11_fake_xlsb_detection_only.xlsb');
    expect(preflight.valid).toBe(false);
    expect(preflight.rejectionReason).toBe('invalid_signature');
  });
});
