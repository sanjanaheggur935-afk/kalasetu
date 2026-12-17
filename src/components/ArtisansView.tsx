import { useMemo, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, MapPin, Search } from 'lucide-react';
import type {
  ArtisanProfile,
  BulkPaymentMethod,
  DeliveryMode,
  Product,
  UserAccount,
} from '../types.ts';
import { INDIAN_STATES_UTS } from '../data/indiaData.ts';
import { apiFetch } from '../lib/api.ts';
import { calculateBulkQuoteTotals, formatINR } from '../utils/craftLogic.ts';
import { CraftArtworkPlate } from './CraftArtworkPlate.tsx';

interface ArtisansViewProps {
  artisans: ArtisanProfile[];
  products: Product[];
  selectedArtisanId: string | null;
  customerUser: UserAccount | null;
  onSelectArtisan: (id: string | null) => void;
  onInspectProduct: (product: Product) => void;
  onOpenArtisanLogin: () => void;
  onRequireCustomerLogin: () => void;
  onBulkSubmitted: () => void;
}

export function ArtisansView({
  artisans,
  products,
  selectedArtisanId,
  customerUser,
  onSelectArtisan,
  onInspectProduct,
  onOpenArtisanLogin,
  onRequireCustomerLogin,
  onBulkSubmitted,
}: ArtisansViewProps) {
  const [query, setQuery] = useState('');
  const [stateFilter, setStateFilter] = useState('All');

  // Direct Studio Commission Form state
  const [productTitle, setProductTitle] = useState('Custom Studio Commission');
  const [quantity, setQuantity] = useState(5);
  const [targetUnitPrice, setTargetUnitPrice] = useState(1800);
  const [requiredDate, setRequiredDate] = useState('');
  const [customNotes, setCustomNotes] = useState('');
  const [contactPhone, setContactPhone] = useState(customerUser?.phone || '');
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>('Insured Courier Parcel');
  const [deliveryCity, setDeliveryCity] = useState('');
  const [deliveryState, setDeliveryState] = useState('Karnataka');
  const [deliveryPin, setDeliveryPin] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<BulkPaymentMethod>('50% Workshop Advance + 50% on Delivery');
  const [billingNote, setBillingNote] = useState('');
  const [formMsg, setFormMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const selectedArtisan = useMemo(
    () => artisans.find((a) => a.id === selectedArtisanId) || null,
    [artisans, selectedArtisanId]
  );

  const filteredArtisans = useMemo(() => {
    return artisans.filter((a) => {
      if (stateFilter !== 'All' && a.state !== stateFilter) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        return (
          a.studioName.toLowerCase().includes(q) ||
          a.ownerName.toLowerCase().includes(q) ||
          a.specialization.toLowerCase().includes(q) ||
          a.state.toLowerCase().includes(q) ||
          a.location.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [artisans, query, stateFilter]);

  if (selectedArtisan) {
    const studioWorks = products.filter((p) => p.artisanId === selectedArtisan.id && p.status === 'active');
    const estimate = calculateBulkQuoteTotals({ quantity, unitPrice: targetUnitPrice });

    const handleDirectCommission = async (e: FormEvent) => {
      e.preventDefault();
      if (!customerUser) {
        onRequireCustomerLogin();
        return;
      }
      setSubmitting(true);
      setFormMsg('');
      try {
        await apiFetch('/api/store/bulk-enquiries', {
          method: 'POST',
          body: JSON.stringify({
            productTitle,
            artisanId: selectedArtisan.id,
            quantity,
            targetUnitPrice,
            requiredDate,
            customizationNotes: customNotes,
            contactPhone,
            deliveryMode,
            deliveryCity,
            deliveryState,
            deliveryPin,
            deliveryAddress,
            paymentMethod,
            billingNote,
          }),
        });
        setFormMsg('Direct commission submitted to workshop! Track progress in Customer Account.');
        onBulkSubmitted();
      } catch (err) {
        setFormMsg(err instanceof Error ? err.message : 'Could not submit commission.');
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-10">
        <button
          type="button"
          onClick={() => onSelectArtisan(null)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5C2B20] mb-6 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Artisans Directory</span>
        </button>

        <div className="bg-[#FBF8F2] border border-[#242421]/12 p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-4">
            <img
              src={selectedArtisan.portraitUrl || '/src/assets/images/heritage_artisan_portrait_1797434443131.jpg'}
              alt={selectedArtisan.studioName}
              referrerPolicy="no-referrer"
              className="w-full h-72 object-cover border border-[#242421]/15"
            />
          </div>
          <div className="lg:col-span-8 space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-mono text-xs text-[#5C2B20] uppercase">{selectedArtisan.specialization}</span>
              {selectedArtisan.verified && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#183C32]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Verified Artisan Studio
                </span>
              )}
            </div>
            <h1 className="font-serif-display text-4xl sm:text-5xl text-[#242421]">{selectedArtisan.studioName}</h1>
            <p className="text-sm text-[#242421]/80 flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#5C2B20]" />
              <span>
                Master {selectedArtisan.ownerName} · {selectedArtisan.location}, {selectedArtisan.state}
              </span>
            </p>
            <p className="text-sm sm:text-base text-[#242421]/85 leading-relaxed pt-2">{selectedArtisan.bio}</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-3 border-t border-[#242421]/10 text-xs">
              <div>
                <p className="text-[#242421]/60">Family Heritage</p>
                <p className="font-medium mt-0.5 line-clamp-2">{selectedArtisan.familyHeritage}</p>
              </div>
              <div>
                <p className="text-[#242421]/60">Experience</p>
                <p className="font-mono font-semibold text-base mt-0.5">{selectedArtisan.experienceYears} years</p>
              </div>
              <div>
                <p className="text-[#242421]/60">Monthly Capacity</p>
                <p className="font-mono font-semibold text-base mt-0.5">{selectedArtisan.monthlyCapacity} pieces/mo</p>
              </div>
            </div>
          </div>
        </div>

        {/* Studio Live Works */}
        <section className="mt-10">
          <h2 className="font-serif-display text-3xl text-[#242421] mb-4">
            Live Creations from {selectedArtisan.studioName} ({studioWorks.length})
          </h2>
          {studioWorks.length === 0 ? (
            <p className="text-sm text-[#242421]/70 bg-[#FBF8F2] border border-[#242421]/10 p-6">
              This workshop has not published live pieces yet—you can still submit a custom commission below.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {studioWorks.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onInspectProduct(p)}
                  className="bg-[#FBF8F2] border border-[#242421]/12 p-4 text-left hover:border-[#5C2B20] cursor-pointer"
                >
                  <CraftArtworkPlate
                    image={p.images[0]}
                    title={p.title}
                    category={p.category}
                    accessionCode={p.accessionCode}
                    state={p.state}
                    className="aspect-[4/3]"
                  />
                  <h3 className="font-serif-display text-2xl text-[#242421] mt-3 truncate">{p.title}</h3>
                  <p className="font-mono text-sm font-semibold mt-1">{formatINR(p.price)}</p>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Direct Bulk / Custom Commission Form */}
        <section className="mt-12 bg-[#FBF8F2] border border-[#242421]/15 p-7">
          <h2 className="font-serif-display text-3xl text-[#242421]">Direct Bulk & Custom Studio Commission</h2>
          <p className="text-sm text-[#242421]/75 mt-1">
            Commission heirloom sets, wedding favours, or architectural decor directly with {selectedArtisan.studioName}.
          </p>
          {formMsg && (
            <div className="mt-4 p-3 bg-[#EFE8DA] text-[#183C32] text-xs border border-[#183C32]/20">{formMsg}</div>
          )}
          <form onSubmit={handleDirectCommission} className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block mb-1 font-medium">Commission Title / Craft Piece</label>
              <input
                type="text"
                required
                value={productTitle}
                onChange={(e) => setProductTitle(e.target.value)}
                className="w-full px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block mb-1 font-medium">Quantity (min 2)</label>
                <input
                  type="number"
                  min={2}
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(2, Number(e.target.value) || 2))}
                  className="w-full px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15 font-mono"
                />
              </div>
              <div>
                <label className="block mb-1 font-medium">Target Unit ₹</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={targetUnitPrice}
                  onChange={(e) => setTargetUnitPrice(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15 font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block mb-1 font-medium">Required Delivery Date</label>
              <input
                type="date"
                required
                value={requiredDate}
                onChange={(e) => setRequiredDate(e.target.value)}
                className="w-full px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
              />
            </div>
            <div>
              <label className="block mb-1 font-medium">Contact Phone</label>
              <input
                type="tel"
                required
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                className="w-full px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
              />
            </div>

            {customerUser?.savedAddresses && customerUser.savedAddresses.length > 0 && (
              <div className="md:col-span-2 flex flex-wrap items-center gap-2">
                <span className="text-[#242421]/65">Saved addresses:</span>
                {customerUser.savedAddresses.map((addr) => (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => {
                      setDeliveryAddress(addr.line1);
                      setDeliveryCity(addr.city);
                      setDeliveryState(addr.state);
                      setDeliveryPin(addr.pinCode);
                      if (addr.phone) setContactPhone(addr.phone);
                    }}
                    className="px-2.5 py-1 bg-[#EFE8DA] border border-[#242421]/15 cursor-pointer"
                  >
                    Fill {addr.label}
                  </button>
                ))}
              </div>
            )}

            <div>
              <label className="block mb-1 font-medium">Delivery Mode</label>
              <select
                value={deliveryMode}
                onChange={(e) => setDeliveryMode(e.target.value as DeliveryMode)}
                className="w-full px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
              >
                <option value="Insured Courier Parcel">Insured Courier Parcel</option>
                <option value="Export-Grade Wooden Crate / Freight">Export-Grade Wooden Crate / Freight</option>
                <option value="Direct Workshop Pickup">Direct Workshop Pickup</option>
              </select>
            </div>
            <div>
              <label className="block mb-1 font-medium">Payment Method Preference</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as BulkPaymentMethod)}
                className="w-full px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
              >
                <option value="50% Workshop Advance + 50% on Delivery">50% Workshop Advance + 50% on Delivery</option>
                <option value="Full Online Payment (UPI/Card/NetBanking)">Full Online Payment (UPI/Card/NetBanking)</option>
                <option value="Direct NEFT/RTGS/UPI Bank Transfer">Direct NEFT/RTGS/UPI Bank Transfer</option>
                <option value="Cash on Delivery (Insured Freight)">Cash on Delivery (Insured Freight)</option>
              </select>
            </div>

            <div className="grid grid-cols-3 gap-2 md:col-span-2">
              <input
                type="text"
                required
                placeholder="City"
                value={deliveryCity}
                onChange={(e) => setDeliveryCity(e.target.value)}
                className="px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
              />
              <select
                value={deliveryState}
                onChange={(e) => setDeliveryState(e.target.value)}
                className="px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
              >
                {INDIAN_STATES_UTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                placeholder="PIN Code"
                value={deliveryPin}
                onChange={(e) => setDeliveryPin(e.target.value)}
                className="px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15 font-mono"
              />
            </div>

            <div className="md:col-span-2">
              <input
                type="text"
                required
                placeholder="Full Delivery Address"
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                className="w-full px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
              />
            </div>

            <div>
              <input
                type="text"
                placeholder="Customization notes (motifs, colours, finishes)"
                value={customNotes}
                onChange={(e) => setCustomNotes(e.target.value)}
                className="w-full px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
              />
            </div>
            <div>
              <input
                type="text"
                placeholder="Optional Company / GSTIN / Billing Note"
                value={billingNote}
                onChange={(e) => setBillingNote(e.target.value)}
                className="w-full px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
              />
            </div>

            <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[#242421]/10">
              <span className="font-mono text-sm">
                Estimated Subtotal: <strong>{formatINR(estimate.subtotal)}</strong>
              </span>
              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-2.5 bg-[#183C32] text-[#F7F2E9] font-semibold cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Sending...' : 'Send Direct Commission Request'}
              </button>
            </div>
          </form>
        </section>
      </div>
    );
  }

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#242421]/10 pb-8">
        <div>
          <p className="font-mono text-xs tracking-widest text-[#5C2B20] uppercase">Independent Workshops</p>
          <h1 className="font-serif-display text-4xl sm:text-5xl text-[#242421] mt-1">Master Artisans Directory</h1>
          <p className="text-sm text-[#242421]/75 mt-2">
            Every studio listed here is registered directly by its craftspersons—never intermediary agencies.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenArtisanLogin}
          className="px-5 py-2.5 bg-[#5C2B20] hover:bg-[#472017] text-[#FBF8F2] text-xs font-semibold whitespace-nowrap cursor-pointer"
        >
          Artisan Login & Studio Setup
        </button>
      </div>

      <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-3 bg-[#FBF8F2] border border-[#242421]/12 p-4">
        <div className="relative md:col-span-2">
          <Search className="w-4 h-4 text-[#242421]/50 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search studio name, master artisan, specialization, or city..."
            aria-label="Search artisans"
            className="w-full pl-9 pr-3 py-2 text-xs bg-[#F7F2E9] border border-[#242421]/15"
          />
        </div>
        <select
          value={stateFilter}
          onChange={(e) => setStateFilter(e.target.value)}
          aria-label="Filter artisans by state"
          className="px-3 py-2 text-xs bg-[#F7F2E9] border border-[#242421]/15"
        >
          <option value="All">All Indian States & UTs</option>
          {INDIAN_STATES_UTS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {filteredArtisans.length === 0 ? (
        <div className="mt-8 bg-[#FBF8F2] border border-[#242421]/12 p-12 text-center">
          <h2 className="font-serif-display text-3xl text-[#242421]">No Artisan Studios Registered Yet</h2>
          <p className="text-sm text-[#242421]/75 max-w-md mx-auto mt-2">
            Register an Artisan account to set up your studio profile, showcase family craft heritage, and publish live pieces.
          </p>
          <button
            type="button"
            onClick={onOpenArtisanLogin}
            className="mt-5 px-6 py-2.5 bg-[#5C2B20] text-[#FBF8F2] text-xs font-semibold cursor-pointer"
          >
            Register as Artisan
          </button>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredArtisans.map((art) => (
            <article key={art.id} className="bg-[#FBF8F2] border border-[#242421]/12 p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-start gap-4">
                  <img
                    src={art.portraitUrl || '/src/assets/images/heritage_artisan_portrait_1797434443131.jpg'}
                    alt={art.studioName}
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 object-cover border border-[#242421]/15 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h3 className="font-serif-display text-2xl text-[#242421] truncate">{art.studioName}</h3>
                      {art.verified && <CheckCircle2 className="w-4 h-4 text-[#183C32] shrink-0" />}
                    </div>
                    <p className="text-xs text-[#5C2B20] font-medium">{art.specialization}</p>
                    <p className="text-xs text-[#242421]/65 mt-0.5">
                      {art.location}, {art.state}
                    </p>
                  </div>
                </div>
                <p className="text-xs text-[#242421]/80 mt-4 line-clamp-3 leading-relaxed">{art.bio}</p>
              </div>

              <button
                type="button"
                onClick={() => onSelectArtisan(art.id)}
                className="mt-5 w-full py-2.5 px-4 bg-[#183C32] hover:bg-[#112C24] text-[#F7F2E9] text-xs font-semibold inline-flex items-center justify-between cursor-pointer"
              >
                <span>Visit Studio</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
