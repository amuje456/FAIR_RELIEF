import React, { useMemo, useState } from 'react';
import { History, Minus, Plus, Search, Trash2 } from 'lucide-react';
import { useFairRelief } from '../context/FairReliefContext';
import {
  classifyResourceStockStatus,
  RESOURCE_CATEGORIES,
} from '../engine/calculations';
import type {
  ResourceCategory,
  ResourceItem,
  ResourceStockStatus,
} from '../types/fairrelief';
import {
  ConfirmDialog,
  EmptyState,
  Modal,
  SectionHeader,
  StatusLabel,
} from '../components/ui/Primitives';

export const InventoryPage: React.FC = () => {
  const {
    resources,
    warehouses,
    allocations,
    deliveries,
    areas,
    addResource,
    updateResource,
    adjustResourceStock,
    deleteResource,
    pushToast,
    globalSearch,
    can,
  } = useFairRelief();

  const canManageInventory = can('manage_inventory');
  const canDeleteInventory = can('delete_inventory');

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [availFilter, setAvailFilter] = useState<'All' | ResourceStockStatus>('All');
  const [historyRes, setHistoryRes] = useState<ResourceItem | null>(null);
  const [deleteTargetRes, setDeleteTargetRes] = useState<ResourceItem | null>(null);

  // Add / Edit Resource Modal
  const [resModalOpen, setResModalOpen] = useState(false);
  const [editingRes, setEditingRes] = useState<ResourceItem | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ResourceCategory>('Water');
  const [quantityAvailable, setQuantityAvailable] = useState(500);
  const [unit, setUnit] = useState('units');
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.id ?? 'WH-CENTRAL');
  const [lowStockThreshold, setLowStockThreshold] = useState(150);
  const [condition, setCondition] = useState<ResourceItem['condition']>('Serviceable');
  const [expiryDate, setExpiryDate] = useState('');
  const [formError, setFormError] = useState('');

  // Stock Adjustment Modal (Add or Remove with confirmation)
  const [stockModalRes, setStockModalRes] = useState<ResourceItem | null>(null);
  const [stockMode, setStockMode] = useState<'add' | 'remove'>('add');
  const [stockAmount, setStockAmount] = useState(100);
  const [stockReason, setStockReason] = useState('');
  const [stockError, setStockError] = useState('');
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);

  const openAddModal = () => {
    setEditingRes(null);
    setName('');
    setCategory('Water');
    setQuantityAvailable(500);
    setUnit('units');
    setWarehouseId(warehouses[0]?.id ?? 'WH-CENTRAL');
    setLowStockThreshold(150);
    setCondition('Serviceable');
    setExpiryDate('');
    setFormError('');
    setResModalOpen(true);
  };

  const openEditModal = (r: ResourceItem) => {
    setEditingRes(r);
    setName(r.name);
    setCategory(r.category);
    setQuantityAvailable(r.quantityAvailable);
    setUnit(r.unit);
    setWarehouseId(r.warehouseId);
    setLowStockThreshold(r.lowStockThreshold);
    setCondition(r.condition);
    setExpiryDate(r.expiryDate ?? '');
    setFormError('');
    setResModalOpen(true);
  };

  const handleResourceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !unit.trim()) {
      setFormError('Resource name and unit are required.');
      return;
    }
    if (quantityAvailable < 0 || lowStockThreshold < 0) {
      setFormError('Quantities cannot be negative.');
      return;
    }
    const wh = warehouses.find((w) => w.id === warehouseId);
    if (editingRes) {
      updateResource(editingRes.id, {
        name: name.trim(),
        category,
        unit: unit.trim(),
        warehouseId,
        warehouseName: wh?.name ?? editingRes.warehouseName,
        lowStockThreshold: Math.round(lowStockThreshold),
        condition,
        expiryDate: expiryDate || null,
      });
      setResModalOpen(false);
    } else {
      const res = addResource({
        name: name.trim(),
        category,
        quantityAvailable: Math.round(quantityAvailable),
        unit: unit.trim(),
        warehouseId,
        warehouseName: wh?.name ?? 'Central Logistics Hub',
        lowStockThreshold: Math.round(lowStockThreshold),
        condition,
        expiryDate: expiryDate || null,
      });
      if (!res.ok) {
        setFormError(res.error ?? 'Could not add resource.');
        return;
      }
      setResModalOpen(false);
    }
  };

  const openAdjustModal = (res: ResourceItem, mode: 'add' | 'remove') => {
    setStockModalRes(res);
    setStockMode(mode);
    setStockAmount(50);
    setStockReason(mode === 'add' ? 'Depot replenishment batch' : 'Damaged / expired write-off');
    setStockError('');
  };

  const handleAdjustSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockModalRes) return;
    if (stockAmount <= 0 || Number.isNaN(stockAmount)) {
      setStockError('Adjustment quantity must be positive.');
      return;
    }
    if (stockMode === 'remove') {
      if (stockAmount > stockModalRes.quantityAvailable) {
        setStockError(
          `Cannot remove ${stockAmount}; only ${stockModalRes.quantityAvailable} available.`
        );
        return;
      }
      setConfirmRemoveOpen(true);
      return;
    }
    const res = adjustResourceStock(stockModalRes.id, Math.round(stockAmount), stockReason);
    if (!res.ok) {
      setStockError(res.error ?? 'Failed to add stock.');
      return;
    }
    setStockModalRes(null);
  };

  const executeConfirmedRemoval = () => {
    if (!stockModalRes) return;
    const res = adjustResourceStock(stockModalRes.id, -Math.round(stockAmount), stockReason);
    setConfirmRemoveOpen(false);
    if (!res.ok) {
      setStockError(res.error ?? 'Failed to remove stock.');
      return;
    }
    setStockModalRes(null);
  };

  const filteredResources = useMemo(() => {
    const localQ = search.trim().toLowerCase();
    const globalQ = globalSearch.trim().toLowerCase();
    return resources.filter((r) => {
      const matches = (term: string) =>
        !term ||
        r.name.toLowerCase().includes(term) ||
        r.warehouseName.toLowerCase().includes(term) ||
        r.category.toLowerCase().includes(term) ||
        r.id.toLowerCase().includes(term);
      if (!matches(localQ) || !matches(globalQ)) {
        return false;
      }
      if (catFilter !== 'All' && r.category !== catFilter) return false;
      const tier = classifyResourceStockStatus(r);
      if (availFilter !== 'All' && tier !== availFilter) return false;
      return true;
    });
  }, [resources, search, globalSearch, catFilter, availFilter]);

  const lowOrCriticalCount = resources.filter(
    (r) => classifyResourceStockStatus(r) !== 'Adequate'
  ).length;
  const areaNameById = useMemo(() => new Map(areas.map((a) => [a.id, a.name])), [areas]);

  const executeDeleteResource = () => {
    if (!deleteTargetRes) return;
    const res = deleteResource(deleteTargetRes.id);
    setDeleteTargetRes(null);
    if (!res.ok) {
      pushToast({
        type: 'error',
        title: 'Cannot Remove Resource',
        description: res.error ?? 'Active requests still reference this resource.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Centralized Resource Inventory"
        subtitle={`Tracking ${resources.length} emergency supply lines across ${warehouses.length} regional depots (${lowOrCriticalCount} low/critical/depleted lines).`}
        actions={
          canManageInventory ? (
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Resource
            </button>
          ) : (
            <span className="rounded-md border border-line bg-elevated px-3 py-1.5 text-[11px] font-medium text-muted">
              Read-Only Inventory
            </span>
          )
        }
      />

      {/* Warehouse summary strip */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {warehouses.map((wh) => {
          const whItems = resources.filter((r) => r.warehouseId === wh.id);
          const totalAvail = whItems.reduce((s, r) => s + r.quantityAvailable, 0);
          return (
            <div key={wh.id} className="rounded-lg border border-line bg-surface p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink">{wh.name}</span>
                <StatusLabel status={wh.capacityStatus} />
              </div>
              <div className="mt-1 text-[11px] text-muted">{wh.region}</div>
              <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5 text-xs">
                <span className="text-muted">{whItems.length} supply lines</span>
                <span className="font-mono tabular-nums font-semibold text-ink">
                  {totalAvail.toLocaleString()} available
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-line bg-surface p-3">
        <div className="relative min-w-[200px] flex-1 max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search resource or warehouse..."
            aria-label="Search inventory"
            className="w-full rounded-md border border-line bg-canvas py-1.5 pl-8 pr-3 text-xs text-ink placeholder:text-muted focus:border-sky-400 focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by category"
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink"
        >
          <option value="All">All Categories</option>
          {RESOURCE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by stock status"
          value={availFilter}
          onChange={(e) => setAvailFilter(e.target.value as 'All' | ResourceStockStatus)}
          className="rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink"
        >
          <option value="All">All Stock Levels</option>
          <option value="Adequate">Adequate</option>
          <option value="Low Stock">Low Stock</option>
          <option value="Critical Stock">Critical Stock</option>
          <option value="Out of Stock">Out of Stock</option>
        </select>
      </div>

      {filteredResources.length === 0 ? (
        <EmptyState
          title="No inventory items match filters"
          description="Clear search filters or wait for a Coordinator to register emergency supply lines."
          actionLabel={canManageInventory ? 'Add Resource' : undefined}
          onAction={canManageInventory ? openAddModal : undefined}
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-line text-muted">
                <th className="px-4 py-3 font-medium">Resource</th>
                <th className="px-4 py-3 font-medium">Category</th>
                <th className="px-4 py-3 font-medium">Warehouse</th>
                <th className="px-4 py-3 font-medium text-right">Total Pool</th>
                <th className="px-4 py-3 font-medium text-right">Available</th>
                <th className="px-4 py-3 font-medium text-right">Staged / Transit</th>
                <th className="px-4 py-3 font-medium text-right">Delivered (Cum.)</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Stock Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filteredResources.map((r) => {
                const stockTier = classifyResourceStockStatus(r);
                const undeliveredAllocated = Math.max(0, r.quantityAllocated - r.quantityDelivered);
                const totalPool = r.quantityAvailable + undeliveredAllocated + r.quantityReserved;

                return (
                  <tr key={r.id} className="hover:bg-elevated/40">
                    <td className="px-4 py-3">
                      <div className="font-medium text-ink">{r.name}</div>
                      <div className="text-[11px] text-muted font-mono">
                        {r.id} · {r.condition} · Unit: {r.unit}
                        {r.expiryDate ? ` · Exp ${r.expiryDate}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-muted">{r.category}</td>
                    <td className="px-4 py-3 text-muted">{r.warehouseName}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-muted">
                      {totalPool.toLocaleString()}
                      <div className="text-[10px]">{r.unit}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-ink">
                      {r.quantityAvailable.toLocaleString()}
                      <div className="text-[10px] font-normal text-muted">
                        Thresh: {r.lowStockThreshold.toLocaleString()}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                      {undeliveredAllocated.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                      {r.quantityDelivered.toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <StatusLabel status={stockTier} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        {canManageInventory && (
                          <>
                            <button
                              type="button"
                              onClick={() => openAdjustModal(r, 'add')}
                              aria-label={`Add stock to ${r.name}`}
                              className="inline-flex items-center gap-1 rounded border border-line bg-elevated px-2 py-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 hover:bg-canvas whitespace-nowrap"
                            >
                              <Plus className="h-3 w-3" />
                              Add
                            </button>
                            <button
                              type="button"
                              onClick={() => openAdjustModal(r, 'remove')}
                              aria-label={`Deduct stock from ${r.name}`}
                              className="inline-flex items-center gap-1 rounded border border-line bg-elevated px-2 py-1 text-[11px] font-medium text-amber-600 dark:text-amber-400 hover:bg-canvas whitespace-nowrap"
                            >
                              <Minus className="h-3 w-3" />
                              Deduct
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setHistoryRes(r)}
                          aria-label={`View allocation history for ${r.name}`}
                          className="inline-flex items-center gap-1 rounded border border-line bg-elevated px-2 py-1 text-[11px] font-medium text-sky-600 dark:text-sky-400 hover:bg-canvas whitespace-nowrap"
                        >
                          <History className="h-3 w-3" />
                          History
                        </button>
                        {canManageInventory && (
                          <button
                            type="button"
                            onClick={() => openEditModal(r)}
                            className="px-1.5 text-muted hover:text-ink whitespace-nowrap"
                          >
                            Edit
                          </button>
                        )}
                        {canDeleteInventory && (
                          <button
                            type="button"
                            onClick={() => setDeleteTargetRes(r)}
                            aria-label={`Delete resource ${r.name}`}
                            className="rounded p-1 text-muted hover:text-red-600 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Add / Edit Resource Modal */}
      <Modal
        open={resModalOpen}
        onClose={() => setResModalOpen(false)}
        title={editingRes ? `Edit ${editingRes.name}` : 'Add Resource to Inventory'}
      >
        <form onSubmit={handleResourceSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
              {formError}
            </div>
          )}

          <div>
            <label htmlFor="res-name" className="block text-xs font-medium text-ink mb-1">
              Resource Name *
            </label>
            <input
              id="res-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Water Purification Tablets (100-pack)"
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="res-cat" className="block text-xs font-medium text-ink mb-1">
                Category
              </label>
              <select
                id="res-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as ResourceCategory)}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
              >
                {RESOURCE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="res-unit" className="block text-xs font-medium text-ink mb-1">
                Unit *
              </label>
              <input
                id="res-unit"
                type="text"
                required
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
              />
            </div>
            <div>
              <label htmlFor="res-cond" className="block text-xs font-medium text-ink mb-1">
                Condition
              </label>
              <select
                id="res-cond"
                value={condition}
                onChange={(e) => setCondition(e.target.value as ResourceItem['condition'])}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
              >
                <option value="Serviceable">Serviceable</option>
                <option value="Inspected">Inspected</option>
                <option value="Cold-Chain">Cold-Chain</option>
                <option value="Field-Ready">Field-Ready</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {!editingRes && (
              <div>
                <label htmlFor="res-qty" className="block text-xs font-medium text-ink mb-1">
                  Initial Stock *
                </label>
                <input
                  id="res-qty"
                  type="number"
                  min={0}
                  required
                  value={quantityAvailable}
                  onChange={(e) => setQuantityAvailable(Number(e.target.value))}
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink font-mono"
                />
              </div>
            )}
            <div>
              <label htmlFor="res-thresh" className="block text-xs font-medium text-ink mb-1">
                Low-Stock Threshold
              </label>
              <input
                id="res-thresh"
                type="number"
                min={0}
                value={lowStockThreshold}
                onChange={(e) => setLowStockThreshold(Number(e.target.value))}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink font-mono"
              />
            </div>
            <div>
              <label htmlFor="res-wh" className="block text-xs font-medium text-ink mb-1">
                Warehouse
              </label>
              <select
                id="res-wh"
                value={warehouseId}
                onChange={(e) => setWarehouseId(e.target.value)}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
              >
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="res-exp" className="block text-xs font-medium text-ink mb-1">
              Expiry Date (Optional)
            </label>
            <input
              id="res-exp"
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink font-mono"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <button
              type="button"
              onClick={() => setResModalOpen(false)}
              className="rounded-md border border-line bg-elevated px-4 py-2 text-xs font-medium text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500"
            >
              {editingRes ? 'Save Changes' : 'Add Resource'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Add / Remove Stock Modal */}
      <Modal
        open={Boolean(stockModalRes)}
        onClose={() => setStockModalRes(null)}
        title={`${stockMode === 'add' ? 'Add Stock' : 'Remove Stock'} — ${stockModalRes?.name ?? ''}`}
        maxWidthClass="max-w-md"
      >
        {stockModalRes && (
          <form onSubmit={handleAdjustSubmit} className="space-y-4">
            {stockError && (
              <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
                {stockError}
              </div>
            )}
            <div className="text-xs text-muted">
              Current Available Stock:{' '}
              <span className="font-mono font-semibold text-ink">
                {stockModalRes.quantityAvailable.toLocaleString()} {stockModalRes.unit}
              </span>
            </div>

            <div>
              <label htmlFor="adj-amount" className="block text-xs font-medium text-ink mb-1">
                Quantity to {stockMode === 'add' ? 'Add' : 'Remove'} *
              </label>
              <input
                id="adj-amount"
                type="number"
                min={1}
                max={stockMode === 'remove' ? stockModalRes.quantityAvailable : undefined}
                value={stockAmount}
                onChange={(e) => setStockAmount(Number(e.target.value))}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink font-mono"
              />
            </div>

            <div>
              <label htmlFor="adj-reason" className="block text-xs font-medium text-ink mb-1">
                Adjustment Reason
              </label>
              <input
                id="adj-reason"
                type="text"
                value={stockReason}
                onChange={(e) => setStockReason(e.target.value)}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-line pt-4">
              <button
                type="button"
                onClick={() => setStockModalRes(null)}
                className="rounded-md border border-line bg-elevated px-4 py-2 text-xs font-medium text-ink"
              >
                Cancel
              </button>
              <button
                type="submit"
                className={`rounded-md px-4 py-2 text-xs font-semibold text-white ${
                  stockMode === 'add'
                    ? 'bg-emerald-600 hover:bg-emerald-500'
                    : 'bg-amber-600 hover:bg-amber-500'
                }`}
              >
                {stockMode === 'add' ? 'Add Stock' : 'Review Removal'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={confirmRemoveOpen}
        title="Confirm Stock Deduction"
        message={(() => {
          const safeAmt = Number.isFinite(stockAmount) ? Math.max(0, Math.round(stockAmount)) : 0;
          const nextAvail = Math.max(0, (stockModalRes?.quantityAvailable ?? 0) - safeAmt);
          return `Deduct ${safeAmt.toLocaleString()} ${stockModalRes?.unit ?? ''} from ${
            stockModalRes?.name ?? ''
          }? Available inventory will decrease to ${nextAvail.toLocaleString()}.`;
        })()}
        confirmLabel="Deduct Stock"
        tone="danger"
        onConfirm={executeConfirmedRemoval}
        onCancel={() => setConfirmRemoveOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(deleteTargetRes)}
        title="Remove Resource Line"
        message={`Remove ${deleteTargetRes?.name ?? ''} (${deleteTargetRes?.id ?? ''}) from centralized inventory? Resources referenced by active requests cannot be deleted.`}
        confirmLabel="Remove Resource"
        tone="danger"
        onConfirm={executeDeleteResource}
        onCancel={() => setDeleteTargetRes(null)}
      />

      {/* Allocation & Delivery History Modal */}
      <Modal
        open={Boolean(historyRes)}
        onClose={() => setHistoryRes(null)}
        title={`Allocation & Delivery History — ${historyRes?.name ?? ''}`}
        subtitle={
          historyRes
            ? `${historyRes.id} · ${historyRes.warehouseName} · ${historyRes.unit}`
            : undefined
        }
        maxWidthClass="max-w-2xl"
      >
        {historyRes && (() => {
          const resAllocs = allocations.filter((a) => a.resourceId === historyRes.id);
          const resDels = deliveries.filter((d) => d.resourceId === historyRes.id);
          return (
            <div className="space-y-5 text-xs">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-md border border-line bg-canvas p-3">
                  <div className="text-muted">Available</div>
                  <div className="mt-1 font-mono text-base font-semibold text-ink tabular-nums">
                    {historyRes.quantityAvailable.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-md border border-line bg-canvas p-3">
                  <div className="text-muted">Reserved</div>
                  <div className="mt-1 font-mono text-base font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                    {historyRes.quantityReserved.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-md border border-line bg-canvas p-3">
                  <div className="text-muted">Allocated (Cum.)</div>
                  <div className="mt-1 font-mono text-base font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums">
                    {historyRes.quantityAllocated.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-md border border-line bg-canvas p-3">
                  <div className="text-muted">Delivered (Cum.)</div>
                  <div className="mt-1 font-mono text-base font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {historyRes.quantityDelivered.toLocaleString()}
                  </div>
                </div>
              </div>

              <div>
                <h4 className="font-semibold text-ink mb-2">
                  Allocations ({resAllocs.length})
                </h4>
                {resAllocs.length === 0 ? (
                  <p className="text-muted py-2">No recorded allocations for this resource.</p>
                ) : (
                  <div className="divide-y divide-line max-h-48 overflow-y-auto rounded-md border border-line px-3">
                    {resAllocs.map((a) => (
                      <div key={a.id} className="py-2 flex items-start justify-between gap-3">
                        <div>
                          <div className="font-medium text-ink">
                            {areaNameById.get(a.areaId) ?? a.areaId} ·{' '}
                            <span className="font-mono">{a.quantity.toLocaleString()} {a.unit}</span>
                          </div>
                          <div className="text-[11px] text-muted">
                            {a.requestId} · {a.strategyUsed} · {a.reason}
                          </div>
                        </div>
                        <span className="font-mono text-[10px] text-muted whitespace-nowrap">
                          {new Date(a.allocatedAt).toLocaleDateString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h4 className="font-semibold text-ink mb-2">
                  Confirmed Deliveries ({resDels.length})
                </h4>
                {resDels.length === 0 ? (
                  <p className="text-muted py-2">No confirmed deliveries recorded yet.</p>
                ) : (
                  <div className="divide-y divide-line max-h-48 overflow-y-auto rounded-md border border-line px-3">
                    {resDels.map((d) => (
                      <div key={d.id} className="py-2 flex items-start justify-between gap-3">
                        <div>
                          <div className="font-medium text-emerald-600 dark:text-emerald-400">
                            {d.id} · {areaNameById.get(d.areaId) ?? d.areaId} ·{' '}
                            <span className="font-mono">{d.quantity.toLocaleString()} {d.unit}</span>
                          </div>
                          <div className="text-[11px] text-muted">
                            {d.requestId} · Confirmed by {d.confirmedBy}
                            {d.notes ? ` — ${d.notes}` : ''}
                          </div>
                        </div>
                        <span className="font-mono text-[10px] text-muted whitespace-nowrap">
                          {new Date(d.deliveredAt).toLocaleDateString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
};
