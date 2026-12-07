import React, { useState } from 'react';
import {
  CheckCircle2,
  ShieldCheck,
  Zap,
  Download,
  ChevronDown,
  FileSearch,
  Wrench,
  Eye,
  Upload,
  FileSpreadsheet,
  AlertCircle,
  HardDrive,
  WifiOff,
  FileWarning,
  Cpu,
  Layers,
} from 'lucide-react';
import { UploadCard } from '../Upload/UploadCard';

interface HeroSectionProps {
  isValidating?: boolean;
  uploadProgress?: number;
  selectedFileName?: string;
  onSelectFile: (file: File) => void;
  onSelectDemo: (fixtureId: string) => void;
}

const EXCEL_VERSIONS = [
  'Microsoft 365',
  'Excel 2021',
  'Excel 2019',
  'Excel 2016',
  'Excel 2013',
  'Excel 2010',
  'Excel 2007',
  'Excel 2003',
  'Excel XP / 2000',
  'Excel 97',
];

const RECOVERED_ELEMENTS = [
  'Cell text, numbers, booleans, and date values',
  'Formulas and their last cached calculation results',
  'Multiple worksheets, tab names, and sheet order',
  'Shared strings table (including partial XML rescue)',
  'Merged cells, column widths, and basic cell styles',
  'Recoverable OOXML charts and VBA macros (.xlsm)',
];

const CORRUPTION_CAUSES = [
  {
    icon: Zap,
    title: 'Sudden Crash or Power Loss',
    desc: 'Excel closes unexpectedly while saving, leaving truncated ZIP archives or unclosed XML tags.',
  },
  {
    icon: WifiOff,
    title: 'Interrupted Network Saves',
    desc: 'Saving workbooks over unstable Wi-Fi, VPN, or shared network drives corrupts package headers.',
  },
  {
    icon: Download,
    title: 'Incomplete File Downloads',
    desc: 'Email attachments or cloud downloads that stop early miss the ZIP Central Directory.',
  },
  {
    icon: HardDrive,
    title: 'Storage & Sector Errors',
    desc: 'Failing USB drives or disk sectors overwrite OLE2 magic bytes or damage worksheet XML parts.',
  },
  {
    icon: Layers,
    title: 'Oversized Sheet Dimensions',
    desc: 'Bloated <dimension> ranges (e.g. XFD1048576) trigger Excel memory errors on open.',
  },
  {
    icon: FileWarning,
    title: 'Broken Styles & Relationships',
    desc: 'Invalid style indices, missing .rels targets, or damaged chart XML cause Excel repair prompts.',
  },
];

const FAQS = [
  {
    q: 'What Excel file formats and versions are supported?',
    a: 'REA supports modern Open XML workbooks (.xlsx, .xlsm, .xltx, .xltm) as well as legacy binary formats (.xls and .xlsb) from Excel 97 through Excel 2021 and Microsoft 365, up to 100 MB. Recovered .xls and .xlsb workbooks are exported as clean, validated .xlsx files.',
  },
  {
    q: 'What data can be recovered from a damaged Excel file?',
    a: 'REA recovers cell values (text, numbers, dates), formulas with their cached values, worksheet names and structure, shared strings, merged cells, and valid styles. For .xlsm workbooks, VBA macro binaries (vbaProject.bin) are preserved untouched. Damaged or unrecoverable parts are clearly reported.',
  },
  {
    q: 'Can REA repair password-protected or encrypted Excel files?',
    a: 'No. Password-encrypted workbooks are detected and blocked during preflight validation. REA never attempts to bypass or brute-force passwords. Remove password protection in Microsoft Excel first, then select the unencrypted copy.',
  },
  {
    q: 'Are my Excel files uploaded to a remote server?',
    a: 'No. Unlike cloud upload services, REA runs 100% locally inside your browser using Web Workers. Your spreadsheets, financial records, and confidential data never leave your computer.',
  },
  {
    q: 'Do I need Microsoft Excel installed to use this tool?',
    a: 'No. Everything runs directly in your web browser on Windows, macOS, Linux, or ChromeOS. You can inspect recovered worksheets cell-by-cell in the built-in preview before downloading.',
  },
  {
    q: 'Will my original corrupted file be changed or overwritten?',
    a: 'Never. REA reads your selected file in read-only mode, repairs an isolated working copy in memory, validates the output package, and lets you save a brand-new _repaired or _recovered copy.',
  },
];

export const HeroSection: React.FC<HeroSectionProps> = ({
  isValidating,
  uploadProgress,
  selectedFileName,
  onSelectFile,
  onSelectDemo,
}) => {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div className="space-y-16 sm:space-y-24 pb-10 animate-fade-up">
      {/* Premium Light Hero + Centered Upload Card */}
      <section className="pt-2 sm:pt-6 text-center">
        <div className="max-w-3xl mx-auto space-y-5 mb-9 sm:mb-11">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#EEF2FF] border border-[#C7D2FE] text-xs sm:text-sm font-semibold text-[#4338CA] shadow-2xs">
            <span className="w-2 h-2 rounded-full bg-[#16A34A]" />
            Online Excel File Repair &amp; Recovery — Excel 97 to Microsoft 365
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-bold text-[#0F172A] leading-[1.12] tracking-tight">
            Repair Corrupted Excel Files Online
          </h1>

          <p className="text-base sm:text-lg lg:text-xl text-[#475569] max-w-2xl mx-auto leading-relaxed">
            Recover damaged <span className="font-semibold text-[#172033]">.xlsx, .xlsm, .xls, and .xlsb</span>{' '}
            workbooks, restore formulas and worksheets, and preview your data before downloading —
            with zero server uploads.
          </p>
        </div>

        {/* Prominent Centered Upload Card */}
        <UploadCard
          isValidating={isValidating}
          uploadProgress={uploadProgress}
          selectedFileName={selectedFileName}
          onSelectFile={onSelectFile}
          onSelectDemo={onSelectDemo}
        />

        {/* Trust Strip Below Upload Card */}
        <div className="mt-7 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm sm:text-base text-[#475569] font-medium">
          <div className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-[#16A34A]" strokeWidth={2} />
            <span>No software installation</span>
          </div>
          <div className="inline-flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#4F46E5]" strokeWidth={2} />
            <span>100% private local processing</span>
          </div>
          <div className="inline-flex items-center gap-2">
            <Eye className="w-5 h-5 text-[#4F46E5]" strokeWidth={2} />
            <span>Free instant data preview</span>
          </div>
          <div className="inline-flex items-center gap-2">
            <Download className="w-5 h-5 text-[#16A34A]" strokeWidth={2} />
            <span>Original file untouched</span>
          </div>
        </div>
      </section>

      {/* How It Works (4-Step Recovery Flow) */}
      <section id="how-it-works" className="scroll-mt-20">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-[#4F46E5]">
            Simple 4-Step Recovery
          </span>
          <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-[#0F172A] mt-2">
            How to Repair an Excel File Online
          </h2>
          <p className="text-base sm:text-lg text-[#475569] mt-3">
            Automated diagnosis, XML/binary reconstruction, and output verification directly in your browser.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6">
          {[
            {
              step: '01',
              title: 'Select Damaged File',
              desc: 'Drag and drop your corrupted .xlsx, .xlsm, .xls, or .xlsb workbook (up to 100 MB).',
              icon: Upload,
            },
            {
              step: '02',
              title: 'Deep Structure Scan',
              desc: 'REA inspects ZIP entries, XML syntax, shared strings, styles, and sheet relationships.',
              icon: FileSearch,
            },
            {
              step: '03',
              title: 'Rebuild & Validate',
              desc: 'Repairs malformed XML, restores headers, normalizes cell refs, and verifies output integrity.',
              icon: Wrench,
            },
            {
              step: '04',
              title: 'Preview & Download',
              desc: 'Inspect recovered worksheets cell-by-cell and download your verified workbook copy.',
              icon: Eye,
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="bg-white rounded-2xl border border-[#E2E8F0] p-6 sm:p-7 shadow-sm hover:shadow-md hover:border-[#CBD5E1] transition-all"
              >
                <div className="flex items-center justify-between mb-5">
                  <div className="w-12 h-12 rounded-xl bg-[#EEF2FF] text-[#4F46E5] flex items-center justify-center">
                    <Icon className="w-6 h-6" strokeWidth={1.75} />
                  </div>
                  <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-md bg-[#F1F5F9] text-[#475569]">
                    STEP {item.step}
                  </span>
                </div>
                <h3 className="text-lg sm:text-xl font-bold text-[#0F172A]">{item.title}</h3>
                <p className="text-sm sm:text-base text-[#475569] mt-2 leading-relaxed">
                  {item.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* What Gets Recovered & Supported Formats / Versions */}
      <section id="formats" className="scroll-mt-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Recoverable Elements */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E2E8F0] p-6 sm:p-8 shadow-sm space-y-6">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-[#DCFCE7] text-[#16A34A] flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-6 h-6" strokeWidth={1.75} />
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-[#0F172A]">
                  What Data Is Recovered
                </h2>
                <p className="text-sm sm:text-base text-[#475569] mt-1">
                  Built to preserve your spreadsheet structure and report any unrecoverable parts honestly.
                </p>
              </div>
            </div>

            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2">
              {RECOVERED_ELEMENTS.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2.5 text-sm sm:text-base text-[#334155] bg-[#F8FAFC] rounded-xl p-3.5 border border-[#E2E8F0]"
                >
                  <CheckCircle2 className="w-5 h-5 text-[#16A34A] shrink-0 mt-0.5" strokeWidth={2} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="flex items-start gap-3 p-4 rounded-xl bg-[#FEFCE8] border border-[#FEF08A] text-sm text-[#854D0E]">
              <AlertCircle className="w-5 h-5 text-[#CA8A04] shrink-0 mt-0.5" strokeWidth={2} />
              <span>
                <strong>Honest compatibility:</strong> Password-encrypted workbooks cannot be decrypted, and legacy{' '}
                <code className="font-mono font-semibold">.xls</code> /{' '}
                <code className="font-mono font-semibold">.xlsb</code> files are exported as clean{' '}
                <code className="font-mono font-semibold">.xlsx</code> copies.
              </span>
            </div>
          </div>

          {/* Right: Supported Formats & Versions */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E2E8F0] p-6 sm:p-8 shadow-sm flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#EEF2FF] text-[#4F46E5] flex items-center justify-center shrink-0">
                  <Cpu className="w-5 h-5" strokeWidth={1.75} />
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-[#0F172A]">
                  Supported Formats &amp; Versions
                </h2>
              </div>
              <p className="text-sm sm:text-base text-[#475569] leading-relaxed">
                Works across Windows, macOS, Linux, and mobile browsers with support for all major Microsoft Excel releases:
              </p>

              <div className="flex flex-wrap gap-2 pt-1">
                {EXCEL_VERSIONS.map((ver) => (
                  <span
                    key={ver}
                    className="px-3 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs sm:text-sm font-semibold text-[#334155]"
                  >
                    {ver}
                  </span>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-[#E2E8F0] space-y-2.5 text-sm sm:text-base">
              <div className="flex items-center justify-between">
                <span className="text-[#475569]">Open XML Workbooks</span>
                <span className="font-mono font-semibold text-[#0F172A]">.xlsx, .xlsm, .xltx, .xltm</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#475569]">Binary Workbooks</span>
                <span className="font-mono font-semibold text-[#0F172A]">.xls, .xlsb → .xlsx</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#475569]">Maximum File Size</span>
                <span className="font-mono font-semibold text-[#16A34A]">Up to 100 MB</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Common Causes of Excel File Corruption */}
      <section id="features" className="scroll-mt-20">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-[#4F46E5]">
            Diagnostic Coverage
          </span>
          <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-[#0F172A] mt-2">
            Common Excel Errors &amp; Corruption We Fix
          </h2>
          <p className="text-base sm:text-lg text-[#475569] mt-3">
            When Excel says <em>&ldquo;The file is corrupt and cannot be opened&rdquo;</em> or{' '}
            <em>&ldquo;We found a problem with some content&rdquo;</em>, REA isolates and repairs the root cause.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
          {CORRUPTION_CAUSES.map((cause) => {
            const Icon = cause.icon;
            return (
              <div
                key={cause.title}
                className="bg-white rounded-2xl border border-[#E2E8F0] p-6 shadow-sm hover:shadow-md transition-shadow"
              >
                <div className="w-11 h-11 rounded-xl bg-[#EEF2FF] text-[#4F46E5] flex items-center justify-center mb-4">
                  <Icon className="w-5 h-5" strokeWidth={1.75} />
                </div>
                <h3 className="text-lg font-bold text-[#0F172A]">{cause.title}</h3>
                <p className="text-sm sm:text-base text-[#475569] mt-2 leading-relaxed">
                  {cause.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-20 max-w-4xl mx-auto">
        <div className="text-center mb-10">
          <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-[#4F46E5]">
            Questions &amp; Answers
          </span>
          <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-[#0F172A] mt-2">
            Frequently Asked Questions
          </h2>
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] divide-y divide-[#E2E8F0] shadow-sm overflow-hidden">
          {FAQS.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={faq.q}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full px-6 py-5 flex items-center justify-between gap-4 text-left hover:bg-[#F8FAFC] transition-colors"
                >
                  <span className="text-base sm:text-lg font-semibold text-[#0F172A]">
                    {faq.q}
                  </span>
                  <ChevronDown
                    className={`w-5 h-5 text-[#64748B] shrink-0 transition-transform ${
                      isOpen ? 'rotate-180 text-[#4F46E5]' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-6 pb-5 text-sm sm:text-base text-[#475569] leading-relaxed">
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
