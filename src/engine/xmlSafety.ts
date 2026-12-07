import { XMLParser, XMLValidator } from 'fast-xml-parser';

export const MAX_XML_NESTING_DEPTH = 256;
export const MAX_XML_BYTES = 250 * 1024 * 1024; // 250 MB single XML part limit

export interface XmlSafetyResult {
  safe: boolean;
  wellFormed: boolean;
  securityIssue?: string;
  validationError?: string;
}

/**
 * Checks XML text for DTD/external entity declarations, excessive nesting,
 * and well-formedness without executing any entities.
 */
export function checkXmlSafety(xmlText: string): XmlSafetyResult {
  if (xmlText.length > MAX_XML_BYTES) {
    return {
      safe: false,
      wellFormed: false,
      securityIssue: 'XML part exceeds maximum allowed size.',
    };
  }

  // Reject DOCTYPE / ENTITY declarations (XXE / entity expansion defense)
  if (/<!DOCTYPE\b/i.test(xmlText) || /<!ENTITY\b/i.test(xmlText)) {
    return {
      safe: false,
      wellFormed: false,
      securityIssue: 'XML contains disallowed DOCTYPE or ENTITY declarations.',
    };
  }

  // Quick zero-allocation nesting depth check
  let depth = 0;
  let maxDepth = 0;
  let pos = 0;
  const len = xmlText.length;
  while (pos < len) {
    const lt = xmlText.indexOf('<', pos);
    if (lt === -1) break;
    const gt = xmlText.indexOf('>', lt + 1);
    if (gt === -1) break;
    pos = gt + 1;

    if (lt + 1 >= gt) continue;
    const firstChar = xmlText.charCodeAt(lt + 1);
    if (firstChar === 47) {
      // '</'
      depth = Math.max(0, depth - 1);
    } else if (firstChar !== 63 && firstChar !== 33) {
      // Not '<?' and not '<!'
      const selfClosing = xmlText.charCodeAt(gt - 1) === 47; // '/>'
      if (!selfClosing) {
        depth++;
        if (depth > maxDepth) maxDepth = depth;
        if (maxDepth > MAX_XML_NESTING_DEPTH) {
          return {
            safe: false,
            wellFormed: false,
            securityIssue: `XML nesting depth exceeds safe limit (${MAX_XML_NESTING_DEPTH}).`,
          };
        }
      }
    }
  }

  const validation = XMLValidator.validate(xmlText);
  if (validation !== true) {
    return {
      safe: true,
      wellFormed: false,
      validationError: validation.err?.msg || 'Malformed XML structure',
    };
  }

  return {
    safe: true,
    wellFormed: true,
  };
}

export function createSafeXmlParser(): XMLParser {
  return new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    textNodeName: '#text',
    parseAttributeValue: false,
    parseTagValue: false,
    trimValues: false,
    processEntities: false, // Disable entity expansion
    removeNSPrefix: true,
  });
}

/**
 * Strips invalid XML 1.0 control characters and escapes bare ampersands
 * that are not part of a valid XML entity reference.
 */
export function sanitizeXmlText(xmlText: string): string {
  // Remove invalid XML 1.0 control chars (keep \t \n \r)
  // eslint-disable-next-line no-control-regex
  let cleaned = xmlText.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g, '');
  // Escape bare '&' not followed by a known entity or numeric char ref
  cleaned = cleaned.replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g, '&amp;');
  return cleaned;
}

/**
 * Attempts conservative XML recovery on a malformed worksheet XML by extracting
 * intact `<row ...>...</row>` elements (or rescuing valid `<c>` cells from
 * damaged rows) and rebuilding a valid worksheet wrapper.
 */
export function attemptWorksheetXmlRecovery(xmlText: string): {
  recoveredXml: string | null;
  recoveredRows: number;
  omittedFragments: number;
} {
  const sanitized = sanitizeXmlText(xmlText);

  // Extract all <row ...>...</row> blocks
  const rowMatches = sanitized.match(/<row\b[^>]*>[\s\S]*?<\/row>/g) || [];
  const validRows: string[] = [];
  let omittedFragments = 0;

  for (const rowXml of rowMatches) {
    const check = XMLValidator.validate(rowXml);
    if (check === true) {
      validRows.push(rowXml);
    } else {
      // Cell-level rescue inside damaged <row>...</row>
      const openTagMatch = /^<row\b[^>]*>/.exec(rowXml);
      if (openTagMatch) {
        const cellMatches = rowXml.match(/<c\b[^>]*>[\s\S]*?<\/c>|<c\b[^>]*\/>/g) || [];
        const validCells = cellMatches.filter((c) => XMLValidator.validate(c) === true);
        if (validCells.length > 0) {
          const candidateRow = `${openTagMatch[0]}${validCells.join('')}</row>`;
          if (XMLValidator.validate(candidateRow) === true) {
            validRows.push(candidateRow);
            if (validCells.length < cellMatches.length) {
              omittedFragments++;
            }
            continue;
          }
        }
      }
      omittedFragments++;
    }
  }

  // Also check if there were truncated/unclosed <row> fragments and rescue intact <c> cells inside them
  const lastRowOpenIdx = sanitized.lastIndexOf('<row');
  const lastRowCloseIdx = sanitized.lastIndexOf('</row>');
  let rescuedPartialRow = false;

  if (lastRowOpenIdx > lastRowCloseIdx) {
    const tail = sanitized.slice(lastRowOpenIdx);
    const openTagMatch = /^<row\b[^>]*>/.exec(tail);
    if (openTagMatch) {
      const cellMatches = tail.match(/<c\b[^>]*>[\s\S]*?<\/c>|<c\b[^>]*\/>/g) || [];
      const validCells = cellMatches.filter((c) => XMLValidator.validate(c) === true);
      if (validCells.length > 0) {
        const candidateRow = `${openTagMatch[0]}${validCells.join('')}</row>`;
        if (XMLValidator.validate(candidateRow) === true) {
          validRows.push(candidateRow);
          rescuedPartialRow = true;
        }
      }
    }
  }

  const totalRowOpenings = (sanitized.match(/<row\b/g) || []).length;
  if (totalRowOpenings > validRows.length) {
    omittedFragments += totalRowOpenings - validRows.length;
  } else if (rescuedPartialRow) {
    // At least one trailing cell in the truncated row was cut off
    omittedFragments += 1;
  }

  if (validRows.length === 0 && totalRowOpenings > 0) {
    return { recoveredXml: null, recoveredRows: 0, omittedFragments };
  }

  // Preserve sheetViews, sheetFormatPr, cols, and mergeCells if well-formed
  const extractValidBlock = (pattern: RegExp): string => {
    const m = sanitized.match(pattern);
    return m && XMLValidator.validate(m[0]) === true ? m[0] : '';
  };

  const validSheetViews = extractValidBlock(/<sheetViews\b[^>]*>[\s\S]*?<\/sheetViews>/);
  const validSheetFormatPr = extractValidBlock(/<sheetFormatPr\b[^>]*\/>/);
  const validCols = extractValidBlock(/<cols\b[^>]*>[\s\S]*?<\/cols>/);
  const validMergeCells = extractValidBlock(/<mergeCells\b[^>]*>[\s\S]*?<\/mergeCells>/);

  const rebuilt = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
    validSheetViews,
    validSheetFormatPr,
    validCols,
    '<sheetData>',
    ...validRows,
    '</sheetData>',
    validMergeCells,
    '</worksheet>',
  ]
    .filter(Boolean)
    .join('\n');

  if (XMLValidator.validate(rebuilt) !== true) {
    return { recoveredXml: null, recoveredRows: 0, omittedFragments };
  }

  return {
    recoveredXml: rebuilt,
    recoveredRows: validRows.length,
    omittedFragments,
  };
}

/**
 * Attempts conservative recovery of malformed xl/sharedStrings.xml by extracting
 * intact `<si>...</si>` entries and rebuilding a valid `<sst>` table.
 */
export function attemptSharedStringsRecovery(xmlText: string): {
  recoveredXml: string | null;
  recoveredCount: number;
  omittedCount: number;
} {
  const sanitized = sanitizeXmlText(xmlText);
  const siMatches = sanitized.match(/<si\b[^>]*>[\s\S]*?<\/si>|<si\b[^>]*\/>/g) || [];
  const validSi: string[] = [];
  let omittedCount = 0;

  for (const si of siMatches) {
    if (XMLValidator.validate(si) === true) {
      validSi.push(si);
    } else {
      omittedCount++;
    }
  }

  const totalOpenings = (sanitized.match(/<si\b/g) || []).length;
  if (totalOpenings > validSi.length + omittedCount) {
    omittedCount += totalOpenings - validSi.length - omittedCount;
  }

  if (validSi.length === 0) {
    return { recoveredXml: null, recoveredCount: 0, omittedCount };
  }

  const rebuilt = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${validSi.length}" uniqueCount="${validSi.length}">`,
    ...validSi,
    '</sst>',
  ].join('\n');

  if (XMLValidator.validate(rebuilt) !== true) {
    return { recoveredXml: null, recoveredCount: 0, omittedCount };
  }

  return {
    recoveredXml: rebuilt,
    recoveredCount: validSi.length,
    omittedCount,
  };
}

/**
 * Attempts conservative recovery of malformed xl/workbook.xml ONLY when
 * sheet entries can be unambiguously extracted from `<sheet .../>` tags.
 */
export function attemptWorkbookXmlRecovery(xmlText: string): string | null {
  const sanitized = sanitizeXmlText(xmlText);
  const sheetTags = sanitized.match(/<(?:[a-zA-Z0-9_-]+:)?sheet\b[^>]*?\/?>/g);
  if (!sheetTags || sheetTags.length === 0) {
    return null;
  }

  const normalizedTags = sheetTags
    .map((tag) => tag.replace(/^<[a-zA-Z0-9_-]+:sheet\b/, '<sheet'))
    .map((tag) => (tag.endsWith('/>') ? tag : tag.replace(/>$/, '/>')))
    .filter((tag) => XMLValidator.validate(tag) === true);

  if (normalizedTags.length === 0) return null;

  const extractValidBlock = (pattern: RegExp): string => {
    const m = sanitized.match(pattern);
    return m && XMLValidator.validate(m[0]) === true ? m[0] : '';
  };

  const workbookPr = extractValidBlock(/<workbookPr\b[^>]*\/>/);
  const bookViews = extractValidBlock(/<bookViews\b[^>]*>[\s\S]*?<\/bookViews>/);
  const definedNames = extractValidBlock(/<definedNames\b[^>]*>[\s\S]*?<\/definedNames>/);

  const rebuilt = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
    workbookPr,
    bookViews,
    '<sheets>',
    ...normalizedTags,
    '</sheets>',
    definedNames,
    '</workbook>',
  ]
    .filter(Boolean)
    .join('\n');

  return XMLValidator.validate(rebuilt) === true ? rebuilt : null;
}

/**
 * Attempts conservative recovery of a malformed OOXML chart XML (`xl/charts/chart*.xml`).
 * Sanitizes control characters / bare ampersands and, for `<c:chartSpace>` / `<chartSpace>`
 * documents, rescues intact series/plotArea elements or closes unclosed trailing tags.
 * Returns null if no valid chart structure or series can be recovered.
 */
export function attemptChartXmlRecovery(xmlText: string): {
  recoveredXml: string | null;
  recoveredSeries: number;
} {
  const sanitized = sanitizeXmlText(xmlText);
  if (XMLValidator.validate(sanitized) === true) {
    const serCount = (sanitized.match(/<(?:c:)?ser\b/g) || []).length;
    return { recoveredXml: sanitized, recoveredSeries: serCount };
  }

  // Must have a chartSpace or plotArea/chart root with at least one recognizable chart type or series
  const hasChartType =
    /<(?:c:)?(?:barChart|bar3DChart|lineChart|line3DChart|pieChart|pie3DChart|areaChart|area3DChart|scatterChart|doughnutChart|radarChart|bubbleChart)\b/.test(
      sanitized
    );
  if (!hasChartType) {
    return { recoveredXml: null, recoveredSeries: 0 };
  }

  // Try closing unclosed trailing tags in reverse open-tag order
  const openStack: string[] = [];
  const tagRe = /<\/?([a-zA-Z0-9_:-]+)(?:\s[^>]*)?>/g;
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(sanitized)) !== null) {
    const full = m[0];
    const name = m[1];
    if (full.startsWith('<?') || full.startsWith('<!') || full.endsWith('/>')) continue;
    if (full.startsWith('</')) {
      const idx = openStack.lastIndexOf(name);
      if (idx !== -1) openStack.splice(idx, 1);
    } else {
      openStack.push(name);
    }
  }

  if (openStack.length > 0) {
    // Trim any incomplete trailing '<...' fragment before closing open tags
    const lastGt = sanitized.lastIndexOf('>');
    const base = lastGt !== -1 ? sanitized.slice(0, lastGt + 1) : sanitized;
    const closing = openStack
      .slice()
      .reverse()
      .map((t) => `</${t}>`)
      .join('');
    const candidate = `${base}${closing}`;
    if (XMLValidator.validate(candidate) === true) {
      const serCount = (candidate.match(/<(?:c:)?ser\b/g) || []).length;
      return { recoveredXml: candidate, recoveredSeries: serCount };
    }
  }

  // Fallback: extract valid <c:ser>...</c:ser> blocks into a minimal valid barChart chartSpace
  const serMatches = sanitized.match(/<c:ser\b[^>]*>[\s\S]*?<\/c:ser>/g) || [];
  const validSeries = serMatches.filter((s) => XMLValidator.validate(s) === true);
  if (validSeries.length > 0) {
    const rebuilt = [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
      '<c:chart><c:plotArea><c:barChart><c:barDir val="col"/><c:grouping val="clustered"/>',
      ...validSeries,
      '<c:axId val="1"/><c:axId val="2"/></c:barChart>',
      '<c:catAx><c:axId val="1"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:crossAx val="2"/></c:catAx>',
      '<c:valAx><c:axId val="2"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:crossAx val="1"/></c:valAx>',
      '</c:plotArea></c:chart></c:chartSpace>',
    ].join('');
    if (XMLValidator.validate(rebuilt) === true) {
      return { recoveredXml: rebuilt, recoveredSeries: validSeries.length };
    }
  }

  return { recoveredXml: null, recoveredSeries: 0 };
}

export function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
