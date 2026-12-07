import React, { useState } from 'react';
import { Download, X, FileSpreadsheet, Check } from 'lucide-react';
import { formatBytes } from '../../engine/validation';

interface SuccessModalProps {
  isOpen: boolean;
  fileName: string;
  fileSizeBytes: number;
  recoveredSheetsCount: number;
  recoveredCellsCount: number;
  onDownload: () => void;
  onClose: () => void;
}

export const SuccessModal: React.FC<SuccessModalProps> = ({
  isOpen,
  fileName,
  fileSizeBytes,
  recoveredSheetsCount,
  recoveredCellsCount,
  onDownload,
  onClose,
}) => {
  const [downloaded, setDownloaded] = useState(false);

  if (!isOpen) return null;

  const handleDownloadClick = () => {
    onDownload();
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 2500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="success-modal-title"
    >
      <div className="w-full max-w-md bg-white rounded-2xl border border-[#E2E8F0] shadow-2xl p-6 sm:p-7 relative animate-modal-in">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close success modal"
          className="absolute top-4 right-4 p-1.5 rounded-lg text-[#64748B] hover:text-[#172033] hover:bg-[#F1F5F9] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Animated Success Checkmark */}
        <div className="w-16 h-16 mx-auto rounded-full bg-[#DCFCE7] border border-[#BBF7D0] flex items-center justify-center mb-4">
          <svg
            className="w-8 h-8 text-[#16A34A]"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M5 13l4 4L19 7" className="animate-check-draw" />
          </svg>
        </div>

        <div className="text-center space-y-1.5">
          <h3 id="success-modal-title" className="text-xl font-bold text-[#172033]">
            File Repaired Successfully!
          </h3>
          <p className="text-sm text-[#64748B]">
            Your Excel workbook has been successfully processed and is ready to download.
          </p>
        </div>

        {/* File & Recovery Summary */}
        <div className="mt-5 p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2.5 text-xs">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-4 h-4 text-[#4F46E5] shrink-0" />
            <span className="font-semibold text-[#172033] truncate">{fileName}</span>
          </div>
          <div className="flex items-center justify-between text-[#64748B] pt-2 border-t border-[#E2E8F0]">
            <span>Size: {formatBytes(fileSizeBytes)}</span>
            <span>
              {recoveredSheetsCount} sheet(s) • {recoveredCellsCount.toLocaleString()} cells
            </span>
          </div>
        </div>

        {/* Actions */}
        <div className="mt-6 flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={handleDownloadClick}
            className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-semibold shadow-sm transition-all active:scale-[0.98]"
          >
            {downloaded ? (
              <>
                <Check className="w-4 h-4" />
                Download Started
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                Download File
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-sm font-medium text-[#172033] transition-colors"
          >
            Preview Data
          </button>
        </div>
      </div>
    </div>
  );
};
