import {
  OverallRepairStatus,
  PreviewSheet,
  PreviewWorkbook,
  RepairActionLog,
  RepairReport,
} from '../types/repair';
import { DiagnosisResult } from './diagnostics';
import {
  buildPreviewSheetFromParsed,
  decodeUtf8,
  parseCellRef,
  parseRelationshipsXml,
  ParsedWorkbookModel,
} from './ooxmlParser';
import { validateOutputPackage } from './outputValidator';
import {
  attemptChartXmlRecovery,
  attemptSharedStringsRecovery,
  attemptWorkbookXmlRecovery,
  attemptWorksheetXmlRecovery,
  escapeXml,
} from './xmlSafety';
import { writeZipPackage } from './zipAdapter';

const encoder = new TextEncoder();

export interface RepairExecutionResult {
  status: OverallRepairStatus;
  outputBuffer: ArrayBuffer | null;
  preview: PreviewWorkbook;
  beforePreview: PreviewWorkbook;
  report: RepairReport;
}

const MAX_PREVIEW_CELLS_PER_SHEET = 4500;

function capPreviewCells(sheets: PreviewSheet[]): PreviewSheet[] {
  return sheets.map((s) =>
    s.cells.length > MAX_PREVIEW_CELLS_PER_SHEET
      ? {
          ...s,
          cells: s.cells.filter((c) => c.row <= 150 && c.col <= 30).slice(0, MAX_PREVIEW_CELLS_PER_SHEET),
        }
      : s
  );
}

function buildBeforePreview(model: ParsedWorkbookModel): PreviewWorkbook {
  const sheets: PreviewSheet[] = [];
  let totalRecoveredCells = 0;
  const omittedSheets: string[] = [];

  if (model.sheets.length > 0) {
    for (const s of model.sheets) {
      const ws = model.sheetDataMap.get(s.targetPath);
      if (!ws) {
        omittedSheets.push(s.name);
        sheets.push({
          name: s.name,
          partPath: s.targetPath,
          status: 'omitted',
          rowCount: 0,
          colCount: 0,
          cells: [],
          warnings: ['Worksheet target was missing or unreadable before repair.'],
        });
      } else if (!ws.wellFormed) {
        omittedSheets.push(s.name);
        sheets.push({
          name: s.name,
          partPath: s.targetPath,
          status: 'omitted',
          rowCount: 0,
          colCount: 0,
          cells: [],
          warnings: ['Worksheet XML was malformed and could not be parsed before repair.'],
        });
      } else {
        const warnings: string[] = [];
        if (ws.invalidStyleRefs > 0) {
          warnings.push(`${ws.invalidStyleRefs} cell(s) had invalid style references.`);
        }
        if (ws.unresolvedSharedStringRefs > 0) {
          warnings.push(`${ws.unresolvedSharedStringRefs} cell(s) had unresolved shared strings.`);
        }
        totalRecoveredCells += ws.cells.length;
        sheets.push(
          buildPreviewSheetFromParsed(
            s.name,
            s.targetPath,
            ws,
            warnings.length > 0 ? 'partial' : 'recovered',
            warnings
          )
        );
      }
    }
  } else {
    for (const [wsPath, ws] of model.sheetDataMap.entries()) {
      if (!ws.wellFormed) {
        omittedSheets.push(wsPath);
        sheets.push({
          name: wsPath,
          partPath: wsPath,
          status: 'omitted',
          rowCount: 0,
          colCount: 0,
          cells: [],
          warnings: ['Workbook manifest was missing and worksheet XML was malformed before repair.'],
        });
      } else {
        totalRecoveredCells += ws.cells.length;
        sheets.push(buildPreviewSheetFromParsed(wsPath, wsPath, ws, 'partial', []));
      }
    }
  }

  return {
    sheets: capPreviewCells(sheets),
    totalRecoveredCells,
    omittedSheets,
  };
}

function colNumToLetters(col: number): string {
  let n = Math.max(1, col);
  let letters = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters || 'A';
}

function createWorkingEntriesMap(source: Map<string, Uint8Array>): Map<string, Uint8Array> {
  // Copy-on-write map: avoids duplicating untouched 100 MB+ binary/XML buffers upfront
  return new Map(source);
}

function buildOutputFilename(originalFilename: string, extension: string): string {
  const dotIdx = originalFilename.lastIndexOf('.');
  const base = dotIdx > 0 ? originalFilename.slice(0, dotIdx) : originalFilename;
  const safeExt = ['.xlsx', '.xlsm', '.xltx', '.xltm'].includes(extension) ? extension : '.xlsx';
  return `${base}_repaired${safeExt}`;
}

export async function executeRepairPipeline(params: {
  jobId: string;
  fileName: string;
  extension: string;
  detectedFormat: string;
  fileSizeBytes: number;
  entries: Map<string, Uint8Array>;
  model: ParsedWorkbookModel;
  diagnosis: DiagnosisResult;
  onProgress?: (phase: 'Creating working copy' | 'Repairing workbook structure' | 'Recovering worksheets' | 'Validating output') => void;
}): Promise<RepairExecutionResult> {
  const {
    jobId,
    fileName,
    extension,
    detectedFormat,
    fileSizeBytes,
    entries,
    model,
    diagnosis,
    onProgress,
  } = params;

  const actionsLog: RepairActionLog[] = [];
  const omittedItems: string[] = [];
  const warnings: string[] = [];
  const compatibilityCaveats: string[] = [];

  if (model.hasVbaProject) {
    compatibilityCaveats.push(
      'Macro project (xl/vbaProject.bin) was preserved untouched without execution. Test macros in desktop Excel.'
    );
  }
  compatibilityCaveats.push(
    'Formulas are preserved as text with their last cached values; REA does not recalculate formulas in the browser.'
  );

  const beforePreview = buildBeforePreview(model);

  // Critical / unrepairable check
  if (!diagnosis.canRepair) {
    const report = buildReport({
      jobId,
      fileName,
      detectedFormat,
      fileSizeBytes,
      overallStatus: 'unable_to_repair',
      noRepairNeeded: false,
      diagnosis,
      actionsLog,
      recoveredWorksheets: [],
      recoveredCellCount: 0,
      omittedItems: ['Entire workbook (critical structural damage)'],
      warnings: ['No safe usable output could be generated. Keep your original file as a backup.'],
      compatibilityCaveats,
      outputFilename: null,
      validationResult: {
        passed: false,
        summary: 'Repair aborted due to critical package damage.',
        checksPassed: 0,
        checksTotal: 1,
      },
    });

    return {
      status: 'unable_to_repair',
      outputBuffer: null,
      preview: { sheets: [], totalRecoveredCells: 0, omittedSheets: [] },
      beforePreview,
      report,
    };
  }

  onProgress?.('Creating working copy');
  const workingEntries = createWorkingEntriesMap(entries);

  onProgress?.('Repairing workbook structure');

  // If no repair needed (SC-01), skip mutations and validate directly
  if (!diagnosis.noRepairNeeded) {
    // 1. Repair or rebuild workbook.xml if malformed or missing
    if (!model.hasWorkbookXml || !model.workbookXmlWellFormed) {
      const existingWb = model.hasWorkbookXml ? decodeUtf8(workingEntries.get('xl/workbook.xml')!) : '';
      const recoveredWb = existingWb ? attemptWorkbookXmlRecovery(existingWb) : null;

      if (recoveredWb) {
        workingEntries.set('xl/workbook.xml', encoder.encode(recoveredWb));
        actionsLog.push({
          ruleId: 'REPAIR_WORKBOOK_XML',
          part: 'xl/workbook.xml',
          description: 'Reconstructed malformed workbook manifest from unambiguous sheet entries.',
          outcome: 'applied',
          detail: 'Preserved original sheet names and relationship IDs.',
        });
      } else if (model.sheetDataMap.size > 0) {
        // Build minimal workbook.xml + workbook.xml.rels from discovered worksheets
        const discoveredSheets = Array.from(model.sheetDataMap.keys()).sort();
        const sheetTags = discoveredSheets.map((_wsPath, idx) => {
          const rId = `rId${idx + 1}`;
          return `<sheet name="RecoveredSheet${idx + 1}" sheetId="${idx + 1}" r:id="${rId}"/>`;
        });
        const relTags = discoveredSheets.map((wsPath, idx) => {
          const relTarget = wsPath.startsWith('xl/') ? wsPath.slice(3) : wsPath;
          return `<Relationship Id="rId${idx + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="${escapeXml(relTarget)}"/>`;
        });

        workingEntries.set(
          'xl/workbook.xml',
          encoder.encode(
            `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheetTags.join('')}</sheets></workbook>`
          )
        );
        workingEntries.set(
          'xl/_rels/workbook.xml.rels',
          encoder.encode(
            `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relTags.join('')}</Relationships>`
          )
        );
        actionsLog.push({
          ruleId: 'REBUILD_MINIMAL_WORKBOOK',
          part: 'xl/workbook.xml',
          description: 'Rebuilt minimal workbook manifest and relationships from discovered worksheets.',
          outcome: 'applied',
          detail: `Recovered ${discoveredSheets.length} worksheet reference(s).`,
        });
      }
    }

    // 1b. Rebuild xl/_rels/workbook.xml.rels if missing or malformed while workbook.xml exists
    if (
      workingEntries.has('xl/workbook.xml') &&
      (!model.hasWorkbookRels || !model.workbookRelsWellFormed)
    ) {
      const wsFiles = Array.from(workingEntries.keys())
        .filter((k) => /^xl\/worksheets\/[^/]+\.xml$/i.test(k))
        .sort();
      const relEntries: string[] = [];

      if (model.sheets.length > 0) {
        model.sheets.forEach((s, idx) => {
          const fallbackPath = wsFiles[idx] ?? `xl/worksheets/sheet${idx + 1}.xml`;
          const targetPath = workingEntries.has(s.targetPath) ? s.targetPath : fallbackPath;
          if (workingEntries.has(targetPath)) {
            const relTarget = targetPath.startsWith('xl/') ? targetPath.slice(3) : targetPath;
            const rId = s.rId || `rId${idx + 1}`;
            relEntries.push(
              `<Relationship Id="${escapeXml(rId)}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="${escapeXml(relTarget)}"/>`
            );
          }
        });
      } else {
        wsFiles.forEach((wsPath, idx) => {
          const relTarget = wsPath.startsWith('xl/') ? wsPath.slice(3) : wsPath;
          relEntries.push(
            `<Relationship Id="rId${idx + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="${escapeXml(relTarget)}"/>`
          );
        });
      }

      let nextId = relEntries.length + 10;
      if (workingEntries.has('xl/styles.xml')) {
        relEntries.push(
          `<Relationship Id="rId${nextId++}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`
        );
      }
      if (workingEntries.has('xl/sharedStrings.xml')) {
        relEntries.push(
          `<Relationship Id="rId${nextId++}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>`
        );
      }
      if (workingEntries.has('xl/vbaProject.bin')) {
        relEntries.push(
          `<Relationship Id="rId${nextId++}" Type="http://schemas.microsoft.com/office/2006/relationships/vbaProject" Target="vbaProject.bin"/>`
        );
      }

      workingEntries.set(
        'xl/_rels/workbook.xml.rels',
        encoder.encode(
          `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relEntries.join('')}</Relationships>`
        )
      );
      actionsLog.push({
        ruleId: 'REBUILD_WORKBOOK_RELS',
        part: 'xl/_rels/workbook.xml.rels',
        description: 'Reconstructed missing or malformed workbook relationships.',
        outcome: 'applied',
        detail: `Restored ${relEntries.length} relationship(s) while preserving sheet IDs.`,
      });
    }

    // 2. Ensure [Content_Types].xml and _rels/.rels exist (for truncated ZIPs)
    if (!workingEntries.has('_rels/.rels')) {
      workingEntries.set(
        '_rels/.rels',
        encoder.encode(
          '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'
        )
      );
      actionsLog.push({
        ruleId: 'REBUILD_ROOT_RELS',
        part: '_rels/.rels',
        description: 'Restored missing root package relationships.',
        outcome: 'applied',
        detail: 'Linked package root to xl/workbook.xml.',
      });
    }

    if (!workingEntries.has('[Content_Types].xml')) {
      const sheetOverrides = Array.from(workingEntries.keys())
        .filter((k) => /^xl\/worksheets\/[^/]+\.xml$/i.test(k))
        .map(
          (k) =>
            `<Override PartName="/${k}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
        );
      if (workingEntries.has('xl/styles.xml')) {
        sheetOverrides.push(
          '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
        );
      }
      if (workingEntries.has('xl/sharedStrings.xml')) {
        sheetOverrides.push(
          '<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>'
        );
      }
      const mainContentType =
        extension === '.xlsm'
          ? 'application/vnd.ms-excel.sheet.macroEnabled.main+xml'
          : extension === '.xltx'
          ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.template.main+xml'
          : extension === '.xltm'
          ? 'application/vnd.ms-excel.template.macroEnabled.main+xml'
          : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml';
      const vbaDefault = workingEntries.has('xl/vbaProject.bin')
        ? '<Default Extension="bin" ContentType="application/vnd.ms-office.vbaProject"/>'
        : '';
      const ctXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${vbaDefault}<Override PartName="/xl/workbook.xml" ContentType="${mainContentType}"/>${sheetOverrides.join('')}</Types>`;
      workingEntries.set('[Content_Types].xml', encoder.encode(ctXml));
      actionsLog.push({
        ruleId: 'REBUILD_CONTENT_TYPES',
        part: '[Content_Types].xml',
        description: 'Restored missing package content types manifest.',
        outcome: 'applied',
        detail: 'Registered workbook and recovered worksheet XML parts.',
      });
    }

    // 3. Handle corrupt sharedStrings.xml (attempt recovery before omitting)
    if (model.hasSharedStrings && !model.sharedStringsWellFormed) {
      const rawSs = decodeUtf8(workingEntries.get('xl/sharedStrings.xml')!);
      const ssRec = attemptSharedStringsRecovery(rawSs);
      if (ssRec.recoveredXml && ssRec.recoveredCount > 0) {
        workingEntries.set('xl/sharedStrings.xml', encoder.encode(ssRec.recoveredXml));
        if (ssRec.omittedCount > 0) {
          omittedItems.push(`${ssRec.omittedCount} damaged shared string entry(ies)`);
          warnings.push(
            `Shared text table was partially damaged; recovered ${ssRec.recoveredCount} string(s) and omitted ${ssRec.omittedCount} damaged entry(ies).`
          );
        }
        actionsLog.push({
          ruleId: 'RECOVER_SHARED_STRINGS',
          part: 'xl/sharedStrings.xml',
          description: `Recovered ${ssRec.recoveredCount} intact shared string(s) from malformed sharedStrings.xml.`,
          outcome: 'applied',
          detail: ssRec.omittedCount > 0 ? `Omitted ${ssRec.omittedCount} damaged entry(ies).` : 'All intact entries preserved.',
        });
      } else {
        workingEntries.delete('xl/sharedStrings.xml');
        omittedItems.push('xl/sharedStrings.xml (corrupt shared text table)');
        warnings.push(
          'The shared text table was damaged and omitted. Numeric cells and inline strings remain intact; affected text cells are flagged.'
        );
        actionsLog.push({
          ruleId: 'OMIT_CORRUPT_SHARED_STRINGS',
          part: 'xl/sharedStrings.xml',
          description: 'Removed unreadable sharedStrings.xml to allow workbook recovery.',
          outcome: 'applied',
          detail: 'Unresolved shared-string cells are flagged in preview and report.',
        });
      }
    }

    // 4. Handle corrupt styles.xml
    const stylesReplaced = model.hasStyles && !model.stylesWellFormed;
    if (stylesReplaced) {
      const minimalStyles =
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="1"><fill><patternFill patternType="none"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellXfs></styleSheet>';
      workingEntries.set('xl/styles.xml', encoder.encode(minimalStyles));
      warnings.push('Workbook styles were damaged and replaced with a safe default style.');
      actionsLog.push({
        ruleId: 'FALLBACK_DEFAULT_STYLES',
        part: 'xl/styles.xml',
        description: 'Replaced damaged styles.xml with a minimal valid default style table.',
        outcome: 'applied',
        detail: 'All cell values and formulas preserved.',
      });
    }

    // 5. Handle broken chart/drawing parts and sheet/drawing relationships
    const removedCharts = new Set<string>();
    for (const brokenChart of model.brokenChartParts) {
      const rawChart = workingEntries.has(brokenChart)
        ? decodeUtf8(workingEntries.get(brokenChart)!)
        : '';
      const chartRec = rawChart ? attemptChartXmlRecovery(rawChart) : { recoveredXml: null, recoveredSeries: 0 };
      if (chartRec.recoveredXml) {
        workingEntries.set(brokenChart, encoder.encode(chartRec.recoveredXml));
        actionsLog.push({
          ruleId: 'RECOVER_CHART_XML',
          part: brokenChart,
          description: `Recovered malformed chart XML (${chartRec.recoveredSeries} series preserved).`,
          outcome: 'applied',
          detail: 'Chart and worksheet data preserved.',
        });
      } else {
        workingEntries.delete(brokenChart);
        removedCharts.add(brokenChart);
        omittedItems.push(`${brokenChart} (damaged chart)`);
        warnings.push(`Chart part (${brokenChart}) was damaged and omitted so worksheet data could be recovered.`);
        actionsLog.push({
          ruleId: 'OMIT_BROKEN_CHART',
          part: brokenChart,
          description: 'Removed unrecoverable chart XML part.',
          outcome: 'applied',
          detail: 'Worksheet data preserved.',
        });
      }
    }

    // Prune dangling chart relationships from drawing rels when a chart was omitted
    if (removedCharts.size > 0) {
      for (const [key, data] of Array.from(workingEntries.entries())) {
        if (!/^xl\/drawings\/_rels\/.+\.rels$/i.test(key)) continue;
        const parsed = parseRelationshipsXml(decodeUtf8(data), 'xl/drawings');
        if (!parsed.wellFormed) continue;
        const validRels = parsed.rels.filter((r) => !removedCharts.has(r.resolvedPath));
        if (validRels.length < parsed.rels.length) {
          const removedIds = new Set(
            parsed.rels.filter((r) => removedCharts.has(r.resolvedPath)).map((r) => r.id)
          );
          if (validRels.length === 0) {
            workingEntries.delete(key);
          } else {
            const relXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${validRels
              .map(
                (r) =>
                  `<Relationship Id="${escapeXml(r.id)}" Type="${escapeXml(r.type)}" Target="${escapeXml(r.target)}"/>`
              )
              .join('')}</Relationships>`;
            workingEntries.set(key, encoder.encode(relXml));
          }

          // Remove matching anchor referencing the omitted chart from the drawing XML
          const drawingName = key.replace('xl/drawings/_rels/', '').replace('.rels', '');
          const drawingPath = `xl/drawings/${drawingName}`;
          if (workingEntries.has(drawingPath)) {
            let drXml = decodeUtf8(workingEntries.get(drawingPath)!);
            for (const rId of removedIds) {
              const anchorRe = new RegExp(
                `<(?:[a-zA-Z0-9_-]+:)?(?:oneCellAnchor|twoCellAnchor|absoluteAnchor)\\b[^>]*>[\\s\\S]*?r:id=["']${rId}["'][\\s\\S]*?<\\/(?:[a-zA-Z0-9_-]+:)?(?:oneCellAnchor|twoCellAnchor|absoluteAnchor)>`,
                'g'
              );
              drXml = drXml.replace(anchorRe, '');
            }
            workingEntries.set(drawingPath, encoder.encode(drXml));
          }
        }
      }
    }

    for (const brokenDrawing of model.brokenDrawingParts) {
      workingEntries.delete(brokenDrawing);
      omittedItems.push(`${brokenDrawing} (damaged drawing)`);
      warnings.push(`Drawing part (${brokenDrawing}) was damaged and omitted.`);
      actionsLog.push({
        ruleId: 'OMIT_BROKEN_DRAWING',
        part: brokenDrawing,
        description: 'Removed damaged drawing XML part.',
        outcome: 'applied',
        detail: 'Worksheet data preserved.',
      });
    }

    // Prune broken relationships from sheet rels
    for (const [relPath, rels] of model.sheetRelsMap.entries()) {
      const validRels = rels.filter(
        (r) => r.type.includes('hyperlink') || workingEntries.has(r.resolvedPath)
      );
      if (validRels.length < rels.length) {
        const removedCount = rels.length - validRels.length;
        const removedIds = new Set(
          rels.filter((r) => !validRels.includes(r)).map((r) => r.id)
        );
        if (validRels.length === 0) {
          workingEntries.delete(relPath);
        } else {
          const relXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${validRels
            .map(
              (r) =>
                `<Relationship Id="${escapeXml(r.id)}" Type="${escapeXml(r.type)}" Target="${escapeXml(r.target)}"/>`
            )
            .join('')}</Relationships>`;
          workingEntries.set(relPath, encoder.encode(relXml));
        }

        // Also remove <drawing r:id="..."/> references from the corresponding worksheet
        const wsName = relPath.replace('xl/worksheets/_rels/', '').replace('.rels', '');
        const wsPath = `xl/worksheets/${wsName}`;
        if (workingEntries.has(wsPath)) {
          let wsXml = decodeUtf8(workingEntries.get(wsPath)!);
          for (const rId of removedIds) {
            const drawingTagRe = new RegExp(`<drawing\\b[^>]*r:id=["']${rId}["'][^>]*/>`, 'g');
            wsXml = wsXml.replace(drawingTagRe, '');
          }
          workingEntries.set(wsPath, encoder.encode(wsXml));
        }

        omittedItems.push(`Broken chart/drawing relationship(s) in ${wsName}`);
        warnings.push(
          `Removed ${removedCount} broken drawing/chart relationship(s) from ${wsName} while preserving all sheet data.`
        );
        actionsLog.push({
          ruleId: 'PRUNE_BROKEN_SHEET_RELS',
          part: relPath,
          description: `Pruned ${removedCount} broken relationship(s) pointing to missing or damaged parts.`,
          outcome: 'applied',
          detail: 'Cleaned corresponding <drawing> references in worksheet XML.',
        });
      }
    }

    onProgress?.('Recovering worksheets');

    // 6. Recover malformed worksheets & fix invalid style indices
    const unrecoverableSheets = new Set<string>();

    for (const [wsPath, wsData] of model.sheetDataMap.entries()) {
      const sheetMeta = model.sheets.find((s) => s.targetPath === wsPath);
      const sheetLabel = sheetMeta ? sheetMeta.name : wsPath;

      if (!wsData.wellFormed) {
        if (wsData.securityIssue) {
          unrecoverableSheets.add(wsPath);
          workingEntries.delete(wsPath);
          omittedItems.push(`Sheet "${sheetLabel}" (blocked by XML safety rules)`);
          warnings.push(
            `Sheet "${sheetLabel}" was blocked by XML safety rules and omitted so other sheets could be recovered.`
          );
          actionsLog.push({
            ruleId: 'ISOLATE_UNSAFE_WORKSHEET',
            part: wsPath,
            description: `Isolated unsafe worksheet "${sheetLabel}" to preserve remaining sheets.`,
            outcome: 'applied',
            detail: wsData.securityIssue,
          });
          continue;
        }
        const rawXml = decodeUtf8(workingEntries.get(wsPath)!);
        const rec = attemptWorksheetXmlRecovery(rawXml);

        if (rec.recoveredXml && rec.recoveredRows > 0) {
          let recoveredWsXml = rec.recoveredXml;
          const effectiveStyleCount = stylesReplaced ? 1 : model.styleCount;
          const maxValidStyle = stylesReplaced ? 0 : Math.max(0, model.styleCount - 1);
          recoveredWsXml = recoveredWsXml.replace(
            /(<c\b[^>]*?\s)s=(["'])(-?\d+)\2/g,
            (full, prefix, quote, idxStr) => {
              const idx = parseInt(idxStr, 10);
              if (idx < 0 || idx > maxValidStyle || effectiveStyleCount === 0) {
                return `${prefix}s=${quote}0${quote}`;
              }
              return full;
            }
          );
          workingEntries.set(wsPath, encoder.encode(recoveredWsXml));
          warnings.push(
            `Sheet "${sheetLabel}" had malformed XML; recovered ${rec.recoveredRows} valid row(s) and isolated ${rec.omittedFragments} damaged fragment(s).`
          );
          if (rec.omittedFragments > 0) {
            omittedItems.push(`${rec.omittedFragments} malformed row fragment(s) in "${sheetLabel}"`);
          }
          actionsLog.push({
            ruleId: 'RECOVER_WORKSHEET_ROWS',
            part: wsPath,
            description: `Extracted ${rec.recoveredRows} intact row(s) from malformed worksheet XML.`,
            outcome: 'applied',
            detail: `Omitted ${rec.omittedFragments} damaged XML fragment(s).`,
          });
        } else {
          unrecoverableSheets.add(wsPath);
          workingEntries.delete(wsPath);
          omittedItems.push(`Sheet "${sheetLabel}" (unrecoverable malformed XML)`);
          warnings.push(
            `Sheet "${sheetLabel}" could not be safely parsed and was isolated/omitted so other sheets could be recovered.`
          );
          actionsLog.push({
            ruleId: 'ISOLATE_BROKEN_WORKSHEET',
            part: wsPath,
            description: `Isolated unrecoverable worksheet "${sheetLabel}" to preserve remaining sheets.`,
            outcome: 'applied',
            detail: 'Remaining sheets kept with their original names.',
          });
        }
      } else if (
        wsData.wellFormed &&
        (wsData.invalidStyleRefs > 0 ||
          wsData.invalidCellRefs > 0 ||
          stylesReplaced ||
          wsData.hasBloatedDimension)
      ) {
        let wsXml = decodeUtf8(workingEntries.get(wsPath)!);
        let modifiedSheet = false;

        if (wsData.invalidStyleRefs > 0 || stylesReplaced) {
          const maxValidStyle = stylesReplaced ? 0 : Math.max(0, model.styleCount - 1);
          const effectiveStyleCount = stylesReplaced ? 1 : model.styleCount;
          wsXml = wsXml.replace(/(<c\b[^>]*?\s)s=(["'])(-?\d+)\2/g, (full, prefix, quote, idxStr) => {
            const idx = parseInt(idxStr, 10);
            if (idx < 0 || idx > maxValidStyle || effectiveStyleCount === 0) {
              return `${prefix}s=${quote}0${quote}`;
            }
            return full;
          });
          modifiedSheet = true;
          actionsLog.push({
            ruleId: 'MAP_INVALID_STYLE_TO_DEFAULT',
            part: wsPath,
            description: `Mapped invalid style index reference(s) in "${sheetLabel}" to default style (0).`,
            outcome: 'applied',
            detail: 'All cell values and formulas preserved.',
          });
        }

        if (wsData.invalidCellRefs > 0) {
          let rowCounter = 0;
          wsXml = wsXml.replace(/<row\b([^>]*)>([\s\S]*?)<\/row>/g, (_rowFull, rowAttrs: string, rowBody: string) => {
            const rMatch = /\br=["'](\d+)["']/.exec(rowAttrs);
            rowCounter = rMatch ? parseInt(rMatch[1], 10) : rowCounter + 1;
            const safeRow = Math.min(1048576, Math.max(1, rowCounter));
            let colCounter = 0;
            const fixedBody = rowBody.replace(/(<c\b[^>]*?\s)r=(["'])([^"']*)\2/g, (cFull, prefix: string, q: string, refVal: string) => {
              colCounter++;
              if (parseCellRef(refVal)) return cFull;
              const safeCol = Math.min(16384, Math.max(1, colCounter));
              return `${prefix}r=${q}${colNumToLetters(safeCol)}${safeRow}${q}`;
            });
            return `<row${rowAttrs}>${fixedBody}</row>`;
          });
          modifiedSheet = true;
          actionsLog.push({
            ruleId: 'NORMALIZE_INVALID_CELL_REFS',
            part: wsPath,
            description: `Normalized ${wsData.invalidCellRefs} invalid cell reference(s) in "${sheetLabel}".`,
            outcome: 'applied',
            detail: 'Assigned valid A1-style coordinates within Excel bounds.',
          });
        }

        if (wsData.hasBloatedDimension) {
          const tightEnd = `${colNumToLetters(Math.max(1, wsData.colCount))}${Math.max(1, wsData.rowCount)}`;
          wsXml = wsXml.replace(
            /<(?:[a-zA-Z0-9_-]+:)?dimension\b[^>]*ref="[^"]*"[^>]*\/?>/,
            `<dimension ref="A1:${tightEnd}"/>`
          );
          // Strip completely empty self-closing <row .../> tags that bloat Excel memory
          wsXml = wsXml.replace(/<(?:[a-zA-Z0-9_-]+:)?row\b[^>]*\/>/g, '');
          modifiedSheet = true;
          actionsLog.push({
            ruleId: 'TRIM_BLOATED_SHEET_DIMENSION',
            part: wsPath,
            description: `Trimmed oversized sheet dimension (${wsData.dimensionRef}) in "${sheetLabel}" to A1:${tightEnd}.`,
            outcome: 'applied',
            detail: 'Prevents Excel out-of-memory errors from empty trailing range formatting.',
          });
        }

        if (modifiedSheet) {
          workingEntries.set(wsPath, encoder.encode(wsXml));
        }
      }
    }

    // 7. Remove missing or unrecoverable sheets from workbook.xml so Excel doesn't reject the package
    const missingSheetPaths = new Set<string>(unrecoverableSheets);
    for (const s of model.sheets) {
      if (!workingEntries.has(s.targetPath)) {
        missingSheetPaths.add(s.targetPath);
        if (!unrecoverableSheets.has(s.targetPath)) {
          omittedItems.push(`Sheet "${s.name}" (missing worksheet file ${s.targetPath})`);
          warnings.push(`Sheet "${s.name}" pointed to a missing file and was omitted; other sheets were preserved.`);
        }
      }
    }

    if (missingSheetPaths.size > 0 && workingEntries.has('xl/workbook.xml')) {
      const remainingSheets = model.sheets.filter((s) => !missingSheetPaths.has(s.targetPath));
      if (remainingSheets.length > 0) {
        let wbXml = decodeUtf8(workingEntries.get('xl/workbook.xml')!);
        let wbRelsXml = workingEntries.has('xl/_rels/workbook.xml.rels')
          ? decodeUtf8(workingEntries.get('xl/_rels/workbook.xml.rels')!)
          : null;
        let ctXml = workingEntries.has('[Content_Types].xml')
          ? decodeUtf8(workingEntries.get('[Content_Types].xml')!)
          : null;

        for (const s of model.sheets) {
          if (missingSheetPaths.has(s.targetPath)) {
            const sheetTagRe = new RegExp(`<(?:[a-zA-Z0-9_-]+:)?sheet\\b[^>]*r:id=["']${s.rId}["'][^>]*/?>`, 'g');
            wbXml = wbXml.replace(sheetTagRe, '');
            if (wbRelsXml && s.rId) {
              const relTagRe = new RegExp(`<Relationship\\b[^>]*Id=["']${s.rId}["'][^>]*/?>`, 'g');
              wbRelsXml = wbRelsXml.replace(relTagRe, '');
            }
            if (ctXml) {
              const ctPart = s.targetPath.startsWith('/') ? s.targetPath : `/${s.targetPath}`;
              const escapedPart = ctPart.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
              ctXml = ctXml.replace(new RegExp(`<Override\\b[^>]*PartName=["']${escapedPart}["'][^>]*/?>`, 'gi'), '');
            }
          }
        }
        workingEntries.set('xl/workbook.xml', encoder.encode(wbXml));
        if (wbRelsXml !== null) {
          workingEntries.set('xl/_rels/workbook.xml.rels', encoder.encode(wbRelsXml));
        }
        if (ctXml !== null) {
          workingEntries.set('[Content_Types].xml', encoder.encode(ctXml));
        }
        actionsLog.push({
          ruleId: 'PRUNE_MISSING_SHEETS_FROM_WORKBOOK',
          part: 'xl/workbook.xml',
          description: `Removed ${missingSheetPaths.size} unrecoverable/missing sheet reference(s) from workbook manifest.`,
          outcome: 'applied',
          detail: 'Preserved original names of all remaining sheets and cleaned dangling relationships.',
        });
      }
    }
    // 8. Prune stale xl/calcChain.xml when repairs occurred so Excel rebuilds calculation chain cleanly
    if (workingEntries.has('xl/calcChain.xml') && actionsLog.length > 0) {
      workingEntries.delete('xl/calcChain.xml');
      if (workingEntries.has('[Content_Types].xml')) {
        const ct = decodeUtf8(workingEntries.get('[Content_Types].xml')!).replace(
          /<Override\b[^>]*PartName="\/xl\/calcChain\.xml"[^>]*\/?>/gi,
          ''
        );
        workingEntries.set('[Content_Types].xml', encoder.encode(ct));
      }
      if (workingEntries.has('xl/_rels/workbook.xml.rels')) {
        const rels = decodeUtf8(workingEntries.get('xl/_rels/workbook.xml.rels')!).replace(
          /<Relationship\b[^>]*Target="calcChain\.xml"[^>]*\/?>/gi,
          ''
        );
        workingEntries.set('xl/_rels/workbook.xml.rels', encoder.encode(rels));
      }
      actionsLog.push({
        ruleId: 'PRUNE_STALE_CALC_CHAIN',
        part: 'xl/calcChain.xml',
        description: 'Removed stale calculation chain cache so Excel rebuilds formulas cleanly on open.',
        outcome: 'applied',
        detail: 'All formulas and cached values preserved.',
      });
    }
  }

  onProgress?.('Validating output');

  // Serialize working copy and reopen to validate
  const outputBuffer = await writeZipPackage(workingEntries);
  // Release workingEntries references before reopening outputBuffer for validation
  workingEntries.clear();

  const validation = await validateOutputPackage(outputBuffer, {
    expectVbaProject: model.hasVbaProject,
  });
  const reportValidation: RepairReport['validationResult'] = {
    passed: validation.passed,
    summary: validation.summary,
    checksPassed: validation.checksPassed,
    checksTotal: validation.checksTotal,
  };

  if (!validation.passed || !validation.reopenedModel) {
    // Discard invalid output! Never produce a download link for an invalid output.
    const report = buildReport({
      jobId,
      fileName,
      detectedFormat,
      fileSizeBytes,
      overallStatus: 'failed',
      noRepairNeeded: false,
      diagnosis,
      actionsLog,
      recoveredWorksheets: [],
      recoveredCellCount: 0,
      omittedItems,
      warnings: [...warnings, `Post-repair output validation failed: ${validation.summary}`],
      compatibilityCaveats,
      outputFilename: null,
      validationResult: reportValidation,
    });

    return {
      status: 'failed',
      outputBuffer: null,
      preview: { sheets: [], totalRecoveredCells: 0, omittedSheets: [] },
      beforePreview,
      report,
    };
  }

  // Reuse reopened validated model to build accurate preview without a duplicate decompression pass
  const finalModel = validation.reopenedModel;

  const previewSheets: PreviewSheet[] = [];
  let totalRecoveredCells = 0;

  for (const sheetRef of finalModel.sheets) {
    const wsData = finalModel.sheetDataMap.get(sheetRef.targetPath);
    const sheetWarnings: string[] = [];
    if (wsData?.unresolvedSharedStringRefs) {
      sheetWarnings.push(`${wsData.unresolvedSharedStringRefs} cell(s) have unresolved shared strings.`);
    }
    if (wsData?.formulaErrors.length) {
      sheetWarnings.push(`${wsData.formulaErrors.length} formula cell(s) contain #REF! or error values.`);
    }

    const status: PreviewSheet['status'] =
      sheetWarnings.length > 0 ? 'partial' : 'recovered';
    const previewSheet = buildPreviewSheetFromParsed(
      sheetRef.name,
      sheetRef.targetPath,
      wsData,
      status,
      sheetWarnings
    );
    previewSheets.push(previewSheet);
    totalRecoveredCells += previewSheet.cells.length;
  }

  // Determine overall status
  const hasCorruptZipEntries = diagnosis.findings.some(
    (f) => f.code === 'ZIP_TRUNCATED_ARCHIVE' && !f.evidence?.includes('corrupt_entries=0')
  );
  if (hasCorruptZipEntries && warnings.length === 0) {
    warnings.push('The original ZIP archive was truncated; recovered intact parts into a valid package.');
  }

  let overallStatus: OverallRepairStatus = 'repaired';
  if (diagnosis.noRepairNeeded) {
    overallStatus = 'no_repair_needed';
  } else if (
    hasCorruptZipEntries ||
    omittedItems.length > 0 ||
    warnings.length > 0 ||
    previewSheets.some((s) => s.status === 'partial')
  ) {
    overallStatus = 'partially_recovered';
  }

  const outputFilename = buildOutputFilename(fileName, extension);

  const report = buildReport({
    jobId,
    fileName,
    detectedFormat,
    fileSizeBytes,
    overallStatus,
    noRepairNeeded: diagnosis.noRepairNeeded,
    diagnosis,
    actionsLog,
    recoveredWorksheets: previewSheets.map((s) => s.name),
    recoveredCellCount: totalRecoveredCells,
    omittedItems,
    warnings,
    compatibilityCaveats,
    outputFilename,
    validationResult: reportValidation,
  });

  return {
    status: overallStatus,
    outputBuffer,
    preview: {
      sheets: capPreviewCells(previewSheets),
      totalRecoveredCells,
      omittedSheets: omittedItems,
    },
    beforePreview,
    report,
  };
}

function buildReport(params: {
  jobId: string;
  fileName: string;
  detectedFormat: string;
  fileSizeBytes: number;
  overallStatus: OverallRepairStatus;
  noRepairNeeded: boolean;
  diagnosis: DiagnosisResult;
  actionsLog: RepairActionLog[];
  recoveredWorksheets: string[];
  recoveredCellCount: number;
  omittedItems: string[];
  warnings: string[];
  compatibilityCaveats: string[];
  outputFilename: string | null;
  validationResult: RepairReport['validationResult'];
}): RepairReport {
  return {
    schemaVersion: '1.0',
    jobId: params.jobId,
    originalFilename: params.fileName,
    detectedFormat: params.detectedFormat,
    fileSizeBytes: params.fileSizeBytes,
    scanTimestamp: new Date().toISOString(),
    overallStatus: params.overallStatus,
    noRepairNeeded: params.noRepairNeeded,
    issuesFound: params.diagnosis.findings,
    severityCounts: params.diagnosis.severityCounts,
    componentsAffected: params.diagnosis.componentsAffected,
    repairActionsAttempted: params.actionsLog,
    recoveredWorksheets: params.recoveredWorksheets,
    recoveredCellCount: params.recoveredCellCount,
    omittedItems: params.omittedItems,
    warnings: params.warnings,
    compatibilityCaveats: params.compatibilityCaveats,
    outputFilename: params.outputFilename,
    validationResult: params.validationResult,
  };
}
