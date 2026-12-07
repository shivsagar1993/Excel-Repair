import React from 'react';
import { Check } from 'lucide-react';
import { AppState } from '../types/repair';

interface WorkflowStepperProps {
  appState: AppState;
}

const STEPS = [
  { id: 1, label: 'Upload' },
  { id: 2, label: 'Scan' },
  { id: 3, label: 'Report' },
  { id: 4, label: 'Repair' },
  { id: 5, label: 'Preview' },
] as const;

function getStepStatus(appState: AppState): { activeStep: number; isError: boolean } {
  switch (appState) {
    case 'idle':
    case 'validating':
    case 'selected':
      return { activeStep: 1, isError: false };
    case 'rejected':
      return { activeStep: 1, isError: true };
    case 'scanning':
      return { activeStep: 2, isError: false };
    case 'ready_to_repair':
      return { activeStep: 3, isError: false };
    case 'repairing':
    case 'validating_output':
      return { activeStep: 4, isError: false };
    case 'preview_ready':
    case 'partial':
      return { activeStep: 5, isError: false };
    case 'failed':
      return { activeStep: 4, isError: true };
    default:
      return { activeStep: 1, isError: false };
  }
}

export const WorkflowStepper: React.FC<WorkflowStepperProps> = ({ appState }) => {
  const { activeStep, isError } = getStepStatus(appState);

  return (
    <div
      className="overflow-x-auto"
      aria-label="Repair workflow progress"
    >
      <ol className="flex items-center justify-between min-w-[460px] gap-2">
        {STEPS.map((step, index) => {
          const isCompleted = step.id < activeStep && !(isError && step.id === activeStep);
          const isCurrent = step.id === activeStep;
          const isCurrentError = isCurrent && isError;

          return (
            <React.Fragment key={step.id}>
              <li className="flex items-center gap-2 shrink-0">
                <div
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold transition-colors ${
                    isCurrentError
                      ? 'bg-red-600 text-white'
                      : isCompleted
                        ? 'bg-[#16a34a] text-white'
                        : isCurrent
                          ? 'bg-[#facc15] text-[#0b0d0c] ring-4 ring-[#facc15]/20'
                          : 'bg-[#1b1f1d] text-slate-400 border border-white/15'
                  }`}
                >
                  {isCompleted ? <Check className="w-3.5 h-3.5" strokeWidth={2.5} /> : step.id}
                </div>
                <span
                  className={`text-xs sm:text-sm font-medium ${
                    isCurrentError
                      ? 'text-red-400'
                      : isCurrent
                        ? 'text-[#facc15] font-semibold'
                        : isCompleted
                          ? 'text-[#22c55e]'
                          : 'text-slate-400'
                  }`}
                >
                  {step.label}
                </span>
              </li>

              {index < STEPS.length - 1 && (
                <div
                  className={`flex-1 h-[2px] rounded-full transition-colors ${
                    step.id < activeStep ? 'bg-[#16a34a]' : 'bg-white/10'
                  }`}
                />
              )}
            </React.Fragment>
          );
        })}
      </ol>
    </div>
  );
};
