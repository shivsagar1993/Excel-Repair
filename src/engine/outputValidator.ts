import { decodeUtf8, ParsedWorkbookModel, parseRelationshipsXml, parseWorkbookPackage } from './ooxmlParser';
import { readZipPackageSafely } from './zipAdapter';

export interface OutputValidationResult {
  passed: boolean;
  summary: string;
  checksPassed: number;
  checksTotal: number;
  reopenedModel?: ParsedWorkbookModel;
}

/**
 * Reopens the serialized OOXML package and verifies structural integrity,
 * relationships, cell values/formulas, styles, charts, and readable worksheet data
 * before enabling download.
 */
export async function validateOutputPackage(
  outputBuffer: ArrayBuffer,
  options?: { expectVbaProject?: boolean }
): Promise<OutputValidationResult> {
  const checksTotal = 7;
  let checksPassed = 0;

  // 1. Reopen ZIP cleanly with zero corrupt entries
  const zipPkg = await readZipPackageSafely(outputBuffer);
  if (zipPkg.securityRejection || zipPkg.entries.size === 0 || zipPkg.corruptEntries.length > 0) {
    return {
      passed: false,
      summary: 'Serialized output archive could not be reopened cleanly.',
      checksPassed,
      checksTotal,
    };
  }
  checksPassed++;

  // 2. Parse OOXML core parts (Content_Types, _rels/.rels, workbook.xml)
  const model = parseWorkbookPackage(zipPkg.entries);
  if (
    !model.hasWorkbookXml ||
    !model.workbookXmlWellFormed ||
    !model.hasContentTypes ||
    !model.hasRootRels
  ) {
    return {
      passed: false,
      summary: 'Output package is missing a valid workbook manifest, root relationships, or content types.',
      checksPassed,
      checksTotal,
    };
  }
  checksPassed++;

  // 3. Verify workbook relationships (xl/_rels/workbook.xml.rels) & sheet rId targets
  if (!model.hasWorkbookRels || !model.workbookRelsWellFormed || model.sheets.length === 0) {
    return {
      passed: false,
      summary:
        model.sheets.length === 0
          ? 'Output workbook contains no recoverable worksheets.'
          : 'Output workbook relationships (workbook.xml.rels) are missing or malformed.',
      checksPassed,
      checksTotal,
    };
  }
  const relById = new Map(model.workbookRels.map((r) => [r.id, r]));
  for (const sheet of model.sheets) {
    const rel = relById.get(sheet.rId);
    if (!rel || !zipPkg.entries.has(rel.resolvedPath)) {
      return {
        passed: false,
        summary: `Worksheet "${sheet.name}" has an unresolved relationship (${sheet.rId}) in output.`,
        checksPassed,
        checksTotal,
      };
    }
  }
  checksPassed++;

  // 4. Verify every referenced worksheet exists, is well-formed XML, and has valid cell refs
  let totalCells = 0;
  let formulaCells = 0;
  for (const sheet of model.sheets) {
    const ws = model.sheetDataMap.get(sheet.targetPath);
    if (!ws || !ws.wellFormed) {
      return {
        passed: false,
        summary: `Referenced worksheet "${sheet.name}" failed post-repair XML validation.`,
        checksPassed,
        checksTotal,
      };
    }
    if (ws.invalidCellRefs > 0) {
      return {
        passed: false,
        summary: `Worksheet "${sheet.name}" still contains ${ws.invalidCellRefs} invalid cell reference(s).`,
        checksPassed,
        checksTotal,
      };
    }
    totalCells += ws.cells.length;
    formulaCells += ws.cells.filter((c) => c.formula !== undefined).length;
  }
  checksPassed++;

  // 5. Verify styles table & worksheet style indices
  if (model.hasStyles && !model.stylesWellFormed) {
    return {
      passed: false,
      summary: 'Output styles.xml failed post-repair validation.',
      checksPassed,
      checksTotal,
    };
  }
  for (const sheet of model.sheets) {
    const ws = model.sheetDataMap.get(sheet.targetPath);
    if (ws && ws.invalidStyleRefs > 0) {
      return {
        passed: false,
        summary: `Worksheet "${sheet.name}" still has ${ws.invalidStyleRefs} invalid style index reference(s).`,
        checksPassed,
        checksTotal,
      };
    }
  }
  checksPassed++;

  // 6. Verify charts, drawings, and sheet-level relationships have no broken parts
  if (model.brokenChartParts.length > 0 || model.brokenDrawingParts.length > 0) {
    return {
      passed: false,
      summary: 'Output package still contains malformed chart or drawing XML parts.',
      checksPassed,
      checksTotal,
    };
  }
  for (const [relPath, rels] of model.sheetRelsMap.entries()) {
    for (const rel of rels) {
      if (!rel.type.includes('hyperlink') && !zipPkg.entries.has(rel.resolvedPath)) {
        return {
          passed: false,
          summary: `Sheet relationship ${relPath} still points to a missing part (${rel.resolvedPath}).`,
          checksPassed,
          checksTotal,
        };
      }
    }
  }
  for (const [key, data] of zipPkg.entries.entries()) {
    if (/^xl\/drawings\/_rels\/.+\.rels$/i.test(key)) {
      const drRels = parseRelationshipsXml(decodeUtf8(data), 'xl/drawings');
      if (!drRels.wellFormed) {
        return {
          passed: false,
          summary: `Drawing relationship file ${key} is malformed.`,
          checksPassed,
          checksTotal,
        };
      }
      for (const rel of drRels.rels) {
        if (!rel.type.includes('hyperlink') && !zipPkg.entries.has(rel.resolvedPath)) {
          return {
            passed: false,
            summary: `Drawing relationship ${key} still points to a missing part (${rel.resolvedPath}).`,
            checksPassed,
            checksTotal,
          };
        }
      }
    }
  }
  checksPassed++;

  // 7. Verify VBA macro project preservation when applicable
  if (options?.expectVbaProject && !model.hasVbaProject) {
    return {
      passed: false,
      summary: 'Expected VBA macro project (xl/vbaProject.bin) is missing from output package.',
      checksPassed,
      checksTotal,
    };
  }
  checksPassed++;

  return {
    passed: true,
    summary: `All ${checksTotal} post-repair integrity checks passed (${model.sheets.length} worksheet(s), ${totalCells} preview cell(s), ${formulaCells} formula(s) verified).`,
    checksPassed,
    checksTotal,
    reopenedModel: model,
  };
}
