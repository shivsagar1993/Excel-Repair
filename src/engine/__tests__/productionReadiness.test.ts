import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import {
  MAX_FILE_SIZE_BYTES,
  validateFilePreflight,
} from '../validation';
import { readZipPackageSafely } from '../zipAdapter';
import { parseWorkbookPackage } from '../ooxmlParser';
import { runDiagnostics } from '../diagnostics';
import { executeRepairPipeline } from '../repairExecutor';
import { recoverBinaryWorkbook, scanBinaryWorkbook } from '../binaryRecovery';
import { validateOutputPackage } from '../outputValidator';
import {
  attemptSharedStringsRecovery,
  attemptWorksheetXmlRecovery,
} from '../xmlSafety';

async function makeZipBuffer(files: Record<string, string | Uint8Array>): Promise<ArrayBuffer> {
  const zip = new JSZip();
  for (const [k, v] of Object.entries(files)) {
    zip.file(k, v);
  }
  return zip.generateAsync({ type: 'arraybuffer' });
}

const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

const MINIMAL_STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellXfs>
</styleSheet>`;

describe('Priority 1 & 6 — 100 MB Limits & Large Workbook Memory Safety', () => {
  it('accepts exact 100 MB file and rejects 100 MB + 1 byte at preflight', () => {
    const zipHdr = new Uint8Array([0x50, 0x4b, 0x03, 0x04]);
    const exact100Mb = validateFilePreflight('exact100.xlsx', MAX_FILE_SIZE_BYTES, zipHdr);
    expect(exact100Mb.valid).toBe(true);
    expect(exact100Mb.canProceedToScan).toBe(true);

    const over100Mb = validateFilePreflight('over100.xlsx', MAX_FILE_SIZE_BYTES + 1, zipHdr);
    expect(over100Mb.valid).toBe(false);
    expect(over100Mb.rejectionReason).toBe('file_too_large');
  });

  it('processes large 50,000-row workbook with bounded preview memory and valid output', async () => {
    const rowParts: string[] = [];
    for (let r = 1; r <= 50000; r++) {
      rowParts.push(`<row r="${r}"><c r="A${r}"><v>${r}</v></c><c r="B${r}"><v>${r * 2}</v></c></row>`);
    }
    const bigSheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <dimension ref="A1:XFD1048576"/>
  <sheetData>${rowParts.join('')}</sheetData>
</worksheet>`;

    const ct = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`;

    const buf = await makeZipBuffer({
      '[Content_Types].xml': ct,
      '_rels/.rels': ROOT_RELS,
      'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="BigData" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
      'xl/worksheets/sheet1.xml': bigSheetXml,
    });

    const zipPkg = await readZipPackageSafely(buf);
    const model = parseWorkbookPackage(zipPkg.entries);
    const diagnosis = runDiagnostics(zipPkg, model);
    expect(diagnosis.findings.some((f) => f.code === 'OOXML_BLOATED_DIMENSION')).toBe(true);

    const res = await executeRepairPipeline({
      jobId: 'large-50k-test',
      fileName: 'large_50k.xlsx',
      extension: '.xlsx',
      detectedFormat: 'Office Open XML (.xlsx)',
      fileSizeBytes: buf.byteLength,
      entries: zipPkg.entries,
      model,
      diagnosis,
    });

    expect(res.status).toBe('repaired');
    expect(res.outputBuffer).not.toBeNull();
    expect(res.report.validationResult.passed).toBe(true);
    // Preview cells must be capped to keep browser heap bounded
    expect(res.preview.sheets[0].cells.length).toBeLessThanOrEqual(4500);
    expect(res.preview.sheets[0].rowCount).toBe(50000);
  }, 30000);
});

describe('Priority 2 — XLSX XML, SharedStrings, Relationships & Cell Ref Recovery', () => {
  it('recovers intact sharedStrings entries when xl/sharedStrings.xml is truncated', () => {
    const brokenSs = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="4" uniqueCount="4">
  <si><t>Alpha</t></si>
  <si><t>Beta & Gamma</t></si>
  <si><t>Delta</t></si>
  <si><t>Truncated`;

    const rec = attemptSharedStringsRecovery(brokenSs);
    expect(rec.recoveredXml).not.toBeNull();
    expect(rec.recoveredCount).toBe(3);
    expect(rec.recoveredXml).toContain('Alpha');
    expect(rec.recoveredXml).toContain('Beta &amp; Gamma');
    expect(rec.recoveredXml).toContain('Delta');
  });

  it('rescues intact cells inside a malformed <row> and sanitizes bare ampersands', () => {
    const brokenWs = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1"><c r="A1" t="inlineStr"><is><t>R&D Budget</t></is></c><c r="B1"><v>500</v></c></row>
    <row r="2"><c r="A2"><v>100</v></c><c r="B2"><v>BROKEN</row>
  </sheetData>
</worksheet>`;

    const rec = attemptWorksheetXmlRecovery(brokenWs);
    expect(rec.recoveredXml).not.toBeNull();
    expect(rec.recoveredRows).toBe(2);
    expect(rec.recoveredXml).toContain('R&amp;D Budget');
    expect(rec.recoveredXml).toContain('<c r="A2"><v>100</v></c>');
  });

  it('rebuilds missing xl/_rels/workbook.xml.rels while preserving workbook.xml sheet names', async () => {
    const ct = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`;

    const buf = await makeZipBuffer({
      '[Content_Types].xml': ct,
      '_rels/.rels': ROOT_RELS,
      'xl/styles.xml': MINIMAL_STYLES,
      'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Q4Forecast" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      'xl/worksheets/sheet1.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1"><v>42</v></c></row></sheetData></worksheet>`,
    });

    const zipPkg = await readZipPackageSafely(buf);
    const model = parseWorkbookPackage(zipPkg.entries);
    const diagnosis = runDiagnostics(zipPkg, model);
    expect(diagnosis.findings.some((f) => f.code === 'OOXML_WORKBOOK_RELS_MISSING')).toBe(true);

    const res = await executeRepairPipeline({
      jobId: 'missing-wb-rels',
      fileName: 'missing_rels.xlsx',
      extension: '.xlsx',
      detectedFormat: 'Office Open XML (.xlsx)',
      fileSizeBytes: buf.byteLength,
      entries: zipPkg.entries,
      model,
      diagnosis,
    });

    expect(res.status).toBe('repaired');
    expect(res.report.validationResult.passed).toBe(true);
    expect(res.preview.sheets[0].name).toBe('Q4Forecast');
    expect(res.preview.sheets[0].cells[0].displayValue).toBe('42');
  });

  it('detects and normalizes invalid cell references (r="BADREF")', async () => {
    const ct = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`;

    const buf = await makeZipBuffer({
      '[Content_Types].xml': ct,
      '_rels/.rels': ROOT_RELS,
      'xl/styles.xml': MINIMAL_STYLES,
      'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Data" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
      'xl/worksheets/sheet1.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="BADREF"><v>99</v></c></row></sheetData></worksheet>`,
    });

    const zipPkg = await readZipPackageSafely(buf);
    const model = parseWorkbookPackage(zipPkg.entries);
    const diagnosis = runDiagnostics(zipPkg, model);
    expect(diagnosis.findings.some((f) => f.code === 'OOXML_INVALID_CELL_REF')).toBe(true);

    const res = await executeRepairPipeline({
      jobId: 'invalid-cell-ref',
      fileName: 'bad_ref.xlsx',
      extension: '.xlsx',
      detectedFormat: 'Office Open XML (.xlsx)',
      fileSizeBytes: buf.byteLength,
      entries: zipPkg.entries,
      model,
      diagnosis,
    });

    expect(res.status).toBe('repaired');
    expect(res.report.validationResult.passed).toBe(true);
    expect(res.preview.sheets[0].cells[0].ref).toBe('A1');
  });

  it('recovers malformed <c:chartSpace> chart XML with bare ampersands and unclosed trailing tags', async () => {
    const ct = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>
  <Override PartName="/xl/charts/chart1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>
</Types>`;

    const truncatedChartXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
  <c:chart>
    <c:plotArea>
      <c:barChart>
        <c:barDir val="col"/>
        <c:ser><c:idx val="0"/><c:order val="0"/><c:tx><c:v>Sales & Ops</c:v></c:tx><c:val><c:numRef><c:f>Data!$B$2:$B$3</c:f></c:numRef></c:val></c:ser>
      </c:barChart>
    </c:plotArea>
  </c:chart>`;

    const drawingXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<wsDr xmlns="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing"><oneCellAnchor><from><col>3</col><colOff>0</colOff><row>1</row><rowOff>0</rowOff></from><ext cx="5400000" cy="2700000"/><graphicFrame><nvGraphicFramePr><cNvPr id="1" name="Chart 1"/><cNvGraphicFramePr/></nvGraphicFramePr><xfrm/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId1"/></a:graphicData></a:graphic></graphicFrame><clientData/></oneCellAnchor></wsDr>`;

    const buf = await makeZipBuffer({
      '[Content_Types].xml': ct,
      '_rels/.rels': ROOT_RELS,
      'xl/styles.xml': MINIMAL_STYLES,
      'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Data" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
      'xl/worksheets/sheet1.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetData><row r="1"><c r="A1"><v>10</v></c></row></sheetData><drawing r:id="rId1"/></worksheet>`,
      'xl/worksheets/_rels/sheet1.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/></Relationships>`,
      'xl/drawings/drawing1.xml': drawingXml,
      'xl/drawings/_rels/drawing1.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart1.xml"/></Relationships>`,
      'xl/charts/chart1.xml': truncatedChartXml,
    });

    const zipPkg = await readZipPackageSafely(buf);
    const model = parseWorkbookPackage(zipPkg.entries);
    expect(model.brokenChartParts).toContain('xl/charts/chart1.xml');

    const diagnosis = runDiagnostics(zipPkg, model);
    const res = await executeRepairPipeline({
      jobId: 'recover-chart-xml',
      fileName: 'chart_recover.xlsx',
      extension: '.xlsx',
      detectedFormat: 'Office Open XML (.xlsx)',
      fileSizeBytes: buf.byteLength,
      entries: zipPkg.entries,
      model,
      diagnosis,
    });

    expect(res.status).toBe('repaired');
    expect(res.report.validationResult.passed).toBe(true);
    expect(res.report.repairActionsAttempted.some((a) => a.ruleId === 'RECOVER_CHART_XML')).toBe(true);

    const reopened = await readZipPackageSafely(res.outputBuffer!);
    const outChart = new TextDecoder().decode(reopened.entries.get('xl/charts/chart1.xml'));
    expect(outChart).toContain('Sales &amp; Ops');
    expect(outChart).toContain('</c:chartSpace>');
  });
});

describe('Priority 3 & 6 — Genuine XLSM, XLSB, XLS, and CSV Format Compatibility', () => {
  it('preserves genuine xl/vbaProject.bin bytes untouched in .xlsm repair', async () => {
    const vbaBytes = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0xde, 0xad, 0xbe, 0xef]);
    const ct = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="bin" ContentType="application/vnd.ms-office.vbaProject"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.ms-excel.sheet.macroEnabled.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`;

    const buf = await makeZipBuffer({
      '[Content_Types].xml': ct,
      '_rels/.rels': ROOT_RELS,
      'xl/styles.xml': MINIMAL_STYLES,
      'xl/vbaProject.bin': vbaBytes,
      'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Macros" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.microsoft.com/office/2006/relationships/vbaProject" Target="vbaProject.bin"/></Relationships>`,
      'xl/worksheets/sheet1.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" s="99"><v>123</v></c></row></sheetData></worksheet>`,
    });

    const zipPkg = await readZipPackageSafely(buf);
    const model = parseWorkbookPackage(zipPkg.entries);
    expect(model.hasVbaProject).toBe(true);
    const diagnosis = runDiagnostics(zipPkg, model);

    const res = await executeRepairPipeline({
      jobId: 'genuine-xlsm',
      fileName: 'macro_book.xlsm',
      extension: '.xlsm',
      detectedFormat: 'Office Open XML (.xlsm)',
      fileSizeBytes: buf.byteLength,
      entries: zipPkg.entries,
      model,
      diagnosis,
    });

    expect(res.outputBuffer).not.toBeNull();
    expect(res.report.outputFilename).toBe('macro_book_repaired.xlsm');
    expect(res.report.validationResult.passed).toBe(true);

    const reopened = await readZipPackageSafely(res.outputBuffer!);
    const outVba = reopened.entries.get('xl/vbaProject.bin');
    expect(outVba).toBeDefined();
    expect(Array.from(outVba!)).toEqual(Array.from(vbaBytes));
  });

  it('recovers genuine .xlsb workbook and accurately reports partial/converted .xlsx status', async () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ['Region', 'Revenue'],
      ['APAC', 4200],
    ]);
    XLSX.utils.book_append_sheet(wb, ws, 'BinarySales');
    const rawXlsb = XLSX.write(wb, { type: 'array', bookType: 'xlsb' });
    const xlsbBytes = rawXlsb instanceof Uint8Array ? rawXlsb : new Uint8Array(rawXlsb);
    const ab = xlsbBytes.buffer.slice(xlsbBytes.byteOffset, xlsbBytes.byteOffset + xlsbBytes.byteLength) as ArrayBuffer;

    const preflight = validateFilePreflight('sales.xlsb', ab.byteLength, new Uint8Array(ab.slice(0, 64)));
    expect(preflight.valid).toBe(true);

    const recovered = await recoverBinaryWorkbook({
      jobId: 'genuine-xlsb',
      fileName: 'sales.xlsb',
      extension: '.xlsb',
      fileSizeBytes: ab.byteLength,
      buffer: ab,
    });

    // Must never claim full original-format recovery when converted from .xlsb to .xlsx
    expect(recovered.status).toBe('partially_recovered');
    expect(recovered.report.overallStatus).toBe('partially_recovered');
    expect(recovered.report.outputFilename).toBe('sales_recovered.xlsx');
    expect(recovered.report.validationResult.passed).toBe(true);
    expect(recovered.outputBuffer).not.toBeNull();

    // Verify exported .xlsx can be reopened by SheetJS
    const reopenedWb = XLSX.read(recovered.outputBuffer!, { type: 'array' });
    expect(reopenedWb.SheetNames).toContain('BinarySales');
  });

  it('recovers genuine .xls workbook and accurately reports partially_recovered on conversion', async () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([['Item', 'Qty'], ['Bolt', 25]]);
    XLSX.utils.book_append_sheet(wb, ws, 'Inventory');
    const rawXls = XLSX.write(wb, { type: 'array', bookType: 'xls' });
    const xlsBytes = rawXls instanceof Uint8Array ? rawXls : new Uint8Array(rawXls);
    const ab = xlsBytes.buffer.slice(xlsBytes.byteOffset, xlsBytes.byteOffset + xlsBytes.byteLength) as ArrayBuffer;

    const recovered = await recoverBinaryWorkbook({
      jobId: 'genuine-xls',
      fileName: 'inventory.xls',
      extension: '.xls',
      fileSizeBytes: ab.byteLength,
      buffer: ab,
    });

    expect(recovered.status).toBe('partially_recovered');
    expect(recovered.report.overallStatus).toBe('partially_recovered');
    expect(recovered.report.outputFilename).toBe('inventory_recovered.xlsx');
    expect(recovered.report.validationResult.passed).toBe(true);
  });

  it('explicitly marks .csv as unsupported at preflight', () => {
    const csvHeader = new TextEncoder().encode('Name,Score\nAlice,95\n');
    const res = validateFilePreflight('scores.csv', csvHeader.byteLength, csvHeader);
    expect(res.valid).toBe(false);
    expect(res.canProceedToScan).toBe(false);
    expect(res.rejectionReason).toBe('unsupported_format');
  });
});

describe('Priority 5 & 6 — Malformed ZIP, Encryption, and Output Validation', () => {
  it('blocks encrypted binary workbooks safely without brute-force', () => {
    // Non-valid binary payload triggers BINARY_PARSE_ERROR / BINARY_ENCRYPTED safely
    const fakeEncrypted = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0xff, 0xff]);
    const scan = scanBinaryWorkbook(fakeEncrypted.buffer, '.xls');
    expect(scan.canRepair).toBe(false);
    expect(scan.findings[0].severity).toBe('critical');
  });

  it('rejects completely malformed non-ZIP .xlsx safely without fabricating output', async () => {
    const garbage = new Uint8Array(512).fill(0xab).buffer;
    const zipPkg = await readZipPackageSafely(garbage);
    const model = parseWorkbookPackage(zipPkg.entries);
    const diagnosis = runDiagnostics(zipPkg, model);
    expect(diagnosis.canRepair).toBe(false);

    const res = await executeRepairPipeline({
      jobId: 'corrupt-non-zip',
      fileName: 'garbage.xlsx',
      extension: '.xlsx',
      detectedFormat: 'Office Open XML (.xlsx)',
      fileSizeBytes: garbage.byteLength,
      entries: zipPkg.entries,
      model,
      diagnosis,
    });

    expect(res.status).toBe('unable_to_repair');
    expect(res.outputBuffer).toBeNull();
    expect(res.report.validationResult.passed).toBe(false);
  });

  it('validates output package checks (workbook, relationships, cells, styles, charts)', async () => {
    const badOutput = await makeZipBuffer({
      '[Content_Types].xml': `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>`,
      '_rels/.rels': ROOT_RELS,
      'xl/workbook.xml': `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheets><sheet name="S1" sheetId="1" r:id="rId99"/></sheets></workbook>`,
      'xl/_rels/workbook.xml.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>`,
    });

    const validation = await validateOutputPackage(badOutput);
    expect(validation.passed).toBe(false);
    expect(validation.checksPassed).toBeLessThan(validation.checksTotal);
  });
});
