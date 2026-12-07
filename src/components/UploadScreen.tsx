import React, { useRef, useState } from 'react';
import {
  Upload,
  FileSpreadsheet,
  Check,
  ShieldCheck,
  Lock,
  FileCheck2,
} from 'lucide-react';
import { ProductSections } from './ProductSections';

interface UploadScreenProps {
  onSelectFile: (file: File) => void;
  onSelectDemo: (fixtureId: string) => void;
  onOpenInfo: (tab: 'how-it-works' | 'formats' | 'faqs' | 'privacy') => void;
}

const SUPPORTED_EXTENSIONS = ['.xlsx', '.xlsm', '.xltx', '.xltm', '.xls', '.xlsb'];

export const UploadScreen: React.FC<UploadScreenProps> = ({
  onSelectFile,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    if (files && files.length > 0) {
      onSelectFile(files[0]);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      inputRef.current?.click();
    }
  };

  return (
    <div className="w-full space-y-16">
      {/* Open Split Hero with full-bleed Excel grid texture & green-black-green gradient merged with header */}
      <div className="relative w-full py-4 sm:py-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 w-screen -top-28 -bottom-10 overflow-hidden"
          style={{
            maskImage: 'linear-gradient(to bottom, black 0%, black 80%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, black 0%, black 80%, transparent 100%)',
          }}
        >
          {/* Left green, center black, right green gradient */}
          <div className="absolute inset-0 bg-gradient-to-r from-[#16a34a]/[0.08] via-[#0b0d0c] to-[#16a34a]/[0.08]" />
          {/* Subtle Excel cell grid texture with left/center/right gradient fade */}
          <div
            className="absolute inset-0 opacity-55"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(34, 197, 94, 0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(34, 197, 94, 0.08) 1px, transparent 1px)',
              backgroundSize: '44px 24px',
              maskImage:
                'linear-gradient(to right, black 0%, rgba(0,0,0,0.18) 50%, black 100%)',
              WebkitMaskImage:
                'linear-gradient(to right, black 0%, rgba(0,0,0,0.18) 50%, black 100%)',
            }}
          />
        </div>

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 xl:gap-20 items-center">
          {/* Left column: Powerful Hero Heading & ul/li Checklist */}
          <div className="lg:col-span-6 space-y-7">
            <div className="space-y-4">
              <h1 className="text-2xl sm:text-3xl lg:text-[32px] xl:text-[36px] leading-[1.18] font-bold text-white">
                <span className="block sm:whitespace-nowrap">
                  Repair <span className="text-[#facc15]">Corrupted Excel</span> Files
                </span>
                <span className="block sm:whitespace-nowrap">
                  Recover Sheets &amp; Formulas
                </span>
              </h1>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                Restore unreadable workbooks safely inside your browser with zero uploads. Preserve your formulas, sheet tabs, and formatting without installing Excel — your original file stays untouched.
              </p>
              <div
                aria-hidden="true"
                className="h-px w-full bg-gradient-to-r from-[#22c55e]/80 via-[#facc15]/65 to-transparent"
              />
            </div>

            <ul className="space-y-3 text-xs sm:text-sm text-slate-200">
              <li className="flex items-center gap-2.5">
                <Check className="w-4 h-4 text-[#22c55e] shrink-0" strokeWidth={2} />
                <span>Fixes broken sheets &amp; headers</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="w-4 h-4 text-[#22c55e] shrink-0" strokeWidth={2} />
                <span>Keeps formulas &amp; .xlsm macros</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="w-4 h-4 text-[#22c55e] shrink-0" strokeWidth={2} />
                <span>100% private — stays in browser</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="w-4 h-4 text-[#22c55e] shrink-0" strokeWidth={2} />
                <span>Original file stays untouched</span>
              </li>
            </ul>
          </div>

          {/* Right column: Upgraded Excel-Window Upload Box */}
          <div className="lg:col-span-6 flex flex-col justify-between gap-4">
            <div className="w-full rounded-xl border border-white/[0.12] bg-[#111513] overflow-hidden">
              {/* Interactive Dropzone */}
              <div
                role="button"
                tabIndex={0}
                aria-label="Select or drag and drop an Excel file up to 100 MB"
                onClick={() => inputRef.current?.click()}
                onKeyDown={handleKeyDown}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`m-3 bg-sheet-grid border-2 border-dashed rounded-lg px-6 py-14 sm:py-16 min-h-[300px] sm:min-h-[340px] text-center cursor-pointer transition-colors flex flex-col items-center justify-center focus:outline-none focus:ring-2 focus:ring-[#facc15] ${
                  isDragging
                    ? 'border-[#facc15] bg-[#16a34a]/15'
                    : 'border-[#22c55e]/35 hover:border-[#facc15]/80'
                }`}
              >
                <input
                  ref={inputRef}
                  type="file"
                  className="hidden"
                  accept=".xlsx,.xlsm,.xltx,.xltm,.xls,.xlsb,.csv"
                  onChange={(e) => handleFiles(e.target.files)}
                />

                <div className="relative w-14 h-14 rounded-2xl bg-[#141715] border border-[#22c55e]/40 text-[#22c55e] flex items-center justify-center mb-4">
                  <Upload className="w-6 h-6" strokeWidth={1.75} />
                  <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-[#facc15] border-2 border-[#141715]" />
                </div>

                <p className="text-base sm:text-lg font-semibold text-white">
                  Drop your Excel file here
                </p>
                <p className="text-xs text-slate-400 mt-1 mb-5">
                  or browse from your computer
                </p>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    inputRef.current?.click();
                  }}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#16a34a] text-white font-semibold text-sm hover:bg-[#15803d] focus:outline-none focus:ring-2 focus:ring-[#facc15] focus:ring-offset-2 focus:ring-offset-[#111513] transition-colors"
                >
                  <FileSpreadsheet className="w-4 h-4" strokeWidth={1.75} />
                  Select Excel file
                </button>

                <div className="flex flex-wrap items-center justify-center gap-1.5 mt-6 pt-4 border-t border-white/[0.06] w-full max-w-md">
                  {SUPPORTED_EXTENSIONS.map((ext) => (
                    <span
                      key={ext}
                      className="px-2 py-0.5 rounded bg-[#141715] border border-white/[0.08] font-mono text-[11px] text-slate-300"
                    >
                      {ext}
                    </span>
                  ))}
                </div>
              </div>

              {/* Trust Badges inside Upload Card */}
              <div className="px-4 py-3 bg-[#141715] border-t border-white/[0.08] flex flex-wrap items-center justify-center gap-2.5 text-xs">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#1b1f1d] border border-white/[0.08] text-slate-200">
                  <Lock className="w-3.5 h-3.5 text-[#facc15] shrink-0" strokeWidth={1.75} />
                  <span className="font-medium">No Server Upload</span>
                </div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#1b1f1d] border border-white/[0.08] text-slate-200">
                  <FileCheck2 className="w-3.5 h-3.5 text-[#22c55e] shrink-0" strokeWidth={1.75} />
                  <span className="font-medium">Original Untouched</span>
                </div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#1b1f1d] border border-white/[0.08] text-slate-200">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#22c55e] shrink-0" strokeWidth={1.75} />
                  <span className="font-medium">7-Point Verified</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Structured Product Sections */}
      <ProductSections />
    </div>
  );
};
