import React from 'react';
import { CheckCircle2, RotateCcw, ShieldAlert, XCircle } from 'lucide-react';
import { useFairRelief } from '../context/FairReliefContext';
import { computeCategoryDemandAndSupply } from '../engine/calculations';
import { SectionHeader, StatusLabel } from '../components/ui/Primitives';

export const AlternativesPage: React.FC = () => {
  const {
    activeDisasterId,
    activeDisasterRequests,
    resources,
    alternatives,
    updateAlternativeStatus,
    can,
  } = useFairRelief();

  const canManageAlternatives = can('manage_alternatives');

  const categorySummary = computeCategoryDemandAndSupply(
    activeDisasterId,
    activeDisasterRequests,
    resources
  );

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Alternative Resource Finder"
        subtitle="Controlled, pre-vetted substitute mappings when primary emergency supplies are insufficient. Medical substitutions require clinical sign-off."
      />

      <div className="rounded-lg border border-line bg-surface p-4 text-xs text-muted flex items-start gap-3">
        <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
        <p>
          Substitutions are sourced exclusively from controlled logistics compatibility rules—never invented dynamically by generative AI. Review stock availability and approval requirements before confirming an alternative.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {alternatives.map((alt) => {
          const altResource = alt.alternativeResourceId
            ? resources.find((r) => r.id === alt.alternativeResourceId)
            : null;
          const altAvailableQty = altResource?.quantityAvailable ?? 0;
          const catStats = categorySummary.find((c) => c.category === alt.requestedCategory);
          const unmetInCategory = catStats
            ? Math.max(0, catStats.requested - catStats.allocated)
            : 0;

          return (
            <article
              key={alt.id}
              className="rounded-lg border border-line bg-surface p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-mono text-muted">
                      {alt.id} · {alt.requestedCategory} Category
                    </div>
                    <h3 className="mt-0.5 text-sm font-semibold text-ink">
                      {alt.requestedResourceName}
                    </h3>
                  </div>
                  <StatusLabel
                    status={
                      alt.status === 'Approved'
                        ? 'Approved'
                        : alt.status === 'Rejected'
                        ? 'Rejected'
                        : 'Pending'
                    }
                  />
                </div>

                <div className="rounded-md border border-line bg-canvas/70 p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted">Approved Substitute:</span>
                    <span className="font-semibold text-sky-600 dark:text-sky-400 text-right">
                      {alt.alternativeResourceName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted">Compatibility:</span>
                    <span className="text-ink">{alt.compatibilityLevel}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted">Substitute Stock Available:</span>
                    <span
                      className={`font-mono tabular-nums font-semibold ${
                        altAvailableQty > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {altAvailableQty > 0
                        ? `${altAvailableQty.toLocaleString()} ${altResource?.unit ?? 'units'}`
                        : 'Not currently in stock'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted">Current Unallocated Demand:</span>
                    <span className="font-mono tabular-nums text-amber-600 dark:text-amber-400">
                      {unmetInCategory.toLocaleString()} units
                    </span>
                  </div>
                </div>

                <p className="text-xs text-muted leading-relaxed">{alt.reason}</p>

                <div className="text-[11px] text-muted space-y-0.5">
                  <div>
                    <span className="font-medium text-ink">Conversion: </span>
                    {alt.conversionNote}
                  </div>
                  <div>
                    <span className="font-medium text-ink">Approval Gate: </span>
                    {alt.approvalRequirement}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
                {canManageAlternatives ? (
                  <>
                    {alt.status !== 'Suggested' && (
                      <button
                        type="button"
                        onClick={() => updateAlternativeStatus(alt.id, 'Suggested')}
                        className="inline-flex items-center gap-1 rounded-md border border-line bg-elevated px-3 py-1.5 text-xs font-medium text-muted hover:text-ink"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reset
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => updateAlternativeStatus(alt.id, 'Rejected')}
                      className="inline-flex items-center gap-1 rounded-md border border-line bg-elevated px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-canvas"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={altAvailableQty === 0}
                      onClick={() => updateAlternativeStatus(alt.id, 'Approved')}
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {altAvailableQty > 0 ? 'Approve Substitute' : 'Unavailable'}
                    </button>
                  </>
                ) : (
                  <span className="text-[11px] text-muted">
                    Substitute approval requires Coordinator or Administrator role
                  </span>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
