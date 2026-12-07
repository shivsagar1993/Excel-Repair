REA Excel Repair — Synthetic Test Fixture Pack

These files are QA fixtures, not real user documents. Keep originals unchanged.
The deliberately corrupted files may not open in Excel. Repair is not guaranteed.

01_clean_control.xlsx
  Healthy 3-sheet workbook with formulas, formatting and chart.
  Expected: scan succeeds; no repair needed.

02_corrupt_worksheet_xml.xlsx
  Malformed worksheet XML.
  Expected: detect XML parse error; recover unaffected parts only if safe.

03_missing_worksheet_relationship.xlsx
  Workbook relationship targets a missing sheet part.
  Expected: detect dangling relationship; partial recovery if possible.

04_invalid_cell_style_index.xlsx
  Cell refers to style index 9999.
  Expected: detect invalid style index; safe default style only if implemented.

05_corrupt_chart_xml.xlsx
  Chart XML is malformed.
  Expected: recover workbook data if possible; report chart not recovered.

06_invalid_shared_string_reference.xlsx
  Cell points to a nonexistent shared-string index.
  Expected: flag unresolved text cell; recover other cells.

07_truncated_zip_archive.xlsx
  ZIP archive deliberately truncated.
  Expected: reject or attempt safe partial inspection; never claim full repair.

08_not_excel_renamed_as_xlsx.xlsx
  PDF content with .xlsx extension.
  Expected: reject during signature/package validation.

09_xlsm_extension_smoke_test.xlsm
  OOXML workbook package with .xlsm extension for extension handling only.
  IMPORTANT: no VBA project exists; this is NOT a genuine macro-enabled workbook.

10_fake_xls_detection_only.xls
  Not a real BIFF .xls file. Tests extension/signature rejection only.

11_fake_xlsb_detection_only.xlsb
  Not a real BIFF12 .xlsb file. Tests extension/signature rejection only.

For genuine .xls/.xlsb/.xlsm coverage, create separate real files in Excel or LibreOffice,
including a genuine .xlsm with a harmless sample VBA project. Also add encrypted workbooks
and large fixtures near the 100 MB product limit.
