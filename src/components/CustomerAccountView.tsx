import { useEffect, useState, type FormEvent } from 'react';
import {
  Bell,
  ChevronDown,
  ChevronUp,
  Compass,
  Heart,
  LogOut,
  MapPin,
  Package,
  RefreshCw,
  Shield,
  ShoppingBag,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  ArtisanProfile,
  BulkEnquiry,
  CraftAssessmentRecord,
  Lang,
  Order,
  Product,
  SavedAddress,
  UserAccount,
} from '../types.ts';
import { CRAFT_CATEGORIES, CUSTOMER_FAQ, INDIAN_STATES_UTS } from '../data/indiaData.ts';
import { TRANSLATIONS } from '../data/translations.ts';
import { apiFetch } from '../lib/api.ts';
import {
  BULK_PROGRESS_STAGES,
  ORDER_ACTIVE_STAGES,
  canCustomerCancelOrder,
  canCustomerRequestAfterSales,
  formatINR,
  getStockAlertStatus,
} from '../utils/craftLogic.ts';
import { CraftArtworkPlate } from './CraftArtworkPlate.tsx';
import { EmailPasswordAuthPanel } from './EmailPasswordAuthPanel.tsx';

interface CustomerAccountViewProps {
  customerUser: UserAccount | null;
  lang: Lang;
  products: Product[];
  wishlistIds: string[];
  recentIds: string[];
  orders: Order[];
  bulkEnquiries: BulkEnquiry[];
  onAuthSuccess: (user: UserAccount, artisanProfile?: ArtisanProfile | null) => void;
  onLogout: () => void;
  onSwitchToArtisan: () => void;
  onOpenAdminConsole: () => void;
  onRefreshOrders: () => Promise<void>;
  onUpdateUser: (user: UserAccount) => void;
  onAddToCart: (productId: string) => void;
  onToggleWishlist: (productId: string) => void;
  onInspectProduct: (product: Product) => void;
}

export function CustomerAccountView({
  customerUser,
  lang,
  products,
  wishlistIds,
  recentIds,
  orders,
  bulkEnquiries,
  onAuthSuccess,
  onLogout,
  onSwitchToArtisan,
  onOpenAdminConsole,
  onRefreshOrders,
  onUpdateUser,
  onAddToCart,
  onToggleWishlist,
  onInspectProduct,
}: CustomerAccountViewProps) {
  const t = TRANSLATIONS[lang];
  const [profileName, setProfileName] = useState(customerUser?.name || '');
  const [profilePhone, setProfilePhone] = useState(customerUser?.phone || '');
  const [profileBg, setProfileBg] = useState(customerUser?.background || '');
  const [profileGoals, setProfileGoals] = useState(customerUser?.craftGoals || '');
  const [profileMsg, setProfileMsg] = useState('');

  // Saved addresses
  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrLine, setAddrLine] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrState, setAddrState] = useState('Karnataka');
  const [addrPin, setAddrPin] = useState('');
  const [addrPhone, setAddrPhone] = useState('');

  // After-sales state per order
  const [afterOpenOrderId, setAfterOpenOrderId] = useState<string | null>(null);
  const [afterType, setAfterType] = useState<'Return & Refund' | 'Refund Only' | 'Exchange'>('Return & Refund');
  const [afterReason, setAfterReason] = useState('Damaged in transit');
  const [afterDetails, setAfterDetails] = useState('');

  // Bulk payment / delivery edit state
  const [payBulkId, setPayBulkId] = useState<string | null>(null);
  const [payType, setPayType] = useState<'Advance' | 'Full Balance'>('Advance');
  const [payUtr, setPayUtr] = useState('');
  const [editBulkId, setEditBulkId] = useState<string | null>(null);
  const [editBulkPhone, setEditBulkPhone] = useState('');
  const [editBulkCity, setEditBulkCity] = useState('');
  const [editBulkAddress, setEditBulkAddress] = useState('');

  // Craft Discovery Quiz state
  const [quizInterests, setQuizInterests] = useState<string[]>(['Pottery & Ceramics', 'Wooden Crafts']);
  const [quizSpace, setQuizSpace] = useState('Living room / Study centerpiece');
  const [quizMaterials, setQuizMaterials] = useState<string[]>(['Natural Clay', 'Seasoned Wood']);
  const [quizBudget, setQuizBudget] = useState('₹2,000 – ₹10,000');
  const [quizStyle, setQuizStyle] = useState('Heirloom heritage with maker stories');
  const [assessments, setAssessments] = useState<CraftAssessmentRecord[]>([]);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizError, setQuizError] = useState('');

  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [actionMsg, setActionMsg] = useState('');

  useEffect(() => {
    if (customerUser) {
      setProfileName(customerUser.name);
      setProfilePhone(customerUser.phone);
      setProfileBg(customerUser.background || '');
      setProfileGoals(customerUser.craftGoals || '');
      apiFetch<{ assessments: CraftAssessmentRecord[] }>('/api/ai/craft-assessments')
        .then((res) => setAssessments(res.assessments))
        .catch(() => {});
    }
  }, [customerUser]);

  if (!customerUser) {
    return (
      <div className="max-w-[1100px] mx-auto px-4 sm:px-6 py-12">
        <EmailPasswordAuthPanel
          role="customer"
          onSuccess={onAuthSuccess}
          onSwitchRole={onSwitchToArtisan}
        />
      </div>
    );
  }

  const wishlistProducts = products.filter((p) => wishlistIds.includes(p.id));
  const recentProducts = recentIds
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is Product => Boolean(p));

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setProfileMsg('');
    try {
      const res = await apiFetch<{ user: UserAccount }>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          role: 'customer',
          name: profileName,
          phone: profilePhone,
          background: profileBg,
          craftGoals: profileGoals,
        }),
      });
      onUpdateUser(res.user);
      setProfileMsg('Collector profile saved persistently.');
    } catch (err) {
      setProfileMsg(err instanceof Error ? err.message : 'Unable to save profile.');
    }
  };

  const handleAddAddress = async (e: FormEvent) => {
    e.preventDefault();
    const next: SavedAddress = {
      id: `addr_${Date.now()}`,
      label: addrLabel || 'Home',
      line1: addrLine,
      city: addrCity,
      state: addrState,
      pinCode: addrPin,
      phone: addrPhone || profilePhone,
    };
    const updatedList = [...(customerUser.savedAddresses || []), next];
    try {
      const res = await apiFetch<{ user: UserAccount }>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ role: 'customer', savedAddresses: updatedList }),
      });
      onUpdateUser(res.user);
      setAddrLine('');
      setAddrCity('');
      setAddrPin('');
      setActionMsg('Delivery address saved.');
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Could not save address.');
    }
  };

  const handleRemoveAddress = async (id: string) => {
    const updatedList = (customerUser.savedAddresses || []).filter((a) => a.id !== id);
    try {
      const res = await apiFetch<{ user: UserAccount }>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ role: 'customer', savedAddresses: updatedList }),
      });
      onUpdateUser(res.user);
    } catch {
      // ignore
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    try {
      await apiFetch(`/api/store/orders/${orderId}`, {
        method: 'PATCH',
        body: JSON.stringify({ actor: 'customer', action: 'cancel' }),
      });
      setActionMsg('Order cancelled and inventory restored.');
      await onRefreshOrders();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Unable to cancel order.');
    }
  };

  const handleSubmitAfterSales = async (e: FormEvent, orderId: string) => {
    e.preventDefault();
    try {
      await apiFetch(`/api/store/orders/${orderId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          actor: 'customer',
          action: 'after_sales',
          type: afterType,
          reason: afterReason,
          details: afterDetails,
        }),
      });
      setAfterOpenOrderId(null);
      setAfterDetails('');
      setActionMsg('After-sales request submitted to workshop.');
      await onRefreshOrders();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Unable to submit after-sales request.');
    }
  };

  const handleBulkPay = async (e: FormEvent, enquiry: BulkEnquiry) => {
    e.preventDefault();
    try {
      await apiFetch(`/api/store/bulk-enquiries/${enquiry.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          actor: 'customer',
          action: 'pay',
          paymentType: payType,
          paymentMethod: enquiry.paymentMethod,
          utrReference: payUtr,
        }),
      });
      setPayBulkId(null);
      setPayUtr('');
      setActionMsg('Bulk commission payment recorded.');
      await onRefreshOrders();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Payment update failed.');
    }
  };

  const handleBulkEditDelivery = async (e: FormEvent, enquiryId: string) => {
    e.preventDefault();
    try {
      await apiFetch(`/api/store/bulk-enquiries/${enquiryId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          actor: 'customer',
          action: 'edit_delivery',
          contactPhone: editBulkPhone,
          deliveryCity: editBulkCity,
          deliveryAddress: editBulkAddress,
        }),
      });
      setEditBulkId(null);
      setActionMsg('Commission delivery details updated.');
      await onRefreshOrders();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Unable to update delivery details.');
    }
  };

  const handleBulkCancel = async (enquiryId: string) => {
    try {
      await apiFetch(`/api/store/bulk-enquiries/${enquiryId}`, {
        method: 'PATCH',
        body: JSON.stringify({ actor: 'customer', action: 'cancel' }),
      });
      setActionMsg('Bulk commission request cancelled.');
      await onRefreshOrders();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Unable to cancel commission.');
    }
  };

  const handleRunCraftQuiz = async (e: FormEvent) => {
    e.preventDefault();
    setQuizLoading(true);
    setQuizError('');
    try {
      const res = await apiFetch<{ assessment: CraftAssessmentRecord }>('/api/ai/craft-match', {
        method: 'POST',
        body: JSON.stringify({
          responses: {
            interests: quizInterests,
            spaceOrPurpose: quizSpace,
            preferredMaterials: quizMaterials,
            budgetTier: quizBudget,
            appreciationStyle: quizStyle,
          },
        }),
      });
      setAssessments((prev) => [res.assessment, ...prev]);
    } catch (err) {
      setQuizError(err instanceof Error ? err.message : 'Craft Discovery AI unavailable.');
    } finally {
      setQuizLoading(false);
    }
  };

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-10 space-y-10">
      {/* Header */}
      <div className="bg-[#FBF8F2] border border-[#242421]/15 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="font-mono text-xs tracking-widest text-[#5C2B20] uppercase">Collector Account</p>
          <h1 className="font-serif-display text-3xl sm:text-4xl text-[#242421] mt-1">
            Welcome back, {customerUser.name}
          </h1>
          <p className="text-xs text-[#242421]/70 mt-1">
            {customerUser.email} · All orders, addresses, wishlist, and assessments persist across sessions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {customerUser.isAdmin && (
            <button
              type="button"
              onClick={onOpenAdminConsole}
              className="px-4 py-2.5 bg-[#183C32] text-[#F7F2E9] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Shield className="w-4 h-4 text-[#D4AF6E]" />
              <span>Open Curatorial Governance Console</span>
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="px-4 py-2.5 bg-[#EFE8DA] border border-[#242421]/15 text-[#242421] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out (Customer)</span>
          </button>
        </div>
      </div>

      {actionMsg && (
        <div className="p-3 bg-[#EFE8DA] border border-[#183C32]/25 text-xs text-[#183C32] flex justify-between">
          <span>{actionMsg}</span>
          <button type="button" onClick={() => setActionMsg('')} className="underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Collector Alerts & Updates */}
      {(() => {
        const quotedBulkAlerts = bulkEnquiries.filter((b) => b.status === 'Quote Sent');
        const activeShipmentAlerts = orders.filter((o) => o.stage === 'Shipped' || o.stage === 'Out for Delivery');
        const resolvedAfterSales = orders.filter((o) => o.afterSales && o.afterSales.status !== 'Pending Review');
        const wishlistLowStock = products.filter(
          (p) => wishlistIds.includes(p.id) && p.status === 'active' && getStockAlertStatus(p.stock) !== 'healthy'
        );
        const totalAlerts =
          quotedBulkAlerts.length +
          activeShipmentAlerts.length +
          resolvedAfterSales.length +
          wishlistLowStock.length;

        if (totalAlerts === 0) return null;
        return (
          <section className="bg-[#FBF8F2] border border-[#B99A62]/50 rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#5C2B20]" />
              <h2 className="font-serif-display text-2xl text-[#22140E]">Collector Alerts ({totalAlerts})</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
              {quotedBulkAlerts.map((b) => (
                <div key={`qb_${b.id}`} className="p-3 rounded-xl bg-[#EFE8DA] border border-[#B99A62]/40">
                  <p className="font-semibold text-[#5C2B20]">Bulk Quote Received · {b.productTitle}</p>
                  <p className="text-[#242421]/75 mt-0.5">
                    Total {formatINR(b.totalQuoted || 0)} for {b.quantity} units — review and accept below.
                  </p>
                </div>
              ))}
              {activeShipmentAlerts.map((o) => (
                <div key={`sh_${o.id}`} className="p-3 rounded-xl bg-[#F7F2E9] border border-[#183C32]/25">
                  <p className="font-semibold text-[#183C32]">
                    Order {o.id} · {o.stage}
                  </p>
                  <p className="text-[#242421]/75 mt-0.5">
                    Shipping to {o.deliveryCity}, {o.deliveryState}.
                  </p>
                </div>
              ))}
              {resolvedAfterSales.map((o) => (
                <div key={`as_${o.id}`} className="p-3 rounded-xl bg-[#F7F2E9] border border-[#242421]/15">
                  <p className="font-semibold text-[#5C2B20]">
                    After-Sales {o.afterSales?.status} · Order {o.id}
                  </p>
                  <p className="text-[#242421]/75 mt-0.5">
                    {o.afterSales?.artisanReply || `${o.afterSales?.type} update from the artisan studio.`}
                  </p>
                </div>
              ))}
              {wishlistLowStock.map((p) => (
                <div
                  key={`wl_${p.id}`}
                  className="p-3 rounded-xl bg-[#A65F45]/10 border border-[#A65F45]/30 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#7A341C] truncate">
                      {p.stock <= 0 ? 'Wishlist Item Sold Out' : `Low Stock Alert (Only ${p.stock} left)`}
                    </p>
                    <p className="text-[#242421]/80 truncate">{p.title}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onInspectProduct(p)}
                    className="px-3 py-1.5 rounded-full bg-[#381E14] text-[#FBF8F2] text-[11px] font-semibold shrink-0 cursor-pointer"
                  >
                    View
                  </button>
                </div>
              ))}
            </div>
          </section>
        );
      })()}

      {/* Collector Profile & Preferences */}
      <section className="bg-[#FBF8F2] border border-[#242421]/12 p-6">
        <h2 className="font-serif-display text-2xl text-[#242421] mb-4">Collector Profile & Preferences</h2>
        <form onSubmit={saveProfile} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block mb-1 font-medium">Full Name</label>
            <input
              type="text"
              required
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              className="w-full px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
            />
          </div>
          <div>
            <label className="block mb-1 font-medium">Contact Phone</label>
            <input
              type="tel"
              value={profilePhone}
              onChange={(e) => setProfilePhone(e.target.value)}
              placeholder="+91 98..."
              className="w-full px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
            />
          </div>
          <div>
            <label className="block mb-1 font-medium">Role / Background</label>
            <input
              type="text"
              value={profileBg}
              onChange={(e) => setProfileBg(e.target.value)}
              placeholder="e.g., Interior architect, Student collector..."
              className="w-full px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
            />
          </div>
          <div>
            <label className="block mb-1 font-medium">Curation Goals</label>
            <input
              type="text"
              value={profileGoals}
              onChange={(e) => setProfileGoals(e.target.value)}
              placeholder="e.g., Building regional pottery collection"
              className="w-full px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
            />
          </div>
          <div className="md:col-span-2 lg:col-span-4 flex items-center justify-between pt-2">
            <span className="text-[#183C32]">{profileMsg}</span>
            <button type="submit" className="px-5 py-2 bg-[#183C32] text-[#F7F2E9] font-semibold cursor-pointer">
              Save Collector Profile
            </button>
          </div>
        </form>
      </section>

      {/* Active Orders with 7-Stage Tracking */}
      <section className="bg-[#FBF8F2] border border-[#242421]/12 p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif-display text-3xl text-[#242421]">Active Orders & 7-Stage Tracking</h2>
            <p className="text-xs text-[#242421]/70">Live workshop milestones from Order Placed through Delivered.</p>
          </div>
          <button
            type="button"
            onClick={() => onRefreshOrders()}
            className="px-3.5 py-2 text-xs font-semibold bg-[#EFE8DA] border border-[#242421]/15 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Live Status</span>
          </button>
        </div>

        {orders.length === 0 ? (
          <p className="text-sm text-[#242421]/65 py-4">You have not placed any orders yet.</p>
        ) : (
          <div className="space-y-5">
            {orders.map((order) => {
              const stageIdx = ORDER_ACTIVE_STAGES.indexOf(order.stage);
              const pct = stageIdx >= 0 ? Math.round(((stageIdx + 1) / ORDER_ACTIVE_STAGES.length) * 100) : 100;
              return (
                <div key={order.id} className="bg-[#F7F2E9] border border-[#242421]/12 p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#242421]/10 pb-3 text-xs">
                    <div>
                      <span className="font-mono font-semibold text-[#5C2B20]">{order.id}</span>
                      <span className="text-[#242421]/65 ml-3">
                        {new Date(order.createdAt).toLocaleDateString('en-IN')}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 font-mono">
                      <span className="text-[#183C32] font-semibold">
                        {t.orderStages[order.stage] || order.stage}
                      </span>
                      <span>·</span>
                      <span>
                        {order.paymentMethod} ({t.paymentStatuses[order.paymentStatus] || order.paymentStatus})
                      </span>
                      <span className="font-semibold text-sm">{formatINR(order.total)}</span>
                    </div>
                  </div>

                  {/* 7-Stage Interactive Progress Bar */}
                  {stageIdx >= 0 && (
                    <div>
                      <div className="h-2 bg-[#EFE8DA] overflow-hidden">
                        <div
                          className="h-full bg-[#183C32] transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-1.5 mt-2">
                        {ORDER_ACTIVE_STAGES.map((st, idx) => {
                          const reached = idx <= stageIdx;
                          const histEntry = order.stageHistory.find((h) => h.stage === st);
                          return (
                            <div
                              key={st}
                              className={`p-2 text-[11px] border ${
                                reached
                                  ? 'bg-[#183C32] text-[#F7F2E9] border-[#183C32]'
                                  : 'bg-[#FBF8F2] text-[#242421]/60 border-[#242421]/10'
                              }`}
                            >
                              <p className="font-semibold leading-tight">
                                {idx + 1}. {t.orderStages[st] || st}
                              </p>
                              {histEntry && (
                                <p className="font-mono text-[10px] opacity-80 mt-0.5">
                                  {new Date(histEntry.timestamp).toLocaleDateString('en-IN')}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div>
                      <p className="font-semibold mb-1">Items</p>
                      <ul className="space-y-1">
                        {order.items.map((it, i) => (
                          <li key={i} className="flex justify-between">
                            <span>
                              {it.title} × {it.quantity}
                            </span>
                            <span className="font-mono">{formatINR(it.price * it.quantity)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="font-semibold mb-1">Delivery Address</p>
                      <p className="text-[#242421]/80">
                        {order.deliveryAddress}, {order.deliveryCity}, {order.deliveryState} {order.deliveryPin} ·{' '}
                        {order.customerPhone}
                      </p>
                    </div>
                  </div>

                  {order.afterSales && (
                    <div className="p-3 bg-[#EFE8DA] border border-[#B99A62]/40 text-xs">
                      <p className="font-semibold text-[#5C2B20]">
                        After-Sales: {order.afterSales.type} · {order.afterSales.status}
                      </p>
                      <p className="mt-0.5">Reason: {order.afterSales.reason}</p>
                      {order.afterSales.artisanReply && (
                        <p className="mt-1 text-[#183C32]">
                          <strong>Workshop Reply:</strong> {order.afterSales.artisanReply}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    {canCustomerCancelOrder(order.stage) && (
                      <button
                        type="button"
                        onClick={() => handleCancelOrder(order.id)}
                        className="px-3.5 py-1.5 text-xs font-semibold bg-[#A65F45] text-[#FBF8F2] cursor-pointer"
                      >
                        Cancel Order
                      </button>
                    )}

                    {canCustomerRequestAfterSales(order.stage, Boolean(order.afterSales)) && (
                      <button
                        type="button"
                        onClick={() => setAfterOpenOrderId(afterOpenOrderId === order.id ? null : order.id)}
                        className="px-3.5 py-1.5 text-xs font-semibold bg-[#5C2B20] text-[#FBF8F2] cursor-pointer"
                      >
                        Request Return / Refund / Exchange
                      </button>
                    )}
                  </div>

                  {afterOpenOrderId === order.id && (
                    <form
                      onSubmit={(e) => handleSubmitAfterSales(e, order.id)}
                      className="p-4 bg-[#FBF8F2] border border-[#242421]/15 space-y-3 text-xs"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block mb-1 font-medium">Request Type</label>
                          <select
                            value={afterType}
                            onChange={(e) => setAfterType(e.target.value as typeof afterType)}
                            className="w-full px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
                          >
                            <option value="Return & Refund">Return & Refund</option>
                            <option value="Refund Only">Refund Only</option>
                            <option value="Exchange">Exchange</option>
                          </select>
                        </div>
                        <div>
                          <label className="block mb-1 font-medium">Reason</label>
                          <select
                            value={afterReason}
                            onChange={(e) => setAfterReason(e.target.value)}
                            className="w-full px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
                          >
                            <option value="Damaged in transit">Damaged in transit</option>
                            <option value="Wrong creation received">Wrong creation received</option>
                            <option value="Craft finish mismatch">Craft finish mismatch</option>
                            <option value="Size or finish exchange">Size or finish exchange</option>
                          </select>
                        </div>
                      </div>
                      <textarea
                        rows={2}
                        required
                        value={afterDetails}
                        onChange={(e) => setAfterDetails(e.target.value)}
                        placeholder="Describe transit condition or preferred exchange finish..."
                        className="w-full px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
                      />
                      <button type="submit" className="px-4 py-2 bg-[#183C32] text-[#F7F2E9] font-semibold cursor-pointer">
                        Submit After-Sales Request
                      </button>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Bulk Orders & Custom Commissions Tracking */}
      <section className="bg-[#FBF8F2] border border-[#242421]/12 p-6 space-y-5">
        <h2 className="font-serif-display text-3xl text-[#242421]">Bulk Orders & Custom Commissions</h2>
        {bulkEnquiries.length === 0 ? (
          <p className="text-sm text-[#242421]/65">No bulk commission requests submitted yet.</p>
        ) : (
          <div className="space-y-5">
            {bulkEnquiries.map((blk) => {
              const blkIdx = BULK_PROGRESS_STAGES.indexOf(blk.status);
              return (
                <div key={blk.id} className="bg-[#F7F2E9] border border-[#242421]/12 p-5 space-y-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#242421]/10 pb-3">
                    <div>
                      <span className="font-serif-display text-xl text-[#242421]">{blk.productTitle}</span>
                      <span className="ml-2 text-[#5C2B20] font-medium">· {blk.artisanName}</span>
                    </div>
                    <span className="font-mono font-semibold text-[#183C32]">
                      {t.bulkStatuses[blk.status] || blk.status} · {blk.quantity} pcs
                    </span>
                  </div>

                  {blkIdx >= 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-1.5">
                      {BULK_PROGRESS_STAGES.map((st, idx) => (
                        <div
                          key={st}
                          className={`p-2 border text-[11px] ${
                            idx <= blkIdx
                              ? 'bg-[#183C32] text-[#F7F2E9] border-[#183C32]'
                              : 'bg-[#FBF8F2] text-[#242421]/60 border-[#242421]/10'
                          }`}
                        >
                          {idx + 1}. {t.bulkStatuses[st] || st}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-3 bg-[#A65F45]/12 text-[#7A341C] border border-[#A65F45]/30">
                      Status: <strong>{blk.status}</strong> {blk.declineReason ? `— ${blk.declineReason}` : ''}
                    </div>
                  )}

                  {blk.totalQuoted != null && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#EFE8DA] p-3 font-mono">
                      <div>
                        <p className="text-[10px] text-[#242421]/60">QUOTED UNIT</p>
                        <p className="font-semibold">{formatINR(blk.quotedUnitPrice || 0)}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-[#242421]/60">CRATE / SHIPPING</p>
                        <p className="font-semibold">{formatINR(blk.shippingFee || 0)}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-[#242421]/60">TOTAL QUOTED</p>
                        <p className="font-semibold">{formatINR(blk.totalQuoted)}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-[#242421]/60">ADVANCE ({blk.advancePercent || 50}%)</p>
                        <p className="font-semibold text-[#5C2B20]">{formatINR(blk.advanceAmount || 0)}</p>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-[#FBF8F2] p-3 border border-[#242421]/10 space-y-1">
                      <p className="font-semibold text-[#5C2B20]">Delivery Details</p>
                      <p>Mode: {blk.deliveryMode}</p>
                      <p>
                        {blk.deliveryAddress}, {blk.deliveryCity}, {blk.deliveryState} {blk.deliveryPin}
                      </p>
                      <p>Phone: {blk.contactPhone}</p>
                      {blk.estDispatchDate && <p>Est. Dispatch: {blk.estDispatchDate}</p>}
                      {blk.trackingInfo && <p>Courier / AWB: {blk.trackingInfo}</p>}
                    </div>
                    <div className="bg-[#FBF8F2] p-3 border border-[#242421]/10 space-y-1">
                      <p className="font-semibold text-[#5C2B20]">Payment & Billing</p>
                      <p>Method: {blk.paymentMethod}</p>
                      <p>Status: {t.paymentStatuses[blk.paymentStatus] || blk.paymentStatus}</p>
                      {blk.utrReference && <p>UTR / Ref: {blk.utrReference}</p>}
                      {blk.billingNote && <p>Billing / GSTIN: {blk.billingNote}</p>}
                      {blk.artisanReply && (
                        <p className="text-[#183C32] pt-1">
                          <strong>Workshop Note:</strong> {blk.artisanReply}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {blk.status === 'Quote Sent' && blk.paymentStatus !== 'Paid in Full' && (
                      <button
                        type="button"
                        onClick={() => setPayBulkId(payBulkId === blk.id ? null : blk.id)}
                        className="px-3.5 py-2 bg-[#183C32] text-[#F7F2E9] font-semibold cursor-pointer"
                      >
                        Pay Advance / Full Balance
                      </button>
                    )}
                    {!['Dispatched & Shipped', 'Delivered', 'Declined', 'Cancelled'].includes(blk.status) && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditBulkId(editBulkId === blk.id ? null : blk.id);
                          setEditBulkPhone(blk.contactPhone);
                          setEditBulkCity(blk.deliveryCity);
                          setEditBulkAddress(blk.deliveryAddress);
                        }}
                        className="px-3.5 py-2 bg-[#EFE8DA] border border-[#242421]/15 font-semibold cursor-pointer"
                      >
                        Edit Delivery Details
                      </button>
                    )}
                    {['New', 'Under Review', 'Quote Sent'].includes(blk.status) && (
                      <button
                        type="button"
                        onClick={() => handleBulkCancel(blk.id)}
                        className="px-3.5 py-2 bg-[#A65F45] text-[#FBF8F2] font-semibold cursor-pointer"
                      >
                        Cancel Request
                      </button>
                    )}
                  </div>

                  {payBulkId === blk.id && (
                    <form onSubmit={(e) => handleBulkPay(e, blk)} className="p-4 bg-[#FBF8F2] border border-[#242421]/15 grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <select
                        value={payType}
                        onChange={(e) => setPayType(e.target.value as 'Advance' | 'Full Balance')}
                        className="px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
                      >
                        <option value="Advance">Pay Advance ({formatINR(blk.advanceAmount || 0)})</option>
                        <option value="Full Balance">Pay Full Balance ({formatINR(blk.totalQuoted || 0)})</option>
                      </select>
                      <input
                        type="text"
                        required
                        placeholder="UTR / Transaction Reference"
                        value={payUtr}
                        onChange={(e) => setPayUtr(e.target.value)}
                        className="px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15 font-mono"
                      />
                      <button type="submit" className="px-4 py-2 bg-[#183C32] text-[#F7F2E9] font-semibold cursor-pointer">
                        Confirm Payment & Accept Quote
                      </button>
                    </form>
                  )}

                  {editBulkId === blk.id && (
                    <form onSubmit={(e) => handleBulkEditDelivery(e, blk.id)} className="p-4 bg-[#FBF8F2] border border-[#242421]/15 grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        type="tel"
                        required
                        value={editBulkPhone}
                        onChange={(e) => setEditBulkPhone(e.target.value)}
                        className="px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
                      />
                      <input
                        type="text"
                        required
                        value={editBulkCity}
                        onChange={(e) => setEditBulkCity(e.target.value)}
                        className="px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
                      />
                      <input
                        type="text"
                        required
                        value={editBulkAddress}
                        onChange={(e) => setEditBulkAddress(e.target.value)}
                        className="px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
                      />
                      <button type="submit" className="sm:col-span-3 px-4 py-2 bg-[#183C32] text-[#F7F2E9] font-semibold cursor-pointer">
                        Save Updated Delivery Details
                      </button>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Saved Wishlist */}
      <section id="customer-wishlist" className="bg-[#FBF8F2] border border-[#242421]/12 p-6">
        <h2 className="font-serif-display text-3xl text-[#242421] mb-4 flex items-center gap-2">
          <Heart className="w-6 h-6 text-[#A65F45]" />
          <span>Saved Wishlist ({wishlistProducts.length})</span>
        </h2>
        {wishlistProducts.length === 0 ? (
          <p className="text-sm text-[#242421]/65">No saved pieces yet. Tap the heart icon on any creation to curate your wishlist.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {wishlistProducts.map((wp) => (
              <div key={wp.id} className="bg-[#F7F2E9] border border-[#242421]/12 p-4 flex flex-col justify-between">
                <button type="button" onClick={() => onInspectProduct(wp)} className="text-left cursor-pointer">
                  <CraftArtworkPlate
                    image={wp.images[0]}
                    title={wp.title}
                    category={wp.category}
                    accessionCode={wp.accessionCode}
                    state={wp.state}
                    className="aspect-[4/3]"
                  />
                  <h3 className="font-serif-display text-xl mt-3">{wp.title}</h3>
                  <p className="font-mono text-sm font-semibold mt-1">{formatINR(wp.price)}</p>
                </button>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <button
                    type="button"
                    disabled={wp.stock <= 0}
                    onClick={() => onAddToCart(wp.id)}
                    className="py-2 bg-[#183C32] text-[#F7F2E9] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-45"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>Add to Cart</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleWishlist(wp.id)}
                    className="py-2 bg-[#EFE8DA] border border-[#242421]/15 text-[#7A341C] font-semibold cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Saved Delivery Addresses */}
      <section className="bg-[#FBF8F2] border border-[#242421]/12 p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 space-y-3">
          <h2 className="font-serif-display text-2xl text-[#242421] flex items-center gap-2">
            <MapPin className="w-5 h-5 text-[#5C2B20]" />
            <span>Saved Delivery Addresses</span>
          </h2>
          {customerUser.savedAddresses.length === 0 ? (
            <p className="text-xs text-[#242421]/65">No saved delivery addresses yet.</p>
          ) : (
            <div className="space-y-2.5">
              {customerUser.savedAddresses.map((addr) => (
                <div key={addr.id} className="p-3.5 bg-[#F7F2E9] border border-[#242421]/10 flex items-start justify-between text-xs">
                  <div>
                    <p className="font-semibold text-[#5C2B20]">{addr.label}</p>
                    <p className="mt-0.5">
                      {addr.line1}, {addr.city}, {addr.state} {addr.pinCode}
                    </p>
                    {addr.phone && <p className="text-[#242421]/65 mt-0.5">{addr.phone}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveAddress(addr.id)}
                    aria-label={`Remove ${addr.label} address`}
                    className="p-1.5 text-[#A65F45] hover:bg-[#EFE8DA] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <form onSubmit={handleAddAddress} className="lg:col-span-6 bg-[#F7F2E9] p-5 border border-[#242421]/10 space-y-3 text-xs">
          <h3 className="font-serif-display text-xl text-[#242421]">Add New Delivery Address</h3>
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="text"
              required
              placeholder="Label (Home, Studio, Office)"
              value={addrLabel}
              onChange={(e) => setAddrLabel(e.target.value)}
              className="px-3 py-2 bg-[#FBF8F2] border border-[#242421]/15"
            />
            <input
              type="tel"
              placeholder="Phone"
              value={addrPhone}
              onChange={(e) => setAddrPhone(e.target.value)}
              className="px-3 py-2 bg-[#FBF8F2] border border-[#242421]/15"
            />
          </div>
          <input
            type="text"
            required
            placeholder="Street / House / Landmark"
            value={addrLine}
            onChange={(e) => setAddrLine(e.target.value)}
            className="w-full px-3 py-2 bg-[#FBF8F2] border border-[#242421]/15"
          />
          <div className="grid grid-cols-3 gap-2">
            <input
              type="text"
              required
              placeholder="City"
              value={addrCity}
              onChange={(e) => setAddrCity(e.target.value)}
              className="px-3 py-2 bg-[#FBF8F2] border border-[#242421]/15"
            />
            <select
              value={addrState}
              onChange={(e) => setAddrState(e.target.value)}
              className="px-3 py-2 bg-[#FBF8F2] border border-[#242421]/15"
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
              value={addrPin}
              onChange={(e) => setAddrPin(e.target.value)}
              className="px-3 py-2 bg-[#FBF8F2] border border-[#242421]/15 font-mono"
            />
          </div>
          <button type="submit" className="px-4 py-2 bg-[#183C32] text-[#F7F2E9] font-semibold cursor-pointer">
            Save Address
          </button>
        </form>
      </section>

      {/* Personalized AI Craft Discovery & Heritage Match Quiz */}
      <section className="bg-[#FBF8F2] border border-[#242421]/12 p-6 space-y-5">
        <div className="flex items-center gap-2">
          <Compass className="w-5 h-5 text-[#5C2B20]" />
          <h2 className="font-serif-display text-3xl text-[#242421]">AI Craft Discovery & Heritage Match</h2>
        </div>
        <p className="text-xs text-[#242421]/75">
          Answer a few preferences to receive personalized craft tradition recommendations with clear reasoning and saved history.
        </p>

        <form onSubmit={handleRunCraftQuiz} className="bg-[#F7F2E9] p-5 border border-[#242421]/10 space-y-4 text-xs">
          <div>
            <p className="font-semibold mb-2">1. Select Craft Traditions of Interest</p>
            <div className="flex flex-wrap gap-1.5">
              {CRAFT_CATEGORIES.filter((c) => c !== 'All').map((cat) => {
                const active = quizInterests.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() =>
                      setQuizInterests((prev) => (active ? prev.filter((x) => x !== cat) : [...prev, cat]))
                    }
                    className={`px-3 py-1.5 border cursor-pointer ${
                      active ? 'bg-[#183C32] text-[#F7F2E9] border-[#183C32]' : 'bg-[#FBF8F2] border-[#242421]/15'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block mb-1 font-semibold">2. Space or Purpose</label>
              <input
                type="text"
                value={quizSpace}
                onChange={(e) => setQuizSpace(e.target.value)}
                className="w-full px-3 py-2 bg-[#FBF8F2] border border-[#242421]/15"
              />
            </div>
            <div>
              <label className="block mb-1 font-semibold">3. Budget Tier</label>
              <select
                value={quizBudget}
                onChange={(e) => setQuizBudget(e.target.value)}
                className="w-full px-3 py-2 bg-[#FBF8F2] border border-[#242421]/15"
              >
                <option value="Under ₹2,000">Under ₹2,000</option>
                <option value="₹2,000 – ₹10,000">₹2,000 – ₹10,000</option>
                <option value="₹10,000 – ₹35,000">₹10,000 – ₹35,000</option>
                <option value="Heirloom ₹35,000+">Heirloom ₹35,000+</option>
              </select>
            </div>
            <div>
              <label className="block mb-1 font-semibold">4. Preferred Materials</label>
              <input
                type="text"
                value={quizMaterials.join(', ')}
                onChange={(e) => setQuizMaterials(e.target.value.split(',').map((s) => s.trim()).filter(Boolean))}
                className="w-full px-3 py-2 bg-[#FBF8F2] border border-[#242421]/15"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] text-[#242421]/65">
              Suitability scores are approximate AI-guided indicators, not guarantees.
            </span>
            <button
              type="submit"
              disabled={quizLoading}
              className="px-5 py-2.5 bg-[#5C2B20] text-[#FBF8F2] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#D4AF6E]" />
              <span>{quizLoading ? 'Analyzing Craft Match...' : 'Generate Personalized Craft Match'}</span>
            </button>
          </div>
          {quizError && <p className="text-[#7A341C]">{quizError}</p>}
        </form>

        {assessments.length > 0 && (
          <div className="space-y-4">
            <h3 className="font-serif-display text-2xl text-[#242421]">Saved Craft Recommendations</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {assessments[0].recommendations.map((rec, idx) => (
                <div key={idx} className="bg-[#F7F2E9] border border-[#242421]/12 p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[#5C2B20]">{rec.state}</span>
                    <span className="font-mono font-semibold text-[#183C32]">
                      Match ~{rec.suitabilityScore}%
                    </span>
                  </div>
                  <h4 className="font-serif-display text-xl text-[#242421]">{rec.tradition}</h4>
                  <p className="text-[#242421]/80">{rec.reasoning}</p>
                  <p className="text-[11px] text-[#242421]/65">
                    Materials: {rec.materialsToExplore.join(', ')}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Recently Viewed */}
      {recentProducts.length > 0 && (
        <section className="bg-[#FBF8F2] border border-[#242421]/12 p-6">
          <h2 className="font-serif-display text-2xl text-[#242421] mb-4 flex items-center gap-2">
            <Package className="w-5 h-5 text-[#5C2B20]" />
            <span>Recently Viewed Pieces</span>
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {recentProducts.slice(0, 4).map((rp) => (
              <button
                key={rp.id}
                type="button"
                onClick={() => onInspectProduct(rp)}
                className="p-3 bg-[#F7F2E9] border border-[#242421]/10 text-left cursor-pointer"
              >
                <p className="font-mono text-[11px] text-[#5C2B20]">{rp.accessionCode}</p>
                <p className="font-serif-display text-lg truncate">{rp.title}</p>
                <p className="font-mono text-xs">{formatINR(rp.price)}</p>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Customer Guide & Help FAQ Accordion */}
      <section className="bg-[#FBF8F2] border border-[#242421]/12 p-6">
        <h2 className="font-serif-display text-3xl text-[#242421] mb-4">Customer Guide & Help FAQ</h2>
        <div className="divide-y divide-[#242421]/10">
          {CUSTOMER_FAQ.map((item, idx) => (
            <div key={idx} className="py-3">
              <button
                type="button"
                onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                className="w-full flex items-center justify-between text-left text-sm font-semibold text-[#242421] cursor-pointer"
              >
                <span>{item.q}</span>
                {openFaq === idx ? <ChevronUp className="w-4 h-4 shrink-0" /> : <ChevronDown className="w-4 h-4 shrink-0" />}
              </button>
              {openFaq === idx && <p className="mt-2 text-xs text-[#242421]/80 leading-relaxed">{item.a}</p>}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
