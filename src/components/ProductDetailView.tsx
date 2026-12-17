import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Heart,
  Package,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Truck,
} from 'lucide-react';
import type {
  ArtisanProfile,
  BulkPaymentMethod,
  DeliveryMode,
  Product,
  Review,
  UserAccount,
} from '../types.ts';
import { INDIAN_STATES_UTS } from '../data/indiaData.ts';
import { apiFetch } from '../lib/api.ts';
import { calculateBulkQuoteTotals, formatINR, getStockAlertStatus } from '../utils/craftLogic.ts';
import { CraftArtworkPlate } from './CraftArtworkPlate.tsx';

interface ProductDetailViewProps {
  product: Product;
  artisan: ArtisanProfile | null;
  similarProducts: Product[];
  customerUser: UserAccount | null;
  wishlisted: boolean;
  onBack: () => void;
  onAddToCart: (productId: string, qty: number) => void;
  onToggleWishlist: (productId: string) => void;
  onAskAiAboutProduct: (product: Product) => void;
  onVisitArtisan: (artisanId: string) => void;
  onInspectProduct: (product: Product) => void;
  onRequireCustomerLogin: () => void;
  onBulkSubmitted: () => void;
}

export function ProductDetailView({
  product,
  artisan,
  similarProducts,
  customerUser,
  wishlisted,
  onBack,
  onAddToCart,
  onToggleWishlist,
  onAskAiAboutProduct,
  onVisitArtisan,
  onInspectProduct,
  onRequireCustomerLogin,
  onBulkSubmitted,
}: ProductDetailViewProps) {
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [qty, setQty] = useState(1);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [ratingAvg, setRatingAvg] = useState(product.ratingAvg);
  const [reviewCount, setReviewCount] = useState(product.reviewCount);
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');
  const [revMsg, setRevMsg] = useState('');

  // Bulk Order / Custom Commission Form
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkQty, setBulkQty] = useState(5);
  const [targetUnitPrice, setTargetUnitPrice] = useState(Math.round(product.price * 0.9));
  const [requiredDate, setRequiredDate] = useState('');
  const [customNotes, setCustomNotes] = useState('');
  const [contactPhone, setContactPhone] = useState(customerUser?.phone || '');
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>('Insured Courier Parcel');
  const [deliveryCity, setDeliveryCity] = useState('');
  const [deliveryState, setDeliveryState] = useState(customerUser?.savedAddresses?.[0]?.state || 'Karnataka');
  const [deliveryPin, setDeliveryPin] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<BulkPaymentMethod>('50% Workshop Advance + 50% on Delivery');
  const [billingNote, setBillingNote] = useState('');
  const [bulkStatusMsg, setBulkStatusMsg] = useState('');
  const [bulkSubmitting, setBulkSubmitting] = useState(false);

  useEffect(() => {
    setSelectedImageIdx(0);
    setRatingAvg(product.ratingAvg);
    setReviewCount(product.reviewCount);
    apiFetch<{ reviews: Review[] }>(`/api/store/reviews?productId=${encodeURIComponent(product.id)}`)
      .then((res) => setReviews(res.reviews))
      .catch(() => setReviews([]));
  }, [product.id, product.ratingAvg, product.reviewCount]);

  useEffect(() => {
    if (customerUser?.phone && !contactPhone) setContactPhone(customerUser.phone);
  }, [customerUser, contactPhone]);

  const bulkEstimate = calculateBulkQuoteTotals({
    quantity: bulkQty,
    unitPrice: targetUnitPrice,
    shippingFee: 0,
    advancePercent: 50,
  });

  const handleReviewSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!customerUser) {
      onRequireCustomerLogin();
      return;
    }
    setRevMsg('');
    try {
      const res = await apiFetch<{ review: Review; ratingAvg: number; reviewCount: number }>('/api/store/reviews', {
        method: 'POST',
        body: JSON.stringify({ productId: product.id, rating: revRating, comment: revComment }),
      });
      setReviews((prev) => [res.review, ...prev]);
      setRatingAvg(res.ratingAvg);
      setReviewCount(res.reviewCount);
      setRevComment('');
      setRevMsg('Collector impression recorded.');
    } catch (err) {
      setRevMsg(err instanceof Error ? err.message : 'Could not post review.');
    }
  };

  const handleBulkSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!customerUser) {
      onRequireCustomerLogin();
      return;
    }
    setBulkSubmitting(true);
    setBulkStatusMsg('');
    try {
      await apiFetch('/api/store/bulk-enquiries', {
        method: 'POST',
        body: JSON.stringify({
          productId: product.id,
          productTitle: product.title,
          artisanId: product.artisanId,
          quantity: bulkQty,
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
      setBulkStatusMsg('Bulk commission request submitted! Track quotes and dispatch inside your Customer Account.');
      setBulkOpen(false);
      onBulkSubmitted();
    } catch (err) {
      setBulkStatusMsg(err instanceof Error ? err.message : 'Unable to submit bulk commission.');
    } finally {
      setBulkSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-8">
      {/* Top Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6 text-xs text-[#242421]/75">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-[#5C2B20] font-semibold cursor-pointer">
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Collections</span>
        </button>
        <span>
          {product.category} / {product.subcategory || product.state}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Zoomable Studio Photograph & Thumbnails */}
        <div className="lg:col-span-7 space-y-3">
          <div className="bg-[#EFE8DA] px-4 py-2 text-xs font-mono text-[#242421]/80 border border-[#242421]/10">
            Artisan Workshop Photograph · Zoom 0.5× to 3.0×
          </div>
          <CraftArtworkPlate
            image={product.images[selectedImageIdx]}
            title={product.title}
            category={product.category}
            accessionCode={product.accessionCode}
            state={product.state}
            className="aspect-[4/3]"
            zoomable
          />
          {product.images.length > 1 && (
            <div className="flex gap-2.5 overflow-x-auto pb-1">
              {product.images.map((img, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedImageIdx(idx)}
                  className={`w-20 h-16 border overflow-hidden shrink-0 cursor-pointer ${
                    selectedImageIdx === idx ? 'border-[#5C2B20] ring-1 ring-[#5C2B20]' : 'border-[#242421]/15'
                  }`}
                >
                  <img src={img} alt={`${product.title} angle ${idx + 1}`} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
          <p className="text-xs font-mono text-[#242421]/70">
            Dimensions: {product.dimensions || 'Handcrafted workshop proportions'} · Accession {product.accessionCode}
          </p>
        </div>

        {/* Right Sticky Acquisition Panel */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 bg-[#FBF8F2] border border-[#242421]/15 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-mono text-[#5C2B20]">{product.accessionCode}</span>
            <span className="text-[#242421]/75">
              {product.region ? `${product.region}, ` : ''}
              {product.state}
            </span>
          </div>

          <div>
            <h1 className="font-serif-display text-3xl sm:text-4xl text-[#242421] leading-tight">{product.title}</h1>
            <div className="flex items-center justify-between mt-2 text-xs">
              <span
                className={`font-semibold ${
                  getStockAlertStatus(product.stock) === 'out'
                    ? 'text-[#A65F45]'
                    : getStockAlertStatus(product.stock) === 'low'
                    ? 'px-2.5 py-0.5 rounded-full bg-[#A65F45]/15 text-[#7A341C] border border-[#A65F45]/30'
                    : 'text-[#183C32]'
                }`}
              >
                {getStockAlertStatus(product.stock) === 'out'
                  ? 'Sold Out'
                  : getStockAlertStatus(product.stock) === 'low'
                  ? `Low Stock Alert · Only ${product.stock} left in studio`
                  : `Available (${product.stock} in studio)`}
              </span>
              <span className="inline-flex items-center gap-1 font-mono">
                <Star className="w-3.5 h-3.5 text-[#B99A62] fill-current" />
                <span>{ratingAvg > 0 ? ratingAvg.toFixed(1) : 'New'}</span>
                <span className="text-[#242421]/60">({reviewCount} reviews)</span>
              </span>
            </div>
          </div>

          <div className="pt-3 border-t border-[#242421]/10">
            <p className="text-xs text-[#242421]/70">Direct Atelier Price</p>
            <p className="font-mono text-3xl font-semibold tabular-nums text-[#242421] mt-0.5">
              {formatINR(product.price)}
            </p>
            <p className="text-xs text-[#183C32] mt-1">
              Free Insured Delivery on orders ₹1,000+ (otherwise ₹100 flat packaging & transit).
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs bg-[#F7F2E9] p-3.5 border border-[#242421]/10">
            <div>
              <p className="text-[#242421]/60">Artisan Studio</p>
              <button
                type="button"
                onClick={() => onVisitArtisan(product.artisanId)}
                className="font-semibold text-[#5C2B20] hover:underline text-left cursor-pointer"
              >
                {product.artisanName}
              </button>
            </div>
            <div>
              <p className="text-[#242421]/60">Craft Tradition</p>
              <p className="font-medium">{product.category}</p>
            </div>
            <div>
              <p className="text-[#242421]/60">Technique</p>
              <p className="font-medium line-clamp-1">{product.technique || 'Handcrafted heirloom'}</p>
            </div>
            <div>
              <p className="text-[#242421]/60">Crafting Lead Time</p>
              <p className="font-mono font-medium">{product.prepDays} days</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <label className="text-xs font-medium">Qty</label>
            <input
              type="number"
              min={1}
              max={Math.max(1, product.stock)}
              value={qty}
              onChange={(e) => setQty(Math.max(1, Math.min(Math.max(1, product.stock), Number(e.target.value) || 1)))}
              className="w-20 px-3 py-2 text-sm font-mono bg-[#F7F2E9] border border-[#242421]/15"
            />
            <button
              type="button"
              disabled={product.stock <= 0}
              onClick={() => onAddToCart(product.id, qty)}
              className="flex-1 py-3 px-4 bg-[#183C32] hover:bg-[#112C24] text-[#F7F2E9] text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-45 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Add to Cart</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onToggleWishlist(product.id)}
              className={`py-2.5 px-3 text-xs font-semibold border inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                wishlisted && customerUser
                  ? 'bg-[#A65F45] text-[#FBF8F2] border-[#A65F45]'
                  : 'bg-[#EFE8DA] text-[#242421] border-[#242421]/15'
              }`}
            >
              <Heart className="w-3.5 h-3.5" />
              <span>{wishlisted && customerUser ? 'Saved in Wishlist' : 'Save to Wishlist'}</span>
            </button>
            <button
              type="button"
              onClick={() => onAskAiAboutProduct(product)}
              className="py-2.5 px-3 text-xs font-semibold bg-[#EFE8DA] border border-[#B99A62] text-[#183C32] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#B99A62]" />
              <span>Ask AI About Creation</span>
            </button>
          </div>

          {/* Expandable Bulk Order / Custom Commission Form */}
          <div className="border-t border-[#242421]/10 pt-4">
            <button
              type="button"
              onClick={() => setBulkOpen((v) => !v)}
              className="w-full py-2.5 px-4 bg-[#5C2B20] hover:bg-[#472017] text-[#FBF8F2] text-xs font-semibold flex items-center justify-between cursor-pointer"
            >
              <span>Bulk Order / Custom Commission Request (Min 2)</span>
              <span>{bulkOpen ? '−' : '+'}</span>
            </button>

            {bulkStatusMsg && (
              <p className="mt-2 p-2.5 text-xs bg-[#EFE8DA] text-[#183C32] border border-[#183C32]/20">{bulkStatusMsg}</p>
            )}

            {bulkOpen && (
              <form onSubmit={handleBulkSubmit} className="mt-3 space-y-3 bg-[#F7F2E9] p-4 border border-[#242421]/12 text-xs">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block mb-1 font-medium">Quantity (min 2)</label>
                    <input
                      type="number"
                      min={2}
                      required
                      value={bulkQty}
                      onChange={(e) => setBulkQty(Math.max(2, Number(e.target.value) || 2))}
                      className="w-full px-2.5 py-2 bg-[#FBF8F2] border border-[#242421]/15 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block mb-1 font-medium">Target Unit Price (₹)</label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={targetUnitPrice}
                      onChange={(e) => setTargetUnitPrice(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full px-2.5 py-2 bg-[#FBF8F2] border border-[#242421]/15 font-mono"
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
                    className="w-full px-2.5 py-2 bg-[#FBF8F2] border border-[#242421]/15"
                  />
                </div>

                <div>
                  <label className="block mb-1 font-medium">Customization / Dimension Notes</label>
                  <textarea
                    rows={2}
                    value={customNotes}
                    onChange={(e) => setCustomNotes(e.target.value)}
                    placeholder="Motif preferences, gift engraving, sizing..."
                    className="w-full px-2.5 py-2 bg-[#FBF8F2] border border-[#242421]/15"
                  />
                </div>

                <div className="pt-2 border-t border-[#242421]/10 space-y-2.5">
                  <p className="font-semibold text-[#5C2B20]">Delivery Details</p>
                  {customerUser?.savedAddresses && customerUser.savedAddresses.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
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
                          className="px-2 py-1 text-[11px] bg-[#EFE8DA] border border-[#242421]/15 hover:border-[#183C32] cursor-pointer"
                        >
                          Use {addr.label}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block mb-1">Contact Phone</label>
                      <input
                        type="tel"
                        required
                        value={contactPhone}
                        onChange={(e) => setContactPhone(e.target.value)}
                        className="w-full px-2.5 py-2 bg-[#FBF8F2] border border-[#242421]/15"
                      />
                    </div>
                    <div>
                      <label className="block mb-1">Delivery Mode</label>
                      <select
                        value={deliveryMode}
                        onChange={(e) => setDeliveryMode(e.target.value as DeliveryMode)}
                        className="w-full px-2 py-2 bg-[#FBF8F2] border border-[#242421]/15"
                      >
                        <option value="Insured Courier Parcel">Insured Courier Parcel</option>
                        <option value="Export-Grade Wooden Crate / Freight">Export-Grade Wooden Crate / Freight</option>
                        <option value="Direct Workshop Pickup">Direct Workshop Pickup</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      required
                      placeholder="City"
                      value={deliveryCity}
                      onChange={(e) => setDeliveryCity(e.target.value)}
                      className="px-2.5 py-2 bg-[#FBF8F2] border border-[#242421]/15"
                    />
                    <select
                      value={deliveryState}
                      onChange={(e) => setDeliveryState(e.target.value)}
                      className="px-2 py-2 bg-[#FBF8F2] border border-[#242421]/15"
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
                      className="px-2.5 py-2 bg-[#FBF8F2] border border-[#242421]/15 font-mono"
                    />
                  </div>

                  <input
                    type="text"
                    required
                    placeholder="Full Delivery Address"
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    className="w-full px-2.5 py-2 bg-[#FBF8F2] border border-[#242421]/15"
                  />
                </div>

                <div className="pt-2 border-t border-[#242421]/10 space-y-2.5">
                  <p className="font-semibold text-[#5C2B20]">Payment Terms & Billing</p>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as BulkPaymentMethod)}
                    className="w-full px-2.5 py-2 bg-[#FBF8F2] border border-[#242421]/15"
                  >
                    <option value="50% Workshop Advance + 50% on Delivery">50% Workshop Advance + 50% on Delivery</option>
                    <option value="Full Online Payment (UPI/Card/NetBanking)">Full Online Payment (UPI/Card/NetBanking)</option>
                    <option value="Direct NEFT/RTGS/UPI Bank Transfer">Direct NEFT/RTGS/UPI Bank Transfer</option>
                    <option value="Cash on Delivery (Insured Freight)">Cash on Delivery (Insured Freight)</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Optional Company / GSTIN / Billing Note"
                    value={billingNote}
                    onChange={(e) => setBillingNote(e.target.value)}
                    className="w-full px-2.5 py-2 bg-[#FBF8F2] border border-[#242421]/15"
                  />
                  <div className="p-2.5 bg-[#EFE8DA] flex items-center justify-between font-mono">
                    <span>Estimated Subtotal ({bulkQty} × {formatINR(targetUnitPrice)}):</span>
                    <strong>{formatINR(bulkEstimate.subtotal)}</strong>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={bulkSubmitting}
                  className="w-full py-2.5 bg-[#183C32] text-[#F7F2E9] font-semibold cursor-pointer disabled:opacity-50"
                >
                  {bulkSubmitting ? 'Submitting Commission...' : 'Submit Commission Request'}
                </button>
              </form>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#242421]/10 text-[11px] text-[#242421]/75 text-center">
            <div className="flex flex-col items-center gap-1">
              <ShieldCheck className="w-4 h-4 text-[#183C32]" />
              <span>Verified Heritage</span>
            </div>
            <div className="flex flex-col items-center gap-1">
              <Package className="w-4 h-4 text-[#5C2B20]" />
              <span>Direct to Artisan</span>
            </div>
            <div className="flex flex-col items-center gap-1">
              <Truck className="w-4 h-4 text-[#B99A62]" />
              <span>Insured Transit</span>
            </div>
          </div>
        </div>
      </div>

      {/* Below Fold: Craft Chronicle, Dark Artisan Provenance, Reviews, Similar */}
      <div className="mt-14 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-8">
          <section className="bg-[#FBF8F2] border border-[#242421]/12 p-7">
            <p className="font-mono text-xs tracking-widest text-[#5C2B20] uppercase">Craft Chronicle & Material Anatomy</p>
            <h2 className="font-serif-display text-3xl text-[#242421] mt-1 mb-4">Heritage Story</h2>
            <p className="drop-cap text-sm sm:text-base text-[#242421]/85 leading-relaxed">
              {product.story || product.description || 'Crafted by hand in a regional family studio using time-honoured natural techniques.'}
            </p>

            <div className="mt-6 bg-[#EFE8DA] p-5 border border-[#242421]/10">
              <h3 className="font-serif-display text-xl text-[#242421]">From Raw Earth to Heirloom</h3>
              <p className="text-xs sm:text-sm text-[#242421]/80 mt-1.5">
                {product.description || 'Carefully shaped, cured, and hand-finished in small workshop runs.'}
              </p>
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="bg-[#FBF8F2] p-3 border border-[#242421]/10">
                  <p className="font-mono text-[11px] text-[#5C2B20]">KEY MATERIALS</p>
                  <p className="mt-1 font-medium">{product.materials.join(', ') || 'Natural regional materials'}</p>
                </div>
                <div className="bg-[#FBF8F2] p-3 border border-[#242421]/10">
                  <p className="font-mono text-[11px] text-[#5C2B20]">CARE INSTRUCTIONS</p>
                  <p className="mt-1 font-medium">{product.careInstructions || 'Wipe gently with dry soft cotton cloth.'}</p>
                </div>
              </div>
            </div>
          </section>

          {/* Collector Impressions */}
          <section className="bg-[#FBF8F2] border border-[#242421]/12 p-7">
            <h2 className="font-serif-display text-3xl text-[#242421] mb-4">Collector Impressions</h2>
            <form onSubmit={handleReviewSubmit} className="space-y-3 bg-[#F7F2E9] p-4 border border-[#242421]/10 mb-6">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">Leave an Impression</span>
                <select
                  value={revRating}
                  onChange={(e) => setRevRating(Number(e.target.value))}
                  aria-label="Rating out of 5"
                  className="px-2.5 py-1 text-xs bg-[#FBF8F2] border border-[#242421]/15"
                >
                  {[5, 4, 3, 2, 1].map((r) => (
                    <option key={r} value={r}>
                      {r} ★
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                rows={2}
                required
                value={revComment}
                onChange={(e) => setRevComment(e.target.value)}
                placeholder="Share your impression of craftsmanship, finish, and packaging..."
                className="w-full px-3 py-2 text-xs bg-[#FBF8F2] border border-[#242421]/15"
              />
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#183C32]">{revMsg}</span>
                <button type="submit" className="px-4 py-2 text-xs font-semibold bg-[#183C32] text-[#F7F2E9] cursor-pointer">
                  Submit Review
                </button>
              </div>
            </form>

            {reviews.length === 0 ? (
              <p className="text-sm text-[#242421]/65">No collector impressions yet. Be the first to review this creation.</p>
            ) : (
              <div className="space-y-3">
                {reviews.map((rev) => (
                  <div key={rev.id} className="p-4 border border-[#242421]/10 bg-[#F7F2E9]">
                    <div className="flex items-center justify-between text-xs">
                      <strong>{rev.customerName}</strong>
                      <span className="font-mono text-[#B99A62]">{'★'.repeat(rev.rating)}</span>
                    </div>
                    <p className="text-sm text-[#242421]/85 mt-1.5">{rev.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Dark Artisan Provenance Card */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-[#242421] text-[#F7F2E9] p-7 border border-[#B99A62]/40">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs tracking-widest text-[#B99A62]">ARTISAN PROVENANCE</span>
              {artisan?.verified && (
                <span className="inline-flex items-center gap-1 text-xs text-[#B99A62] font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Verified Workshop
                </span>
              )}
            </div>
            <h3 className="font-serif-display text-3xl mt-2">{artisan?.studioName || product.artisanName}</h3>
            <p className="text-xs text-[#F7F2E9]/75 mt-1">
              {artisan ? `${artisan.location}, ${artisan.state} · ${artisan.experienceYears} years experience` : product.artisanLocation}
            </p>
            <p className="text-sm text-[#F7F2E9]/85 mt-4 leading-relaxed">
              {artisan?.familyHeritage || artisan?.bio || 'Preserving generational regional craft knowledge directly from the workshop floor.'}
            </p>
            <button
              type="button"
              onClick={() => onVisitArtisan(product.artisanId)}
              className="mt-6 w-full py-3 bg-[#C8A15A] hover:bg-[#B89049] text-[#1B0F0A] text-sm font-semibold transition-colors cursor-pointer"
            >
              Visit Artisan Studio Page
            </button>
          </div>
        </div>
      </div>

      {/* Similar Products */}
      {similarProducts.length > 0 && (
        <section className="mt-14 pt-8 border-t border-[#242421]/10">
          <h2 className="font-serif-display text-3xl text-[#242421] mb-6">Featured Similar Creations</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {similarProducts.slice(0, 6).map((sp) => (
              <button
                key={sp.id}
                type="button"
                onClick={() => onInspectProduct(sp)}
                className="bg-[#FBF8F2] border border-[#242421]/12 p-4 text-left hover:border-[#5C2B20] cursor-pointer"
              >
                <CraftArtworkPlate
                  image={sp.images[0]}
                  title={sp.title}
                  category={sp.category}
                  accessionCode={sp.accessionCode}
                  state={sp.state}
                  className="aspect-[4/3]"
                />
                <h3 className="font-serif-display text-xl text-[#242421] mt-3 truncate">{sp.title}</h3>
                <p className="font-mono text-sm font-semibold mt-1">{formatINR(sp.price)}</p>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
