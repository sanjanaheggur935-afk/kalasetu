import { useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw, ShieldCheck, XCircle } from 'lucide-react';
import type { AccessRequest, ArtisanProfile, Order, Product, UserAccount } from '../types.ts';
import { apiFetch } from '../lib/api.ts';
import { formatINR } from '../utils/craftLogic.ts';

interface AdminConsoleViewProps {
  currentUser: UserAccount | null;
  onRefreshStorefront: () => Promise<void>;
}

export function AdminConsoleView({ currentUser, onRefreshStorefront }: AdminConsoleViewProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [kpis, setKpis] = useState({ artisansCount: 0, productsCount: 0, ordersCount: 0, totalVolume: 0 });
  const [artisans, setArtisans] = useState<ArtisanProfile[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [accessRequests, setAccessRequests] = useState<AccessRequest[]>([]);
  const [noteByReq, setNoteByReq] = useState<Record<string, string>>({});

  const loadOverview = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch<{
        kpis: { artisansCount: number; productsCount: number; ordersCount: number; totalVolume: number };
        artisans: ArtisanProfile[];
        products: Product[];
        orders: Order[];
        accessRequests: AccessRequest[];
      }>('/api/store/admin/overview');
      setKpis(data.kpis);
      setArtisans(data.artisans);
      setProducts(data.products);
      setOrders(data.orders);
      setAccessRequests(data.accessRequests);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Curatorial Governance Console.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, [currentUser?.email]);

  if (!currentUser || !currentUser.isAdmin) {
    return (
      <div className="max-w-[780px] mx-auto px-4 py-16 text-center">
        <div className="bg-[#FBF8F2] border border-[#5C2B20]/25 p-8">
          <ShieldCheck className="w-8 h-8 text-[#5C2B20] mx-auto mb-3" />
          <h1 className="font-serif-display text-3xl text-[#242421]">Curatorial Governance Restricted</h1>
          <p className="text-sm text-[#242421]/75 mt-2">
            This console is reserved exclusively for the authorized KalaSetu Curator Admin account.
          </p>
        </div>
      </div>
    );
  }

  const toggleVerification = async (art: ArtisanProfile) => {
    try {
      await apiFetch(`/api/store/admin/artisans/${art.id}/verify`, {
        method: 'POST',
        body: JSON.stringify({ verified: !art.verified }),
      });
      await loadOverview();
      await onRefreshStorefront();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification update failed.');
    }
  };

  const resolveAccessRequest = async (reqId: string, status: 'approved' | 'declined') => {
    try {
      await apiFetch(`/api/store/access-requests/${reqId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, adminNote: noteByReq[reqId] || '' }),
      });
      await loadOverview();
      await onRefreshStorefront();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update access request.');
    }
  };

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-10 py-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#242421]/10 pb-6">
        <div>
          <p className="font-mono text-xs tracking-widest text-[#5C2B20] uppercase">Curatorial Governance Console</p>
          <h1 className="font-serif-display text-4xl text-[#242421] mt-1">KalaSetu Platform Oversight</h1>
          <p className="text-xs text-[#242421]/70 mt-1">Signed in as {currentUser.email}</p>
        </div>
        <button
          type="button"
          onClick={loadOverview}
          className="px-4 py-2 bg-[#EFE8DA] border border-[#242421]/15 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh Archive</span>
        </button>
      </div>

      {/* Immutable Data-Retention Notice */}
      <div className="p-4 bg-[#183C32] text-[#F7F2E9] text-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#D4AF6E] shrink-0" />
          <span>
            <strong>Immutable Data-Retention Policy:</strong> Registered artisan studios, craft listings, edit histories, and order records remain permanently preserved across logouts and cannot be hard-deleted.
          </span>
        </div>
        <span className="font-mono text-[#D4AF6E]">SQLite + RBAC Active</span>
      </div>

      {error && <div className="p-3 bg-[#A65F45]/15 text-[#7A341C] text-xs">{error}</div>}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#FBF8F2] border border-[#242421]/12 p-5">
          <p className="font-mono text-[11px] text-[#242421]/65">REGISTERED ARTISANS</p>
          <p className="font-mono text-3xl font-semibold tabular-nums mt-1">{kpis.artisansCount}</p>
        </div>
        <div className="bg-[#FBF8F2] border border-[#242421]/12 p-5">
          <p className="font-mono text-[11px] text-[#242421]/65">UPLOADED CREATIONS</p>
          <p className="font-mono text-3xl font-semibold tabular-nums mt-1">{kpis.productsCount}</p>
        </div>
        <div className="bg-[#FBF8F2] border border-[#242421]/12 p-5">
          <p className="font-mono text-[11px] text-[#242421]/65">TRACKED ORDERS</p>
          <p className="font-mono text-3xl font-semibold tabular-nums mt-1">{kpis.ordersCount}</p>
        </div>
        <div className="bg-[#FBF8F2] border border-[#242421]/12 p-5">
          <p className="font-mono text-[11px] text-[#242421]/65">ORDER VOLUME</p>
          <p className="font-mono text-3xl font-semibold tabular-nums mt-1 text-[#183C32]">{formatINR(kpis.totalVolume)}</p>
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-[#242421]/70">Loading curatorial records...</p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Verification & Access Requests */}
          <section className="bg-[#FBF8F2] border border-[#242421]/12 p-6 space-y-4">
            <h2 className="font-serif-display text-2xl text-[#242421]">Studio Verification Requests</h2>
            {accessRequests.length === 0 ? (
              <p className="text-xs text-[#242421]/65">No verification requests submitted yet.</p>
            ) : (
              <div className="space-y-3 text-xs">
                {accessRequests.map((req) => (
                  <div key={req.id} className="p-4 bg-[#F7F2E9] border border-[#242421]/10 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <strong>{req.studioName}</strong>
                      <span className="font-mono uppercase text-[11px] text-[#5C2B20]">{req.status}</span>
                    </div>
                    <p className="text-[#242421]/75">{req.email}</p>
                    <p className="text-[#242421]/85">{req.reason}</p>
                    {req.status === 'pending' && (
                      <div className="space-y-2 pt-2">
                        <input
                          type="text"
                          value={noteByReq[req.id] || ''}
                          onChange={(e) => setNoteByReq((p) => ({ ...p, [req.id]: e.target.value }))}
                          placeholder="Curator review note..."
                          className="w-full px-2.5 py-1.5 bg-[#FBF8F2] border border-[#242421]/15"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => resolveAccessRequest(req.id, 'approved')}
                            className="px-3 py-1.5 bg-[#183C32] text-[#F7F2E9] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Approve & Verify
                          </button>
                          <button
                            type="button"
                            onClick={() => resolveAccessRequest(req.id, 'declined')}
                            className="px-3 py-1.5 bg-[#EFE8DA] border border-[#242421]/20 text-[#7A341C] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Decline
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Registered Artisans Verification Control */}
          <section className="bg-[#FBF8F2] border border-[#242421]/12 p-6 space-y-4">
            <h2 className="font-serif-display text-2xl text-[#242421]">Registered Artisan Workshops</h2>
            {artisans.length === 0 ? (
              <p className="text-xs text-[#242421]/65">No artisan studios registered yet.</p>
            ) : (
              <div className="space-y-3 text-xs max-h-[420px] overflow-y-auto pr-1">
                {artisans.map((art) => (
                  <div key={art.id} className="p-3.5 bg-[#F7F2E9] border border-[#242421]/10 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-sm">{art.studioName}</p>
                      <p className="text-[#242421]/70">
                        {art.ownerName} · {art.location}, {art.state}
                      </p>
                      <p className="font-mono text-[11px] text-[#242421]/60">{art.email}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleVerification(art)}
                      className={`px-3 py-1.5 font-semibold shrink-0 cursor-pointer ${
                        art.verified
                          ? 'bg-[#183C32] text-[#F7F2E9]'
                          : 'bg-[#EFE8DA] border border-[#242421]/20 text-[#242421]'
                      }`}
                    >
                      {art.verified ? 'Verified ✓' : 'Verify Studio'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Platform-wide Orders Oversight */}
      <section className="bg-[#FBF8F2] border border-[#242421]/12 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-serif-display text-2xl text-[#242421]">Platform-Wide Orders Oversight</h2>
          <span className="font-mono text-xs text-[#242421]/65">{products.length} archived & active creations</span>
        </div>
        {orders.length === 0 ? (
          <p className="text-xs text-[#242421]/65">No orders placed on the platform yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#242421]/15 font-mono text-[11px] text-[#242421]/65">
                  <th className="py-2 pr-4">ORDER ID</th>
                  <th className="py-2 pr-4">COLLECTOR</th>
                  <th className="py-2 pr-4">PIECES</th>
                  <th className="py-2 pr-4">TOTAL</th>
                  <th className="py-2 pr-4">PAYMENT</th>
                  <th className="py-2">STAGE</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((ord) => (
                  <tr key={ord.id} className="border-b border-[#242421]/10">
                    <td className="py-2.5 pr-4 font-mono">{ord.id}</td>
                    <td className="py-2.5 pr-4">{ord.customerName}</td>
                    <td className="py-2.5 pr-4">{ord.items.map((i) => `${i.title} ×${i.quantity}`).join(', ')}</td>
                    <td className="py-2.5 pr-4 font-mono font-semibold">{formatINR(ord.total)}</td>
                    <td className="py-2.5 pr-4">
                      {ord.paymentMethod} ({ord.paymentStatus})
                    </td>
                    <td className="py-2.5 font-semibold text-[#5C2B20]">{ord.stage}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
