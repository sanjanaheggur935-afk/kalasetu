import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type {
  AccessRequest,
  ArtisanProfile,
  BulkEnquiry,
  CartItem,
  Lang,
  MaterialRequest,
  Order,
  Product,
  RawMaterial,
  RouteKey,
  UserAccount,
} from './types.ts';
import { apiFetch } from './lib/api.ts';
import { firebaseSignOutQuiet, testFirestoreConnection, verifyAndConfirmFirebaseReset } from './lib/firebase.ts';
import { validatePasswordStrength } from './utils/craftLogic.ts';
import { Navbar } from './components/Navbar.tsx';
import { UtilityBar } from './components/UtilityBar.tsx';
import { Footer } from './components/Footer.tsx';
import { HomeView } from './components/HomeView.tsx';
import { MarketplaceView } from './components/MarketplaceView.tsx';
import { ProductDetailView } from './components/ProductDetailView.tsx';
import { ArtisansView } from './components/ArtisansView.tsx';
import { HeritageAtlasView } from './components/HeritageAtlasView.tsx';
import { RawMaterialsView } from './components/RawMaterialsView.tsx';
import { CustomerAccountView } from './components/CustomerAccountView.tsx';
import { ArtisanDashboardView } from './components/ArtisanDashboardView.tsx';
import { AdminConsoleView } from './components/AdminConsoleView.tsx';
import { CartCheckoutDrawer } from './components/CartCheckoutDrawer.tsx';
import { VisualLensModal } from './components/VisualLensModal.tsx';
import { AIAssistantDrawer } from './components/AIAssistantDrawer.tsx';
import { SplashCurtain } from './components/SplashCurtain.tsx';

function readStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [routeStack, setRouteStack] = useState<RouteKey[]>(['home']);
  const activeRoute = routeStack[routeStack.length - 1];

  const [lang, setLang] = useState<Lang>(() => {
    const saved = localStorage.getItem('kalasetu_lang_v1');
    return saved === 'kn' || saved === 'hi' ? saved : 'en';
  });

  // Dual Independent Sessions
  const [customerUser, setCustomerUser] = useState<UserAccount | null>(null);
  const [artisanUser, setArtisanUser] = useState<UserAccount | null>(null);
  const [artisanProfile, setArtisanProfile] = useState<ArtisanProfile | null>(null);
  const [globalError, setGlobalError] = useState('');

  // Public Storefront Data
  const [products, setProducts] = useState<Product[]>([]);
  const [artisans, setArtisans] = useState<ArtisanProfile[]>([]);
  const [rawMaterials, setRawMaterials] = useState<RawMaterial[]>([]);
  const [materialRequests, setMaterialRequests] = useState<MaterialRequest[]>([]);

  // Customer Data
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [customerOrders, setCustomerOrders] = useState<Order[]>([]);
  const [customerBulk, setCustomerBulk] = useState<BulkEnquiry[]>([]);

  // Artisan Studio Data
  const [myProducts, setMyProducts] = useState<Product[]>([]);
  const [artisanOrders, setArtisanOrders] = useState<Order[]>([]);
  const [artisanBulk, setArtisanBulk] = useState<BulkEnquiry[]>([]);
  const [accessRequests, setAccessRequests] = useState<AccessRequest[]>([]);

  // Client UX State
  const [cart, setCart] = useState<CartItem[]>(() => readStoredJson<CartItem[]>('kalasetu_bag_v1', []));
  const [recentIds, setRecentIds] = useState<string[]>(() => readStoredJson<string[]>('kalasetu_recent_v1', []));
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [selectedArtisanId, setSelectedArtisanId] = useState<string | null>(null);
  const [marketQuery, setMarketQuery] = useState('');
  const [marketCategory, setMarketCategory] = useState('All');
  const [marketState, setMarketState] = useState('All');
  const [aiMatchIds, setAiMatchIds] = useState<string[] | null>(null);
  const [aiBanner, setAiBanner] = useState('');

  // Drawers & Modals
  const [cartOpen, setCartOpen] = useState(false);
  const [visualLensOpen, setVisualLensOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiTab, setAiTab] = useState<'chat' | 'gift'>('chat');

  // Firebase Reset Password Modal
  const [resetOobCode, setResetOobCode] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('mode') === 'resetPassword' && params.get('oobCode')) {
      return params.get('oobCode');
    }
    return null;
  });
  const [resetNewPw, setResetNewPw] = useState('');
  const [resetStatus, setResetStatus] = useState('');

  useEffect(() => {
    localStorage.setItem('kalasetu_bag_v1', JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    localStorage.setItem('kalasetu_recent_v1', JSON.stringify(recentIds));
  }, [recentIds]);

  
const loadPublicStorefront = useCallback(async () => {
  try {
    const [prodRes, artRes, matRes] = await Promise.all([
      apiFetch<{ products?: Product[] }>('/api/store/products'),
      apiFetch<{ artisans?: ArtisanProfile[] }>('/api/store/artisans'),
      apiFetch<{ materials?: RawMaterial[] }>('/api/store/raw-materials'),
    ]);

    setProducts(Array.isArray(prodRes?.products) ? prodRes.products : []);
    setArtisans(Array.isArray(artRes?.artisans) ? artRes.artisans : []);
    setRawMaterials(Array.isArray(matRes?.materials) ? matRes.materials : []);

  } catch (err) {
    console.error('Public load warning:', err);
    setProducts([]);
    setArtisans([]);
    setRawMaterials([]);
  }
}, []);


  const loadCustomerData = useCallback(async () => {
    try {
      const [wishRes, ordRes, bulkRes, reqRes] = await Promise.all([
        apiFetch<{ productIds: string[] }>('/api/store/wishlist'),
        apiFetch<{ orders: Order[] }>('/api/store/orders'),
        apiFetch<{ enquiries: BulkEnquiry[] }>('/api/store/bulk-enquiries'),
        apiFetch<{ requests: MaterialRequest[] }>('/api/store/material-requests'),
      ]);
      setWishlistIds(wishRes.productIds);
      setCustomerOrders(ordRes.orders);
      setCustomerBulk(bulkRes.enquiries);
      setMaterialRequests(reqRes.requests);
    } catch {
      // ignore if session expired
    }
  }, []);

  const loadArtisanData = useCallback(async () => {
    try {
      const [mineRes, ordRes, bulkRes, accRes, reqRes] = await Promise.all([
        apiFetch<{ products: Product[] }>('/api/store/products?mine=1'),
        apiFetch<{ orders: Order[] }>('/api/store/orders?scope=artisan'),
        apiFetch<{ enquiries: BulkEnquiry[] }>('/api/store/bulk-enquiries?scope=artisan'),
        apiFetch<{ requests: AccessRequest[] }>('/api/store/access-requests'),
        apiFetch<{ requests: MaterialRequest[] }>('/api/store/material-requests'),
      ]);
      setMyProducts(mineRes.products);
      setArtisanOrders(ordRes.orders);
      setArtisanBulk(bulkRes.enquiries);
      setAccessRequests(accRes.requests);
      setMaterialRequests(reqRes.requests);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    testFirestoreConnection();
    loadPublicStorefront();
    apiFetch<{ customer: UserAccount | null; artisan: UserAccount | null; artisanProfile: ArtisanProfile | null }>(
      '/api/auth/sessions'
    )
      .then((sess) => {
        if (sess.customer) {
          setCustomerUser(sess.customer);
          setLang(sess.customer.preferredLang || 'en');
          loadCustomerData();
        }
        if (sess.artisan) {
          setArtisanUser(sess.artisan);
          setArtisanProfile(sess.artisanProfile);
          loadArtisanData();
        }
      })
      .catch((err) => {
        setGlobalError(err instanceof Error ? err.message : 'Could not verify session.');
      });
  }, [loadPublicStorefront, loadCustomerData, loadArtisanData]);

  const navigate = (route: RouteKey, hashTarget?: string) => {
    setRouteStack((prev) => (prev[prev.length - 1] === route ? prev : [...prev, route]));
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (hashTarget) {
      setTimeout(() => {
        document.getElementById(hashTarget)?.scrollIntoView({ behavior: 'smooth' });
      }, 150);
    }
  };

  const goBack = () => {
    setRouteStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : ['home']));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleChangeLang = async (next: Lang) => {
    setLang(next);
    localStorage.setItem('kalasetu_lang_v1', next);
    if (customerUser) {
      try {
        const res = await apiFetch<{ user: UserAccount }>('/api/auth/profile', {
          method: 'PATCH',
          body: JSON.stringify({ role: 'customer', preferredLang: next }),
        });
        setCustomerUser(res.user);
      } catch {
        // ignore
      }
    }
  };

  const handleInspectProduct = (product: Product) => {
    setSelectedProductId(product.id);
    setRecentIds((prev) => [product.id, ...prev.filter((id) => id !== product.id)].slice(0, 12));
    navigate('product');
  };

  const handleAddToCart = (productId: string, qty = 1) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod || prod.stock <= 0) return;
    setCart((prev) => {
      const existing = prev.find((c) => c.productId === productId);
      if (existing) {
        return prev.map((c) =>
          c.productId === productId ? { ...c, quantity: Math.min(prod.stock, c.quantity + qty) } : c
        );
      }
      return [...prev, { productId, quantity: Math.min(prod.stock, qty) }];
    });
    setCartOpen(true);
  };

  const handleToggleWishlist = async (productId: string) => {
    if (!customerUser) {
      navigate('customer-login');
      return;
    }
    try {
      const res = await apiFetch<{ productIds: string[] }>('/api/store/wishlist/toggle', {
        method: 'POST',
        body: JSON.stringify({ productId }),
      });
      setWishlistIds(res.productIds);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Unable to update wishlist.');
    }
  };

  const handleVisualSearch = async (dataUrl: string, note: string) => {
    navigate('marketplace');
    setAiBanner('Analyzing craft photograph against live verified pieces...');
    try {
      const res = await apiFetch<{ matchedIds: string[]; interpretation: string }>('/api/ai/search', {
        method: 'POST',
        body: JSON.stringify({ queryText: note, imageDataUrl: dataUrl }),
      });
      setAiMatchIds(res.matchedIds);
      setAiBanner(res.interpretation);
    } catch (err) {
      setAiBanner(err instanceof Error ? err.message : 'Visual Lens search failed.');
    }
  };

  const handleAuthSuccess = async (user: UserAccount, artProf?: ArtisanProfile | null) => {
    setGlobalError('');
    if (user.role === 'customer') {
      setCustomerUser(user);
      if (user.preferredLang) setLang(user.preferredLang);
      await loadCustomerData();
    } else {
      setArtisanUser(user);
      if (artProf) setArtisanProfile(artProf);
      await Promise.all([loadArtisanData(), loadPublicStorefront()]);
    }
  };

  const handleLogoutRole = async (role: 'customer' | 'artisan') => {
    await apiFetch('/api/auth/logout', { method: 'POST', body: JSON.stringify({ role }) }).catch(() => {});
    await firebaseSignOutQuiet();
    if (role === 'customer') {
      setCustomerUser(null);
      setWishlistIds([]);
      setCustomerOrders([]);
      setCustomerBulk([]);
    } else {
      setArtisanUser(null);
      setArtisanProfile(null);
      setMyProducts([]);
      setArtisanOrders([]);
      setArtisanBulk([]);
    }
  };

  const handleFirebaseResetSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetOobCode) return;
    const check = validatePasswordStrength(resetNewPw);
    if (!check.valid) {
      setResetStatus(check.message || 'Password too weak.');
      return;
    }
    try {
      const email = await verifyAndConfirmFirebaseReset(resetOobCode, resetNewPw);
      setResetStatus(`Password updated for ${email}. You may now sign in.`);
      window.history.replaceState({}, '', window.location.pathname);
      setTimeout(() => setResetOobCode(null), 2000);
    } catch (err) {
      setResetStatus(err instanceof Error ? err.message : 'Reset link invalid or expired.');
    }
  };

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) || myProducts.find((p) => p.id === selectedProductId) || null,
    [products, myProducts, selectedProductId]
  );

  const selectedProductArtisan = useMemo(
    () => (selectedProduct ? artisans.find((a) => a.id === selectedProduct.artisanId) || null : null),
    [artisans, selectedProduct]
  );

  const similarProducts = useMemo(() => {
    if (!selectedProduct) return [];
    return products
      .filter((p) => p.id !== selectedProduct.id && (p.category === selectedProduct.category || p.state === selectedProduct.state))
      .slice(0, 4);
  }, [products, selectedProduct]);

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F2E9] text-[#242421]">
      <SplashCurtain />
      <Navbar
        activeRoute={activeRoute}
        onNavigate={navigate}
        lang={lang}
        customerUser={customerUser}
        wishlistCount={wishlistIds.length}
        cartCount={cartCount}
        onOpenCart={() => setCartOpen(true)}
      />

      {activeRoute !== 'home' && (
        <UtilityBar
          canGoBack={routeStack.length > 1}
          onGoBack={goBack}
          lang={lang}
          onChangeLang={handleChangeLang}
          onOpenAi={() => {
            setAiTab('chat');
            setAiOpen(true);
          }}
          onNavigate={navigate}
          customerUser={customerUser}
          artisanUser={artisanUser}
          artisanProfile={artisanProfile}
          wishlistCount={wishlistIds.length}
        />
      )}

      {globalError && (
        <div className="bg-[#A65F45] text-[#FBF8F2] px-4 py-2.5 text-xs flex items-center justify-between">
          <span>{globalError}</span>
          <button type="button" onClick={() => setGlobalError('')} aria-label="Dismiss error" className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <main className="flex-1">
        {activeRoute === 'home' && (
          <HomeView
            lang={lang}
            onChangeLang={handleChangeLang}
            onNavigate={navigate}
            onQuickSearch={(q) => {
              setMarketQuery(q);
              setAiMatchIds(null);
              setAiBanner('');
              navigate('marketplace');
            }}
            onFilterCategory={(cat) => {
              setMarketCategory(cat);
              setAiMatchIds(null);
              setAiBanner('');
              navigate('marketplace');
            }}
            onOpenVisualLens={() => setVisualLensOpen(true)}
          />
        )}

        {activeRoute === 'marketplace' && (
          <MarketplaceView
            products={products}
            recentIds={recentIds}
            wishlistIds={wishlistIds}
            customerUser={customerUser}
            initialQuery={marketQuery}
            initialCategory={marketCategory}
            initialState={marketState}
            onInspectProduct={handleInspectProduct}
            onAddToCart={(id) => handleAddToCart(id, 1)}
            onToggleWishlist={handleToggleWishlist}
            onOpenVisualLens={() => setVisualLensOpen(true)}
            onOpenGiftFinder={() => {
              setAiTab('gift');
              setAiOpen(true);
            }}
            onNavigateArtisanPortal={() => navigate('artisan-login')}
            aiMatchIds={aiMatchIds}
            aiBanner={aiBanner}
            onClearAiSearch={() => {
              setAiMatchIds(null);
              setAiBanner('');
            }}
            onApplyAiSearch={(ids, interpretation) => {
              setAiMatchIds(ids);
              setAiBanner(interpretation);
            }}
          />
        )}

        {activeRoute === 'product' && selectedProduct && (
          <ProductDetailView
            product={selectedProduct}
            artisan={selectedProductArtisan}
            similarProducts={similarProducts}
            customerUser={customerUser}
            wishlisted={wishlistIds.includes(selectedProduct.id)}
            onBack={goBack}
            onAddToCart={handleAddToCart}
            onToggleWishlist={handleToggleWishlist}
            onAskAiAboutProduct={() => {
              setAiTab('chat');
              setAiOpen(true);
            }}
            onVisitArtisan={(artId) => {
              setSelectedArtisanId(artId);
              navigate('artisan-detail');
            }}
            onInspectProduct={handleInspectProduct}
            onRequireCustomerLogin={() => navigate('customer-login')}
            onBulkSubmitted={loadCustomerData}
          />
        )}

        {(activeRoute === 'artisans' || activeRoute === 'artisan-detail') && (
          <ArtisansView
            artisans={artisans}
            products={products}
            selectedArtisanId={activeRoute === 'artisan-detail' ? selectedArtisanId : null}
            customerUser={customerUser}
            onSelectArtisan={(id) => {
              setSelectedArtisanId(id);
              navigate(id ? 'artisan-detail' : 'artisans');
            }}
            onInspectProduct={handleInspectProduct}
            onOpenArtisanLogin={() => navigate('artisan-login')}
            onRequireCustomerLogin={() => navigate('customer-login')}
            onBulkSubmitted={loadCustomerData}
          />
        )}

        {activeRoute === 'heritage' && (
          <HeritageAtlasView
            onExploreState={(st) => {
              setMarketState(st);
              setMarketCategory('All');
              navigate('marketplace');
            }}
          />
        )}

        {activeRoute === 'materials' && (
          <RawMaterialsView
            materials={rawMaterials}
            requests={materialRequests}
            signedInUser={artisanUser || customerUser}
            onRefresh={async () => {
              await loadPublicStorefront();
              if (customerUser) await loadCustomerData();
              if (artisanUser) await loadArtisanData();
            }}
            onRequireSignIn={() => navigate('artisan-login')}
          />
        )}

        {activeRoute === 'customer-login' && (
          <CustomerAccountView
            customerUser={customerUser}
            lang={lang}
            products={products}
            wishlistIds={wishlistIds}
            recentIds={recentIds}
            orders={customerOrders}
            bulkEnquiries={customerBulk}
            onAuthSuccess={handleAuthSuccess}
            onLogout={() => handleLogoutRole('customer')}
            onSwitchToArtisan={() => navigate('artisan-login')}
            onOpenAdminConsole={() => navigate('admin-dashboard')}
            onRefreshOrders={async () => {
              await loadCustomerData();
              await loadPublicStorefront();
            }}
            onUpdateUser={(u) => setCustomerUser(u)}
            onAddToCart={(id) => handleAddToCart(id, 1)}
            onToggleWishlist={handleToggleWishlist}
            onInspectProduct={handleInspectProduct}
          />
        )}

        {activeRoute === 'artisan-login' && (
          <ArtisanDashboardView
            artisanUser={artisanUser}
            artisanProfile={artisanProfile}
            lang={lang}
            myProducts={myProducts}
            artisanOrders={artisanOrders}
            artisanBulkEnquiries={artisanBulk}
            accessRequests={accessRequests}
            onAuthSuccess={handleAuthSuccess}
            onLogout={() => handleLogoutRole('artisan')}
            onSwitchToCustomer={() => navigate('customer-login')}
            onRefreshStudio={async () => {
              const sess = await apiFetch<{ artisanProfile: ArtisanProfile | null }>('/api/auth/sessions');
              if (sess.artisanProfile) setArtisanProfile(sess.artisanProfile);
              await Promise.all([loadArtisanData(), loadPublicStorefront()]);
            }}
            onInspectProduct={handleInspectProduct}
            onOpenMaterials={() => navigate('materials')}
            onOpenAi={() => {
              setAiTab('chat');
              setAiOpen(true);
            }}
          />
        )}

        {activeRoute === 'admin-dashboard' && (
          <AdminConsoleView
            currentUser={customerUser?.isAdmin ? customerUser : artisanUser?.isAdmin ? artisanUser : null}
            onRefreshStorefront={loadPublicStorefront}
          />
        )}
      </main>

      <Footer lang={lang} onChangeLang={handleChangeLang} onNavigate={navigate} />

      <CartCheckoutDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        products={products}
        customerUser={customerUser}
        onUpdateQty={(productId, qty) => {
          if (qty <= 0) {
            setCart((prev) => prev.filter((c) => c.productId !== productId));
          } else {
            setCart((prev) => prev.map((c) => (c.productId === productId ? { ...c, quantity: qty } : c)));
          }
        }}
        onRemoveItem={(productId) => setCart((prev) => prev.filter((c) => c.productId !== productId))}
        onClearCart={() => setCart([])}
        onAuthSuccess={handleAuthSuccess}
        onOrderPlaced={async () => {
          await Promise.all([loadCustomerData(), loadPublicStorefront()]);
        }}
      />

      <VisualLensModal
        open={visualLensOpen}
        onClose={() => setVisualLensOpen(false)}
        onSearchWithImage={handleVisualSearch}
      />

      <AIAssistantDrawer
        open={aiOpen}
        initialTab={aiTab}
        onOpen={(tab) => {
          if (tab) setAiTab(tab);
          setAiOpen(true);
        }}
        onClose={() => setAiOpen(false)}
        products={products}
        currentProduct={activeRoute === 'product' ? selectedProduct : null}
        signedInUser={customerUser || artisanUser}
        onInspectProduct={handleInspectProduct}
      />

      {resetOobCode && (
        <div className="fixed inset-0 z-50 bg-[#1B0F0A]/75 flex items-center justify-center p-4">
          <form onSubmit={handleFirebaseResetSubmit} className="bg-[#FBF8F2] border border-[#242421]/15 p-6 max-w-md w-full space-y-4">
            <h3 className="font-serif-display text-2xl text-[#242421]">Complete Password Reset</h3>
            <input
              type="password"
              required
              value={resetNewPw}
              onChange={(e) => setResetNewPw(e.target.value)}
              placeholder="New strong password (min 8 chars)"
              className="w-full px-3 py-2 text-sm bg-[#F7F2E9] border border-[#242421]/15"
            />
            {resetStatus && <p className="text-xs text-[#183C32]">{resetStatus}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setResetOobCode(null)} className="px-4 py-2 text-xs border border-[#242421]/20">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 text-xs font-semibold bg-[#183C32] text-[#F7F2E9]">
                Update Password
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
