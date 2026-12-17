import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Archive,
  BarChart3,
  Bell,
  Box,
  Boxes,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Package,
  PackageCheck,
  Plus,
  PlusCircle,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Truck,
  Upload,
  Wallet,
} from 'lucide-react';
import type {
  AccessRequest,
  ArtisanProfile,
  BulkEnquiry,
  Lang,
  Order,
  OrderStage,
  Product,
  UserAccount,
} from '../types.ts';
import {
  ARTISAN_FAQ,
  ARTISAN_READINESS_STEPS,
  CRAFT_CATEGORIES,
  INDIAN_STATES_UTS,
} from '../data/indiaData.ts';
import { TRANSLATIONS } from '../data/translations.ts';
import { apiFetch, compressImageFileToDataUrl } from '../lib/api.ts';
import {
  LOW_STOCK_THRESHOLD,
  ORDER_ACTIVE_STAGES,
  calculateBulkQuoteTotals,
  formatINR,
  getNextOrderStage,
  getStockAlertStatus,
} from '../utils/craftLogic.ts';
import { EmailPasswordAuthPanel } from './EmailPasswordAuthPanel.tsx';
import { PriceCalculatorCard } from './PriceCalculatorCard.tsx';

type ArtisanTab =
  | 'dashboard'
  | 'finance'
  | 'upload'
  | 'calculator'
  | 'inventory'
  | 'bulk'
  | 'orders'
  | 'settings'
  | 'help';

interface ArtisanDashboardViewProps {
  artisanUser: UserAccount | null;
  artisanProfile: ArtisanProfile | null;
  lang: Lang;
  myProducts: Product[];
  artisanOrders: Order[];
  artisanBulkEnquiries: BulkEnquiry[];
  accessRequests: AccessRequest[];
  onAuthSuccess: (user: UserAccount, artisanProfile?: ArtisanProfile | null) => void;
  onLogout: () => void;
  onSwitchToCustomer: () => void;
  onRefreshStudio: () => Promise<void>;
  onInspectProduct: (product: Product) => void;
  onOpenMaterials?: () => void;
  onOpenAi?: () => void;
}

interface WorkshopAlertItem {
  id: string;
  category: 'Stock' | 'Orders' | 'After-Sales' | 'Bulk' | 'Studio';
  severity: 'critical' | 'warning' | 'info';
  title: string;
  detail: string;
  targetTab: ArtisanTab;
  productToRestock?: Product;
}

export function ArtisanDashboardView({
  artisanUser,
  artisanProfile,
  lang,
  myProducts,
  artisanOrders,
  artisanBulkEnquiries,
  accessRequests,
  onAuthSuccess,
  onLogout,
  onSwitchToCustomer,
  onRefreshStudio,
  onInspectProduct,
  onOpenMaterials,
  onOpenAi,
}: ArtisanDashboardViewProps) {
  const t = TRANSLATIONS[lang];
  const [tab, setTab] = useState<ArtisanTab>('dashboard');
  const [bellOpen, setBellOpen] = useState(false);
  const [bannerMsg, setBannerMsg] = useState('');
  const [assistantPrompt, setAssistantPrompt] = useState('');

  // Upload Craft 3-Step State
  const [upStep, setUpStep] = useState<1 | 2 | 3>(1);
  const [upImages, setUpImages] = useState<string[]>([]);
  const [upNotes, setUpNotes] = useState('');
  const [upAiLoading, setUpAiLoading] = useState(false);
  const [upAiError, setUpAiError] = useState('');
  const [showStep3Calc, setShowStep3Calc] = useState(true);
  const [upTitle, setUpTitle] = useState('');
  const [upCategory, setUpCategory] = useState(CRAFT_CATEGORIES[1]);
  const [upSubcategory, setUpSubcategory] = useState('');
  const [upMaterials, setUpMaterials] = useState('');
  const [upTechnique, setUpTechnique] = useState('');
  const [upDimensions, setUpDimensions] = useState('');
  const [upDescription, setUpDescription] = useState('');
  const [upStory, setUpStory] = useState('');
  const [upCare, setUpCare] = useState('');
  const [upTags, setUpTags] = useState('');
  const [upPrice, setUpPrice] = useState<number | ''>('');
  const [upStock, setUpStock] = useState<number | ''>(5);
  const [upPrepDays, setUpPrepDays] = useState<number | ''>(7);
  const [upState, setUpState] = useState(artisanProfile?.state || 'Karnataka');
  const [upRegion, setUpRegion] = useState(artisanProfile?.location || '');
  const [upPublishing, setUpPublishing] = useState(false);

  // Inventory & Alerts State
  const [invFilter, setInvFilter] = useState<'active' | 'alerts' | 'archived'>('active');
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPrice, setEditPrice] = useState(0);
  const [editStock, setEditStock] = useState(0);
  const [historyOpenId, setHistoryOpenId] = useState<string | null>(null);

  // Finance AI Insights
  const [aiInsights, setAiInsights] = useState<{ summary: string; actionSteps: string[]; skillFocus: string[] } | null>(null);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsError, setInsightsError] = useState('');

  // Bulk Orders & Buyers
  const [bulkTab, setBulkTab] = useState<'All' | 'New' | 'Quoted' | 'Crafting' | 'Shipped' | 'Closed'>('All');
  const [bulkInputs, setBulkInputs] = useState<
    Record<
      string,
      {
        quotedUnitPrice: number;
        shippingFee: number;
        advancePercent: number;
        estDispatchDate: string;
        trackingInfo: string;
        artisanReply: string;
        declineReason: string;
      }
    >
  >({});

  // Orders after-sales reply
  const [afterReplies, setAfterReplies] = useState<Record<string, string>>({});

  // Settings (Profile)
  const [studioName, setStudioName] = useState(artisanProfile?.studioName || '');
  const [ownerName, setOwnerName] = useState(artisanProfile?.ownerName || '');
  const [studioPhone, setStudioPhone] = useState(artisanProfile?.phone || '');
  const [studioLocation, setStudioLocation] = useState(artisanProfile?.location || '');
  const [studioState, setStudioState] = useState(artisanProfile?.state || 'Karnataka');
  const [specialization, setSpecialization] = useState(artisanProfile?.specialization || '');
  const [bio, setBio] = useState(artisanProfile?.bio || '');
  const [familyHeritage, setFamilyHeritage] = useState(artisanProfile?.familyHeritage || '');
  const [expYears, setExpYears] = useState(artisanProfile?.experienceYears || 10);
  const [monthlyCap, setMonthlyCap] = useState(artisanProfile?.monthlyCapacity || 25);
  const [portraitUrl, setPortraitUrl] = useState(artisanProfile?.portraitUrl || '');
  const [verifyReason, setVerifyReason] = useState('');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // Stock limit alerts when stock reaches <= 5
  const stockAlerts = useMemo(
    () =>
      myProducts
        .filter((p) => p.status === 'active' && getStockAlertStatus(p.stock) !== 'healthy')
        .sort((a, b) => a.stock - b.stock),
    [myProducts]
  );

  const pendingOrders = useMemo(
    () => artisanOrders.filter((o) => !['Delivered', 'Cancelled', 'Returned'].includes(o.stage)),
    [artisanOrders]
  );

  const pendingAfterSales = useMemo(
    () => artisanOrders.filter((o) => o.afterSales && o.afterSales.status === 'Pending Review'),
    [artisanOrders]
  );

  const actionableBulk = useMemo(
    () => artisanBulkEnquiries.filter((b) => b.status === 'New' || b.paymentStatus === 'Advance Paid'),
    [artisanBulkEnquiries]
  );

  const workshopAlerts = useMemo<WorkshopAlertItem[]>(() => {
    const list: WorkshopAlertItem[] = [];

    for (const p of stockAlerts) {
      const status = getStockAlertStatus(p.stock);
      list.push({
        id: `stk_${p.id}`,
        category: 'Stock',
        severity: status === 'out' ? 'critical' : 'warning',
        title:
          status === 'out'
            ? `Out of Stock: ${p.title}`
            : `Low Stock (≤ ${LOW_STOCK_THRESHOLD}): ${p.title}`,
        detail:
          status === 'out'
            ? '0 units remaining — replenish stock so collectors can order.'
            : `Only ${p.stock} unit${p.stock === 1 ? '' : 's'} remaining in your studio.`,
        targetTab: 'inventory',
        productToRestock: p,
      });
    }

    for (const o of pendingAfterSales) {
      list.push({
        id: `as_${o.id}`,
        category: 'After-Sales',
        severity: 'critical',
        title: `Return / Exchange Request: ${o.id}`,
        detail: `${o.customerName} · ${o.afterSales?.type} (${o.afterSales?.reason})`,
        targetTab: 'orders',
      });
    }

    for (const o of pendingOrders) {
      list.push({
        id: `ord_${o.id}`,
        category: 'Orders',
        severity: o.stage === 'Order Placed' ? 'warning' : 'info',
        title: `${o.stage}: ${o.customerName}`,
        detail: `${o.deliveryCity}, ${o.deliveryState} · ${formatINR(o.total)}`,
        targetTab: 'orders',
      });
    }

    for (const b of actionableBulk) {
      list.push({
        id: `blk_${b.id}`,
        category: 'Bulk',
        severity: 'info',
        title: b.status === 'New' ? `New Bulk Enquiry: ${b.productTitle}` : `Advance Paid: ${b.productTitle}`,
        detail: `${b.customerName} · ${b.quantity} units required by ${b.requiredDate}`,
        targetTab: 'bulk',
      });
    }

    if (artisanProfile && !artisanProfile.verified) {
      const hasPending = accessRequests.some((r) => r.status === 'pending');
      list.push({
        id: 'verify_studio',
        category: 'Studio',
        severity: 'info',
        title: hasPending ? 'Verification Under Review' : 'Verify Your Heritage Studio',
        detail: hasPending
          ? 'Curatorial Governance is reviewing your workshop verification request.'
          : 'Complete your studio details and submit verification in Settings to earn the Verified Workshop seal.',
        targetTab: 'settings',
      });
    }

    return list;
  }, [stockAlerts, pendingAfterSales, pendingOrders, actionableBulk, artisanProfile, accessRequests]);

  const totalSales = useMemo(() => {
    if (!artisanProfile) return 0;
    return artisanOrders
      .filter((o) => o.stage !== 'Cancelled')
      .reduce(
        (acc, o) =>
          acc + o.items.filter((i) => i.artisanId === artisanProfile.id).reduce((s, i) => s + i.price * i.quantity, 0),
        0
      );
  }, [artisanOrders, artisanProfile]);

  const weeklyPerformance = useMemo(() => {
    const letters = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
    const now = new Date();
    const dayOfWeek = now.getDay();
    const todayIdx = dayOfWeek === 0 ? 6 : dayOfWeek - 1;

    const startOfThisWeek = new Date(now);
    startOfThisWeek.setHours(0, 0, 0, 0);
    startOfThisWeek.setDate(now.getDate() - todayIdx);

    const startOfLastWeek = new Date(startOfThisWeek);
    startOfLastWeek.setDate(startOfThisWeek.getDate() - 7);

    const thisWeekTotals = [0, 0, 0, 0, 0, 0, 0];
    let lastWeekTotal = 0;

    artisanOrders.forEach((o) => {
      if (o.stage === 'Cancelled' || !artisanProfile) return;
      const myRev = o.items
        .filter((i) => i.artisanId === artisanProfile.id)
        .reduce((s, i) => s + i.price * i.quantity, 0);
      if (myRev <= 0) return;

      const created = new Date(o.createdAt);
      if (created >= startOfThisWeek) {
        const d = created.getDay();
        const idx = d === 0 ? 6 : d - 1;
        thisWeekTotals[idx] += myRev;
      } else if (created >= startOfLastWeek && created < startOfThisWeek) {
        lastWeekTotal += myRev;
      }
    });

    const thisWeekTotal = thisWeekTotals.reduce((s, v) => s + v, 0);
    const maxVal = Math.max(1000, ...thisWeekTotals);
    const points = letters.map((letter, idx) => {
      const value = thisWeekTotals[idx];
      const x = 18 + idx * 42;
      const y = value === 0 ? 64 : Math.max(14, 64 - Math.round((value / maxVal) * 48));
      return { letter, value, x, y, isToday: idx === todayIdx };
    });

    return { points, thisWeekTotal, lastWeekTotal };
  }, [artisanOrders, artisanProfile]);

  if (!artisanUser || !artisanProfile) {
    return (
      <div className="max-w-[1100px] mx-auto px-4 sm:px-6 py-12">
        <EmailPasswordAuthPanel
          role="artisan"
          onSuccess={onAuthSuccess}
          onSwitchRole={onSwitchToCustomer}
        />
      </div>
    );
  }

  const handleUploadPhotos = async (files: FileList | null) => {
    if (!files) return;
    const next: string[] = [...upImages];
    for (const f of Array.from(files).slice(0, 4 - next.length)) {
      const dataUrl = await compressImageFileToDataUrl(f, 640, 0.74);
      next.push(dataUrl);
    }
    setUpImages(next.slice(0, 4));
  };

  const handleAnalyzeWithAi = async () => {
    if (upImages.length === 0) {
      setUpAiError('Please upload at least 1 workshop photograph first.');
      return;
    }
    setUpAiLoading(true);
    setUpAiError('');
    try {
      const res = await apiFetch<{
        suggestion: {
          title: string;
          category: string;
          subcategory: string;
          materials: string[];
          technique: string;
          dimensions: string;
          description: string;
          story: string;
          careInstructions: string;
          tags: string[];
        };
      }>('/api/ai/catalog', {
        method: 'POST',
        body: JSON.stringify({ imageDataUrl: upImages[0], notes: upNotes }),
      });
      const s = res.suggestion;
      setUpTitle(s.title || '');
      if (CRAFT_CATEGORIES.includes(s.category)) setUpCategory(s.category);
      setUpSubcategory(s.subcategory || '');
      setUpMaterials((s.materials || []).join(', '));
      setUpTechnique(s.technique || '');
      setUpDimensions(s.dimensions || '');
      setUpDescription(s.description || '');
      setUpStory(s.story || '');
      setUpCare(s.careInstructions || '');
      setUpTags((s.tags || []).join(', '));
      setUpStep(3);
    } catch (err) {
      setUpAiError(err instanceof Error ? err.message : 'AI analysis unavailable. You can skip and enter details manually.');
    } finally {
      setUpAiLoading(false);
    }
  };

  const handlePublishCraft = async (e: FormEvent) => {
    e.preventDefault();
    if (!upPrice || Number(upPrice) <= 0) {
      setBannerMsg('Please set your explicit Workshop Price (₹) before publishing.');
      return;
    }
    setUpPublishing(true);
    try {
      await apiFetch('/api/store/products', {
        method: 'POST',
        body: JSON.stringify({
          title: upTitle,
          category: upCategory,
          subcategory: upSubcategory,
          price: Number(upPrice),
          stock: Number(upStock ?? 0),
          prepDays: Number(upPrepDays || 7),
          state: upState,
          region: upRegion,
          materials: upMaterials.split(',').map((m) => m.trim()).filter(Boolean),
          technique: upTechnique,
          dimensions: upDimensions,
          description: upDescription,
          story: upStory,
          careInstructions: upCare,
          tags: upTags.split(',').map((tg) => tg.trim()).filter(Boolean),
          images: upImages,
        }),
      });
      setUpTitle('');
      setUpImages([]);
      setUpNotes('');
      setUpPrice('');
      setUpStep(1);
      setBannerMsg('Creation published live to KalaSetu Marketplace!');
      setTab('inventory');
      await onRefreshStudio();
    } catch (err) {
      setBannerMsg(err instanceof Error ? err.message : 'Failed to publish craft.');
    } finally {
      setUpPublishing(false);
    }
  };

  const handleRestockPlusFive = async (product: Product) => {
    try {
      await apiFetch(`/api/store/products/${product.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ stock: product.stock + 5 }),
      });
      setBannerMsg(`Added +5 stock to ${product.title} (now ${product.stock + 5} units).`);
      await onRefreshStudio();
    } catch (err) {
      setBannerMsg(err instanceof Error ? err.message : 'Unable to restock.');
    }
  };

  const handleSaveInlineEdit = async (productId: string) => {
    try {
      await apiFetch(`/api/store/products/${productId}`, {
        method: 'PATCH',
        body: JSON.stringify({ title: editTitle, price: editPrice, stock: editStock }),
      });
      setEditingProductId(null);
      setBannerMsg('Creation updated and recorded in immutable edit history.');
      await onRefreshStudio();
    } catch (err) {
      setBannerMsg(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleToggleArchive = async (product: Product) => {
    try {
      await apiFetch(`/api/store/products/${product.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: product.status === 'active' ? 'archived' : 'active' }),
      });
      await onRefreshStudio();
    } catch (err) {
      setBannerMsg(err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const getBulkInput = (blk: BulkEnquiry) =>
    bulkInputs[blk.id] || {
      quotedUnitPrice: blk.quotedUnitPrice ?? blk.targetUnitPrice,
      shippingFee: blk.shippingFee ?? 0,
      advancePercent: blk.advancePercent ?? 50,
      estDispatchDate: blk.estDispatchDate || '',
      trackingInfo: blk.trackingInfo || '',
      artisanReply: blk.artisanReply || '',
      declineReason: blk.declineReason || '',
    };

  const setBulkInputField = (blk: BulkEnquiry, patch: Partial<ReturnType<typeof getBulkInput>>) => {
    const cur = getBulkInput(blk);
    setBulkInputs((prev) => ({ ...prev, [blk.id]: { ...cur, ...patch } }));
  };

  const updateBulkStatus = async (blk: BulkEnquiry, patch: Record<string, unknown>) => {
    const inp = getBulkInput(blk);
    try {
      await apiFetch(`/api/store/bulk-enquiries/${blk.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...inp,
          ...patch,
        }),
      });
      setBannerMsg('Bulk commission updated.');
      await onRefreshStudio();
    } catch (err) {
      setBannerMsg(err instanceof Error ? err.message : 'Bulk update failed.');
    }
  };

  const handleAdvanceOrder = async (orderId: string, nextStage: OrderStage) => {
    try {
      await apiFetch(`/api/store/orders/${orderId}`, {
        method: 'PATCH',
        body: JSON.stringify({ actor: 'artisan', action: 'advance_stage', stage: nextStage }),
      });
      setBannerMsg(`Order advanced to ${nextStage}.`);
      await onRefreshStudio();
    } catch (err) {
      setBannerMsg(err instanceof Error ? err.message : 'Unable to advance order.');
    }
  };

  const handleResolveAfterSales = async (orderId: string, decision: string) => {
    try {
      await apiFetch(`/api/store/orders/${orderId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          actor: 'artisan',
          action: 'resolve_after_sales',
          decision,
          artisanReply: afterReplies[orderId] || '',
        }),
      });
      setBannerMsg('After-sales resolution saved.');
      await onRefreshStudio();
    } catch (err) {
      setBannerMsg(err instanceof Error ? err.message : 'Unable to resolve after-sales.');
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/store/artisans/me', {
        method: 'PATCH',
        body: JSON.stringify({
          studioName,
          ownerName,
          phone: studioPhone,
          location: studioLocation,
          state: studioState,
          specialization,
          bio,
          familyHeritage,
          experienceYears: expYears,
          monthlyCapacity: monthlyCap,
          portraitUrl,
        }),
      });
      setBannerMsg('Studio profile saved persistently.');
      await onRefreshStudio();
    } catch (err) {
      setBannerMsg(err instanceof Error ? err.message : 'Failed to save settings.');
    }
  };

  const toggleReadinessStep = async (stepId: string) => {
    const current = artisanProfile.readinessProgress?.completedStepIds || [];
    const next = current.includes(stepId) ? current.filter((s) => s !== stepId) : [...current, stepId];
    try {
      await apiFetch('/api/store/artisans/me', {
        method: 'PATCH',
        body: JSON.stringify({
          readinessProgress: {
            completedStepIds: next,
            notes: artisanProfile.readinessProgress?.notes || '',
          },
        }),
      });
      await onRefreshStudio();
    } catch {
      // ignore
    }
  };

  const handleSubmitVerification = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/store/access-requests', {
        method: 'POST',
        body: JSON.stringify({ reason: verifyReason }),
      });
      setVerifyReason('');
      setBannerMsg('Verification request submitted to Curatorial Governance.');
      await onRefreshStudio();
    } catch (err) {
      setBannerMsg(err instanceof Error ? err.message : 'Unable to submit request.');
    }
  };

  const handleAssistantSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const q = assistantPrompt.trim().toLowerCase();
    if (!q) {
      onOpenAi?.();
      return;
    }
    if (q.includes('price') || q.includes('calc') || q.includes('cost') || q.includes('margin')) {
      setTab('calculator');
    } else if (q.includes('stock') || q.includes('inventory') || q.includes('alert')) {
      setTab('inventory');
      setInvFilter(stockAlerts.length > 0 ? 'alerts' : 'active');
    } else if (q.includes('order') || q.includes('deliver') || q.includes('return')) {
      setTab('orders');
    } else if (q.includes('bulk') || q.includes('quote') || q.includes('buyer')) {
      setTab('bulk');
    } else if (q.includes('upload') || q.includes('add') || q.includes('photo')) {
      setTab('upload');
    } else if (q.includes('finance') || q.includes('sales') || q.includes('insight')) {
      setTab('finance');
    } else if (q.includes('material')) {
      onOpenMaterials?.();
    } else {
      onOpenAi?.();
    }
    setAssistantPrompt('');
  };

  const filteredBulk = artisanBulkEnquiries.filter((b) => {
    if (bulkTab === 'All') return true;
    if (bulkTab === 'New') return b.status === 'New';
    if (bulkTab === 'Quoted') return b.status === 'Under Review' || b.status === 'Quote Sent';
    if (bulkTab === 'Crafting') return b.status === 'Accepted' || b.status === 'In Craft Production';
    if (bulkTab === 'Shipped') return b.status === 'Dispatched & Shipped' || b.status === 'Delivered';
    return b.status === 'Declined' || b.status === 'Cancelled';
  });

  const businessNav: Array<{ id: ArtisanTab; label: string; icon: typeof LayoutDashboard; badge?: number }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'finance', label: 'Finance', icon: Wallet },
    { id: 'upload', label: 'Upload Craft', icon: PlusCircle },
    { id: 'calculator', label: 'Price Calculator', icon: Calculator },
    { id: 'inventory', label: 'Inventory', icon: Boxes, badge: stockAlerts.length },
    { id: 'bulk', label: 'Customers', icon: PackageCheck, badge: actionableBulk.length },
    { id: 'orders', label: 'Orders', icon: BarChart3, badge: pendingOrders.length + pendingAfterSales.length },
  ];

  const generalNav: Array<{ id: ArtisanTab; label: string; icon: typeof Settings; badge?: number }> = [
    { id: 'settings', label: 'Settings', icon: Settings, badge: !artisanProfile.verified ? 1 : 0 },
    { id: 'help', label: 'Help', icon: HelpCircle },
  ];

  const sortedDashboardInventory = [...myProducts]
    .filter((p) => p.status === 'active')
    .sort((a, b) => a.stock - b.stock)
    .slice(0, 3);

  const initials = (artisanProfile.ownerName || artisanProfile.studioName || 'KA')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* LEFT SIDEBAR SHELL */}
        <aside className="w-full lg:w-[248px] shrink-0 bg-[#EFE8DA]/75 border border-[#242421]/10 rounded-2xl p-4 flex flex-col justify-between lg:min-h-[680px]">
          <div className="space-y-5">
            {/* Compact Studio Mark */}
            <div className="flex items-center justify-between px-2 pt-1">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#381E14] text-[#D4AF6E] flex items-center justify-center font-serif-display text-lg font-semibold shrink-0">
                  ✦
                </div>
                <div className="min-w-0">
                  <p className="font-serif-display text-lg font-semibold text-[#22140E] leading-none truncate">
                    KalaSetu Studio
                  </p>
                  <p className="text-[10px] font-mono text-[#5C2B20] mt-0.5 truncate">
                    {artisanProfile.verified ? 'Verified Workshop' : 'Independent Artisan'}
                  </p>
                </div>
              </div>
            </div>

            {/* BUSINESS Group */}
            <div className="space-y-1">
              <p className="px-3 text-[10px] font-mono tracking-[0.18em] text-[#242421]/50 uppercase mb-1.5">
                Business
              </p>
              {businessNav.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                      active
                        ? 'bg-[#381E14] text-[#FBF8F2] shadow-sm font-semibold'
                        : 'text-[#242421]/85 hover:bg-[#E6D3B3]/55 hover:text-[#22140E]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#D4AF6E]' : 'text-[#5C2B20]'}`} />
                      <span>{item.label}</span>
                    </span>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-semibold ${
                          active ? 'bg-[#D4AF6E] text-[#1B0F0A]' : 'bg-[#A65F45] text-[#FBF8F2]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* GENERAL Group */}
            <div className="space-y-1 pt-2 border-t border-[#242421]/10">
              <p className="px-3 text-[10px] font-mono tracking-[0.18em] text-[#242421]/50 uppercase mb-1.5">
                General
              </p>
              {generalNav.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                      active
                        ? 'bg-[#381E14] text-[#FBF8F2] shadow-sm font-semibold'
                        : 'text-[#242421]/85 hover:bg-[#E6D3B3]/55 hover:text-[#22140E]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#D4AF6E]' : 'text-[#5C2B20]'}`} />
                      <span>{item.label}</span>
                    </span>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-[#C8A15A] text-[#1B0F0A]">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bottom Studio Profile Pill + Sign Out */}
          <div className="mt-6 pt-4 border-t border-[#242421]/10 space-y-2.5">
            <div className="bg-[#FBF8F2] border border-[#242421]/10 rounded-xl p-2.5 flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-[#381E14] text-[#D4AF6E] flex items-center justify-center font-mono text-xs font-semibold shrink-0">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[#22140E] truncate">{artisanProfile.ownerName}</p>
                <p className="text-[11px] text-[#242421]/60 truncate">{artisanProfile.studioName}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="w-full py-2 px-3 rounded-xl bg-[#FBF8F2] hover:bg-[#E6D3B3]/60 border border-[#242421]/12 text-xs font-semibold text-[#5C2B20] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>

        {/* MAIN BENTO CANVAS */}
        <main className="flex-1 min-w-0 w-full space-y-5">
          {/* TOP GREETING + ATELIER SEARCH + ALERT BELL + PRIMARY PILL CTA */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="min-w-0">
              <h1 className="font-serif-display text-3xl sm:text-4xl text-[#22140E] leading-tight">
                Welcome back, {artisanProfile.ownerName}
              </h1>
              <p className="text-xs text-[#242421]/65 mt-0.5 flex flex-wrap items-center gap-1.5">
                <span>
                  {artisanProfile.studioName} · {artisanProfile.location}, {artisanProfile.state}
                </span>
                {artisanProfile.verified && (
                  <span className="inline-flex items-center gap-1 text-[#183C32] font-semibold">
                    · <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                  </span>
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Atelier Assistant Command Search */}
              <form onSubmit={handleAssistantSearchSubmit} className="relative">
                <Search className="w-3.5 h-3.5 text-[#5C2B20]/60 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={assistantPrompt}
                  onChange={(e) => setAssistantPrompt(e.target.value)}
                  placeholder="Ask Atelier Assistant..."
                  aria-label="Ask Atelier Assistant or jump to tools"
                  className="w-48 sm:w-56 pl-9 pr-3 py-2 text-xs rounded-full bg-[#FBF8F2] border border-[#242421]/15 text-[#22140E] placeholder:text-[#242421]/50 focus:outline-none focus:border-[#5C2B20]"
                />
              </form>

              {/* Notification Bell */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setBellOpen((v) => !v)}
                  aria-label="Workshop Alerts and Notifications"
                  className="w-9 h-9 rounded-full bg-[#FBF8F2] border border-[#242421]/15 hover:border-[#5C2B20] flex items-center justify-center relative transition-colors cursor-pointer"
                >
                  <Bell className="w-4 h-4 text-[#5C2B20]" />
                  {workshopAlerts.length > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-mono font-semibold bg-[#A65F45] text-[#FBF8F2] flex items-center justify-center">
                      {workshopAlerts.length}
                    </span>
                  )}
                </button>

                {bellOpen && (
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-[#FBF8F2] border border-[#242421]/15 rounded-2xl shadow-2xl p-4 z-30 text-xs space-y-2.5">
                    <div className="flex items-center justify-between border-b border-[#242421]/10 pb-2">
                      <p className="font-semibold text-[#22140E] flex items-center gap-1.5">
                        <Bell className="w-3.5 h-3.5 text-[#5C2B20]" />
                        <span>Workshop Alerts ({workshopAlerts.length})</span>
                      </p>
                      <button
                        type="button"
                        onClick={() => setBellOpen(false)}
                        className="text-[11px] text-[#242421]/60 hover:text-[#22140E] cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                    {workshopAlerts.length === 0 ? (
                      <p className="text-[#242421]/65 py-2">
                        Everything looks healthy—all inventory is above {LOW_STOCK_THRESHOLD} units and no urgent tasks await.
                      </p>
                    ) : (
                      <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                        {workshopAlerts.map((al) => (
                          <div
                            key={al.id}
                            className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                              al.severity === 'critical'
                                ? 'bg-[#A65F45]/10 border-[#A65F45]/30'
                                : al.severity === 'warning'
                                ? 'bg-[#C8A15A]/15 border-[#C8A15A]/40'
                                : 'bg-[#F7F2E9] border-[#242421]/10'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-[#22140E] truncate">{al.title}</p>
                              <p className="text-[11px] text-[#242421]/70 line-clamp-2">{al.detail}</p>
                            </div>
                            {al.productToRestock ? (
                              <button
                                type="button"
                                onClick={() => {
                                  handleRestockPlusFive(al.productToRestock!);
                                }}
                                className="px-2.5 py-1 rounded-full bg-[#183C32] text-[#F7F2E9] text-[11px] font-semibold shrink-0 cursor-pointer"
                              >
                                +5 Stock
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setTab(al.targetTab);
                                  setBellOpen(false);
                                }}
                                className="px-2.5 py-1 rounded-full bg-[#381E14] text-[#FBF8F2] text-[11px] font-semibold shrink-0 cursor-pointer"
                              >
                                Open
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Price Calculator Quick Trigger */}
              <button
                type="button"
                onClick={() => setTab('calculator')}
                aria-label="Open Price Prediction Calculator"
                title="Price Prediction Calculator"
                className="w-9 h-9 rounded-full bg-[#FBF8F2] border border-[#242421]/15 hover:border-[#183C32] flex items-center justify-center transition-colors cursor-pointer"
              >
                <Calculator className="w-4 h-4 text-[#5C2B20]" />
              </button>

              {/* AI Helper Trigger */}
              <button
                type="button"
                onClick={() => onOpenAi?.()}
                aria-label="Open KalaSetu AI Assistant"
                className="w-9 h-9 rounded-full bg-[#FBF8F2] border border-[#242421]/15 hover:border-[#183C32] flex items-center justify-center transition-colors cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-[#C8A15A]" />
              </button>

              {/* Primary CTA Pill */}
              <button
                type="button"
                onClick={() => {
                  setTab('upload');
                  setUpStep(1);
                }}
                className="px-4 py-2 rounded-full bg-[#381E14] hover:bg-[#22140E] text-[#FBF8F2] text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#D4AF6E]" />
                <span>Upload Craft</span>
              </button>
            </div>
          </div>

          {/* ACTIONABLE ALERT STRIP (Stock <= 5, Out of Stock, Pending Returns/Orders/Bulk) */}
          {workshopAlerts.length > 0 && (
            <div className="bg-[#FBF8F2] border border-[#C8A15A]/45 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#7A341C] mr-1">
                  <AlertTriangle className="w-4 h-4 text-[#A65F45]" />
                  <span>Active Workshop Alerts ({workshopAlerts.length}):</span>
                </span>
                {stockAlerts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setTab('inventory');
                      setInvFilter('alerts');
                    }}
                    className="px-3 py-1 rounded-full bg-[#A65F45]/12 border border-[#A65F45]/30 text-[#7A341C] font-medium hover:bg-[#A65F45]/20 transition-colors cursor-pointer"
                  >
                    {stockAlerts.length} Low/Out Stock (≤ {LOW_STOCK_THRESHOLD})
                  </button>
                )}
                {pendingOrders.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setTab('orders')}
                    className="px-3 py-1 rounded-full bg-[#183C32]/10 border border-[#183C32]/25 text-[#183C32] font-medium hover:bg-[#183C32]/20 transition-colors cursor-pointer"
                  >
                    {pendingOrders.length} Order{pendingOrders.length > 1 ? 's' : ''} to Fulfill
                  </button>
                )}
                {pendingAfterSales.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setTab('orders')}
                    className="px-3 py-1 rounded-full bg-[#A65F45]/15 border border-[#A65F45]/35 text-[#7A341C] font-semibold cursor-pointer"
                  >
                    {pendingAfterSales.length} Return/Exchange Pending
                  </button>
                )}
                {actionableBulk.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setTab('bulk')}
                    className="px-3 py-1 rounded-full bg-[#C8A15A]/20 border border-[#C8A15A]/45 text-[#5C2B20] font-medium cursor-pointer"
                  >
                    {actionableBulk.length} Bulk Action{actionableBulk.length > 1 ? 's' : ''}
                  </button>
                )}
                {!artisanProfile.verified && (
                  <button
                    type="button"
                    onClick={() => setTab('settings')}
                    className="px-3 py-1 rounded-full bg-[#EFE8DA] border border-[#242421]/15 text-[#22140E] font-medium cursor-pointer"
                  >
                    Studio Verification Pending
                  </button>
                )}
              </div>

              {stockAlerts[0] && (
                <button
                  type="button"
                  onClick={() => handleRestockPlusFive(stockAlerts[0])}
                  className="text-xs font-semibold text-[#183C32] hover:underline cursor-pointer"
                >
                  Quick Restock &ldquo;{stockAlerts[0].title}&rdquo; (+5) →
                </button>
              )}
            </div>
          )}

          {bannerMsg && (
            <div className="p-3.5 rounded-xl bg-[#EFE8DA] border border-[#183C32]/25 text-xs text-[#183C32] flex justify-between items-center">
              <span>{bannerMsg}</span>
              <button type="button" onClick={() => setBannerMsg('')} className="underline font-medium cursor-pointer">
                Dismiss
              </button>
            </div>
          )}

          {/* TAB 1: DASHBOARD BENTO GRID */}
          {tab === 'dashboard' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
              {/* Left 8 Columns: Weekly Overview + Studio Action Center + Bottom Pair (Deliveries & Inventory) */}
              <div className="xl:col-span-8 space-y-5">
                {/* Weekly Overview Card */}
                <div className="bg-[#FBF8F2] border border-[#242421]/10 rounded-2xl p-6 shadow-[0_2px_12px_rgba(34,20,14,0.03)]">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <h2 className="font-serif-display text-2xl text-[#22140E]">Weekly Overview</h2>
                    <div className="flex items-center gap-5 text-xs">
                      <span className="inline-flex items-center gap-1.5 text-[#242421]/75">
                        <span className="w-2 h-2 rounded-full bg-[#C8A15A]" />
                        <span>Last week</span>
                        <strong className="font-mono text-[#22140E]">{formatINR(weeklyPerformance.lastWeekTotal)}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-[#242421]/75">
                        <span className="w-2 h-2 rounded-full bg-[#5C2B20]" />
                        <span>This week</span>
                        <strong className="font-mono text-[#22140E]">{formatINR(weeklyPerformance.thisWeekTotal)}</strong>
                      </span>
                    </div>
                  </div>

                  {/* Clean SVG Weekly Dot-Line Sparkline */}
                  <div className="mt-5">
                    <svg viewBox="0 0 288 86" className="w-full h-24 overflow-visible" aria-label="Weekly revenue sparkline">
                      <line x1="18" y1="64" x2="270" y2="64" stroke="#E6D3B3" strokeWidth="1.5" strokeDasharray="3 3" />
                      <polyline
                        fill="none"
                        stroke="#C8A15A"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={weeklyPerformance.points.map((pt) => `${pt.x},${pt.y}`).join(' ')}
                      />
                      {weeklyPerformance.points.map((pt, i) => (
                        <g key={i}>
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={pt.isToday ? 5 : 4}
                            fill={pt.value > 0 || pt.isToday ? '#5C2B20' : '#FBF8F2'}
                            stroke="#C8A15A"
                            strokeWidth="2"
                          >
                            <title>{`${pt.letter}: ${formatINR(pt.value)}`}</title>
                          </circle>
                          <text
                            x={pt.x}
                            y="82"
                            textAnchor="middle"
                            className="fill-[#242421]/60 font-mono text-[10px]"
                          >
                            {pt.letter}
                          </text>
                        </g>
                      ))}
                    </svg>
                  </div>
                </div>

                {/* Studio Action Center Banner */}
                <div className="bg-[#FBF8F2] border border-[#242421]/10 rounded-2xl p-6 shadow-[0_2px_12px_rgba(34,20,14,0.03)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="font-serif-display text-2xl text-[#22140E]">Studio Action Center</h2>
                    <p className="text-xs text-[#242421]/65 mt-1 max-w-md">
                      Manage handmade craft listings, predict fair workshop prices, or track custom buyer commissions.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setTab('upload');
                        setUpStep(1);
                      }}
                      className="px-4 py-2 rounded-full bg-[#381E14] hover:bg-[#22140E] text-[#FBF8F2] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#D4AF6E]" />
                      <span>Add Craft</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab('calculator')}
                      className="px-4 py-2 rounded-full bg-[#EFE8DA] hover:bg-[#E6D3B3] border border-[#B99A62]/45 text-[#5C2B20] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Calculator className="w-3.5 h-3.5" />
                      <span>Price Calculator</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenMaterials?.()}
                      className="px-4 py-2 rounded-full bg-[#FBF8F2] hover:bg-[#EFE8DA] border border-[#242421]/20 text-[#22140E] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Package className="w-3.5 h-3.5 text-[#5C2B20]" />
                      <span>Source Materials</span>
                    </button>
                  </div>
                </div>

                {/* Bottom Two Bento Cards: Deliveries + Inventory */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {/* Deliveries Card */}
                  <div className="bg-[#FBF8F2] border border-[#242421]/10 rounded-2xl p-6 shadow-[0_2px_12px_rgba(34,20,14,0.03)] flex flex-col justify-between min-h-[210px]">
                    <div className="flex items-center justify-between mb-3">
                      <h2 className="font-serif-display text-2xl text-[#22140E]">Deliveries</h2>
                      <button
                        type="button"
                        onClick={() => setTab('orders')}
                        className="text-xs font-medium text-[#242421]/65 hover:text-[#5C2B20] underline underline-offset-2 cursor-pointer"
                      >
                        View all
                      </button>
                    </div>

                    {pendingOrders.length === 0 ? (
                      <div className="flex-1 flex flex-col items-center justify-center text-center py-6 px-3">
                        <p className="text-xs text-[#242421]/60 leading-relaxed max-w-xs">
                          No active deliveries yet. Incoming customer orders will appear here.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2.5 text-xs">
                        {pendingOrders.slice(0, 3).map((ord) => {
                          const next = getNextOrderStage(ord.stage);
                          return (
                            <div
                              key={ord.id}
                              className="p-3 rounded-xl bg-[#F7F2E9] border border-[#242421]/10 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="font-semibold text-[#22140E] truncate">
                                  {ord.customerName} · {ord.deliveryCity}
                                </p>
                                <p className="font-mono text-[11px] text-[#5C2B20] mt-0.5 flex items-center gap-1">
                                  <Truck className="w-3 h-3" />
                                  <span>{ord.stage}</span>
                                </p>
                              </div>
                              {next && (
                                <button
                                  type="button"
                                  onClick={() => handleAdvanceOrder(ord.id, next)}
                                  className="px-2.5 py-1 rounded-full bg-[#183C32] text-[#F7F2E9] text-[11px] font-semibold shrink-0 cursor-pointer"
                                >
                                  Advance →
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Inventory Card */}
                  <div className="bg-[#FBF8F2] border border-[#242421]/10 rounded-2xl p-6 shadow-[0_2px_12px_rgba(34,20,14,0.03)] flex flex-col justify-between min-h-[210px]">
                    <div className="flex items-center justify-between mb-3">
                      <h2 className="font-serif-display text-2xl text-[#22140E]">Inventory</h2>
                      <button
                        type="button"
                        onClick={() => setTab('inventory')}
                        className="text-xs font-medium text-[#242421]/65 hover:text-[#5C2B20] underline underline-offset-2 cursor-pointer"
                      >
                        View all
                      </button>
                    </div>

                    {sortedDashboardInventory.length === 0 ? (
                      <div className="flex-1 flex flex-col items-center justify-center text-center py-4 px-2 space-y-4">
                        <p className="text-xs text-[#242421]/60 leading-relaxed max-w-xs">
                          Upload your first handcrafted piece to track stock &amp; sales.
                        </p>
                        <button
                          type="button"
                          onClick={() => setTab('upload')}
                          className="px-5 py-2.5 rounded-full bg-[#381E14] hover:bg-[#22140E] text-[#FBF8F2] text-xs font-semibold transition-colors cursor-pointer"
                        >
                          + Upload New Creation
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2 text-xs">
                        {sortedDashboardInventory.map((p) => {
                          const st = getStockAlertStatus(p.stock);
                          return (
                            <div
                              key={p.id}
                              className="p-2.5 rounded-xl bg-[#F7F2E9] border border-[#242421]/10 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="font-semibold text-[#22140E] truncate">{p.title}</p>
                                <p className="font-mono text-[11px] text-[#242421]/65">
                                  {formatINR(p.price)} ·{' '}
                                  <span className={st !== 'healthy' ? 'text-[#A65F45] font-semibold' : 'text-[#183C32]'}>
                                    {p.stock === 0 ? 'Out of stock' : `${p.stock} left`}
                                    {st === 'low' ? ` (≤${LOW_STOCK_THRESHOLD} alert)` : ''}
                                  </span>
                                </p>
                              </div>
                              {st !== 'healthy' ? (
                                <button
                                  type="button"
                                  onClick={() => handleRestockPlusFive(p)}
                                  className="px-2.5 py-1 rounded-full bg-[#A65F45] text-[#FBF8F2] text-[11px] font-semibold shrink-0 cursor-pointer"
                                >
                                  +5 Stock
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setTab('inventory')}
                                  className="px-2.5 py-1 rounded-full bg-[#EFE8DA] text-[#242421]/75 text-[11px] shrink-0 cursor-pointer"
                                >
                                  Manage
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Right Tall Column: Bills */}
              <div className="xl:col-span-4">
                <div className="bg-[#FBF8F2] border border-[#242421]/10 rounded-2xl p-6 shadow-[0_2px_12px_rgba(34,20,14,0.03)] h-full flex flex-col justify-between min-h-[380px]">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="font-serif-display text-2xl text-[#22140E]">Bills</h2>
                    <button
                      type="button"
                      onClick={() => setTab('orders')}
                      className="text-xs font-medium text-[#242421]/65 hover:text-[#5C2B20] underline underline-offset-2 cursor-pointer"
                    >
                      View all
                    </button>
                  </div>

                  {artisanOrders.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center px-4 py-12">
                      <Box className="w-8 h-8 text-[#B99A62] mb-3 stroke-[1.75]" />
                      <p className="text-xs text-[#242421]/60 leading-relaxed max-w-[240px]">
                        Customer order bills and payment confirmations will appear here automatically once collectors purchase your crafts.
                      </p>
                    </div>
                  ) : (
                    <div className="flex-1 space-y-2.5 text-xs">
                      {artisanOrders.slice(0, 6).map((ord) => (
                        <div
                          key={ord.id}
                          className="p-3 rounded-xl bg-[#F7F2E9] border border-[#242421]/10 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="font-mono text-[11px] text-[#5C2B20] font-semibold truncate">{ord.id}</p>
                            <p className="text-[#22140E] font-medium truncate">{ord.customerName}</p>
                            <p className="text-[11px] text-[#242421]/60">
                              {ord.paymentMethod} · {ord.paymentStatus}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="font-mono font-semibold text-[#183C32]">{formatINR(ord.total)}</p>
                            <p className="font-mono text-[10px] text-[#242421]/55">
                              {new Date(ord.createdAt).toLocaleDateString('en-IN')}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: FINANCE */}
          {tab === 'finance' && (
            <div className="bg-[#FBF8F2] border border-[#242421]/12 rounded-2xl p-6 space-y-6">
              <h2 className="font-serif-display text-3xl text-[#242421]">Studio Finance &amp; AI Insights</h2>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                <div className="p-4 rounded-xl bg-[#F7F2E9] border border-[#242421]/10">
                  <p className="text-[#242421]/60 font-mono">REVENUE</p>
                  <p className="font-mono text-xl font-semibold mt-1">{formatINR(totalSales)}</p>
                </div>
                <div className="p-4 rounded-xl bg-[#F7F2E9] border border-[#242421]/10">
                  <p className="text-[#242421]/60 font-mono">TOTAL ORDERS</p>
                  <p className="font-mono text-xl font-semibold mt-1">{artisanOrders.length}</p>
                </div>
                <div className="p-4 rounded-xl bg-[#F7F2E9] border border-[#242421]/10">
                  <p className="text-[#242421]/60 font-mono">COMPLETED ORDERS</p>
                  <p className="font-mono text-xl font-semibold mt-1">
                    {artisanOrders.filter((o) => o.stage === 'Delivered').length}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-[#F7F2E9] border border-[#242421]/10">
                  <p className="text-[#242421]/60 font-mono">PRODUCTS LISTED</p>
                  <p className="font-mono text-xl font-semibold mt-1">{myProducts.length}</p>
                </div>
              </div>

              <div className="pt-4 border-t border-[#242421]/10 space-y-3">
                <button
                  type="button"
                  disabled={insightsLoading}
                  onClick={async () => {
                    setInsightsLoading(true);
                    setInsightsError('');
                    try {
                      const res = await apiFetch<{
                        insights: { summary: string; actionSteps: string[]; skillFocus: string[] };
                      }>('/api/ai/artisan-insights', { method: 'POST' });
                      setAiInsights(res.insights);
                    } catch (err) {
                      setInsightsError(err instanceof Error ? err.message : 'Unable to generate AI Insights.');
                    } finally {
                      setInsightsLoading(false);
                    }
                  }}
                  className="px-5 py-2.5 rounded-full bg-[#183C32] text-[#F7F2E9] text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-4 h-4 text-[#D4AF6E]" />
                  <span>{insightsLoading ? 'Analyzing Studio...' : 'Generate AI Sales Insights'}</span>
                </button>
                {insightsError && <p className="text-xs text-[#7A341C]">{insightsError}</p>}
                {aiInsights && (
                  <div className="bg-[#EFE8DA] rounded-xl p-5 border border-[#B99A62]/40 space-y-3 text-xs">
                    <p className="text-sm leading-relaxed">{aiInsights.summary}</p>
                    <div>
                      <p className="font-semibold text-[#5C2B20]">Recommended Next Steps:</p>
                      <ul className="list-disc pl-5 mt-1 space-y-1">
                        {aiInsights.actionSteps.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="font-semibold text-[#183C32]">Workshop Growth Skills:</p>
                      <ul className="list-disc pl-5 mt-1 space-y-1">
                        {aiInsights.skillFocus.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: PRICE PREDICTION CALCULATOR */}
          {tab === 'calculator' && (
            <div className="space-y-4">
              <PriceCalculatorCard initialCategory={upCategory} />
            </div>
          )}

          {/* TAB 4: UPLOAD CRAFT (3-Step Artisan-Controlled Flow + Price Calculator) */}
          {tab === 'upload' && (
            <div className="bg-[#FBF8F2] border border-[#242421]/12 rounded-2xl p-6 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#242421]/10 pb-4">
                <div>
                  <h2 className="font-serif-display text-3xl text-[#242421]">Publish Live Craft Creation</h2>
                  <p className="text-xs text-[#242421]/70">
                    3-Step Artisan-Controlled Flow — AI never invents your Workshop Price, Stock, or Prep Days.
                  </p>
                </div>
                <div className="flex gap-1.5 text-xs font-mono">
                  {[1, 2, 3].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setUpStep(st as 1 | 2 | 3)}
                      className={`px-3 py-1 rounded-full border cursor-pointer ${
                        upStep === st ? 'bg-[#183C32] text-[#F7F2E9] border-[#183C32]' : 'bg-[#F7F2E9] border-[#242421]/15'
                      }`}
                    >
                      Step {st}
                    </button>
                  ))}
                </div>
              </div>

              {upStep === 1 && (
                <div className="space-y-4 text-xs">
                  <label className="block rounded-xl border border-dashed border-[#242421]/30 bg-[#F7F2E9] p-6 text-center cursor-pointer hover:border-[#183C32]">
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      onChange={(e) => handleUploadPhotos(e.target.files)}
                      className="sr-only"
                    />
                    <Upload className="w-6 h-6 mx-auto text-[#5C2B20] mb-2" />
                    <p className="font-semibold text-sm">Step 1: Upload up to 4 Workshop Photographs</p>
                    <p className="text-[#242421]/65 mt-1">JPEG, PNG, or WebP (fast upload ≤ 640px)</p>
                  </label>
                  {upImages.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {upImages.map((img, i) => (
                        <div key={i} className="relative rounded-xl overflow-hidden border border-[#242421]/15">
                          <img src={img} alt={`Upload ${i + 1}`} className="w-full h-28 object-cover" />
                          <button
                            type="button"
                            onClick={() => setUpImages((prev) => prev.filter((_, idx) => idx !== i))}
                            className="absolute top-1.5 right-1.5 rounded-full bg-[#242421] text-[#FBF8F2] px-2 py-0.5 text-[10px] cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <div>
                    <label className="block font-medium mb-1">Optional Workshop Notes</label>
                    <textarea
                      rows={2}
                      value={upNotes}
                      onChange={(e) => setUpNotes(e.target.value)}
                      placeholder="Materials, kiln temperature, weave count, or family tradition..."
                      className="w-full rounded-xl px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setUpStep(2)}
                      className="px-5 py-2.5 rounded-full bg-[#183C32] text-[#F7F2E9] font-semibold cursor-pointer"
                    >
                      Continue to Step 2 →
                    </button>
                  </div>
                </div>
              )}

              {upStep === 2 && (
                <div className="space-y-4 text-xs">
                  <div className="p-5 rounded-xl bg-[#EFE8DA] border border-[#B99A62]/40 space-y-3">
                    <h3 className="font-serif-display text-2xl text-[#242421]">Step 2: Optional AI Catalog Drafting</h3>
                    <p className="text-[#242421]/80">
                      Let Gemini analyze your primary workshop photo to pre-fill title, category, materials, technique, story, and care instructions—or skip straight to manual entry at any time.
                    </p>
                    {upAiError && (
                      <div className="p-3.5 rounded-xl bg-[#A65F45]/15 border border-[#A65F45]/30 text-[#7A341C] flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2 min-w-0">
                          <ShieldAlert className="w-4 h-4 shrink-0" />
                          <span>{upAiError}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setUpAiLoading(false);
                            setUpAiError('');
                            setUpStep(3);
                          }}
                          className="px-3.5 py-1.5 rounded-full bg-[#381E14] text-[#FBF8F2] text-[11px] font-semibold shrink-0 cursor-pointer"
                        >
                          Enter Details Manually →
                        </button>
                      </div>
                    )}
                    <div className="flex flex-wrap gap-3">
                      <button
                        type="button"
                        disabled={upAiLoading}
                        onClick={handleAnalyzeWithAi}
                        className="px-5 py-2.5 rounded-full bg-[#183C32] text-[#F7F2E9] font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        <Sparkles className="w-4 h-4 text-[#D4AF6E]" />
                        <span>{upAiLoading ? 'Analyzing Photograph...' : '✦ Analyze Photo with AI'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setUpAiLoading(false);
                          setUpStep(3);
                        }}
                        className="px-5 py-2.5 rounded-full bg-[#FBF8F2] border border-[#242421]/20 font-semibold cursor-pointer"
                      >
                        Skip &amp; Enter Manually →
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {upStep === 3 && (
                <form onSubmit={handlePublishCraft} className="space-y-4 text-xs">
                  <div className="p-3.5 rounded-xl bg-[#EFE8DA] text-[#5C2B20] font-semibold flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Step 3: Explicitly set your Workshop Price (₹), Stock, and Prep Lead Time. (Stock ≤ {LOW_STOCK_THRESHOLD} will show smart low-stock alerts.)
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowStep3Calc((v) => !v)}
                      className="px-3 py-1.5 rounded-full bg-[#183C32] text-[#F7F2E9] text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Calculator className="w-3.5 h-3.5 text-[#D4AF6E]" />
                      <span>{showStep3Calc ? 'Hide Price Calculator' : 'Open Price Prediction Calculator'}</span>
                    </button>
                  </div>

                  {showStep3Calc && (
                    <PriceCalculatorCard
                      compact
                      initialCategory={upCategory}
                      onApplyPrice={(suggested) => setUpPrice(suggested)}
                    />
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block mb-1 font-medium">Creation Title *</label>
                      <input
                        type="text"
                        required
                        value={upTitle}
                        onChange={(e) => setUpTitle(e.target.value)}
                        className="w-full rounded-xl px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-medium">Category *</label>
                      <select
                        value={upCategory}
                        onChange={(e) => setUpCategory(e.target.value)}
                        className="w-full rounded-xl px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
                      >
                        {CRAFT_CATEGORIES.filter((c) => c !== 'All').map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block mb-1 font-medium">Workshop Price (₹) *</label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={upPrice}
                        onChange={(e) => setUpPrice(e.target.value === '' ? '' : Number(e.target.value))}
                        placeholder="Use calculator above or enter ₹"
                        className="w-full rounded-xl px-3 py-2 bg-[#F7F2E9] border border-[#5C2B20] font-mono font-semibold"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block mb-1 font-medium">Available Stock *</label>
                        <input
                          type="number"
                          min={0}
                          required
                          value={upStock}
                          onChange={(e) => setUpStock(e.target.value === '' ? '' : Number(e.target.value))}
                          className="w-full rounded-xl px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15 font-mono"
                        />
                      </div>
                      <div>
                        <label className="block mb-1 font-medium">Prep Days *</label>
                        <input
                          type="number"
                          min={1}
                          required
                          value={upPrepDays}
                          onChange={(e) => setUpPrepDays(e.target.value === '' ? '' : Number(e.target.value))}
                          className="w-full rounded-xl px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15 font-mono"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block mb-1 font-medium">Origin State *</label>
                      <select
                        value={upState}
                        onChange={(e) => setUpState(e.target.value)}
                        className="w-full rounded-xl px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
                      >
                        {INDIAN_STATES_UTS.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block mb-1 font-medium">Region / Village</label>
                      <input
                        type="text"
                        value={upRegion}
                        onChange={(e) => setUpRegion(e.target.value)}
                        className="w-full rounded-xl px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-medium">Materials (comma-separated)</label>
                      <input
                        type="text"
                        value={upMaterials}
                        onChange={(e) => setUpMaterials(e.target.value)}
                        className="w-full rounded-xl px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-medium">Technique &amp; Dimensions</label>
                      <input
                        type="text"
                        value={upTechnique}
                        onChange={(e) => setUpTechnique(e.target.value)}
                        placeholder="Technique"
                        className="w-full rounded-xl px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
                      />
                    </div>
                  </div>
                  <input
                    type="text"
                    value={upDimensions}
                    onChange={(e) => setUpDimensions(e.target.value)}
                    placeholder="Dimensions (e.g., 28 cm × 14 cm)"
                    className="w-full rounded-xl px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
                  />
                  <textarea
                    rows={2}
                    value={upDescription}
                    onChange={(e) => setUpDescription(e.target.value)}
                    placeholder="Concise craft description..."
                    className="w-full rounded-xl px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
                  />
                  <textarea
                    rows={3}
                    value={upStory}
                    onChange={(e) => setUpStory(e.target.value)}
                    placeholder="Heritage chronicle & maker story..."
                    className="w-full rounded-xl px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
                  />
                  <input
                    type="text"
                    value={upCare}
                    onChange={(e) => setUpCare(e.target.value)}
                    placeholder="Care instructions..."
                    className="w-full rounded-xl px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
                  />
                  <button
                    type="submit"
                    disabled={upPublishing}
                    className="px-6 py-3 rounded-full bg-[#381E14] hover:bg-[#22140E] text-[#FBF8F2] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {upPublishing ? 'Publishing...' : 'Publish Live to Marketplace'}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* TAB 5: INVENTORY & ALERTS */}
          {tab === 'inventory' && (
            <div className="bg-[#FBF8F2] border border-[#242421]/12 rounded-2xl p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-serif-display text-3xl text-[#242421]">Inventory &amp; Stock Alerts</h2>
                  <p className="text-xs text-[#242421]/65">
                    Smart low-stock alerts trigger automatically whenever an active creation reaches {LOW_STOCK_THRESHOLD} units or fewer.
                  </p>
                </div>
                <div className="flex gap-1 bg-[#EFE8DA] rounded-full p-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setInvFilter('active')}
                    className={`px-3 py-1.5 rounded-full font-semibold cursor-pointer ${
                      invFilter === 'active' ? 'bg-[#381E14] text-[#F7F2E9]' : ''
                    }`}
                  >
                    Active ({myProducts.filter((p) => p.status === 'active').length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setInvFilter('alerts')}
                    className={`px-3 py-1.5 rounded-full font-semibold cursor-pointer ${
                      invFilter === 'alerts' ? 'bg-[#A65F45] text-[#FBF8F2]' : 'text-[#7A341C]'
                    }`}
                  >
                    Stock Alerts ({stockAlerts.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setInvFilter('archived')}
                    className={`px-3 py-1.5 rounded-full font-semibold cursor-pointer ${
                      invFilter === 'archived' ? 'bg-[#381E14] text-[#F7F2E9]' : ''
                    }`}
                  >
                    Archived ({myProducts.filter((p) => p.status === 'archived').length})
                  </button>
                </div>
              </div>

              {(() => {
                const list =
                  invFilter === 'alerts'
                    ? stockAlerts
                    : myProducts.filter((p) => p.status === invFilter);
                if (list.length === 0) {
                  return (
                    <p className="text-sm text-[#242421]/65 py-4">
                      {invFilter === 'alerts'
                        ? `All active creations have healthy stock (above ${LOW_STOCK_THRESHOLD} units).`
                        : `No ${invFilter} creations in your studio.`}
                    </p>
                  );
                }
                return (
                  <div className="space-y-4">
                    {list.map((p) => {
                      const st = getStockAlertStatus(p.stock);
                      return (
                        <div key={p.id} className="bg-[#F7F2E9] border border-[#242421]/12 rounded-xl p-4 space-y-3 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-[#5C2B20]">{p.accessionCode}</span>
                                {st === 'out' && (
                                  <span className="px-2 py-0.5 rounded-full bg-[#A65F45] text-[#FBF8F2] text-[10px] font-semibold">
                                    Out of Stock Alert
                                  </span>
                                )}
                                {st === 'low' && (
                                  <span className="px-2 py-0.5 rounded-full bg-[#C8A15A]/25 text-[#7A341C] border border-[#A65F45]/35 text-[10px] font-semibold">
                                    Low Stock Alert (≤ {LOW_STOCK_THRESHOLD})
                                  </span>
                                )}
                              </div>
                              <h3 className="font-serif-display text-2xl text-[#242421]">{p.title}</h3>
                            </div>
                            <div className="flex items-center gap-4 font-mono">
                              <span className="text-sm font-semibold">{formatINR(p.price)}</span>
                              <span className={st !== 'healthy' ? 'text-[#A65F45] font-semibold' : 'text-[#183C32]'}>
                                Stock: {p.stock}
                              </span>
                            </div>
                          </div>

                          {editingProductId === p.id && (
                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 p-3 rounded-xl bg-[#FBF8F2] border border-[#242421]/15">
                              <input
                                type="text"
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                                className="sm:col-span-2 rounded-lg px-2.5 py-1.5 bg-[#F7F2E9] border border-[#242421]/15"
                              />
                              <input
                                type="number"
                                value={editPrice}
                                onChange={(e) => setEditPrice(Number(e.target.value))}
                                className="rounded-lg px-2.5 py-1.5 bg-[#F7F2E9] border border-[#242421]/15 font-mono"
                              />
                              <input
                                type="number"
                                value={editStock}
                                onChange={(e) => setEditStock(Number(e.target.value))}
                                className="rounded-lg px-2.5 py-1.5 bg-[#F7F2E9] border border-[#242421]/15 font-mono"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveInlineEdit(p.id)}
                                className="sm:col-span-4 rounded-lg py-1.5 bg-[#183C32] text-[#F7F2E9] font-semibold cursor-pointer"
                              >
                                Save Changes
                              </button>
                            </div>
                          )}

                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => handleRestockPlusFive(p)}
                              className="px-3.5 py-1.5 rounded-full bg-[#183C32] text-[#F7F2E9] font-semibold cursor-pointer"
                            >
                              +5 Stock
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingProductId(editingProductId === p.id ? null : p.id);
                                setEditTitle(p.title);
                                setEditPrice(p.price);
                                setEditStock(p.stock);
                              }}
                              className="px-3.5 py-1.5 rounded-full bg-[#EFE8DA] border border-[#242421]/15 font-semibold cursor-pointer"
                            >
                              Edit Details &amp; Price
                            </button>
                            <button
                              type="button"
                              onClick={() => onInspectProduct(p)}
                              className="px-3.5 py-1.5 rounded-full bg-[#EFE8DA] border border-[#242421]/15 font-semibold cursor-pointer"
                            >
                              Preview Page
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleArchive(p)}
                              className="px-3.5 py-1.5 rounded-full bg-[#EFE8DA] border border-[#242421]/15 font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Archive className="w-3.5 h-3.5" />
                              <span>{p.status === 'active' ? 'Archive' : 'Restore Live'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setHistoryOpenId(historyOpenId === p.id ? null : p.id)}
                              className="px-3.5 py-1.5 rounded-full bg-[#FBF8F2] border border-[#242421]/15 font-mono cursor-pointer"
                            >
                              Edit History ({p.editHistory.length})
                            </button>
                          </div>

                          {historyOpenId === p.id && (
                            <div className="p-3 rounded-xl bg-[#EFE8DA] border border-[#242421]/10 space-y-1 font-mono text-[11px]">
                              {p.editHistory.map((h, i) => (
                                <p key={i}>
                                  {new Date(h.timestamp).toLocaleString('en-IN')} · {h.editorName} — {h.summary}
                                </p>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          )}

          {/* TAB 6: BULK ORDERS & BUYERS */}
          {tab === 'bulk' && (
            <div className="bg-[#FBF8F2] border border-[#242421]/12 rounded-2xl p-6 space-y-5">
              <h2 className="font-serif-display text-3xl text-[#242421]">Bulk Orders &amp; Custom Commissions</h2>
              <div className="flex flex-wrap gap-1.5 text-xs">
                {(
                  [
                    ['All', 'All'],
                    ['New', 'New'],
                    ['Quoted', 'Reviewed / Quoted'],
                    ['Crafting', 'Accepted / Crafting'],
                    ['Shipped', 'Shipped / Delivered'],
                    ['Closed', 'Declined / Cancelled'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setBulkTab(k)}
                    className={`px-3 py-1.5 rounded-full border font-semibold cursor-pointer ${
                      bulkTab === k ? 'bg-[#183C32] text-[#F7F2E9] border-[#183C32]' : 'bg-[#F7F2E9] border-[#242421]/15'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              {filteredBulk.length === 0 ? (
                <p className="text-sm text-[#242421]/65 py-4">No bulk requests in this stage.</p>
              ) : (
                <div className="space-y-5">
                  {filteredBulk.map((blk) => {
                    const inp = getBulkInput(blk);
                    const liveCalc = calculateBulkQuoteTotals({
                      quantity: blk.quantity,
                      unitPrice: inp.quotedUnitPrice,
                      shippingFee: inp.shippingFee,
                      advancePercent: inp.advancePercent,
                    });

                    return (
                      <div key={blk.id} className="bg-[#F7F2E9] border border-[#242421]/15 rounded-xl p-5 space-y-4 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#242421]/10 pb-3">
                          <div>
                            <h3 className="font-serif-display text-2xl text-[#242421]">{blk.productTitle}</h3>
                            <p className="text-[#5C2B20] font-medium">
                              Buyer: {blk.customerName} ({blk.customerEmail}) · {blk.quantity} units · Required by {blk.requiredDate}
                            </p>
                          </div>
                          <span className="font-mono font-semibold text-[#183C32]">
                            {blk.status} · {blk.paymentStatus}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div className="p-3 rounded-xl bg-[#FBF8F2] border border-[#242421]/10 space-y-1">
                            <p className="font-semibold text-[#5C2B20]">Buyer Delivery Details</p>
                            <p>Mode: {blk.deliveryMode}</p>
                            <p>Phone: {blk.contactPhone}</p>
                            <p>
                              {blk.deliveryAddress}, {blk.deliveryCity}, {blk.deliveryState} {blk.deliveryPin}
                            </p>
                            {blk.customizationNotes && <p>Notes: {blk.customizationNotes}</p>}
                          </div>
                          <div className="p-3 rounded-xl bg-[#FBF8F2] border border-[#242421]/10 space-y-1">
                            <p className="font-semibold text-[#5C2B20]">Payment &amp; Billing Preferences</p>
                            <p>Mode: {blk.paymentMethod}</p>
                            <p>Status: {blk.paymentStatus}</p>
                            {blk.utrReference && <p>UTR/Ref: {blk.utrReference}</p>}
                            {blk.billingNote && <p>GSTIN/Billing: {blk.billingNote}</p>}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          <div>
                            <label className="block mb-1">Quoted Unit ₹</label>
                            <input
                              type="number"
                              value={inp.quotedUnitPrice}
                              onChange={(e) => setBulkInputField(blk, { quotedUnitPrice: Number(e.target.value) })}
                              className="w-full rounded-lg px-2.5 py-1.5 bg-[#FBF8F2] border border-[#242421]/15 font-mono"
                            />
                          </div>
                          <div>
                            <label className="block mb-1">Shipping / Crate ₹</label>
                            <input
                              type="number"
                              value={inp.shippingFee}
                              onChange={(e) => setBulkInputField(blk, { shippingFee: Number(e.target.value) })}
                              className="w-full rounded-lg px-2.5 py-1.5 bg-[#FBF8F2] border border-[#242421]/15 font-mono"
                            />
                          </div>
                          <div>
                            <label className="block mb-1">Advance %</label>
                            <select
                              value={inp.advancePercent}
                              onChange={(e) => setBulkInputField(blk, { advancePercent: Number(e.target.value) })}
                              className="w-full rounded-lg px-2.5 py-1.5 bg-[#FBF8F2] border border-[#242421]/15 font-mono"
                            >
                              {[25, 50, 75, 100].map((pct) => (
                                <option key={pct} value={pct}>
                                  {pct}%
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block mb-1">Est. Dispatch Date</label>
                            <input
                              type="date"
                              value={inp.estDispatchDate}
                              onChange={(e) => setBulkInputField(blk, { estDispatchDate: e.target.value })}
                              className="w-full rounded-lg px-2.5 py-1.5 bg-[#FBF8F2] border border-[#242421]/15"
                            />
                          </div>
                        </div>

                        <div className="p-2.5 rounded-xl bg-[#EFE8DA] flex flex-wrap gap-4 font-mono">
                          <span>Live Total: <strong>{formatINR(liveCalc.totalQuoted)}</strong></span>
                          <span>Advance ({inp.advancePercent}%): <strong>{formatINR(liveCalc.advanceAmount)}</strong></span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <input
                            type="text"
                            placeholder="Courier / AWB Tracking Info"
                            value={inp.trackingInfo}
                            onChange={(e) => setBulkInputField(blk, { trackingInfo: e.target.value })}
                            className="rounded-lg px-2.5 py-1.5 bg-[#FBF8F2] border border-[#242421]/15"
                          />
                          <input
                            type="text"
                            placeholder="Workshop Reply to Buyer"
                            value={inp.artisanReply}
                            onChange={(e) => setBulkInputField(blk, { artisanReply: e.target.value })}
                            className="rounded-lg px-2.5 py-1.5 bg-[#FBF8F2] border border-[#242421]/15"
                          />
                          <input
                            type="text"
                            placeholder="Decline Reason (if declining)"
                            value={inp.declineReason}
                            onChange={(e) => setBulkInputField(blk, { declineReason: e.target.value })}
                            className="rounded-lg px-2.5 py-1.5 bg-[#FBF8F2] border border-[#242421]/15"
                          />
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          <button type="button" onClick={() => updateBulkStatus(blk, { status: 'Under Review' })} className="px-3 py-1.5 rounded-full bg-[#EFE8DA] border border-[#242421]/15 cursor-pointer">
                            Mark Under Review
                          </button>
                          <button type="button" onClick={() => updateBulkStatus(blk, { status: 'Quote Sent' })} className="px-3 py-1.5 rounded-full bg-[#183C32] text-[#F7F2E9] font-semibold cursor-pointer">
                            Send Custom Quote
                          </button>
                          <button type="button" onClick={() => updateBulkStatus(blk, { status: 'Accepted' })} className="px-3 py-1.5 rounded-full bg-[#EFE8DA] border border-[#242421]/15 cursor-pointer">
                            Accept Bulk Order
                          </button>
                          <button type="button" onClick={() => updateBulkStatus(blk, { status: 'In Craft Production' })} className="px-3 py-1.5 rounded-full bg-[#EFE8DA] border border-[#242421]/15 cursor-pointer">
                            Start Crafting
                          </button>
                          <button type="button" onClick={() => updateBulkStatus(blk, { status: 'Dispatched & Shipped' })} className="px-3 py-1.5 rounded-full bg-[#EFE8DA] border border-[#242421]/15 cursor-pointer">
                            Mark Shipped
                          </button>
                          <button type="button" onClick={() => updateBulkStatus(blk, { status: 'Delivered' })} className="px-3 py-1.5 rounded-full bg-[#183C32] text-[#F7F2E9] cursor-pointer">
                            Mark Delivered
                          </button>
                          <button type="button" onClick={() => updateBulkStatus(blk, { paymentStatus: 'Advance Paid' })} className="px-3 py-1.5 rounded-full bg-[#EFE8DA] border border-[#242421]/15 cursor-pointer">
                            Mark Advance Paid
                          </button>
                          <button type="button" onClick={() => updateBulkStatus(blk, { paymentStatus: 'Paid in Full' })} className="px-3 py-1.5 rounded-full bg-[#EFE8DA] border border-[#242421]/15 cursor-pointer">
                            Mark Full Payment Received
                          </button>
                          <button type="button" onClick={() => updateBulkStatus(blk, { status: 'Declined' })} className="px-3 py-1.5 rounded-full bg-[#A65F45] text-[#FBF8F2] cursor-pointer">
                            Decline
                          </button>
                          <button type="button" onClick={() => updateBulkStatus(blk, {})} className="px-3 py-1.5 rounded-full bg-[#5C2B20] text-[#FBF8F2] cursor-pointer">
                            Save Reply
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 7: ORDERS & HISTORY */}
          {tab === 'orders' && (
            <div className="bg-[#FBF8F2] border border-[#242421]/12 rounded-2xl p-6 space-y-5">
              <h2 className="font-serif-display text-3xl text-[#242421]">Customer Orders &amp; After-Sales</h2>
              {artisanOrders.length === 0 ? (
                <p className="text-sm text-[#242421]/65 py-4">No orders received for your creations yet.</p>
              ) : (
                <div className="space-y-4">
                  {artisanOrders.map((o) => {
                    const nextStage = getNextOrderStage(o.stage);
                    return (
                      <div key={o.id} className="bg-[#F7F2E9] border border-[#242421]/15 rounded-xl p-4 space-y-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-mono font-semibold text-[#5C2B20]">{o.id}</span>
                            <span className="ml-2">· {o.customerName} ({o.customerPhone})</span>
                          </div>
                          <span className="font-mono font-semibold text-[#183C32]">
                            {t.orderStages[o.stage] || o.stage} · {formatINR(o.total)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 overflow-x-auto pb-1">
                          {ORDER_ACTIVE_STAGES.map((st) => (
                            <span
                              key={st}
                              className={`px-2 py-0.5 rounded-full text-[10px] font-mono shrink-0 ${
                                st === o.stage
                                  ? 'bg-[#183C32] text-[#F7F2E9]'
                                  : 'bg-[#FBF8F2] text-[#242421]/60 border border-[#242421]/10'
                              }`}
                            >
                              {st}
                            </span>
                          ))}
                        </div>
                        <div className="bg-[#FBF8F2] rounded-xl border border-[#242421]/10 p-2.5 space-y-1">
                          {o.items
                            .filter((it) => it.artisanId === artisanProfile.id)
                            .map((it) => (
                              <div key={it.productId} className="flex justify-between">
                                <span className="font-medium">
                                  {it.title} × {it.quantity}
                                </span>
                                <span className="font-mono">{formatINR(it.price * it.quantity)}</span>
                              </div>
                            ))}
                        </div>
                        <p className="text-[#242421]/80">
                          Ship to: {o.deliveryAddress}, {o.deliveryCity}, {o.deliveryState} {o.deliveryPin}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {nextStage && (
                            <button
                              type="button"
                              onClick={() => handleAdvanceOrder(o.id, nextStage)}
                              className="px-4 py-2 rounded-full bg-[#183C32] text-[#F7F2E9] font-semibold cursor-pointer"
                            >
                              Advance to: {nextStage}
                            </button>
                          )}
                          {['Order Placed', 'Order Confirmed'].includes(o.stage) && (
                            <button
                              type="button"
                              onClick={async () => {
                                await apiFetch(`/api/store/orders/${o.id}`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ actor: 'artisan', action: 'cancel_refund' }),
                                });
                                await onRefreshStudio();
                              }}
                              className="px-4 py-2 rounded-full bg-[#A65F45] text-[#FBF8F2] font-semibold cursor-pointer"
                            >
                              Cancel &amp; Refund
                            </button>
                          )}
                        </div>

                        {o.afterSales && (
                          <div className="p-3 rounded-xl bg-[#EFE8DA] border border-[#B99A62]/40 space-y-2">
                            <p className="font-semibold text-[#5C2B20]">
                              After-Sales: {o.afterSales.type} ({o.afterSales.reason}) — {o.afterSales.status}
                            </p>
                            <p>{o.afterSales.details}</p>
                            <input
                              type="text"
                              placeholder="Workshop response to buyer..."
                              value={afterReplies[o.id] || ''}
                              onChange={(e) => setAfterReplies((prev) => ({ ...prev, [o.id]: e.target.value }))}
                              className="w-full rounded-lg px-2.5 py-1.5 bg-[#FBF8F2] border border-[#242421]/15"
                            />
                            <div className="flex flex-wrap gap-2">
                              <button type="button" onClick={() => handleResolveAfterSales(o.id, 'approve_pickup')} className="px-3 py-1 rounded-full bg-[#183C32] text-[#F7F2E9] cursor-pointer">
                                Approve &amp; Schedule Pickup
                              </button>
                              <button type="button" onClick={() => handleResolveAfterSales(o.id, 'refund_restock')} className="px-3 py-1 rounded-full bg-[#5C2B20] text-[#FBF8F2] cursor-pointer">
                                Issue Refund &amp; Restock
                              </button>
                              <button type="button" onClick={() => handleResolveAfterSales(o.id, 'complete_exchange')} className="px-3 py-1 rounded-full bg-[#EFE8DA] border border-[#242421]/20 cursor-pointer">
                                Complete Exchange
                              </button>
                              <button type="button" onClick={() => handleResolveAfterSales(o.id, 'decline')} className="px-3 py-1 rounded-full bg-[#A65F45] text-[#FBF8F2] cursor-pointer">
                                Decline
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 8: SETTINGS */}
          {tab === 'settings' && (
            <div className="space-y-6">
              <form onSubmit={handleSaveSettings} className="bg-[#FBF8F2] border border-[#242421]/12 rounded-2xl p-6 space-y-4 text-xs">
                <h2 className="font-serif-display text-3xl text-[#242421]">Studio Profile &amp; Heritage Settings</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block mb-1 font-medium">Studio Name</label>
                    <input type="text" required value={studioName} onChange={(e) => setStudioName(e.target.value)} className="w-full rounded-xl px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15" />
                  </div>
                  <div>
                    <label className="block mb-1 font-medium">Master Artisan Name</label>
                    <input type="text" required value={ownerName} onChange={(e) => setOwnerName(e.target.value)} className="w-full rounded-xl px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15" />
                  </div>
                  <div>
                    <label className="block mb-1 font-medium">City / Village</label>
                    <input type="text" required value={studioLocation} onChange={(e) => setStudioLocation(e.target.value)} className="w-full rounded-xl px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15" />
                  </div>
                  <div>
                    <label className="block mb-1 font-medium">State / UT</label>
                    <select value={studioState} onChange={(e) => setStudioState(e.target.value)} className="w-full rounded-xl px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15">
                      {INDIAN_STATES_UTS.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block mb-1 font-medium">Craft Specialization</label>
                    <input type="text" required value={specialization} onChange={(e) => setSpecialization(e.target.value)} className="w-full rounded-xl px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15" />
                  </div>
                  <div>
                    <label className="block mb-1 font-medium">Contact Phone</label>
                    <input type="tel" value={studioPhone} onChange={(e) => setStudioPhone(e.target.value)} className="w-full rounded-xl px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15" />
                  </div>
                  <div>
                    <label className="block mb-1 font-medium">Experience (Years)</label>
                    <input type="number" min={0} value={expYears} onChange={(e) => setExpYears(Number(e.target.value))} className="w-full rounded-xl px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15 font-mono" />
                  </div>
                  <div>
                    <label className="block mb-1 font-medium">Monthly Capacity (pieces)</label>
                    <input type="number" min={1} value={monthlyCap} onChange={(e) => setMonthlyCap(Number(e.target.value))} className="w-full rounded-xl px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15 font-mono" />
                  </div>
                </div>
                <div>
                  <label className="block mb-1 font-medium">Studio Bio</label>
                  <textarea rows={2} value={bio} onChange={(e) => setBio(e.target.value)} className="w-full rounded-xl px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15" />
                </div>
                <div>
                  <label className="block mb-1 font-medium">Family Heritage &amp; Craft Lineage</label>
                  <textarea rows={2} value={familyHeritage} onChange={(e) => setFamilyHeritage(e.target.value)} className="w-full rounded-xl px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15" />
                </div>
                <div>
                  <label className="block mb-1 font-medium">Studio Portrait Image URL</label>
                  <input type="text" value={portraitUrl} onChange={(e) => setPortraitUrl(e.target.value)} className="w-full rounded-xl px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15" />
                </div>
                <button type="submit" className="px-6 py-2.5 rounded-full bg-[#183C32] text-[#F7F2E9] font-semibold cursor-pointer">
                  Save Studio Profile
                </button>
              </form>

              {/* Workshop Readiness Checklist */}
              <div className="bg-[#FBF8F2] border border-[#242421]/12 rounded-2xl p-6 space-y-3 text-xs">
                <h3 className="font-serif-display text-2xl text-[#242421]">Studio Readiness &amp; Growth Checklist</h3>
                <div className="space-y-2">
                  {ARTISAN_READINESS_STEPS.map((st) => {
                    const checked = artisanProfile.readinessProgress?.completedStepIds?.includes(st.id) || false;
                    return (
                      <label key={st.id} className="flex items-start gap-3 p-3 rounded-xl bg-[#F7F2E9] border border-[#242421]/10 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleReadinessStep(st.id)}
                          className="mt-0.5 accent-[#183C32]"
                        />
                        <div>
                          <p className="font-semibold">{st.title}</p>
                          <p className="text-[#242421]/70 mt-0.5">{st.description}</p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Request Curatorial Verification */}
              <form onSubmit={handleSubmitVerification} className="bg-[#FBF8F2] border border-[#242421]/12 rounded-2xl p-6 space-y-3 text-xs">
                <h3 className="font-serif-display text-2xl text-[#242421]">Request Curatorial / Verification Access</h3>
                <textarea
                  rows={2}
                  required
                  value={verifyReason}
                  onChange={(e) => setVerifyReason(e.target.value)}
                  placeholder="Share GI registration, award notes, or workshop address for Curatorial Verification..."
                  className="w-full rounded-xl px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
                />
                <button type="submit" className="px-5 py-2.5 rounded-full bg-[#5C2B20] text-[#FBF8F2] font-semibold cursor-pointer">
                  Submit Verification Request
                </button>
                {accessRequests.length > 0 && (
                  <div className="pt-2 space-y-1">
                    {accessRequests.map((ar) => (
                      <p key={ar.id} className="font-mono text-[11px]">
                        Request {ar.id}: <strong>{ar.status.toUpperCase()}</strong> {ar.adminNote ? `— ${ar.adminNote}` : ''}
                      </p>
                    ))}
                  </div>
                )}
              </form>
            </div>
          )}

          {/* TAB 9: HELP */}
          {tab === 'help' && (
            <div className="bg-[#FBF8F2] border border-[#242421]/12 rounded-2xl p-6">
              <h2 className="font-serif-display text-3xl text-[#242421] mb-4">Artisan Studio Guide &amp; FAQ</h2>
              <div className="divide-y divide-[#242421]/10">
                {ARTISAN_FAQ.map((item, idx) => (
                  <div key={idx} className="py-3">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                      className="w-full flex items-center justify-between text-left text-sm font-semibold text-[#242421] cursor-pointer"
                    >
                      <span>{item.q}</span>
                      {openFaq === idx ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                    {openFaq === idx && <p className="mt-2 text-xs text-[#242421]/80 leading-relaxed">{item.a}</p>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
