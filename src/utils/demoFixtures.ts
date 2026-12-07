import JSZip from 'jszip';

export interface DemoFixtureSpec {
  id: string;
  fileName: string;
  label: string;
  description: string;
  expectedOutcome: string;
  badgeColor: 'amber' | 'green' | 'red' | 'blue';
}

export const DEMO_FIXTURES: DemoFixtureSpec[] = [
  {
    id: 'sales_q3_corrupt',
    fileName: 'Sales_Q3_Corrupt.xlsx',
    label: 'Sales_Q3_Corrupt.xlsx',
    description: '3 sheets; damaged relationship for one chart; sheet data readable.',
    expectedOutcome: 'Partial recovery + warning',
    badgeColor: 'amber',
  },
  {
    id: 'budget_2026_styles',
    fileName: 'Budget_2026_Styles.xlsx',
    label: 'Budget_2026_Styles.xlsx',
    description: 'Cells reference invalid style IDs; values and formulas intact.',
    expectedOutcome: 'Repaired (style fallback)',
    badgeColor: 'blue',
  },
  {
    id: 'inventory_sheet2_broken',
    fileName: 'Inventory_Sheet2_Broken.xlsx',
    label: 'Inventory_Sheet2_Broken.xlsx',
    description: 'One malformed worksheet XML; two healthy sheets.',
    expectedOutcome: 'Partial / Row recovery',
    badgeColor: 'amber',
  },
  {
    id: 'encrypted_finance',
    fileName: 'Encrypted_Finance.xlsx',
    label: 'Encrypted_Finance.xlsx',
    description: 'Password-encrypted Office package (OLE2 container).',
    expectedOutcome: 'Blocked / Unsupported',
    badgeColor: 'red',
  },
  {
    id: 'clean_control',
    fileName: 'Clean_Control.xlsx',
    label: 'Clean_Control.xlsx',
    description: 'Healthy workbook with formulas, styles and 3 sheets.',
    expectedOutcome: 'No repair needed',
    badgeColor: 'green',
  },
];

function baseContentTypes(includeChart = false): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  ${includeChart ? '<Override PartName="/xl/charts/chart1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>' : ''}
</Types>`;
}

const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

const MINIMAL_STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/></font>
  </fonts>
  <fills count="1"><fill><patternFill patternType="none"/></fill></fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" applyFont="1"/>
  </cellXfs>
</styleSheet>`;

function makeWorkbookXml(sheetNames: string[]): string {
  const tags = sheetNames
    .map((name, i) => `<sheet name="${name}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
    .join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${tags}</sheets>
</workbook>`;
}

function makeWorkbookRels(sheetCount: number): string {
  const rels: string[] = [];
  for (let i = 1; i <= sheetCount; i++) {
    rels.push(
      `<Relationship Id="rId${i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i}.xml"/>`
    );
  }
  rels.push(
    `<Relationship Id="rId${sheetCount + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`
  );
  rels.push(
    `<Relationship Id="rId${sheetCount + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>`
  );
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join('')}</Relationships>`;
}

function makeSharedStrings(items: string[]): string {
  const sis = items.map((t) => `<si><t>${t}</t></si>`).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${items.length}" uniqueCount="${items.length}">${sis}</sst>`;
}

export async function createDemoFixtureFile(id: string): Promise<File> {
  if (id === 'encrypted_finance') {
    // OLE2 compound file header (D0 CF 11 E0 A1 B1 1A E1)
    const bytes = new Uint8Array(512);
    bytes.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1], 0);
    return new File([bytes], 'Encrypted_Finance.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
  }

  const zip = new JSZip();
  zip.file('_rels/.rels', ROOT_RELS);
  zip.file('xl/styles.xml', MINIMAL_STYLES);

  if (id === 'sales_q3_corrupt') {
    zip.file('[Content_Types].xml', baseContentTypes(true));
    zip.file('xl/workbook.xml', makeWorkbookXml(['Q3 Summary', 'Regional Sales', 'Pipeline']));
    zip.file('xl/_rels/workbook.xml.rels', makeWorkbookRels(3));
    zip.file(
      'xl/sharedStrings.xml',
      makeSharedStrings(['Region', 'Q3 Revenue', 'Target', 'North America', 'EMEA', 'APAC'])
    );
    zip.file(
      'xl/worksheets/sheet1.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheetData>
    <row r="1"><c r="A1" t="s" s="1"><v>0</v></c><c r="B1" t="s" s="1"><v>1</v></c><c r="C1" t="s" s="1"><v>2</v></c></row>
    <row r="2"><c r="A2" t="s"><v>3</v></c><c r="B2"><v>420000</v></c><c r="C2"><v>400000</v></c></row>
    <row r="3"><c r="A3" t="s"><v>4</v></c><c r="B3"><v>315000</v></c><c r="C3"><v>310000</v></c></row>
    <row r="4"><c r="A4" t="s"><v>5</v></c><c r="B4"><v>198500</v></c><c r="C4"><v>200000</v></c></row>
  </sheetData>
  <drawing r:id="rId1"/>
</worksheet>`
    );
    zip.file(
      'xl/worksheets/_rels/sheet1.xml.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>
</Relationships>`
    );
    zip.file('xl/charts/chart1.xml', '<chartSpace><corruptUnclosedTag></chartSpace>');
    zip.file(
      'xl/worksheets/sheet2.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1"><c r="A1" t="inlineStr"><is><t>Rep</t></is></c><c r="B1" t="inlineStr"><is><t>Deals Closed</t></is></c></row>
    <row r="2"><c r="A2" t="inlineStr"><is><t>A. Patel</t></is></c><c r="B2"><v>14</v></c></row>
    <row r="3"><c r="A3" t="inlineStr"><is><t>M. Chen</t></is></c><c r="B3"><v>19</v></c></row>
  </sheetData>
</worksheet>`
    );
    zip.file(
      'xl/worksheets/sheet3.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1"><c r="A1" t="inlineStr"><is><t>Stage</t></is></c><c r="B1" t="inlineStr"><is><t>Value</t></is></c></row>
    <row r="2"><c r="A2" t="inlineStr"><is><t>Qualified</t></is></c><c r="B2"><v>125000</v></c></row>
  </sheetData>
</worksheet>`
    );
    const buf = await zip.generateAsync({ type: 'arraybuffer' });
    return new File([buf], 'Sales_Q3_Corrupt.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
  }

  if (id === 'budget_2026_styles') {
    zip.file('[Content_Types].xml', baseContentTypes(false));
    zip.file('xl/workbook.xml', makeWorkbookXml(['Operating Budget', 'Headcount', 'Assumptions']));
    zip.file('xl/_rels/workbook.xml.rels', makeWorkbookRels(3));
    zip.file(
      'xl/sharedStrings.xml',
      makeSharedStrings(['Department', 'FY26 Budget', 'Engineering', 'Marketing', 'Total'])
    );
    zip.file(
      'xl/worksheets/sheet1.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1"><c r="A1" t="s" s="99"><v>0</v></c><c r="B1" t="s" s="99"><v>1</v></c></row>
    <row r="2"><c r="A2" t="s" s="42"><v>2</v></c><c r="B2" s="42"><v>1450000</v></c></row>
    <row r="3"><c r="A3" t="s" s="42"><v>3</v></c><c r="B3" s="42"><v>620000</v></c></row>
    <row r="4"><c r="A4" t="s" s="1"><v>4</v></c><c r="B4" s="1"><f>SUM(B2:B3)</f><v>2070000</v></c></row>
  </sheetData>
</worksheet>`
    );
    zip.file(
      'xl/worksheets/sheet2.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Role</t></is></c><c r="B1" t="inlineStr"><is><t>FTE</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>Engineers</t></is></c><c r="B2"><v>12</v></c></row></sheetData></worksheet>`
    );
    zip.file(
      'xl/worksheets/sheet3.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Inflation</t></is></c><c r="B1"><v>0.03</v></c></row></sheetData></worksheet>`
    );
    const buf = await zip.generateAsync({ type: 'arraybuffer' });
    return new File([buf], 'Budget_2026_Styles.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
  }

  if (id === 'inventory_sheet2_broken') {
    zip.file('[Content_Types].xml', baseContentTypes(false));
    zip.file('xl/workbook.xml', makeWorkbookXml(['Warehouse A', 'Warehouse B (Damaged)', 'Suppliers']));
    zip.file('xl/_rels/workbook.xml.rels', makeWorkbookRels(3));
    zip.file('xl/sharedStrings.xml', makeSharedStrings(['SKU', 'Item', 'Qty']));
    zip.file(
      'xl/worksheets/sheet1.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="s" s="1"><v>0</v></c><c r="B1" t="s" s="1"><v>1</v></c><c r="C1" t="s" s="1"><v>2</v></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>SKU-101</t></is></c><c r="B2" t="inlineStr"><is><t>Barcode Scanner</t></is></c><c r="C2"><v>48</v></c></row></sheetData></worksheet>`
    );
    // Sheet 2 has malformed XML with 2 intact rows and 1 truncated/broken row
    zip.file(
      'xl/worksheets/sheet2.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1"><c r="A1" t="inlineStr"><is><t>SKU</t></is></c><c r="B1" t="inlineStr"><is><t>Qty</t></is></c></row>
    <row r="2"><c r="A2" t="inlineStr"><is><t>SKU-204</t></is></c><c r="B2"><v>120</v></c></row>
    <row r="3"><c r="A3" t="inlineStr"><is><t>CORRUPT_FRAGMENT
</worksheet>`
    );
    zip.file(
      'xl/worksheets/sheet3.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Supplier</t></is></c><c r="B1" t="inlineStr"><is><t>Lead Days</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>Apex Logistics</t></is></c><c r="B2"><v>5</v></c></row></sheetData></worksheet>`
    );
    const buf = await zip.generateAsync({ type: 'arraybuffer' });
    return new File([buf], 'Inventory_Sheet2_Broken.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
  }

  // Clean_Control.xlsx
  zip.file('[Content_Types].xml', baseContentTypes(false));
  zip.file('xl/workbook.xml', makeWorkbookXml(['Overview', 'Transactions', 'Summary']));
  zip.file('xl/_rels/workbook.xml.rels', makeWorkbookRels(3));
  zip.file('xl/sharedStrings.xml', makeSharedStrings(['Metric', 'Value', 'Revenue', 'Expenses', 'Net Profit']));
  zip.file(
    'xl/worksheets/sheet1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1"><c r="A1" t="s" s="1"><v>0</v></c><c r="B1" t="s" s="1"><v>1</v></c></row>
    <row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2"><v>98000</v></c></row>
    <row r="3"><c r="A3" t="s"><v>3</v></c><c r="B3"><v>54000</v></c></row>
    <row r="4"><c r="A4" t="s" s="1"><v>4</v></c><c r="B4" s="1"><f>B2-B3</f><v>44000</v></c></row>
  </sheetData>
</worksheet>`
  );
  zip.file(
    'xl/worksheets/sheet2.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Date</t></is></c><c r="B1" t="inlineStr"><is><t>Amount</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>2026-11-01</t></is></c><c r="B2"><v>12500</v></c></row></sheetData></worksheet>`
  );
  zip.file(
    'xl/worksheets/sheet3.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Status</t></is></c><c r="B1" t="inlineStr"><is><t>Healthy</t></is></c></row></sheetData></worksheet>`
  );
  const buf = await zip.generateAsync({ type: 'arraybuffer' });
  return new File([buf], 'Clean_Control.xlsx', {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}
