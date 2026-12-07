import React, { useState } from 'react';
import {
  FileSearch,
  Wrench,
  ShieldCheck,
  ChevronDown,
  Lock,
  FileSpreadsheet,
  CheckCircle2,
  Monitor,
} from 'lucide-react';
import { FORMAT_MATRIX } from '../engine/validation';
import brokenFileRecoveryImg from '../assets/broken-file-recovery.jpg';
import formulasMacrosImg from '../assets/formulas-macros.jpg';
import whatGetsFixedImg from '../assets/what-gets-fixed.jpg';

interface FaqItem {
  q: string;
  a: string;
}

const FAQS: FaqItem[] = [
  {
    q: 'Are my files uploaded to a server?',
    a: 'No. Everything runs locally inside your browser.',
  },
  {
    q: 'Can this overwrite my original file?',
    a: 'No. Repairs run on an in-memory copy and save as a new file.',
  },
  {
    q: 'What does "Partially recovered" mean?',
    a: 'The workbook opens cleanly in Excel, while unrecoverable parts were safely removed.',
  },
  {
    q: 'Are formulas and macros kept?',
    a: 'Yes. Formulas keep their saved values and .xlsm macros remain untouched.',
  },
];

const STEPS_3 = [
  {
    badge: 'Step 1',
    title: 'Select file',
    desc: 'Pick your workbook for a quick format check.',
    icon: FileSearch,
  },
  {
    badge: 'Step 2',
    title: 'Scan & repair',
    desc: 'Fixes damaged sheets and links on a copy.',
    icon: Wrench,
  },
  {
    badge: 'Step 3',
    title: 'Preview & save',
    desc: 'Compare Before vs After and download.',
    icon: ShieldCheck,
  },
];

const BENEFITS_4 = [
  {
    title: '100% Private',
    desc: 'Files never leave your computer.',
    icon: Lock,
  },
  {
    title: 'Read-Only Source',
    desc: 'Original workbook stays untouched.',
    icon: FileSpreadsheet,
  },
  {
    title: '4-Point Verified',
    desc: 'Checked before download is enabled.',
    icon: CheckCircle2,
  },
  {
    title: 'No Install',
    desc: 'Runs directly inside your browser.',
    icon: Monitor,
  },
];

export const ProductSections: React.FC = () => {
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  return (
    <div className="space-y-16">
      {/* 1. How It Works (distinct section background) */}
      <section
        id="how-it-works"
        className="bg-[#121614] border border-white/[0.08] rounded-2xl px-6 py-10 sm:px-10 sm:py-12 space-y-8 scroll-mt-6"
      >
        <div className="text-center max-w-xl mx-auto space-y-2 pb-4 sm:pb-6 font-['Montserrat',sans-serif]">
          <div className="text-xs sm:text-sm uppercase tracking-wider text-[#facc15] font-semibold">
            Workflow
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-white">
            How it works
          </h2>
        </div>

        <div className="relative grid grid-cols-1 md:grid-cols-3 gap-8">
          {STEPS_3.map((item, idx) => {
            return (
              <div
                key={item.badge}
                className="relative flex flex-col items-center text-center space-y-3 px-2"
              >
                {idx < STEPS_3.length - 1 && (
                  <div
                    aria-hidden="true"
                    className="hidden md:block absolute top-12 left-[calc(50%+56px)] w-[calc(100%-112px)] border-t border-dashed border-white/15"
                  />
                )}
                <div className="relative z-10 w-24 h-24 rounded-2xl bg-[#181d1a] border border-[#22c55e]/30 flex items-center justify-center overflow-hidden shadow-inner">
                  {idx === 0 && (
                    <svg viewBox="0 0 80 80" className="w-20 h-20" aria-hidden="true">
                      {/* Drop tray */}
                      <rect x="14" y="48" width="52" height="18" rx="5" fill="#111513" stroke="#22c55e" strokeOpacity="0.45" strokeWidth="1.5" strokeDasharray="3 2" />
                      {/* Floating Excel file */}
                      <g>
                        <rect x="24" y="14" width="32" height="36" rx="4" fill="#141715" stroke="#22c55e" strokeWidth="1.5" />
                        <rect x="29" y="21" width="14" height="4" rx="1.5" fill="#22c55e" />
                        <rect x="29" y="29" width="22" height="3" rx="1" fill="#334155" />
                        <rect x="29" y="35" width="16" height="3" rx="1" fill="#334155" />
                        <rect x="29" y="41" width="20" height="3" rx="1" fill="#22c55e" fillOpacity="0.5" />
                        <circle cx="54" cy="17" r="4.5" fill="#facc15" />
                      </g>
                    </svg>
                  )}

                  {idx === 1 && (
                    <svg viewBox="0 0 80 80" className="w-20 h-20" aria-hidden="true">
                      {/* Sheet frame */}
                      <rect x="16" y="14" width="48" height="52" rx="6" fill="#111513" stroke="#334155" strokeWidth="1.5" />
                      <rect x="22" y="22" width="16" height="6" rx="1.5" fill="#22c55e" fillOpacity="0.4" />
                      <rect x="42" y="22" width="16" height="6" rx="1.5" fill="#22c55e" fillOpacity="0.4" />
                      <rect x="22" y="33" width="16" height="6" rx="1.5" fill="#facc15" fillOpacity="0.45" />
                      <rect x="42" y="33" width="16" height="6" rx="1.5" fill="#334155" />
                      <rect x="22" y="44" width="16" height="6" rx="1.5" fill="#22c55e" fillOpacity="0.3" />
                      <rect x="42" y="44" width="16" height="6" rx="1.5" fill="#22c55e" fillOpacity="0.5" />
                      {/* Scan beam */}
                      <g>
                        <rect x="13" y="20" width="54" height="3" rx="1.5" fill="#facc15" />
                        <rect x="15" y="16" width="50" height="8" rx="2" fill="#facc15" fillOpacity="0.16" />
                      </g>
                    </svg>
                  )}

                  {idx === 2 && (
                    <svg viewBox="0 0 80 80" className="w-20 h-20" aria-hidden="true">
                      {/* Verified sheet */}
                      <rect x="16" y="14" width="44" height="50" rx="6" fill="#111513" stroke="#22c55e" strokeWidth="1.5" />
                      <rect x="22" y="22" width="32" height="6" rx="1.5" fill="#16a34a" fillOpacity="0.45" />
                      <rect x="22" y="33" width="14" height="5" rx="1" fill="#22c55e" fillOpacity="0.3" />
                      <rect x="40" y="33" width="14" height="5" rx="1" fill="#22c55e" fillOpacity="0.3" />
                      <rect x="22" y="42" width="14" height="5" rx="1" fill="#22c55e" fillOpacity="0.25" />
                      <rect x="40" y="42" width="14" height="5" rx="1" fill="#22c55e" fillOpacity="0.25" />
                      <rect x="22" y="51" width="32" height="5" rx="1" fill="#22c55e" fillOpacity="0.3" />
                      {/* Verified badge */}
                      <g>
                        <circle cx="57" cy="54" r="12" fill="#16a34a" stroke="#181d1a" strokeWidth="2.5" />
                        <path d="M52 54l3.5 3.5 7-7" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                      </g>
                    </svg>
                  )}
                </div>
                <div className="flex flex-col items-center gap-2 font-['Montserrat',sans-serif]">
                  <span className="inline-block w-fit px-3 py-0.5 rounded-full bg-[#facc15] text-[#0b0d0c] text-xs font-semibold">
                    {item.badge}
                  </span>
                  <span className="text-base sm:text-lg font-semibold text-white">{item.title}</span>
                </div>
                <p className="text-sm text-slate-400 max-w-xs font-['Montserrat',sans-serif]">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. Bento Grid: What we repair and support (moved right after How it works) */}
      <section
        id="formats"
        className="space-y-6 scroll-mt-6"
      >
        <div className="text-center max-w-2xl mx-auto space-y-2 font-['Montserrat',sans-serif]">
          <div className="text-xs sm:text-sm uppercase tracking-wider text-[#facc15] font-semibold">
            Capabilities &amp; Formats
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-white">
            What we repair and support
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-6 gap-4">
          {/* Bento 1: Corrupted -> Repaired Graphic */}
          <div className="md:col-span-3 rounded-xl border border-white/[0.08] bg-[#1b1f1d] p-5 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <span className="text-base font-semibold text-white">Broken File Recovery</span>
              <span className="font-mono text-[11px] text-[#facc15]">Sheets &amp; Data</span>
            </div>

            <div className="rounded-lg bg-[#141715] border border-white/[0.06] overflow-hidden flex items-center justify-center">
              <img
                src={brokenFileRecoveryImg}
                alt="Broken Excel spreadsheet repaired into a clean verified workbook"
                className="w-full h-44 sm:h-48 object-cover object-center"
              />
            </div>

            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed line-clamp-2">
              Repairs damaged workbook structure and missing sheet tabs. Restores unreadable files so they open cleanly in Excel.
            </p>
          </div>

          {/* Bento 2: Visual 4-Step Repair Graphic */}
          <div className="md:col-span-3 rounded-xl border border-white/[0.08] bg-[#1b1f1d] p-5 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <span className="text-base font-semibold text-white">What Gets Fixed</span>
              <span className="font-mono text-[11px] text-[#22c55e]">Auto-Check</span>
            </div>

            <div className="rounded-lg bg-[#141715] border border-white/[0.06] overflow-hidden flex items-center justify-center">
              <img
                src={whatGetsFixedImg}
                alt="Four-stage Excel repair: file structure, rows, charts, and verified check"
                className="w-full h-44 sm:h-48 object-cover object-center"
              />
            </div>

            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed line-clamp-2">
              Checks workbook headers, worksheet rows, and chart links. Confirms every recovered sheet passes validation before saving.
            </p>
          </div>

          {/* Bento 3: Formulas & Macros Visual */}
          <div className="md:col-span-2 rounded-xl border border-white/[0.08] bg-[#1b1f1d] p-5 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <span className="text-base font-semibold text-white">Formulas &amp; Macros</span>
              <span className="font-mono text-[11px] text-[#22c55e]">Preserved</span>
            </div>

            <div className="rounded-lg bg-[#141715] border border-white/[0.06] overflow-hidden flex items-center justify-center">
              <img
                src={formulasMacrosImg}
                alt="Excel formula bar and protected XLSM macro shield"
                className="w-full h-44 sm:h-48 object-cover object-center"
              />
            </div>

            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed line-clamp-2">
              Preserves your Excel formulas and cached calculation values. Keeps .xlsm VBA macros untouched and safe.
            </p>
          </div>

          {/* Bento 4: Supported Formats Visual Matrix */}
          <div className="md:col-span-4 rounded-xl border border-white/[0.08] bg-[#1b1f1d] p-5 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <span className="text-base font-semibold text-white">Supported Excel Formats</span>
              <div className="flex items-center gap-3 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#22c55e]" />
                  Full
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#facc15]" />
                  Converted / Partial
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
                  Unsupported
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {FORMAT_MATRIX.map((fmt) => {
                const isFull = fmt.supportLevel === 'full';
                const isCond = fmt.supportLevel === 'conditional';
                const dotColor = isFull
                  ? 'bg-[#22c55e]'
                  : isCond
                  ? 'bg-[#facc15]'
                  : 'bg-slate-500';
                const borderStyle = isFull
                  ? 'border-[#22c55e]/35'
                  : isCond
                  ? 'border-[#facc15]/25'
                  : 'border-white/[0.06] opacity-60';

                return (
                  <div
                    key={fmt.extension}
                    className={`rounded-lg bg-[#141715] border p-3 space-y-1 ${borderStyle}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-semibold text-white">
                        {fmt.extension}
                      </span>
                      <span className={`w-2 h-2 rounded-full ${dotColor}`} />
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">{fmt.label}</div>
                  </div>
                );
              })}
            </div>

            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed line-clamp-2">
              Supports modern .xlsx, .xlsm, .xltx, and .xltm workbooks. Recovers legacy .xls and .xlsb files into clean .xlsx.
            </p>
          </div>
        </div>
      </section>

      {/* 3. 4-Column Trust & Value Benefits (open divider strip, no cards) */}
      <section className="space-y-6">
        <div className="text-center max-w-xl mx-auto space-y-2 pb-4 sm:pb-6 font-['Montserrat',sans-serif]">
          <div className="text-xs sm:text-sm uppercase tracking-wider text-[#facc15] font-semibold">
            Trust &amp; Security
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-white">
            Safe, private recovery
          </h2>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
          {BENEFITS_4.map((b) => {
            const Icon = b.icon;
            return (
              <div
                key={b.title}
                className="py-2 text-center space-y-2"
              >
                <div className="mx-auto w-20 h-20 rounded-2xl bg-[#16a34a]/15 border border-[#22c55e]/30 text-[#22c55e] flex items-center justify-center">
                  <Icon className="w-10 h-10" strokeWidth={1.5} />
                </div>
                <div className="text-sm sm:text-base font-semibold text-white">{b.title}</div>
                <p className="text-xs sm:text-sm text-slate-400 max-w-[220px] mx-auto">{b.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. FAQs (clean divider list, no separate box cards) */}
      <section id="faqs" className="pt-10 border-t border-white/[0.08] space-y-6 scroll-mt-6">
        <div className="text-center max-w-xl mx-auto space-y-2 font-['Montserrat',sans-serif]">
          <div className="text-xs sm:text-sm uppercase tracking-wider text-[#facc15] font-semibold">
            Questions
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-white">
            FAQs
          </h2>
        </div>

        <div className="w-full bg-[#141715] border border-white/[0.08] rounded-2xl overflow-hidden divide-y divide-white/[0.08]">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-[#1b1f1d] hover:text-[#facc15] transition-colors focus:outline-none"
                >
                  <span className="text-sm sm:text-base font-medium text-white">{item.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-[#facc15]' : ''
                    }`}
                    strokeWidth={1.5}
                  />
                </button>
                <div
                  className={`grid transition-all duration-300 ease-out ${
                    isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="px-6 pb-4 text-xs sm:text-sm text-slate-300">
                      {item.a}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
