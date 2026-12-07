import { useEffect, useState } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { useRepairWorkflow } from './hooks/useRepairWorkflow';
import { UploadScreen } from './components/UploadScreen';
import { ValidationScreen, ProgressScreen } from './components/ValidationAndProgress';
import { DiagnosisScreen } from './components/DiagnosisScreen';
import { PreviewGrid } from './components/PreviewGrid';
import { ErrorScreen } from './components/ErrorScreen';
import { InfoModal, InfoTab } from './components/InfoModal';
import { WorkflowStepper } from './components/WorkflowStepper';
import { CookieBanner } from './components/CookieBanner';
import { LegalPages, LegalRoute } from './components/LegalPages';
import { initGoogleAnalytics, trackEvent, trackPageView } from './services/analytics';

function parseLegalHash(hash: string): LegalRoute | null {
  const clean = hash.replace(/^#\/?/, '').trim();
  if (
    clean === 'privacy-policy' ||
    clean === 'terms-of-service' ||
    clean === 'cookie-policy' ||
    clean === 'sitemap'
  ) {
    return clean;
  }
  return null;
}

const ROUTE_TITLES: Record<LegalRoute, string> = {
  'privacy-policy': 'Privacy Policy — REA Excel Repair',
  'terms-of-service': 'Terms of Service — REA Excel Repair',
  'cookie-policy': 'Cookie Policy — REA Excel Repair',
  sitemap: 'Sitemap — REA Excel Repair',
};

export function App() {
  const {
    appState,
    selectedFile,
    validation,
    progressStage,
    progressPhase,
    progressDetail,
    uploadProgress,
    diagnosis,
    resultData,
    errorState,
    handleReset,
    handleCancel,
    handleFileChosen,
    handleDemoSelect,
    startWorkerJob,
    retryLastJob,
    handleDownloadWorkbook,
    handleDownloadReport,
  } = useRepairWorkflow();

  const [infoTab, setInfoTab] = useState<InfoTab | null>(null);
  const [legalRoute, setLegalRoute] = useState<LegalRoute | null>(() =>
    parseLegalHash(window.location.hash)
  );
  const [cookieBannerOpen, setCookieBannerOpen] = useState(false);

  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseLegalHash(window.location.hash);
      setLegalRoute(parsed);
      if (parsed) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    initGoogleAnalytics();
    const onConsentUpdate = () => initGoogleAnalytics();
    window.addEventListener('rea-cookie-consent-updated', onConsentUpdate);
    return () => window.removeEventListener('rea-cookie-consent-updated', onConsentUpdate);
  }, []);

  useEffect(() => {
    const title = legalRoute
      ? ROUTE_TITLES[legalRoute]
      : 'REA Excel Repair — Free Browser-Based Excel File Repair & Recovery';
    document.title = title;
    trackPageView(legalRoute ? `/#/${legalRoute}` : '/', title);
  }, [legalRoute]);

  useEffect(() => {
    if ((appState === 'preview_ready' || appState === 'partial') && resultData) {
      trackEvent('repair_completed', {
        format: resultData.report.detectedFormat,
        status: resultData.report.overallStatus,
        sheets_recovered: resultData.report.recoveredWorksheets.length,
      });
    }
  }, [appState, resultData]);

  const handleBackHome = () => {
    if (window.location.hash) {
      window.history.pushState('', document.title, window.location.pathname + window.location.search);
    }
    setLegalRoute(null);
  };

  return (
    <div className="relative min-h-screen flex flex-col bg-[#0b0d0c] text-slate-100 overflow-x-hidden">
      {/* Blurred yellow ambient circle top-right of body */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-32 -right-32 w-[460px] h-[460px] rounded-full bg-[#facc15]/[0.10] blur-[120px] z-10"
      />
      {/* Header */}
      <header
        className={`relative z-20 ${
          appState === 'idle'
            ? 'bg-transparent'
            : 'bg-[#141715] border-b border-white/[0.08]'
        }`}
      >
        <div className="app-container h-14 flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              handleBackHome();
              handleReset();
            }}
            className="flex items-center gap-3 text-left focus:outline-none focus:ring-2 focus:ring-[#facc15] rounded-lg py-1 pr-2 transition-colors"
          >
            <div className="w-8 h-8 rounded-lg bg-[#16a34a] text-white flex items-center justify-center">
              <FileSpreadsheet className="w-4 h-4" strokeWidth={1.5} />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-semibold text-white text-sm sm:text-base tracking-tight">
                REA Excel Repair
              </span>
            </div>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 py-6 sm:py-8">
        <div className="app-container space-y-5">
          {legalRoute ? (
            <LegalPages
              route={legalRoute}
              onBackHome={handleBackHome}
              onOpenCookieSettings={() => setCookieBannerOpen(true)}
            />
          ) : (
            <>
              {appState === 'idle' && (
                <UploadScreen
                  onSelectFile={handleFileChosen}
                  onSelectDemo={handleDemoSelect}
                  onOpenInfo={(tab) => setInfoTab(tab)}
                />
              )}

              {appState !== 'idle' && (
            <div className="w-full bg-[#141715] rounded-2xl border border-white/[0.08] p-6 sm:p-8 space-y-6">
              <WorkflowStepper appState={appState} />

              {appState === 'selected' && validation && (
                <ValidationScreen
                  validation={validation}
                  onContinue={() => startWorkerJob('SCAN_FILE')}
                  onReset={handleReset}
                />
              )}

              {(appState === 'validating' ||
                appState === 'scanning' ||
                appState === 'repairing' ||
                appState === 'validating_output') && (
                <ProgressScreen
                  mode={appState === 'validating' ? 'upload' : progressStage}
                  fileName={selectedFile?.name ?? 'Workbook'}
                  fileSizeBytes={selectedFile?.size}
                  fileFormat={validation?.detectedFormat}
                  currentPhase={progressPhase}
                  completed={progressDetail.completed}
                  total={progressDetail.total}
                  uploadProgress={uploadProgress}
                  onCancel={handleCancel}
                />
              )}

              {appState === 'ready_to_repair' && diagnosis && (
                <DiagnosisScreen
                  fileName={selectedFile?.name ?? 'Workbook'}
                  fileSizeBytes={validation?.fileSizeBytes ?? selectedFile?.size}
                  fileFormat={validation?.detectedFormat}
                  summaryMessage={diagnosis.summaryMessage}
                  findings={diagnosis.findings}
                  severityCounts={diagnosis.severityCounts}
                  componentsAffected={diagnosis.componentsAffected}
                  canRepair={diagnosis.canRepair}
                  noRepairNeeded={diagnosis.noRepairNeeded}
                  onStartRepair={() => startWorkerJob('START_REPAIR')}
                  onReset={handleReset}
                />
              )}

              {(appState === 'preview_ready' || appState === 'partial') && resultData && (
                <PreviewGrid
                  preview={resultData.preview}
                  beforePreview={resultData.beforePreview}
                  report={resultData.report}
                  canDownload={
                    resultData.outputBuffer !== null && resultData.report.validationResult.passed
                  }
                  onDownloadWorkbook={handleDownloadWorkbook}
                  onDownloadReport={handleDownloadReport}
                  onReset={handleReset}
                />
              )}

              {(appState === 'rejected' || appState === 'failed') && errorState && (
                <ErrorScreen
                  title={errorState.title}
                  message={errorState.message}
                  nextAction={errorState.nextAction}
                  checks={validation?.checks}
                  onRetry={
                    appState === 'failed' && errorState.canRetry && selectedFile
                      ? retryLastJob
                      : undefined
                  }
                  onReset={handleReset}
                />
              )}
            </div>
          )}
            </>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="bg-[#141715] border-t border-white/[0.08] py-5 text-xs text-slate-400">
        <div className="app-container flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-center sm:text-left">
            REA Excel Repair • Files are processed locally in your browser and never uploaded. Keep
            your original file as a backup.
          </div>
          <nav
            aria-label="Footer navigation"
            className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-slate-300"
          >
            <a href="#/privacy-policy" className="hover:text-[#facc15] transition-colors">
              Privacy Policy
            </a>
            <a href="#/terms-of-service" className="hover:text-[#facc15] transition-colors">
              Terms of Service
            </a>
            <a href="#/cookie-policy" className="hover:text-[#facc15] transition-colors">
              Cookie Policy
            </a>
            <a href="#/sitemap" className="hover:text-[#facc15] transition-colors">
              Sitemap
            </a>
            <button
              type="button"
              onClick={() => setCookieBannerOpen(true)}
              className="hover:text-[#facc15] transition-colors"
            >
              Cookie Settings
            </button>
          </nav>
        </div>
      </footer>

      <InfoModal
        activeTab={infoTab}
        onClose={() => setInfoTab(null)}
        onSwitchTab={(t) => setInfoTab(t)}
      />

      <CookieBanner
        forceOpen={cookieBannerOpen}
        onDismiss={() => setCookieBannerOpen(false)}
      />
    </div>
  );
}

export default App;
