import { DiagnosticRecord, SeverityCounts } from '../types/repair';
import { ParsedWorkbookModel } from './ooxmlParser';
import { ZipPackage } from './zipAdapter';

export interface DiagnosisResult {
  findings: DiagnosticRecord[];
  severityCounts: SeverityCounts;
  componentsAffected: string[];
  canRepair: boolean;
  noRepairNeeded: boolean;
  summaryMessage: string;
}

export function runDiagnostics(zipPkg: ZipPackage, model: ParsedWorkbookModel): DiagnosisResult {
  const findings: DiagnosticRecord[] = [];

  // 1. Security / ZIP corruption checks
  if (zipPkg.securityRejection) {
    findings.push({
      code: zipPkg.securityRejection.code,
      severity: 'critical',
      component: 'ZIP security',
      part: '<package>',
      message: zipPkg.securityRejection.message,
      repairable: false,
      action: 'reject_package',
      evidence: zipPkg.securityRejection.code,
    });
  }

  if (zipPkg.isTruncated) {
    findings.push({
      code: 'ZIP_TRUNCATED_ARCHIVE',
      severity: zipPkg.entries.size > 0 ? 'high' : 'critical',
      component: 'Workbook archive',
      part: '<package>',
      message:
        zipPkg.entries.size > 0
          ? 'The workbook ZIP archive appears truncated, but some internal parts could still be read.'
          : 'The workbook ZIP archive is truncated or unreadable and no intact entries could be extracted.',
      repairable: zipPkg.entries.size > 0,
      action: zipPkg.entries.size > 0 ? 'recover_intact_entries' : 'stop_safely',
      evidence: zipPkg.diagnosticDetail
        ? `${zipPkg.diagnosticDetail}, corrupt_entries=${zipPkg.corruptEntries.length}, recovered_entries=${zipPkg.entries.size}`
        : `corrupt_entries=${zipPkg.corruptEntries.length}, recovered_entries=${zipPkg.entries.size}`,
    });
  }

  // 2. Workbook manifest & XML checks
  if (!model.hasWorkbookXml) {
    findings.push({
      code: 'OOXML_WORKBOOK_MISSING',
      severity: model.sheetDataMap.size > 0 ? 'high' : 'critical',
      component: 'Workbook structure',
      part: 'xl/workbook.xml',
      message: 'The main workbook manifest (workbook.xml) is missing.',
      repairable: model.sheetDataMap.size > 0,
      action: model.sheetDataMap.size > 0 ? 'rebuild_minimal_workbook' : 'stop_safely',
      evidence: 'xl/workbook.xml not found in package',
    });
  } else if (!model.workbookXmlWellFormed) {
    findings.push({
      code: 'OOXML_WORKBOOK_MALFORMED',
      severity: 'high',
      component: 'Workbook structure',
      part: 'xl/workbook.xml',
      message: model.workbookXmlSecurityIssue
        ? `Workbook manifest rejected by XML safety check: ${model.workbookXmlSecurityIssue}`
        : 'The main workbook manifest contains malformed XML.',
      repairable: !model.workbookXmlSecurityIssue,
      action: 'reconstruct_workbook_xml',
      evidence: model.workbookXmlSecurityIssue ?? 'XML well-formedness check failed',
    });
  }

  // 3. Workbook relationships
  if (model.hasWorkbookXml && !model.hasWorkbookRels) {
    findings.push({
      code: 'OOXML_WORKBOOK_RELS_MISSING',
      severity: 'high',
      component: 'Workbook relationships',
      part: 'xl/_rels/workbook.xml.rels',
      message: 'Workbook relationship definitions are missing.',
      repairable: model.sheetDataMap.size > 0,
      action: 'rebuild_workbook_rels',
      evidence: 'xl/_rels/workbook.xml.rels not found',
    });
  } else if (model.hasWorkbookRels && !model.workbookRelsWellFormed) {
    findings.push({
      code: 'OOXML_WORKBOOK_RELS_MALFORMED',
      severity: 'high',
      component: 'Workbook relationships',
      part: 'xl/_rels/workbook.xml.rels',
      message: 'Workbook relationship XML is malformed.',
      repairable: model.sheetDataMap.size > 0,
      action: 'rebuild_workbook_rels',
      evidence: 'Relationships XML failed validation',
    });
  }

  // Check broken sheet relationship targets
  for (const sheet of model.sheets) {
    if (!model.allEntries.has(sheet.targetPath)) {
      findings.push({
        code: 'OOXML_REL_TARGET_MISSING',
        severity: 'high',
        component: `Worksheet "${sheet.name}"`,
        part: sheet.targetPath,
        message: `Sheet "${sheet.name}" points to a missing worksheet file (${sheet.targetPath}).`,
        repairable: false,
        action: 'recover_other_sheets',
        evidence: 'relationship target not found in archive',
      });
    }
  }

  // 4. Shared strings
  if (model.hasSharedStrings && !model.sharedStringsWellFormed) {
    findings.push({
      code: 'OOXML_SHARED_STRINGS_CORRUPT',
      severity: 'high',
      component: 'Shared text table',
      part: 'xl/sharedStrings.xml',
      message: 'The shared text table is damaged. Numeric values and inline text can still be recovered.',
      repairable: true,
      action: 'recover_without_broken_strings',
      evidence: 'xl/sharedStrings.xml failed XML validation',
    });
  }

  // 5. Styles
  if (model.hasStyles && !model.stylesWellFormed) {
    findings.push({
      code: 'OOXML_STYLES_CORRUPT',
      severity: 'medium',
      component: 'Formatting & styles',
      part: 'xl/styles.xml',
      message: 'The workbook styles table is damaged. Cell values will be preserved with default formatting.',
      repairable: true,
      action: 'fallback_default_styles',
      evidence: 'xl/styles.xml failed XML validation',
    });
  }

  // 6. Worksheets
  for (const [wsPath, wsData] of model.sheetDataMap.entries()) {
    const sheetMeta = model.sheets.find((s) => s.targetPath === wsPath);
    const label = sheetMeta ? `Sheet "${sheetMeta.name}"` : wsPath;

    if (!wsData.wellFormed) {
      findings.push({
        code: 'OOXML_WORKSHEET_MALFORMED',
        severity: 'high',
        component: label,
        part: wsPath,
        message: wsData.securityIssue
          ? `${label} was blocked by XML safety rules: ${wsData.securityIssue}`
          : `${label} contains malformed XML and could not be parsed cleanly.`,
        repairable: !wsData.securityIssue,
        action: 'recover_valid_rows_or_isolate_sheet',
        evidence: wsData.validationError ?? wsData.securityIssue ?? 'malformed worksheet XML',
      });
    } else {
      if (wsData.hasBloatedDimension) {
        findings.push({
          code: 'OOXML_BLOATED_DIMENSION',
          severity: 'medium',
          component: `Sheet dimensions (${label})`,
          part: wsPath,
          message: `${label} has an oversized sheet dimension range (${wsData.dimensionRef}) that can cause Excel memory errors.`,
          repairable: true,
          action: 'trim_sheet_dimension',
          evidence: `dimension=${wsData.dimensionRef}, populated=${wsData.rowCount}x${wsData.colCount}`,
        });
      }

      if (wsData.invalidStyleRefs > 0) {
        findings.push({
          code: 'OOXML_INVALID_STYLE_INDEX',
          severity: 'medium',
          component: `Formatting (${label})`,
          part: wsPath,
          message: `${wsData.invalidStyleRefs} cell(s) in ${label} reference a nonexistent style index.`,
          repairable: true,
          action: 'map_invalid_styles_to_default',
          evidence: `invalid_style_refs=${wsData.invalidStyleRefs}, valid_style_count=${model.styleCount}`,
        });
      }

      if (wsData.invalidCellRefs > 0) {
        findings.push({
          code: 'OOXML_INVALID_CELL_REF',
          severity: 'medium',
          component: `Cell coordinates (${label})`,
          part: wsPath,
          message: `${wsData.invalidCellRefs} cell(s) in ${label} have invalid or out-of-bounds cell references.`,
          repairable: true,
          action: 'normalize_invalid_cell_refs',
          evidence: `invalid_cell_refs=${wsData.invalidCellRefs}`,
        });
      }

      if (wsData.unresolvedSharedStringRefs > 0) {
        findings.push({
          code: 'OOXML_UNRESOLVED_SHARED_STRINGS',
          severity: 'medium',
          component: `Text cells (${label})`,
          part: wsPath,
          message: `${wsData.unresolvedSharedStringRefs} text cell(s) in ${label} point to missing shared strings.`,
          repairable: true,
          action: 'flag_unresolved_strings',
          evidence: `unresolved_shared_string_refs=${wsData.unresolvedSharedStringRefs}`,
        });
      }

      if (wsData.formulaErrors.length > 0) {
        findings.push({
          code: 'OOXML_FORMULA_REF_ERROR',
          severity: 'low',
          component: `Formulas (${label})`,
          part: wsPath,
          message: `${wsData.formulaErrors.length} cell(s) in ${label} contain #REF! or broken formula references. Formula text and cached values will be preserved.`,
          repairable: true,
          action: 'preserve_formula_and_cached_value',
          evidence: `cells=${wsData.formulaErrors.slice(0, 5).join(', ')}`,
        });
      }
    }
  }

  // 7. Drawings & Charts & Sheet Relationships
  for (const brokenChart of model.brokenChartParts) {
    findings.push({
      code: 'OOXML_CHART_CORRUPT',
      severity: 'medium',
      component: 'Charts',
      part: brokenChart,
      message: 'A chart XML part is damaged and cannot be rendered. Worksheet data can still be preserved.',
      repairable: true,
      action: 'omit_broken_chart',
      evidence: `${brokenChart} failed XML validation`,
    });
  }

  for (const brokenDrawing of model.brokenDrawingParts) {
    findings.push({
      code: 'OOXML_DRAWING_CORRUPT',
      severity: 'medium',
      component: 'Drawings / Shapes',
      part: brokenDrawing,
      message: 'A drawing XML part is damaged. Worksheet data can still be preserved.',
      repairable: true,
      action: 'omit_broken_drawing',
      evidence: `${brokenDrawing} failed XML validation`,
    });
  }

  for (const [relPath, rels] of model.sheetRelsMap.entries()) {
    for (const rel of rels) {
      if (
        !rel.type.includes('hyperlink') &&
        !model.allEntries.has(rel.resolvedPath)
      ) {
        findings.push({
          code: 'OOXML_SHEET_REL_TARGET_MISSING',
          severity: 'medium',
          component: 'Charts / Drawings',
          part: relPath,
          message: `A worksheet relationship references a missing part (${rel.resolvedPath}).`,
          repairable: true,
          action: 'prune_broken_relationship',
          evidence: `missing target ${rel.resolvedPath}`,
        });
      }
    }
  }

  // 8. Macro-enabled notice (informational)
  if (model.hasVbaProject) {
    findings.push({
      code: 'OOXML_VBA_PRESENT',
      severity: 'low',
      component: 'Macros (VBA)',
      part: 'xl/vbaProject.bin',
      message: 'Macro project detected. REA will preserve the VBA binary untouched and never execute macros.',
      repairable: true,
      action: 'preserve_vba_untouched',
      evidence: 'xl/vbaProject.bin present',
    });
  }

  const severityCounts: SeverityCounts = {
    critical: findings.filter((f) => f.severity === 'critical').length,
    high: findings.filter((f) => f.severity === 'high').length,
    medium: findings.filter((f) => f.severity === 'medium').length,
    low: findings.filter((f) => f.severity === 'low').length,
  };

  const componentsAffected = Array.from(new Set(findings.map((f) => f.component)));

  const hasCritical = severityCounts.critical > 0;
  const hasRealIssues = findings.some((f) => f.code !== 'OOXML_VBA_PRESENT');
  const noRepairNeeded = !hasRealIssues;
  const canRepair = !hasCritical && (model.sheetDataMap.size > 0 || model.sheets.length > 0);

  let summaryMessage = 'No structural or data issues were detected in this workbook.';
  if (hasCritical) {
    summaryMessage = 'This workbook has critical package damage and cannot be safely repaired.';
  } else if (hasRealIssues) {
    summaryMessage = 'We found issues in this workbook.';
  }

  return {
    findings,
    severityCounts,
    componentsAffected,
    canRepair,
    noRepairNeeded,
    summaryMessage,
  };
}
