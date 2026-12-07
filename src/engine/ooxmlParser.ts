import { PreviewCell, PreviewSheet } from '../types/repair';
import { checkXmlSafety, createSafeXmlParser } from './xmlSafety';

export interface ParsedRelationship {
  id: string;
  type: string;
  target: string;
  resolvedPath: string;
}

export interface ParsedSheetRef {
  name: string;
  sheetId: string;
  rId: string;
  state?: string;
  targetPath: string;
}

export interface ParsedWorksheetData {
  partPath: string;
  wellFormed: boolean;
  securityIssue?: string;
  validationError?: string;
  cells: PreviewCell[];
  rowCount: number;
  colCount: number;
  dimensionRef?: string;
  hasBloatedDimension: boolean;
  invalidStyleRefs: number;
  invalidCellRefs: number;
  unresolvedSharedStringRefs: number;
  formulaErrors: string[];
  referencedStyleIndices: Set<number>;
  referencedSharedStringIndices: Set<number>;
}

export interface ParsedWorkbookModel {
  hasContentTypes: boolean;
  hasRootRels: boolean;
  hasWorkbookXml: boolean;
  workbookXmlWellFormed: boolean;
  workbookXmlSecurityIssue?: string;
  hasWorkbookRels: boolean;
  workbookRelsWellFormed: boolean;
  hasSharedStrings: boolean;
  sharedStringsWellFormed: boolean;
  sharedStrings: string[];
  hasStyles: boolean;
  stylesWellFormed: boolean;
  styleCount: number;
  hasVbaProject: boolean;
  sheets: ParsedSheetRef[];
  workbookRels: ParsedRelationship[];
  sheetDataMap: Map<string, ParsedWorksheetData>;
  drawingParts: string[];
  chartParts: string[];
  brokenChartParts: string[];
  brokenDrawingParts: string[];
  sheetRelsMap: Map<string, ParsedRelationship[]>;
  allEntries: Map<string, Uint8Array>;
}

const decoder = new TextDecoder('utf-8', { fatal: false });

export function decodeUtf8(bytes: Uint8Array): string {
  return decoder.decode(bytes);
}

export function resolveRelTarget(baseDir: string, target: string): string {
  if (target.startsWith('/')) {
    return target.slice(1);
  }
  const baseParts = baseDir ? baseDir.split('/').filter(Boolean) : [];
  const targetParts = target.split('/').filter(Boolean);
  const combined = [...baseParts];
  for (const part of targetParts) {
    if (part === '.') continue;
    if (part === '..') {
      combined.pop();
    } else {
      combined.push(part);
    }
  }
  return combined.join('/');
}

export function asArray<T>(val: T | T[] | undefined | null): T[] {
  if (val === undefined || val === null) return [];
  return Array.isArray(val) ? val : [val];
}

export function colLettersToNumber(letters: string): number {
  let num = 0;
  for (let i = 0; i < letters.length; i++) {
    num = num * 26 + (letters.charCodeAt(i) - 64);
  }
  return num;
}

export function parseCellRef(ref: string): { row: number; col: number } | null {
  const m = /^([A-Z]+)(\d+)$/i.exec(ref.trim());
  if (!m) return null;
  const col = colLettersToNumber(m[1].toUpperCase());
  const row = parseInt(m[2], 10);
  if (col < 1 || col > 16384 || row < 1 || row > 1048576 || Number.isNaN(row)) {
    return null;
  }
  return { col, row };
}

export function parseRelationshipsXml(
  xmlText: string,
  baseDir: string
): { wellFormed: boolean; rels: ParsedRelationship[]; securityIssue?: string } {
  const safety = checkXmlSafety(xmlText);
  if (!safety.safe) {
    return { wellFormed: false, rels: [], securityIssue: safety.securityIssue };
  }
  if (!safety.wellFormed) {
    return { wellFormed: false, rels: [] };
  }

  const parser = createSafeXmlParser();
  const doc = parser.parse(xmlText);
  const relNodes = asArray(doc?.Relationships?.Relationship);
  const rels: ParsedRelationship[] = [];

  for (const node of relNodes) {
    const id = String(node?.['@_Id'] ?? '');
    const type = String(node?.['@_Type'] ?? '');
    const target = String(node?.['@_Target'] ?? '');
    if (id && target) {
      rels.push({
        id,
        type,
        target,
        resolvedPath: resolveRelTarget(baseDir, target),
      });
    }
  }

  return { wellFormed: true, rels };
}

export function extractSharedStrings(xmlText: string): {
  wellFormed: boolean;
  strings: string[];
  securityIssue?: string;
} {
  const safety = checkXmlSafety(xmlText);
  if (!safety.safe) {
    return { wellFormed: false, strings: [], securityIssue: safety.securityIssue };
  }
  if (!safety.wellFormed) {
    return { wellFormed: false, strings: [] };
  }

  const parser = createSafeXmlParser();
  const doc = parser.parse(xmlText);
  const siNodes = asArray(doc?.sst?.si);
  const strings: string[] = [];

  for (const si of siNodes) {
    if (typeof si === 'string') {
      strings.push(si);
    } else if (si?.t !== undefined) {
      const tVal = typeof si.t === 'object' ? si.t['#text'] ?? '' : si.t;
      strings.push(String(tVal));
    } else if (si?.r) {
      const runs = asArray(si.r);
      const joined = runs
        .map((r) => {
          const t = r?.t;
          if (t === undefined || t === null) return '';
          return typeof t === 'object' ? String(t['#text'] ?? '') : String(t);
        })
        .join('');
      strings.push(joined);
    } else {
      strings.push('');
    }
  }

  return { wellFormed: true, strings };
}

export function extractStyleCount(xmlText: string): {
  wellFormed: boolean;
  styleCount: number;
  securityIssue?: string;
} {
  const safety = checkXmlSafety(xmlText);
  if (!safety.safe) {
    return { wellFormed: false, styleCount: 0, securityIssue: safety.securityIssue };
  }
  if (!safety.wellFormed) {
    return { wellFormed: false, styleCount: 0 };
  }

  const parser = createSafeXmlParser();
  const doc = parser.parse(xmlText);
  const xfs = asArray(doc?.styleSheet?.cellXfs?.xf);
  return { wellFormed: true, styleCount: xfs.length };
}

export function parseWorksheetXml(
  partPath: string,
  xmlText: string,
  sharedStrings: string[],
  hasSharedStrings: boolean,
  styleCount: number
): ParsedWorksheetData {
  const safety = checkXmlSafety(xmlText);
  if (!safety.safe) {
    return {
      partPath,
      wellFormed: false,
      securityIssue: safety.securityIssue,
      cells: [],
      rowCount: 0,
      colCount: 0,
      hasBloatedDimension: false,
      invalidStyleRefs: 0,
      invalidCellRefs: 0,
      unresolvedSharedStringRefs: 0,
      formulaErrors: [],
      referencedStyleIndices: new Set(),
      referencedSharedStringIndices: new Set(),
    };
  }
  if (!safety.wellFormed) {
    return {
      partPath,
      wellFormed: false,
      validationError: safety.validationError,
      cells: [],
      rowCount: 0,
      colCount: 0,
      hasBloatedDimension: false,
      invalidStyleRefs: 0,
      invalidCellRefs: 0,
      unresolvedSharedStringRefs: 0,
      formulaErrors: [],
      referencedStyleIndices: new Set(),
      referencedSharedStringIndices: new Set(),
    };
  }

  const parser = createSafeXmlParser();
  const doc = parser.parse(xmlText);
  const dimensionRef = doc?.worksheet?.dimension?.['@_ref']
    ? String(doc.worksheet.dimension['@_ref'])
    : undefined;
  const rows = asArray(doc?.worksheet?.sheetData?.row);

  const cells: PreviewCell[] = [];
  let maxRow = 0;
  let maxCol = 0;
  let invalidStyleRefs = 0;
  let invalidCellRefs = 0;
  let unresolvedSharedStringRefs = 0;
  const formulaErrors: string[] = [];
  const referencedStyleIndices = new Set<number>();
  const referencedSharedStringIndices = new Set<number>();

  for (const rowNode of rows) {
    const rowNumAttr = rowNode?.['@_r'] ? parseInt(String(rowNode['@_r']), 10) : 0;
    const cNodes = asArray(rowNode?.c);

    for (let idx = 0; idx < cNodes.length; idx++) {
      const c = cNodes[idx];
      const ref = String(c?.['@_r'] ?? '');
      const parsedCoord = ref ? parseCellRef(ref) : null;
      if (ref && !parsedCoord) {
        invalidCellRefs++;
      }
      const row = parsedCoord?.row ?? (rowNumAttr > 0 ? rowNumAttr : 1);
      const col = parsedCoord?.col ?? idx + 1;
      if (row > maxRow) maxRow = row;
      if (col > maxCol) maxCol = col;

      const sAttr = c?.['@_s'];
      if (sAttr !== undefined) {
        const sIdx = parseInt(String(sAttr), 10);
        if (!Number.isNaN(sIdx)) {
          referencedStyleIndices.add(sIdx);
          if (styleCount > 0 && (sIdx < 0 || sIdx >= styleCount)) {
            invalidStyleRefs++;
          } else if (styleCount === 0 && sIdx > 0) {
            invalidStyleRefs++;
          }
        }
      }

      const tAttr = String(c?.['@_t'] ?? '');
      const fNode = c?.f;
      const vNode = c?.v;
      const isNode = c?.is;

      const formula =
        fNode !== undefined
          ? typeof fNode === 'object'
            ? String(fNode['#text'] ?? '')
            : String(fNode)
          : undefined;
      const rawValue =
        vNode !== undefined
          ? typeof vNode === 'object'
            ? String(vNode['#text'] ?? '')
            : String(vNode)
          : undefined;

      let displayValue = '';
      let dataType: PreviewCell['dataType'] = 'empty';
      let warning: string | undefined;

      if (tAttr === 's') {
        const ssIdx = rawValue !== undefined ? parseInt(rawValue, 10) : -1;
        if (!Number.isNaN(ssIdx)) referencedSharedStringIndices.add(ssIdx);
        if (hasSharedStrings && ssIdx >= 0 && ssIdx < sharedStrings.length) {
          displayValue = sharedStrings[ssIdx];
          dataType = 'string';
        } else {
          unresolvedSharedStringRefs++;
          displayValue = `[Missing text #${ssIdx}]`;
          dataType = 'error';
          warning = 'Shared string reference could not be resolved.';
        }
      } else if (tAttr === 'inlineStr') {
        const tVal = isNode?.t;
        displayValue =
          tVal !== undefined
            ? typeof tVal === 'object'
              ? String(tVal['#text'] ?? '')
              : String(tVal)
            : '';
        dataType = 'string';
      } else if (tAttr === 'str') {
        displayValue = rawValue ?? '';
        dataType = formula ? 'formula' : 'string';
      } else if (tAttr === 'b') {
        displayValue = rawValue === '1' || rawValue === 'true' ? 'TRUE' : 'FALSE';
        dataType = 'boolean';
      } else if (tAttr === 'e') {
        displayValue = rawValue ?? '#ERR!';
        dataType = 'error';
        if (formula || displayValue.includes('#REF!')) {
          formulaErrors.push(ref || `R${row}C${col}`);
          warning = `Formula error (${displayValue}) preserved without recalculation.`;
        }
      } else if (formula !== undefined) {
        dataType = 'formula';
        if (formula.includes('#REF!')) {
          formulaErrors.push(ref || `R${row}C${col}`);
          warning = 'Formula contains #REF! broken reference; cached value preserved.';
        }
        displayValue = rawValue !== undefined ? rawValue : `=${formula}`;
      } else if (rawValue !== undefined) {
        displayValue = rawValue;
        dataType = 'number';
      }

      if (formula && rawValue === '#REF!') {
        if (!formulaErrors.includes(ref || `R${row}C${col}`)) {
          formulaErrors.push(ref || `R${row}C${col}`);
        }
        warning = warning ?? 'Cached #REF! error preserved.';
      }

      if (cells.length < 4500 || (row <= 150 && col <= 30 && cells.length < 9000)) {
        cells.push({
          ref: ref || `R${row}C${col}`,
          row,
          col,
          displayValue,
          rawValue,
          formula,
          dataType,
          warning,
        });
      }
    }
  }

  // Check if <dimension ref="A1:XFD1048576"/> is bloated far beyond populated data
  let hasBloatedDimension = false;
  if (dimensionRef && dimensionRef.includes(':')) {
    const endPart = dimensionRef.split(':')[1];
    const endCoord = parseCellRef(endPart);
    if (endCoord && (endCoord.row > maxRow + 10000 || endCoord.col > maxCol + 500)) {
      hasBloatedDimension = true;
    }
  }

  return {
    partPath,
    wellFormed: true,
    cells,
    rowCount: maxRow,
    colCount: maxCol,
    dimensionRef,
    hasBloatedDimension,
    invalidStyleRefs,
    invalidCellRefs,
    unresolvedSharedStringRefs,
    formulaErrors,
    referencedStyleIndices,
    referencedSharedStringIndices,
  };
}

export function parseWorkbookPackage(
  entries: Map<string, Uint8Array>,
  onSheetProgress?: (completed: number, total: number, sheetPath: string) => void
): ParsedWorkbookModel {
  const hasContentTypes = entries.has('[Content_Types].xml');
  const hasRootRels = entries.has('_rels/.rels');
  const hasWorkbookXml = entries.has('xl/workbook.xml');
  const hasWorkbookRels = entries.has('xl/_rels/workbook.xml.rels');
  const hasSharedStrings = entries.has('xl/sharedStrings.xml');
  const hasStyles = entries.has('xl/styles.xml');
  const hasVbaProject = entries.has('xl/vbaProject.bin');

  // Shared strings
  let sharedStringsWellFormed = true;
  let sharedStrings: string[] = [];
  if (hasSharedStrings) {
    const ssRes = extractSharedStrings(decodeUtf8(entries.get('xl/sharedStrings.xml')!));
    sharedStringsWellFormed = ssRes.wellFormed;
    sharedStrings = ssRes.strings;
  }

  // Styles
  let stylesWellFormed = true;
  let styleCount = 0;
  if (hasStyles) {
    const stRes = extractStyleCount(decodeUtf8(entries.get('xl/styles.xml')!));
    stylesWellFormed = stRes.wellFormed;
    styleCount = stRes.styleCount;
  }

  // Workbook rels
  let workbookRelsWellFormed = true;
  let workbookRels: ParsedRelationship[] = [];
  if (hasWorkbookRels) {
    const relRes = parseRelationshipsXml(decodeUtf8(entries.get('xl/_rels/workbook.xml.rels')!), 'xl');
    workbookRelsWellFormed = relRes.wellFormed;
    workbookRels = relRes.rels;
  }

  // Workbook XML
  let workbookXmlWellFormed = false;
  let workbookXmlSecurityIssue: string | undefined;
  const sheets: ParsedSheetRef[] = [];

  if (hasWorkbookXml) {
    const wbXml = decodeUtf8(entries.get('xl/workbook.xml')!);
    const safety = checkXmlSafety(wbXml);
    workbookXmlSecurityIssue = safety.securityIssue;
    if (safety.safe && safety.wellFormed) {
      workbookXmlWellFormed = true;
      const parser = createSafeXmlParser();
      const doc = parser.parse(wbXml);
      const sheetNodes = asArray(doc?.workbook?.sheets?.sheet);
      const relById = new Map(workbookRels.map((r) => [r.id, r]));

      for (let i = 0; i < sheetNodes.length; i++) {
        const s = sheetNodes[i];
        const name = String(s?.['@_name'] ?? `Sheet${i + 1}`);
        const sheetId = String(s?.['@_sheetId'] ?? i + 1);
        const rId = String(s?.['@_r:id'] ?? s?.['@_id'] ?? '');
        const state = s?.['@_state'] ? String(s['@_state']) : undefined;
        const rel = relById.get(rId);
        const targetPath = rel?.resolvedPath ?? `xl/worksheets/sheet${i + 1}.xml`;
        sheets.push({ name, sheetId, rId, state, targetPath });
      }
    }
  }

  // Discover all worksheet parts (even if workbook.xml is broken)
  const worksheetPaths = new Set<string>();
  for (const s of sheets) {
    if (entries.has(s.targetPath)) worksheetPaths.add(s.targetPath);
  }
  for (const key of entries.keys()) {
    if (/^xl\/worksheets\/[^/]+\.xml$/i.test(key)) {
      worksheetPaths.add(key);
    }
  }

  const sheetDataMap = new Map<string, ParsedWorksheetData>();
  const wsList = Array.from(worksheetPaths);
  for (let i = 0; i < wsList.length; i++) {
    const wsPath = wsList[i];
    onSheetProgress?.(i + 1, wsList.length, wsPath);
    const raw = entries.get(wsPath);
    if (!raw) continue;
    const parsedWs = parseWorksheetXml(
      wsPath,
      decodeUtf8(raw),
      sharedStrings,
      hasSharedStrings && sharedStringsWellFormed,
      stylesWellFormed ? styleCount : 0
    );
    sheetDataMap.set(wsPath, parsedWs);
  }

  // Drawings and charts
  const drawingParts: string[] = [];
  const chartParts: string[] = [];
  const brokenDrawingParts: string[] = [];
  const brokenChartParts: string[] = [];

  for (const [key, data] of entries.entries()) {
    if (/^xl\/drawings\/.+\.xml$/i.test(key)) {
      drawingParts.push(key);
      const check = checkXmlSafety(decodeUtf8(data));
      if (!check.safe || !check.wellFormed) {
        brokenDrawingParts.push(key);
      }
    } else if (/^xl\/charts\/.+\.xml$/i.test(key)) {
      chartParts.push(key);
      const check = checkXmlSafety(decodeUtf8(data));
      if (!check.safe || !check.wellFormed) {
        brokenChartParts.push(key);
      }
    }
  }

  // Sheet rels
  const sheetRelsMap = new Map<string, ParsedRelationship[]>();
  for (const [key, data] of entries.entries()) {
    if (/^xl\/worksheets\/_rels\/.+\.rels$/i.test(key)) {
      const relRes = parseRelationshipsXml(decodeUtf8(data), 'xl/worksheets');
      sheetRelsMap.set(key, relRes.rels);
    }
  }

  return {
    hasContentTypes,
    hasRootRels,
    hasWorkbookXml,
    workbookXmlWellFormed,
    workbookXmlSecurityIssue,
    hasWorkbookRels,
    workbookRelsWellFormed,
    hasSharedStrings,
    sharedStringsWellFormed,
    sharedStrings,
    hasStyles,
    stylesWellFormed,
    styleCount,
    hasVbaProject,
    sheets,
    workbookRels,
    sheetDataMap,
    drawingParts,
    chartParts,
    brokenChartParts,
    brokenDrawingParts,
    sheetRelsMap,
    allEntries: entries,
  };
}

export function buildPreviewSheetFromParsed(
  name: string,
  partPath: string,
  parsed: ParsedWorksheetData | undefined,
  status: PreviewSheet['status'],
  warnings: string[]
): PreviewSheet {
  if (!parsed) {
    return {
      name,
      partPath,
      status: 'omitted',
      rowCount: 0,
      colCount: 0,
      cells: [],
      warnings,
    };
  }
  return {
    name,
    partPath,
    status,
    rowCount: parsed.rowCount,
    colCount: parsed.colCount,
    cells: parsed.cells,
    warnings,
  };
}
