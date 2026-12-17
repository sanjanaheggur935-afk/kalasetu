import { useMemo, useState, type FormEvent } from 'react';
import { Camera, Compass, Gift, Heart, Scale, Search, ShoppingBag, Sparkles, X } from 'lucide-react';
import type { Product, UserAccount } from '../types.ts';
import { CRAFT_CATEGORIES, INDIAN_STATES_UTS } from '../data/indiaData.ts';
import { apiFetch } from '../lib/api.ts';
import { formatINR, getStockAlertStatus } from '../utils/craftLogic.ts';
import { CraftArtworkPlate } from './CraftArtworkPlate.tsx';

interface MarketplaceViewProps {
  products: Product[];
  recentIds: string[];
  wishlistIds: string[];
  customerUser: UserAccount | null;
  initialQuery: string;
  initialCategory: string;
  initialState: string;
  onInspectProduct: (product: Product) => void;
  onAddToCart: (productId: string) => void;
  onToggleWishlist: (productId: string) => void;
  onOpenVisualLens: () => void;
  onOpenGiftFinder: () => void;
  onNavigateArtisanPortal: () => void;
  aiMatchIds: string[] | null;
  aiBanner: string;
  onClearAiSearch: () => void;
  onApplyAiSearch: (ids: string[], interpretation: string) => void;
}

export function MarketplaceView({
  products,
  recentIds,
  wishlistIds,
  customerUser,
  initialQuery,
  initialCategory,
  initialState,
  onInspectProduct,
  onAddToCart,
  onToggleWishlist,
  onOpenVisualLens,
  onOpenGiftFinder,
  onNavigateArtisanPortal,
  aiMatchIds,
  aiBanner,
  onClearAiSearch,
  onApplyAiSearch,
}: MarketplaceViewProps) {
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [category, setCategory] = useState(initialCategory || 'All');
  const [stateFilter, setStateFilter] = useState(initialState || 'All');
  const [materialFilter, setMaterialFilter] = useState('All');
  const [minPrice, setMinPrice] = useState(0);
  const [maxPrice, setMaxPrice] = useState(150000);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'newest' | 'popular' | 'price-asc' | 'price-desc'>('newest');
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [aiSearching, setAiSearching] = useState(false);
  const [aiError, setAiError] = useState('');

  const availableStates = useMemo(() => {
    const merged = new Set([...INDIAN_STATES_UTS, ...products.map((p) => p.state).filter(Boolean)]);
    return ['All', ...Array.from(merged)];
  }, [products]);

  const materialChips = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => p.materials.forEach((m) => set.add(m)));
    return ['All', ...Array.from(set).slice(0, 12)];
  }, [products]);

  const filteredProducts = useMemo(() => {
    let list = products.filter((p) => p.status === 'active');

    if (aiMatchIds !== null) {
      const idOrder = new Map(aiMatchIds.map((id, idx) => [id, idx]));
      list = list.filter((p) => idOrder.has(p.id));
    } else if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.state.toLowerCase().includes(q) ||
          p.artisanName.toLowerCase().includes(q) ||
          p.materials.some((m) => m.toLowerCase().includes(q)) ||
          p.description.toLowerCase().includes(q)
      );
    }

    if (category !== 'All') list = list.filter((p) => p.category === category);
    if (stateFilter !== 'All') list = list.filter((p) => p.state === stateFilter);
    if (materialFilter !== 'All') {
      list = list.filter((p) => p.materials.some((m) => m.toLowerCase() === materialFilter.toLowerCase()));
    }
    list = list.filter((p) => p.price >= minPrice && p.price <= maxPrice);
    if (inStockOnly) list = list.filter((p) => p.stock > 0);

    return [...list].sort((a, b) => {
      if (sortBy === 'price-asc') return a.price - b.price;
      if (sortBy === 'price-desc') return b.price - a.price;
      if (sortBy === 'popular') return b.reviewCount - a.reviewCount || b.ratingAvg - a.ratingAvg;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [products, aiMatchIds, searchQuery, category, stateFilter, materialFilter, minPrice, maxPrice, inStockOnly, sortBy]);

  const recentProducts = useMemo(
    () => recentIds.map((id) => products.find((p) => p.id === id)).filter((p): p is Product => Boolean(p)),
    [recentIds, products]
  );

  const comparedProducts = useMemo(
    () => compareIds.map((id) => products.find((p) => p.id === id)).filter((p): p is Product => Boolean(p)),
    [compareIds, products]
  );

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const handleAiSearch = async (e: FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) {
      onClearAiSearch();
      return;
    }
    setAiSearching(true);
    setAiError('');
    try {
      const res = await apiFetch<{ matchedIds: string[]; interpretation: string }>('/api/ai/search', {
        method: 'POST',
        body: JSON.stringify({ queryText: searchQuery }),
      });
      onApplyAiSearch(res.matchedIds, res.interpretation);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI Search unavailable.');
    } finally {
      setAiSearching(false);
    }
  };

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-10 py-10">
      {/* Header & AI Search */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-[#242421]/10 pb-8">
        <div>
          <p className="font-mono text-xs tracking-widest text-[#5C2B20] uppercase">Curated Collections</p>
          <h1 className="font-serif-display text-4xl sm:text-5xl text-[#242421] mt-1">
            Indian Handmade Heritage Archive
          </h1>
          <p className="text-sm text-[#242421]/75 mt-2">
            Every creation shown here is published live by an independent Indian master artisan workshop.
          </p>
        </div>

        <form onSubmit={handleAiSearch} className="flex flex-wrap sm:flex-nowrap gap-2 w-full lg:w-[540px]">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-[#242421]/50 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Ask AI Search (e.g., handloom gift under 5000)..."
              aria-label="Search collections"
              className="w-full pl-9 pr-3 py-2.5 text-sm bg-[#FBF8F2] border border-[#242421]/15 focus:outline-none focus:border-[#183C32]"
            />
          </div>
          <button
            type="button"
            onClick={onOpenVisualLens}
            title="Visual Craft Lens"
            aria-label="Open Visual Craft Lens"
            className="px-3.5 py-2.5 bg-[#EFE8DA] border border-[#242421]/15 text-[#242421] hover:border-[#183C32] inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
          >
            <Camera className="w-4 h-4 text-[#5C2B20]" />
            <span>Lens</span>
          </button>
          <button
            type="submit"
            disabled={aiSearching}
            className="px-4 py-2.5 bg-[#183C32] hover:bg-[#112C24] text-[#F7F2E9] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#D4AF6E]" />
            <span>{aiSearching ? 'Searching...' : 'AI Search'}</span>
          </button>
        </form>
      </div>

      {aiError && (
        <div className="mt-4 p-3 bg-[#A65F45]/12 text-[#7A341C] text-xs border border-[#A65F45]/30 flex items-center justify-between">
          <span>{aiError}</span>
          <button type="button" onClick={() => setAiError('')} className="underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {aiBanner && (
        <div className="mt-4 p-3.5 bg-[#183C32] text-[#F7F2E9] text-xs flex items-center justify-between gap-4">
          <span>
            <strong className="text-[#D4AF6E]">AI Search Interpretation:</strong> {aiBanner}
          </span>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              onClearAiSearch();
            }}
            className="underline text-[#D4AF6E] whitespace-nowrap cursor-pointer"
          >
            Clear AI Filter
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="mt-6 bg-[#FBF8F2] border border-[#242421]/12 p-5 space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {CRAFT_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                category === cat
                  ? 'bg-[#183C32] text-[#F7F2E9] border-[#183C32]'
                  : 'bg-[#F7F2E9] text-[#242421] border-[#242421]/12 hover:border-[#5C2B20]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-2 border-t border-[#242421]/10 items-end">
          <div>
            <label className="block text-[11px] font-mono text-[#242421]/70 mb-1">State / Union Territory</label>
            <select
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#F7F2E9] border border-[#242421]/15"
            >
              {availableStates.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-mono text-[#242421]/70 mb-1">
              Budget Range (₹{minPrice.toLocaleString('en-IN')} – ₹{maxPrice.toLocaleString('en-IN')})
            </label>
            <div className="flex gap-2">
              <input
                type="number"
                min={0}
                value={minPrice}
                onChange={(e) => setMinPrice(Math.max(0, Number(e.target.value)))}
                aria-label="Minimum price"
                className="w-1/2 px-2.5 py-2 text-xs font-mono bg-[#F7F2E9] border border-[#242421]/15"
              />
              <input
                type="number"
                min={0}
                value={maxPrice}
                onChange={(e) => setMaxPrice(Math.max(0, Number(e.target.value)))}
                aria-label="Maximum price"
                className="w-1/2 px-2.5 py-2 text-xs font-mono bg-[#F7F2E9] border border-[#242421]/15"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-mono text-[#242421]/70 mb-1">Sort Archive</label>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="w-full px-3 py-2 text-xs bg-[#F7F2E9] border border-[#242421]/15"
            >
              <option value="newest">Newest Arrivals</option>
              <option value="popular">Most Reviewed</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>
          </div>

          <div className="flex items-center gap-3 pb-1">
            <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
                className="accent-[#183C32]"
              />
              <span>In Stock Only</span>
            </label>
          </div>

          <div className="flex gap-2 justify-end">
            <button
              type="button"
              onClick={onOpenGiftFinder}
              className="px-3.5 py-2 text-xs font-semibold bg-[#EFE8DA] border border-[#B99A62] text-[#242421] hover:bg-[#E6D3B3] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Gift className="w-3.5 h-3.5 text-[#5C2B20]" />
              <span>Gift Finder</span>
            </button>
            {compareIds.length >= 2 && (
              <button
                type="button"
                onClick={() => setCompareOpen(true)}
                className="px-3.5 py-2 text-xs font-semibold bg-[#5C2B20] text-[#FBF8F2] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Scale className="w-3.5 h-3.5" />
                <span>Compare ({compareIds.length})</span>
              </button>
            )}
          </div>
        </div>

        {materialChips.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#242421]/10">
            <span className="text-[11px] font-mono text-[#242421]/65 mr-1">Materials:</span>
            {materialChips.map((mat) => (
              <button
                key={mat}
                type="button"
                onClick={() => setMaterialFilter(mat)}
                className={`px-2.5 py-1 text-[11px] border cursor-pointer ${
                  materialFilter === mat
                    ? 'bg-[#5C2B20] text-[#FBF8F2] border-[#5C2B20]'
                    : 'bg-[#F7F2E9] text-[#242421]/80 border-[#242421]/10'
                }`}
              >
                {mat}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Live Craft Grid or Friendly Empty State */}
      {filteredProducts.length === 0 ? (
        <div className="mt-10 bg-[#FBF8F2] border border-[#242421]/12 p-12 text-center">
          <Compass className="w-10 h-10 text-[#B99A62] mx-auto mb-3" />
          <h2 className="font-serif-display text-3xl text-[#242421]">
            {products.length === 0
              ? 'No Live Creations Published Yet'
              : 'No Creations Match Your Current Filters'}
          </h2>
          <p className="text-sm text-[#242421]/75 max-w-lg mx-auto mt-2">
            {products.length === 0
              ? 'KalaSetu never populates fake placeholder listings. Sign in to the Artisan Studio to publish authentic handmade creations directly to the live marketplace.'
              : 'Try broadening your state, budget, or category filters to explore other workshop creations.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {products.length === 0 ? (
              <button
                type="button"
                onClick={onNavigateArtisanPortal}
                className="px-6 py-2.5 bg-[#5C2B20] text-[#FBF8F2] text-sm font-semibold hover:bg-[#472017] cursor-pointer"
              >
                Open Artisan Studio Dashboard
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setCategory('All');
                  setStateFilter('All');
                  setMaterialFilter('All');
                  setMinPrice(0);
                  setMaxPrice(150000);
                  setInStockOnly(false);
                  setSearchQuery('');
                  onClearAiSearch();
                }}
                className="px-5 py-2.5 bg-[#183C32] text-[#F7F2E9] text-sm font-semibold cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredProducts.map((product) => {
            const wishlisted = wishlistIds.includes(product.id);
            const compared = compareIds.includes(product.id);
            return (
              <article
                key={product.id}
                className="bg-[#FBF8F2] border border-[#242421]/12 flex flex-col hover:-translate-y-0.5 transition-transform duration-200"
              >
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => onInspectProduct(product)}
                    className="block w-full text-left cursor-pointer"
                  >
                    <CraftArtworkPlate
                      image={product.images[0]}
                      title={product.title}
                      category={product.category}
                      accessionCode={product.accessionCode}
                      state={product.state}
                      className="aspect-[4/3]"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleWishlist(product.id)}
                    aria-label={wishlisted ? `Remove ${product.title} from wishlist` : `Save ${product.title} to wishlist`}
                    className={`absolute top-3 right-3 p-2 border transition-colors cursor-pointer ${
                      wishlisted && customerUser
                        ? 'bg-[#A65F45] text-[#FBF8F2] border-[#A65F45]'
                        : 'bg-[#FBF8F2]/90 text-[#242421] border-[#242421]/15 hover:border-[#A65F45]'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${wishlisted && customerUser ? 'fill-current' : ''}`} />
                  </button>
                </div>

                <div className="p-5 flex-1 flex flex-col">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#242421]/65">
                    <span>
                      {product.category} · {product.state}
                    </span>
                    <span
                      className={`font-mono font-medium ${
                        getStockAlertStatus(product.stock) === 'out'
                          ? 'text-[#A65F45]'
                          : getStockAlertStatus(product.stock) === 'low'
                          ? 'px-2 py-0.5 rounded-full bg-[#A65F45]/12 text-[#7A341C] border border-[#A65F45]/30'
                          : 'text-[#183C32]'
                      }`}
                    >
                      {getStockAlertStatus(product.stock) === 'out'
                        ? 'Sold Out'
                        : getStockAlertStatus(product.stock) === 'low'
                        ? `Only ${product.stock} left`
                        : `${product.stock} Available`}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onInspectProduct(product)}
                    className="text-left mt-1.5 cursor-pointer"
                  >
                    <h3 className="font-serif-display text-2xl text-[#242421] hover:text-[#5C2B20] transition-colors line-clamp-1">
                      {product.title}
                    </h3>
                  </button>
                  <p className="text-xs text-[#242421]/75 mt-0.5">{product.artisanName}</p>

                  <div className="mt-4 pt-3 border-t border-[#242421]/10 flex items-center justify-between">
                    <span className="font-mono text-lg font-semibold tabular-nums text-[#242421]">
                      {formatINR(product.price)}
                    </span>
                    <label className="inline-flex items-center gap-1.5 text-xs text-[#242421]/75 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={compared}
                        onChange={() => toggleCompare(product.id)}
                        className="accent-[#183C32]"
                      />
                      <span>Compare</span>
                    </label>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={product.stock <= 0}
                      onClick={() => onAddToCart(product.id)}
                      className="py-2 px-3 bg-[#183C32] hover:bg-[#112C24] text-[#F7F2E9] text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                      <span>Add to Cart</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onInspectProduct(product)}
                      className="py-2 px-3 bg-[#EFE8DA] hover:bg-[#E6D3B3] text-[#242421] text-xs font-semibold border border-[#242421]/15 cursor-pointer"
                    >
                      Inspect Full Story
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Recently Viewed Strip */}
      {recentProducts.length > 0 && (
        <section className="mt-14 pt-8 border-t border-[#242421]/10">
          <h2 className="font-serif-display text-2xl text-[#242421] mb-4">Recently Viewed Pieces</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {recentProducts.slice(0, 4).map((rp) => (
              <button
                key={rp.id}
                type="button"
                onClick={() => onInspectProduct(rp)}
                className="bg-[#FBF8F2] border border-[#242421]/10 p-3 text-left hover:border-[#5C2B20] cursor-pointer"
              >
                <p className="font-mono text-[11px] text-[#5C2B20]">{rp.accessionCode}</p>
                <p className="font-serif-display text-lg text-[#242421] truncate mt-0.5">{rp.title}</p>
                <p className="font-mono text-xs text-[#242421]/75 mt-1">{formatINR(rp.price)}</p>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Comparison Modal */}
      {compareOpen && (
        <div className="fixed inset-0 z-50 bg-[#1B0F0A]/75 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Compare Crafts">
          <div className="bg-[#FBF8F2] border border-[#242421]/15 max-w-4xl w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#242421]/10 pb-3 mb-4">
              <h3 className="font-serif-display text-2xl text-[#242421]">Side-by-Side Craft Comparison</h3>
              <button type="button" onClick={() => setCompareOpen(false)} aria-label="Close comparison" className="p-1.5 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {comparedProducts.map((cp) => (
                <div key={cp.id} className="bg-[#F7F2E9] border border-[#242421]/12 p-4 space-y-2 text-xs">
                  <CraftArtworkPlate
                    image={cp.images[0]}
                    title={cp.title}
                    category={cp.category}
                    accessionCode={cp.accessionCode}
                    state={cp.state}
                    className="aspect-[4/3]"
                  />
                  <h4 className="font-serif-display text-xl text-[#242421]">{cp.title}</h4>
                  <p className="font-mono font-semibold text-sm">{formatINR(cp.price)}</p>
                  <p><strong>Workshop:</strong> {cp.artisanName}</p>
                  <p><strong>Origin:</strong> {cp.state}</p>
                  <p><strong>Technique:</strong> {cp.technique || 'Traditional handcraft'}</p>
                  <p><strong>Materials:</strong> {cp.materials.join(', ') || 'Natural regional materials'}</p>
                  <p><strong>Lead Time:</strong> {cp.prepDays} days</p>
                  <button
                    type="button"
                    onClick={() => {
                      setCompareOpen(false);
                      onInspectProduct(cp);
                    }}
                    className="w-full mt-2 py-2 bg-[#183C32] text-[#F7F2E9] font-semibold cursor-pointer"
                  >
                    Inspect Piece
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
