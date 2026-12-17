import { useState, type FormEvent } from 'react';
import { PackagePlus, X } from 'lucide-react';
import type { MaterialRequest, RawMaterial, UserAccount } from '../types.ts';
import { INDIAN_STATES_UTS, RAW_MATERIAL_CATEGORIES } from '../data/indiaData.ts';
import { apiFetch } from '../lib/api.ts';
import { formatINR } from '../utils/craftLogic.ts';

interface RawMaterialsViewProps {
  materials: RawMaterial[];
  requests: MaterialRequest[];
  signedInUser: UserAccount | null;
  onRefresh: () => Promise<void>;
  onRequireSignIn: () => void;
}

export function RawMaterialsView({
  materials,
  requests,
  signedInUser,
  onRefresh,
  onRequireSignIn,
}: RawMaterialsViewProps) {
  const [category, setCategory] = useState('All');
  const [showAddForm, setShowAddForm] = useState(false);
  const [quoteMaterial, setQuoteMaterial] = useState<RawMaterial | null>(null);
  const [quoteQty, setQuoteQty] = useState(10);
  const [quoteNotes, setQuoteNotes] = useState('');
  const [msg, setMsg] = useState('');

  // New Supply Lot Form
  const [title, setTitle] = useState('');
  const [supplierName, setSupplierName] = useState(signedInUser?.name || '');
  const [originState, setOriginState] = useState('Karnataka');
  const [lotCategory, setLotCategory] = useState(RAW_MATERIAL_CATEGORIES[1]);
  const [unit, setUnit] = useState('kg');
  const [unitPrice, setUnitPrice] = useState(450);
  const [minBulkQty, setMinBulkQty] = useState(10);
  const [availableStock, setAvailableStock] = useState(150);
  const [description, setDescription] = useState('');

  const filtered = materials.filter((m) => category === 'All' || m.category === category);

  const handleCreateLot = async (e: FormEvent) => {
    e.preventDefault();
    if (!signedInUser) {
      onRequireSignIn();
      return;
    }
    setMsg('');
    try {
      await apiFetch('/api/store/raw-materials', {
        method: 'POST',
        body: JSON.stringify({
          title,
          supplierName,
          originState,
          category: lotCategory,
          unit,
          unitPrice,
          minBulkQty,
          availableStock,
          description,
        }),
      });
      setTitle('');
      setDescription('');
      setShowAddForm(false);
      setMsg('Raw material supply lot published.');
      await onRefresh();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Unable to list supply lot.');
    }
  };

  const handleRequestQuote = async (e: FormEvent) => {
    e.preventDefault();
    if (!quoteMaterial) return;
    if (!signedInUser) {
      onRequireSignIn();
      return;
    }
    setMsg('');
    try {
      await apiFetch('/api/store/material-requests', {
        method: 'POST',
        body: JSON.stringify({
          materialId: quoteMaterial.id,
          quantity: quoteQty,
          notes: quoteNotes,
        }),
      });
      setQuoteMaterial(null);
      setQuoteNotes('');
      setMsg('Bulk quote request recorded.');
      await onRefresh();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Unable to submit quote request.');
    }
  };

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#242421]/10 pb-6">
        <div>
          <p className="font-mono text-xs tracking-widest text-[#5C2B20] uppercase">Workshop Supply Network</p>
          <h1 className="font-serif-display text-4xl sm:text-5xl text-[#242421] mt-1">Raw Material Hub</h1>
          <p className="text-sm text-[#242421]/75 mt-2">
            Direct cooperative sourcing for natural fibers, mineral clays, botanical dyes, and seasoned timber.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (!signedInUser) {
              onRequireSignIn();
              return;
            }
            setShowAddForm((v) => !v);
          }}
          className="px-5 py-2.5 bg-[#183C32] hover:bg-[#112C24] text-[#F7F2E9] text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <PackagePlus className="w-4 h-4" />
          <span>{showAddForm ? 'Close Form' : 'List New Raw Material Supply Lot'}</span>
        </button>
      </div>

      {msg && <div className="mt-4 p-3 bg-[#EFE8DA] text-[#183C32] text-xs border border-[#183C32]/20">{msg}</div>}

      {showAddForm && (
        <form onSubmit={handleCreateLot} className="mt-6 bg-[#FBF8F2] border border-[#242421]/15 p-6 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="md:col-span-2">
            <label className="block mb-1 font-medium">Material Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Raw Tussar Silk Cocoon Yarn"
              className="w-full px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
            />
          </div>
          <div>
            <label className="block mb-1 font-medium">Category</label>
            <select
              value={lotCategory}
              onChange={(e) => setLotCategory(e.target.value)}
              className="w-full px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
            >
              {RAW_MATERIAL_CATEGORIES.filter((c) => c !== 'All').map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block mb-1 font-medium">Supplier / Cooperative Name</label>
            <input
              type="text"
              required
              value={supplierName}
              onChange={(e) => setSupplierName(e.target.value)}
              className="w-full px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
            />
          </div>
          <div>
            <label className="block mb-1 font-medium">Origin State</label>
            <select
              value={originState}
              onChange={(e) => setOriginState(e.target.value)}
              className="w-full px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
            >
              {INDIAN_STATES_UTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block mb-1 font-medium">Unit Price (₹)</label>
              <input
                type="number"
                min={1}
                required
                value={unitPrice}
                onChange={(e) => setUnitPrice(Number(e.target.value))}
                className="w-full px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15 font-mono"
              />
            </div>
            <div>
              <label className="block mb-1 font-medium">Unit</label>
              <input
                type="text"
                required
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
              />
            </div>
          </div>
          <div>
            <label className="block mb-1 font-medium">Min Bulk Qty</label>
            <input
              type="number"
              min={1}
              required
              value={minBulkQty}
              onChange={(e) => setMinBulkQty(Number(e.target.value))}
              className="w-full px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15 font-mono"
            />
          </div>
          <div>
            <label className="block mb-1 font-medium">Available Stock</label>
            <input
              type="number"
              min={1}
              required
              value={availableStock}
              onChange={(e) => setAvailableStock(Number(e.target.value))}
              className="w-full px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15 font-mono"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block mb-1 font-medium">Material Provenance Notes</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
            />
          </div>
          <div className="md:col-span-3 flex justify-end">
            <button type="submit" className="px-6 py-2.5 bg-[#5C2B20] text-[#FBF8F2] font-semibold cursor-pointer">
              Publish Supply Lot
            </button>
          </div>
        </form>
      )}

      {/* Category Filter Pills */}
      <div className="mt-6 flex flex-wrap gap-2">
        {RAW_MATERIAL_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-3.5 py-1.5 text-xs font-medium border cursor-pointer ${
              category === cat
                ? 'bg-[#183C32] text-[#F7F2E9] border-[#183C32]'
                : 'bg-[#FBF8F2] text-[#242421] border-[#242421]/15'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Supply Lot Cards */}
      <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filtered.map((mat) => (
          <article key={mat.id} className="bg-[#FBF8F2] border border-[#242421]/12 p-6 flex flex-col justify-between">
            <div>
              <p className="font-mono text-[11px] text-[#5C2B20]">
                {mat.originState} · {mat.category}
              </p>
              <h3 className="font-serif-display text-2xl text-[#242421] mt-1">{mat.title}</h3>
              <p className="text-xs text-[#242421]/75 mt-1">Supplier: {mat.supplierName}</p>
              <p className="text-xs text-[#242421]/80 mt-3 leading-relaxed">{mat.description}</p>
            </div>
            <div className="mt-5 pt-4 border-t border-[#242421]/10 space-y-3">
              <div className="grid grid-cols-3 gap-2 text-xs font-mono">
                <div>
                  <p className="text-[10px] text-[#242421]/60">UNIT PRICE</p>
                  <p className="font-semibold">
                    {formatINR(mat.unitPrice)}/{mat.unit}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-[#242421]/60">MIN BULK</p>
                  <p className="font-semibold">
                    {mat.minBulkQty} {mat.unit}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-[#242421]/60">AVAILABLE</p>
                  <p className="font-semibold text-[#183C32]">
                    {mat.availableStock} {mat.unit}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!signedInUser) {
                    onRequireSignIn();
                    return;
                  }
                  setQuoteMaterial(mat);
                  setQuoteQty(mat.minBulkQty);
                }}
                className="w-full py-2.5 bg-[#183C32] hover:bg-[#112C24] text-[#F7F2E9] text-xs font-semibold cursor-pointer"
              >
                Request Bulk Quote
              </button>
            </div>
          </article>
        ))}
      </div>

      {/* Material Requests Tracker Table */}
      {requests.length > 0 && (
        <section className="mt-12 bg-[#FBF8F2] border border-[#242421]/12 p-6">
          <h2 className="font-serif-display text-2xl text-[#242421] mb-4">Your Material Requests</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#242421]/15 font-mono text-[#242421]/65">
                  <th className="py-2 pr-4">Material</th>
                  <th className="py-2 pr-4">Qty</th>
                  <th className="py-2 pr-4">Notes</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((r) => (
                  <tr key={r.id} className="border-b border-[#242421]/10">
                    <td className="py-2.5 pr-4 font-medium">{r.materialTitle}</td>
                    <td className="py-2.5 pr-4 font-mono tabular-nums">{r.quantity}</td>
                    <td className="py-2.5 pr-4 text-[#242421]/75">{r.notes || 'Standard dispatch'}</td>
                    <td className="py-2.5 font-semibold text-[#183C32]">{r.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Quote Modal */}
      {quoteMaterial && (
        <div className="fixed inset-0 z-50 bg-[#1B0F0A]/75 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Request Raw Material Bulk Quote">
          <form onSubmit={handleRequestQuote} className="bg-[#FBF8F2] border border-[#242421]/15 max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#242421]/10 pb-2">
              <h3 className="font-serif-display text-2xl">Request Bulk Quote</h3>
              <button type="button" onClick={() => setQuoteMaterial(null)} aria-label="Close quote modal" className="p-1 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs font-semibold text-[#5C2B20]">{quoteMaterial.title}</p>
            <div>
              <label className="block text-xs font-medium mb-1">Quantity ({quoteMaterial.unit})</label>
              <input
                type="number"
                min={quoteMaterial.minBulkQty}
                required
                value={quoteQty}
                onChange={(e) => setQuoteQty(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs font-mono bg-[#F7F2E9] border border-[#242421]/15"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Workshop Delivery Notes</label>
              <textarea
                rows={2}
                value={quoteNotes}
                onChange={(e) => setQuoteNotes(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#F7F2E9] border border-[#242421]/15"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setQuoteMaterial(null)} className="px-4 py-2 text-xs border border-[#242421]/20 cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-5 py-2 text-xs font-semibold bg-[#183C32] text-[#F7F2E9] cursor-pointer">
                Submit Quote Request
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
