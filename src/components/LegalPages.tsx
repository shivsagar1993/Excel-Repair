import React from 'react';
import { ArrowLeft, ShieldCheck, FileText, Cookie, Map as MapIcon, ExternalLink } from 'lucide-react';

export type LegalRoute = 'privacy-policy' | 'terms-of-service' | 'cookie-policy' | 'sitemap';

interface LegalPagesProps {
  route: LegalRoute;
  onBackHome: () => void;
  onOpenCookieSettings: () => void;
}

export const LegalPages: React.FC<LegalPagesProps> = ({
  route,
  onBackHome,
  onOpenCookieSettings,
}) => {
  return (
    <article className="w-full bg-[#141715] rounded-2xl border border-white/[0.08] p-6 sm:p-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-white/15 text-slate-200 text-sm font-medium hover:bg-[#1b1f1d] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={1.75} />
          Back to Excel Repair
        </button>

        <nav aria-label="Legal and sitemap navigation" className="flex flex-wrap items-center gap-4 text-xs sm:text-sm">
          <a
            href="#/privacy-policy"
            className={route === 'privacy-policy' ? 'text-[#facc15] font-semibold' : 'text-slate-400 hover:text-white'}
          >
            Privacy Policy
          </a>
          <a
            href="#/terms-of-service"
            className={route === 'terms-of-service' ? 'text-[#facc15] font-semibold' : 'text-slate-400 hover:text-white'}
          >
            Terms of Service
          </a>
          <a
            href="#/cookie-policy"
            className={route === 'cookie-policy' ? 'text-[#facc15] font-semibold' : 'text-slate-400 hover:text-white'}
          >
            Cookie Policy
          </a>
          <a
            href="#/sitemap"
            className={route === 'sitemap' ? 'text-[#facc15] font-semibold' : 'text-slate-400 hover:text-white'}
          >
            Sitemap
          </a>
        </nav>
      </div>

      {route === 'privacy-policy' && (
        <div className="space-y-5 text-sm text-slate-300 leading-relaxed">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#16a34a]/15 border border-[#22c55e]/30 text-[#22c55e] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-semibold text-white">Privacy Policy</h1>
              <p className="text-xs text-slate-400">Last updated: December 2026</p>
            </div>
          </div>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-white">1. Zero-Upload Local Processing</h2>
            <p>
              REA Excel Repair processes all spreadsheets (.xlsx, .xlsm, .xls, .xlsb, .ods, and
              .csv) strictly inside your web browser using client-side JavaScript and Web Workers.
              Your files are never uploaded, transmitted, stored, or inspected on any external
              server.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-white">2. Information We Do Not Collect</h2>
            <p>
              We do not collect, read, log, or sell worksheet contents, formulas, cell values,
              filenames, or personal data contained inside your Excel workbooks.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-white">3. Local Browser Storage</h2>
            <p>
              We may store minimal non-personal preferences in your browser&apos;s{' '}
              <code className="text-[#facc15]">localStorage</code> (such as your cookie consent
              choice) so you are not repeatedly prompted on subsequent visits.
            </p>
          </section>
        </div>
      )}

      {route === 'terms-of-service' && (
        <div className="space-y-5 text-sm text-slate-300 leading-relaxed">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#facc15]/15 border border-[#facc15]/30 text-[#facc15] flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-semibold text-white">Terms of Service</h1>
              <p className="text-xs text-slate-400">Last updated: December 2026</p>
            </div>
          </div>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-white">1. Acceptance of Terms</h2>
            <p>
              By accessing and using REA Excel Repair, you agree to these Terms of Service. The
              service is provided free of charge for diagnosing and recovering damaged spreadsheet
              files directly in your browser.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-white">2. Backups &amp; Recovery Scope</h2>
            <p>
              Always keep a copy of your original workbook before replacing files. While REA Excel
              Repair validates repaired output before download, severely corrupted or encrypted
              workbooks may only be partially recoverable or unrecoverable.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-white">3. Disclaimer of Warranties</h2>
            <p>
              The tool is provided &quot;as is&quot; without warranties of any kind, express or
              implied, including fitness for a particular purpose or guaranteed recovery of all
              spreadsheet formatting, macros, or external links.
            </p>
          </section>
        </div>
      )}

      {route === 'cookie-policy' && (
        <div className="space-y-5 text-sm text-slate-300 leading-relaxed">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#facc15]/15 border border-[#facc15]/30 text-[#facc15] flex items-center justify-center shrink-0">
              <Cookie className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-semibold text-white">Cookie Policy</h1>
              <p className="text-xs text-slate-400">Last updated: December 2026</p>
            </div>
          </div>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-white">1. How We Use Cookies &amp; Storage</h2>
            <p>
              REA Excel Repair uses essential browser storage (<code className="text-[#facc15]">localStorage</code>)
              solely to remember your cookie consent preference. We do not use advertising cookies
              or track the contents of your spreadsheets.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-white">2. Managing Preferences</h2>
            <p>
              You can clear browser site data at any time or update your consent choice directly
              using the button below.
            </p>
            <button
              type="button"
              onClick={onOpenCookieSettings}
              className="mt-2 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1b1f1d] border border-white/15 text-slate-200 text-xs font-medium hover:text-[#facc15] transition-colors"
            >
              <Cookie className="w-3.5 h-3.5" />
              Open Cookie Preferences
            </button>
          </section>
        </div>
      )}

      {route === 'sitemap' && (
        <div className="space-y-6 text-sm text-slate-300">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#16a34a]/15 border border-[#22c55e]/30 text-[#22c55e] flex items-center justify-center shrink-0">
              <MapIcon className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-semibold text-white">HTML Sitemap</h1>
              <p className="text-xs text-slate-400">
                Quick index of all pages and sections on REA Excel Repair
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-[#1b1f1d] border border-white/[0.08] space-y-2.5">
              <h2 className="text-sm font-semibold text-white">Application &amp; Guides</h2>
              <ul className="space-y-2 text-xs sm:text-sm">
                <li>
                  <a href="#/" onClick={onBackHome} className="text-[#22c55e] hover:underline">
                    Excel Repair Tool (Home)
                  </a>
                </li>
                <li>
                  <a
                    href="#how-it-works"
                    onClick={onBackHome}
                    className="text-slate-300 hover:text-[#facc15]"
                  >
                    How Browser-Based Excel Repair Works
                  </a>
                </li>
                <li>
                  <a
                    href="#formats"
                    onClick={onBackHome}
                    className="text-slate-300 hover:text-[#facc15]"
                  >
                    Supported Excel Formats (.xlsx, .xlsm, .xls, .xlsb, .ods, .csv)
                  </a>
                </li>
              </ul>
            </div>

            <div className="p-4 rounded-xl bg-[#1b1f1d] border border-white/[0.08] space-y-2.5">
              <h2 className="text-sm font-semibold text-white">Legal &amp; Search Engine Files</h2>
              <ul className="space-y-2 text-xs sm:text-sm">
                <li>
                  <a href="#/privacy-policy" className="text-slate-300 hover:text-[#facc15]">
                    Privacy Policy
                  </a>
                </li>
                <li>
                  <a href="#/terms-of-service" className="text-slate-300 hover:text-[#facc15]">
                    Terms of Service
                  </a>
                </li>
                <li>
                  <a href="#/cookie-policy" className="text-slate-300 hover:text-[#facc15]">
                    Cookie Policy
                  </a>
                </li>
                <li>
                  <a
                    href="/sitemap.xml"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-[#facc15] hover:underline"
                  >
                    XML Sitemap (sitemap.xml)
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </article>
  );
};
