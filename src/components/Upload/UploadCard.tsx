import React, { useRef, useState } from 'react';
import {
  Upload,
  FileSpreadsheet,
  Lock,
  ChevronDown,
  FolderOpen,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { DEMO_FIXTURES } from '../../utils/demoFixtures';

interface UploadCardProps {
  isValidating?: boolean;
  uploadProgress?: number;
  selectedFileName?: string;
  onSelectFile: (file: File) => void;
  onSelectDemo: (fixtureId: string) => void;
}

const SUPPORTED_BADGES = ['XLSX', 'XLSM', 'XLS', 'XLSB', 'XLTX', 'XLTM'];

export const UploadCard: React.FC<UploadCardProps> = ({
  isValidating = false,
  uploadProgress = 0,
  selectedFileName,
  onSelectFile,
  onSelectDemo,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showSamples, setShowSamples] = useState(false);

  const handleFiles = (files: FileList | null) => {
    if (files && files.length > 0) {
      onSelectFile(files[0]);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (!isValidating) {
      handleFiles(e.dataTransfer.files);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if ((e.key === 'Enter' || e.key === ' ') && !isValidating) {
      e.preventDefault();
      inputRef.current?.click();
    }
  };

  return (
    <div
      id="upload-card"
      className="w-full max-w-[740px] mx-auto bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_20px_50px_-15px_rgba(15,23,42,0.12)] p-5 sm:p-7 transition-all"
    >
      <input
        ref={inputRef}
        type="file"
        accept=".xlsx,.xlsm,.xltx,.xltm,.xls,.xlsb"
        className="hidden"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Drag & Drop Area */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => !isValidating && inputRef.current?.click()}
        onKeyDown={handleKeyDown}
        onDragOver={(e) => {
          e.preventDefault();
          if (!isValidating) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`relative rounded-xl border-2 border-dashed px-4 py-8 sm:px-8 sm:py-10 text-center transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/40 ${
          isDragging
            ? 'border-[#4F46E5] bg-[#EEF2FF]/70 scale-[1.005]'
            : 'border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#6366F1] hover:bg-[#F8FAFF]'
        }`}
      >
        {/* Excel File Icon */}
        <div className="w-14 h-14 mx-auto rounded-2xl bg-[#EEF2FF] border border-[#E0E7FF] text-[#4F46E5] flex items-center justify-center mb-4 shadow-xs">
          {isValidating ? (
            <Loader2 className="w-7 h-7 animate-spin" strokeWidth={1.75} />
          ) : (
            <FileSpreadsheet className="w-7 h-7" strokeWidth={1.75} />
          )}
        </div>

        {isValidating ? (
          <div className="max-w-sm mx-auto space-y-3">
            <p className="text-base font-semibold text-[#172033]">
              Validating {selectedFileName ?? 'workbook'}...
            </p>
            <div className="w-full h-2 rounded-full bg-[#E2E8F0] overflow-hidden">
              <div
                className="h-full bg-[#4F46E5] rounded-full transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(10, uploadProgress))}%` }}
              />
            </div>
            <p className="text-xs text-[#64748B] tabular-nums">
              Checking file header &amp; format signature ({uploadProgress}%)
            </p>
          </div>
        ) : (
          <>
            <h2 className="text-lg sm:text-xl font-bold text-[#172033]">
              Drag &amp; drop your corrupted Excel file here
            </h2>
            <p className="text-sm sm:text-base text-[#475569] mt-2">
              Or select a workbook from your computer to inspect, preview, and repair
            </p>

            {/* Primary & Secondary Upload Buttons */}
            <div
              className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3.5"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-base font-semibold shadow-sm transition-all active:scale-[0.98]"
              >
                <Upload className="w-5 h-5" strokeWidth={2} />
                Select Excel File
              </button>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-xl bg-white hover:bg-[#F1F5F9] text-[#172033] border border-[#CBD5E1] text-base font-semibold transition-colors"
              >
                <FolderOpen className="w-5 h-5 text-[#64748B]" strokeWidth={1.75} />
                Browse Computer
              </button>
            </div>
          </>
        )}
      </div>

      {/* Supported Formats, Max Size & Privacy Footer inside Card */}
      <div className="mt-5 pt-4 border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-[#475569]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-semibold text-[#172033] mr-1">Supported:</span>
          {SUPPORTED_BADGES.map((ext) => (
            <span
              key={ext}
              className="px-2.5 py-0.5 rounded-md bg-[#F1F5F9] text-[#334155] font-mono text-xs font-semibold border border-[#E2E8F0]"
            >
              .{ext}
            </span>
          ))}
        </div>
        <div className="font-medium text-[#64748B] shrink-0">Max file size: 100 MB</div>
      </div>

      <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="inline-flex items-center gap-1.5 text-[#64748B]">
          <Lock className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
          <span>Your file stays in your browser and is never uploaded to any server.</span>
        </div>

        <button
          type="button"
          onClick={() => setShowSamples((s) => !s)}
          className="inline-flex items-center gap-1 text-[#4F46E5] hover:text-[#4338CA] font-semibold shrink-0 self-start sm:self-auto"
        >
          <Sparkles className="w-3.5 h-3.5" />
          Try sample file
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform ${showSamples ? 'rotate-180' : ''}`}
          />
        </button>
      </div>

      {/* Expandable Sample Workbooks */}
      {showSamples && (
        <div className="mt-3 pt-3 border-t border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-2 gap-2 animate-fade-up">
          {DEMO_FIXTURES.map((demo) => (
            <button
              key={demo.id}
              type="button"
              onClick={() => onSelectDemo(demo.id)}
              className="text-left p-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#6366F1] hover:bg-[#EEF2FF]/40 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#172033] truncate">
                  {demo.label}
                </span>
                <span
                  className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                    demo.badgeColor === 'green'
                      ? 'bg-[#DCFCE7] text-[#16A34A]'
                      : demo.badgeColor === 'red'
                        ? 'bg-[#FEE2E2] text-[#DC2626]'
                        : demo.badgeColor === 'blue'
                          ? 'bg-[#EEF2FF] text-[#4F46E5]'
                          : 'bg-[#FEF3C7] text-[#D97706]'
                  }`}
                >
                  {demo.expectedOutcome}
                </span>
              </div>
              <p className="text-[11px] text-[#64748B] mt-1 line-clamp-1">{demo.description}</p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
