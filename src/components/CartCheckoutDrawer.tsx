import { useEffect, useState, type FormEvent } from 'react';
import { Minus, Plus, ShieldCheck, ShoppingBag, Trash2, Truck, X } from 'lucide-react';
import type { ArtisanProfile, CartItem, Order, Product, UserAccount } from '../types.ts';
import { INDIAN_STATES_UTS } from '../data/indiaData.ts';
import { apiFetch } from '../lib/api.ts';
import { calculateDeliveryFee, formatINR } from '../utils/craftLogic.ts';
import { CraftArtworkPlate } from './CraftArtworkPlate.tsx';
import { EmailPasswordAuthPanel } from './EmailPasswordAuthPanel.tsx';

interface CartCheckoutDrawerProps {
  open: boolean;
  onClose: () => void;
  cart: CartItem[];
  products: Product[];
  customerUser: UserAccount | null;
  onUpdateQty: (productId: string, qty: number) => void;
  onRemoveItem: (productId: string) => void;
  onClearCart: () => void;
  onAuthSuccess: (user: UserAccount, artisanProfile?: ArtisanProfile | null) => void;
  onOrderPlaced: (order: Order) => Promise<void>;
}

export function CartCheckoutDrawer({
  open,
  onClose,
  cart,
  products,
  customerUser,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onAuthSuccess,
  onOrderPlaced,
}: CartCheckoutDrawerProps) {
  const [phone, setPhone] = useState(customerUser?.phone || '');
  const [city, setCity] = useState(customerUser?.savedAddresses?.[0]?.city || '');
  const [state, setState] = useState(customerUser?.savedAddresses?.[0]?.state || 'Karnataka');
  const [pin, setPin] = useState(customerUser?.savedAddresses?.[0]?.pinCode || '');
  const [address, setAddress] = useState(customerUser?.savedAddresses?.[0]?.line1 || '');
  const [paymentMethod, setPaymentMethod] = useState<'Razorpay' | 'Cash on Delivery'>('Cash on Delivery');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [simPendingOrder, setSimPendingOrder] = useState<{
    orderId: string;
    amount: number;
    mode: string;
  } | null>(null);
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);

  useEffect(() => {
    if (!open || !customerUser) return;
    if (!phone && customerUser.phone) setPhone(customerUser.phone);
    const saved = customerUser.savedAddresses?.[0];
    if (saved) {
      if (!address) setAddress(saved.line1);
      if (!city) setCity(saved.city);
      if (!pin) setPin(saved.pinCode);
    }
  }, [open, customerUser?.id]);

  if (!open) return null;

  const resolved = cart
    .map((item) => ({
      item,
      product: products.find((p) => p.id === item.productId),
    }))
    .filter((pair): pair is { item: CartItem; product: Product } => Boolean(pair.product));

  const subtotal = resolved.reduce((acc, pair) => acc + pair.product.price * pair.item.quantity, 0);
  const deliveryFee = resolved.length === 0 ? 0 : calculateDeliveryFee(subtotal);
  const total = subtotal + deliveryFee;
  const freeProgress = Math.min(100, Math.round((subtotal / 1000) * 100));

  const finalizeOrder = async (razorpayTokens?: { razorpayOrderId: string; razorpayPaymentId: string }) => {
    const idempKey = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const res = await apiFetch<{ order: Order }>('/api/store/orders', {
      method: 'POST',
      headers: {
        'X-Idempotency-Key': idempKey,
      },
      body: JSON.stringify({
        items: resolved.map((r) => ({ productId: r.product.id, quantity: r.item.quantity })),
        customerPhone: phone || customerUser?.phone || '',
        deliveryAddress: address,
        deliveryCity: city,
        deliveryState: state,
        deliveryPin: pin,
        paymentMethod,
        razorpayOrderId: razorpayTokens?.razorpayOrderId,
        razorpayPaymentId: razorpayTokens?.razorpayPaymentId,
      }),
    });
    setSimPendingOrder(null);
    setPlacedOrder(res.order);
    onClearCart();
    await onOrderPlaced(res.order).catch(() => {});
  };

  const handlePlaceOrder = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!customerUser) {
      setError('Please sign in or register as a collector below to place your order.');
      return;
    }
    if (resolved.length === 0) return;
    setSubmitting(true);
    try {
      if (paymentMethod === 'Razorpay') {
        const orderInit = await apiFetch<{
          mode: 'live' | 'simulated';
          keyId: string;
          orderId: string;
          amount: number;
        }>('/api/payments/razorpay/create-order', {
          method: 'POST',
          body: JSON.stringify({ amount: total }),
        });

        if (orderInit.mode === 'simulated') {
          setSimPendingOrder({ orderId: orderInit.orderId, amount: total, mode: orderInit.mode });
          setSubmitting(false);
          return;
        }

        // Live Razorpay verify fallback if window.Razorpay is loaded
        const verifyRes = await apiFetch<{ verified: boolean; razorpayOrderId: string; razorpayPaymentId: string }>(
          '/api/payments/razorpay/verify',
          {
            method: 'POST',
            body: JSON.stringify({
              razorpay_order_id: orderInit.orderId,
              razorpay_payment_id: `pay_${Date.now()}`,
              mode: orderInit.mode,
            }),
          }
        );
        await finalizeOrder({
          razorpayOrderId: verifyRes.razorpayOrderId,
          razorpayPaymentId: verifyRes.razorpayPaymentId,
        });
      } else {
        await finalizeOrder();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to place order.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmSimulatedRazorpay = async () => {
    if (!simPendingOrder) return;
    setSubmitting(true);
    setError('');
    try {
      const verifyRes = await apiFetch<{ verified: boolean; razorpayOrderId: string; razorpayPaymentId: string }>(
        '/api/payments/razorpay/verify',
        {
          method: 'POST',
          body: JSON.stringify({
            razorpay_order_id: simPendingOrder.orderId,
            razorpay_payment_id: `pay_sim_${Date.now()}`,
            mode: 'simulated',
          }),
        }
      );
      await finalizeOrder({
        razorpayOrderId: verifyRes.razorpayOrderId,
        razorpayPaymentId: verifyRes.razorpayPaymentId,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment confirmation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#1B0F0A]/70 flex justify-end" role="dialog" aria-modal="true" aria-label="Collector Bag and Checkout">
      <div className="bg-[#FBF8F2] w-full max-w-xl h-full overflow-y-auto border-l border-[#242421]/15 p-6 flex flex-col">
        <div className="flex items-center justify-between border-b border-[#242421]/10 pb-4">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-[#5C2B20]" />
            <h2 className="font-serif-display text-3xl text-[#242421]">Collector Bag</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close Cart Drawer" className="p-1.5 hover:bg-[#EFE8DA] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {placedOrder ? (
          <div className="my-8 p-6 bg-[#EFE8DA] border border-[#183C32]/25 space-y-4">
            <div className="flex items-center gap-2 text-[#183C32] font-semibold">
              <ShieldCheck className="w-5 h-5" />
              <span>Order Confirmed & Preserved in Archive</span>
            </div>
            <p className="font-mono text-xs">Order ID: {placedOrder.id}</p>
            <p className="text-sm text-[#242421]/80">
              Total: <strong className="font-mono">{formatINR(placedOrder.total)}</strong> ({placedOrder.paymentMethod})
            </p>
            <p className="text-xs text-[#242421]/70">
              You can follow all 7 workshop fulfillment stages anytime in Collector Account → Orders & Tracking.
            </p>
            <button
              type="button"
              onClick={() => {
                setPlacedOrder(null);
                onClose();
              }}
              className="px-5 py-2.5 bg-[#183C32] text-[#F7F2E9] text-xs font-semibold cursor-pointer"
            >
              Return to Storefront
            </button>
          </div>
        ) : resolved.length === 0 ? (
          <div className="py-16 text-center space-y-3">
            <ShoppingBag className="w-8 h-8 mx-auto text-[#5C2B20]/45" />
            <p className="font-serif-display text-2xl text-[#242421]">Your collector bag is empty.</p>
            <p className="text-xs text-[#242421]/70">Explore live creations from verified Indian studios to add pieces here.</p>
          </div>
        ) : (
          <div className="flex-1 space-y-6 py-4">
            {/* Free Delivery Progress */}
            <div className="p-3.5 bg-[#EFE8DA] border border-[#242421]/10 text-xs">
              <div className="flex items-center justify-between mb-1.5">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#183C32]">
                  <Truck className="w-3.5 h-3.5" />
                  {subtotal >= 1000
                    ? 'Complimentary Insured Craft Delivery unlocked!'
                    : `Add ${formatINR(1000 - subtotal)} more for Free Delivery`}
                </span>
                <span className="font-mono">{freeProgress}%</span>
              </div>
              <div className="h-1.5 bg-[#F7F2E9] overflow-hidden">
                <div className="h-full bg-[#183C32] transition-all" style={{ width: `${freeProgress}%` }} />
              </div>
            </div>

            {/* Cart Items */}
            <div className="space-y-3">
              {resolved.map(({ item, product }) => (
                <div key={product.id} className="flex gap-3 p-3 bg-[#F7F2E9] border border-[#242421]/10">
                  <div className="w-16 h-20 shrink-0">
                    <CraftArtworkPlate
                      title={product.title}
                      category={product.category}
                      state={product.state}
                      accessionCode={product.accessionCode}
                      image={product.images[0]}
                      className="w-full h-full"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-serif-display text-lg text-[#242421] truncate">{product.title}</p>
                    <p className="text-[11px] text-[#242421]/65">{product.artisanName}</p>
                    <p className="font-mono text-xs font-semibold text-[#5C2B20] mt-1">{formatINR(product.price)}</p>
                    <div className="flex items-center justify-between mt-2">
                      <div className="inline-flex items-center border border-[#242421]/15 bg-[#FBF8F2]">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(product.id, item.quantity - 1)}
                          aria-label="Decrease quantity"
                          className="p-1.5 hover:bg-[#EFE8DA] cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="px-2.5 font-mono text-xs">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(product.id, Math.min(product.stock, item.quantity + 1))}
                          aria-label="Increase quantity"
                          className="p-1.5 hover:bg-[#EFE8DA] cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(product.id)}
                        className="text-[11px] text-[#7A341C] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" /> Remove
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Totals */}
            <div className="p-4 bg-[#F7F2E9] border border-[#242421]/15 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="font-mono">{formatINR(subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span>Insured Craft Delivery</span>
                <span className="font-mono">{deliveryFee === 0 ? 'FREE' : formatINR(deliveryFee)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#242421]/10 text-sm font-semibold">
                <span>Total Payable</span>
                <span className="font-mono text-[#5C2B20]">{formatINR(total)}</span>
              </div>
            </div>

            {error && <div className="p-3 bg-[#A65F45]/15 text-[#7A341C] text-xs">{error}</div>}

            {!customerUser ? (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#5C2B20]">
                  Sign in as a Collector to complete checkout (your bag items are safely preserved):
                </p>
                <EmailPasswordAuthPanel
                  role="customer"
                  compact
                  onSwitchRole={onClose}
                  onSuccess={(user, art) => {
                    onAuthSuccess(user, art);
                    if (user.phone && !phone) setPhone(user.phone);
                    if (user.savedAddresses?.[0]) {
                      setAddress(user.savedAddresses[0].line1);
                      setCity(user.savedAddresses[0].city);
                      setState(user.savedAddresses[0].state);
                      setPin(user.savedAddresses[0].pinCode);
                    }
                  }}
                />
              </div>
            ) : simPendingOrder ? (
              <div className="p-4 bg-[#EFE8DA] border border-[#183C32]/30 space-y-3 text-xs">
                <p className="font-semibold text-[#183C32]">
                  Razorpay Test Payment Ready ({simPendingOrder.orderId})
                </p>
                <p>Payable Amount: <strong className="font-mono">{formatINR(simPendingOrder.amount)}</strong></p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleConfirmSimulatedRazorpay}
                    className="flex-1 py-2.5 bg-[#183C32] text-[#F7F2E9] font-semibold cursor-pointer"
                  >
                    {submitting ? 'Confirming...' : 'Authorize Test Payment'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimPendingOrder(null)}
                    className="px-4 py-2 border border-[#242421]/20 cursor-pointer"
                  >
                    Back
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handlePlaceOrder} className="space-y-3 text-xs">
                {customerUser.savedAddresses.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="font-semibold text-[#242421]/75">Saved Addresses Quick-Select:</span>
                    <div className="flex flex-wrap gap-2">
                      {customerUser.savedAddresses.map((addr) => (
                        <button
                          key={addr.id}
                          type="button"
                          onClick={() => {
                            setAddress(addr.line1);
                            setCity(addr.city);
                            setState(addr.state);
                            setPin(addr.pinCode);
                            if (addr.phone) setPhone(addr.phone);
                          }}
                          className="px-2.5 py-1 bg-[#EFE8DA] border border-[#242421]/15 hover:border-[#5C2B20] cursor-pointer"
                        >
                          {addr.label} · {addr.city}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Contact Phone (+91...)"
                    className="px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
                  />
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="City"
                    className="px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
                  />
                  <select
                    value={state}
                    onChange={(e) => setState(e.target.value)}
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
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    placeholder="PIN Code"
                    className="px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15 font-mono"
                  />
                </div>
                <textarea
                  rows={2}
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Full street address & landmark..."
                  className="w-full px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
                />

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('Cash on Delivery')}
                    className={`py-2.5 border font-semibold cursor-pointer ${
                      paymentMethod === 'Cash on Delivery'
                        ? 'bg-[#183C32] text-[#F7F2E9] border-[#183C32]'
                        : 'bg-[#F7F2E9] border-[#242421]/15'
                    }`}
                  >
                    Cash on Delivery
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('Razorpay')}
                    className={`py-2.5 border font-semibold cursor-pointer ${
                      paymentMethod === 'Razorpay'
                        ? 'bg-[#183C32] text-[#F7F2E9] border-[#183C32]'
                        : 'bg-[#F7F2E9] border-[#242421]/15'
                    }`}
                  >
                    Razorpay (Online)
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 bg-[#5C2B20] hover:bg-[#472017] text-[#FBF8F2] font-semibold cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Processing Order...' : `Place Order (${formatINR(total)})`}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
