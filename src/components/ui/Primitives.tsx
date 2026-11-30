import React, { useEffect } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  ShieldAlert,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import { useFairRelief } from '../../context/FairReliefContext';

export function getSeverityColorClass(level: string): string {
  switch (level) {
    case 'Critical':
    case 'Rejected':
    case 'Out of Stock':
    case 'Critical Stock':
      return 'text-red-600 dark:text-red-400';
    case 'High':
    case 'Partially Allocated':
    case 'Near Capacity':
    case 'Low Stock':
      return 'text-amber-600 dark:text-amber-400';
    case 'Moderate':
    case 'Under Review':
    case 'In Transit':
    case 'Monitoring':
      return 'text-sky-600 dark:text-sky-400';
    case 'Delivered':
    case 'Approved':
    case 'Allocated':
    case 'Active':
    case 'Nominal':
    case 'Serviceable':
    case 'Adequate':
    case 'Reviewed':
    case 'Low':
      return 'text-emerald-600 dark:text-emerald-400';
    default:
      return 'text-muted';
  }
}

export const StatusLabel: React.FC<{
  status: string;
  className?: string;
}> = ({ status, className = '' }) => {
  const color = getSeverityColorClass(status);

  const renderIcon = () => {
    switch (status) {
      case 'Critical':
      case 'Out of Stock':
      case 'Critical Stock':
        return <AlertOctagon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
      case 'High':
      case 'Partially Allocated':
      case 'Low Stock':
        return <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
      case 'Moderate':
      case 'Pending':
      case 'Under Review':
      case 'Monitoring':
        return <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
      case 'In Transit':
        return <Truck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
      case 'Rejected':
        return <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
      case 'Delivered':
      case 'Approved':
      case 'Allocated':
      case 'Active':
      case 'Adequate':
      case 'Reviewed':
      case 'Nominal':
      case 'Serviceable':
      case 'Low':
        return <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
      default:
        return <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
    }
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${color} ${className}`}
    >
      {renderIcon()}
      <span>{status}</span>
    </span>
  );
};

export const SectionHeader: React.FC<{
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}> = ({ title, subtitle, actions }) => (
  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
    <div>
      <h2 className="text-lg font-semibold tracking-tight text-ink">{title}</h2>
      {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
  </div>
);

export const KpiCard: React.FC<{
  label: string;
  value: string | number;
  context?: string;
  icon: React.ReactNode;
  tone?: 'default' | 'critical' | 'warning' | 'success' | 'accent';
  onClick?: () => void;
}> = ({ label, value, context, icon, tone = 'default', onClick }) => {
  const toneIcon =
    tone === 'critical'
      ? 'text-red-600 dark:text-red-400'
      : tone === 'warning'
      ? 'text-amber-600 dark:text-amber-400'
      : tone === 'success'
      ? 'text-emerald-600 dark:text-emerald-400'
      : tone === 'accent'
      ? 'text-sky-600 dark:text-sky-400'
      : 'text-muted';

  const baseClass =
    'bg-surface border border-line rounded-lg p-4 text-left transition-colors duration-150';

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${baseClass} w-full hover:bg-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 cursor-pointer`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted whitespace-nowrap">{label}</span>
          <span className={`${toneIcon} shrink-0`}>{icon}</span>
        </div>
        <div className="mt-2.5 text-2xl font-semibold tracking-tight text-ink font-mono tabular-nums">
          {value}
        </div>
        {context && <div className="mt-1 text-[11px] text-muted truncate">{context}</div>}
      </button>
    );
  }

  return (
    <div className={baseClass}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted whitespace-nowrap">{label}</span>
        <span className={`${toneIcon} shrink-0`}>{icon}</span>
      </div>
      <div className="mt-2.5 text-2xl font-semibold tracking-tight text-ink font-mono tabular-nums">
        {value}
      </div>
      {context && <div className="mt-1 text-[11px] text-muted truncate">{context}</div>}
    </div>
  );
};

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, maxWidthClass = 'max-w-xl', children }) => {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`w-full ${maxWidthClass} max-h-[90vh] overflow-y-auto rounded-lg border border-line bg-surface shadow-2xl`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
          <div>
            <h3 className="text-base font-semibold text-ink">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="rounded-md p-1.5 text-muted hover:bg-elevated hover:text-ink focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
};

export const ConfirmDialog: React.FC<{
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => void;
  onCancel: () => void;
}> = ({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  tone = 'primary',
  onConfirm,
  onCancel,
}) => (
  <Modal open={open} onClose={onCancel} title={title} maxWidthClass="max-w-md">
    <div className="space-y-5">
      <div className="flex items-start gap-3 text-sm text-muted leading-relaxed">
        <ShieldAlert
          className={`mt-0.5 h-5 w-5 shrink-0 ${
            tone === 'danger' ? 'text-red-600 dark:text-red-400' : 'text-sky-600 dark:text-sky-400'
          }`}
          aria-hidden="true"
        />
        <p>{message}</p>
      </div>
      <div className="flex items-center justify-end gap-3 border-t border-line pt-4">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md border border-line bg-elevated px-4 py-2 text-xs font-medium text-ink hover:bg-canvas whitespace-nowrap"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className={`rounded-md px-4 py-2 text-xs font-semibold text-white whitespace-nowrap ${
            tone === 'danger'
              ? 'bg-red-600 hover:bg-red-500'
              : 'bg-sky-600 hover:bg-sky-500'
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </div>
  </Modal>
);

export const EmptyState: React.FC<{
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
}> = ({ title, description, actionLabel, onAction, icon }) => (
  <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-line bg-surface/50 px-6 py-12 text-center">
    {icon && <div className="mb-3 text-muted">{icon}</div>}
    <h3 className="text-sm font-semibold text-ink">{title}</h3>
    <p className="mt-1 max-w-md text-xs text-muted leading-relaxed">{description}</p>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="mt-4 rounded-md bg-sky-600 px-4 py-2 text-xs font-medium text-white hover:bg-sky-500"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useFairRelief();
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed top-16 left-4 right-4 sm:left-auto sm:w-full sm:max-w-sm z-50 flex flex-col gap-2 print:hidden"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const icon =
          t.type === 'error' ? (
            <XCircle className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0" />
          ) : t.type === 'warning' ? (
            <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
          ) : t.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : (
            <Info className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0" />
          );

        return (
          <div
            key={t.id}
            className="flex items-start gap-3 rounded-lg border border-line bg-elevated px-4 py-3 shadow-xl"
          >
            <div className="mt-0.5">{icon}</div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-ink">{t.title}</div>
              {t.description && (
                <div className="mt-0.5 text-xs text-muted">{t.description}</div>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss notification"
              className="rounded p-1 text-muted hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
