import { useEffect, useRef, useState, type FormEvent } from 'react';
import gsap from 'gsap';
import { ArrowRight, Camera, Compass, Search, Sparkles, UserCheck } from 'lucide-react';
import type { Lang, RouteKey } from '../types.ts';
import { LANG_LABELS, TRANSLATIONS } from '../data/translations.ts';

interface HomeViewProps {
  lang: Lang;
  onChangeLang: (lang: Lang) => void;
  onNavigate: (route: RouteKey) => void;
  onQuickSearch: (query: string) => void;
  onFilterCategory: (category: string) => void;
  onOpenVisualLens: () => void;
}

const HERITAGE_TRADITIONS = [
  'Jaipur Blue Pottery',
  'Banarasi Katan Silk',
  'Channapatna Lacquerware',
  'Bidriware Silver Inlay',
  'Madhubani Folk Art',
  'Kashmiri Pashmina',
  'Bastar Dhokra Brass',
  'Kutch Ajrakh Block Print',
];

export function HomeView({
  lang,
  onChangeLang,
  onNavigate,
  onQuickSearch,
  onFilterCategory,
  onOpenVisualLens,
}: HomeViewProps) {
  const [searchText, setSearchText] = useState('');
  const [pointerOffset, setPointerOffset] = useState({ x: 0, y: 0 });
  const heroContentRef = useRef<HTMLDivElement>(null);
  const t = TRANSLATIONS[lang];

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !heroContentRef.current) return;

    const ctx = gsap.context(() => {
      gsap.from('.hero-stagger', {
        y: 18,
        opacity: 0,
        duration: 0.7,
        stagger: 0.08,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
    }, heroContentRef);
    return () => ctx.revert();
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setPointerOffset({ x: nx * -14, y: ny * -10 });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onQuickSearch(searchText.trim());
  };

  const quickChips = [
    { label: t.mosaic.c1Title, category: 'Pottery & Ceramics' },
    { label: t.mosaic.c2Title, category: 'Textiles' },
    { label: t.mosaic.c3Title, category: 'Wooden Crafts' },
    { label: 'Paintings', category: 'Paintings' },
  ];

  return (
    <div>
      {/* Hero Showcase */}
      <section
        onMouseMove={handleMouseMove}
        className="relative min-h-[calc(100vh-4rem)] bg-[#22140E] text-[#FBF8F2] overflow-hidden flex items-center"
      >
        <img
          src="/src/assets/images/hero_artisan_potter_1797434442500.jpg"
          alt="Master Indian artisan potter shaping terracotta clay"
          referrerPolicy="no-referrer"
          style={{
            transform: `translate3d(${pointerOffset.x}px, ${pointerOffset.y}px, 0) scale(1.06)`,
            transition: 'transform 180ms ease-out',
          }}
          className="absolute inset-0 w-full h-full object-cover opacity-35 pointer-events-none"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#1E110B]/85 via-[#22140E]/75 to-[#1B0F0A]/95 pointer-events-none" />
        {/* Warm ambient radial spotlight */}
        <div
          aria-hidden="true"
          className="absolute -top-24 left-1/2 -translate-x-1/2 w-[780px] h-[420px] rounded-full bg-[#D4AF6E]/10 blur-3xl animate-kalasetu-float pointer-events-none"
        />

        {/* Top-Right Language Switcher */}
        <div className="absolute top-5 right-5 z-20 flex items-center rounded-lg overflow-hidden border border-[#D4AF6E]/40 bg-[#1B0F0A]/75 shadow-sm">
          {(['en', 'kn', 'hi'] as Lang[]).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => onChangeLang(code)}
              className={`px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                lang === code
                  ? 'bg-[#D4AF6E] text-[#1B0F0A] font-semibold'
                  : 'text-[#FBF8F2]/85 hover:text-[#D4AF6E]'
              }`}
            >
              {LANG_LABELS[code]}
            </button>
          ))}
        </div>

        <div ref={heroContentRef} className="relative z-10 max-w-[1100px] mx-auto px-4 sm:px-6 pt-12 pb-28 sm:py-16 w-full text-center">
          <p className="hero-stagger inline-flex items-center gap-2 px-3 sm:px-3.5 py-1 rounded-full border border-[#D4AF6E]/35 bg-[#1B0F0A]/50 text-[10px] sm:text-[11px] font-mono tracking-[0.12em] sm:tracking-[0.2em] text-[#D4AF6E] mb-3.5 sm:mb-5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF6E] animate-pulse shrink-0" />
            <span>{t.hero.badge}</span>
          </p>

          <h1 className="hero-stagger font-serif-display text-3xl sm:text-6xl lg:text-7xl font-medium tracking-tight leading-[1.06] max-w-4xl mx-auto">
            {t.hero.headlinePrefix}{' '}
            <span className="italic text-[#D4AF6E] font-semibold">{t.hero.headlineAccent}</span>
          </h1>

          {/* Centered Search Card */}
          <div className="hero-stagger mt-6 sm:mt-9 max-w-3xl mx-auto bg-[#FBF8F2] text-[#242421] p-4 sm:p-7 rounded-2xl border border-[#D4AF6E]/45 shadow-2xl text-left">
            <h2 className="font-serif-display text-xl sm:text-3xl text-[#242421] mb-3 sm:mb-4">
              {t.hero.searchTitle}
            </h2>
            <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#242421]/50 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder={t.hero.searchPlaceholder}
                  aria-label="Search handmade crafts"
                  className="w-full pl-10 pr-4 py-2.5 sm:py-3 text-sm rounded-xl bg-[#F7F2E9] border border-[#242421]/15 text-[#242421] placeholder:text-[#242421]/50 focus:outline-none focus:border-[#183C32]"
                />
              </div>
              <button
                type="button"
                onClick={onOpenVisualLens}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 sm:py-3 text-xs font-semibold rounded-xl bg-[#EFE8DA] border border-[#242421]/15 text-[#242421] hover:border-[#183C32] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Camera className="w-4 h-4 text-[#5C2B20]" />
                <span>{t.hero.lensBtn}</span>
              </button>
              <button
                type="submit"
                className="px-6 py-2.5 sm:py-3 text-sm font-semibold rounded-xl bg-[#C8A15A] hover:bg-[#B89049] text-[#1B0F0A] transition-all hover:shadow-md whitespace-nowrap cursor-pointer"
              >
                {t.hero.searchBtn}
              </button>
            </form>

            <div className="mt-3 sm:mt-4 flex flex-wrap items-center gap-1.5 sm:gap-2">
              {quickChips.map((chip) => (
                <button
                  key={chip.category}
                  type="button"
                  onClick={() => onFilterCategory(chip.category)}
                  className="px-3 sm:px-3.5 py-1 sm:py-1.5 text-xs font-medium rounded-full bg-[#EFE6D5] hover:bg-[#E6D3B3] text-[#242421] border border-[#242421]/10 transition-all hover:-translate-y-0.5 cursor-pointer"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          {/* Dual Portal Choice Strip */}
          <div className="hero-stagger mt-6 sm:mt-9 max-w-2xl mx-auto">
            <p className="text-[11px] font-mono tracking-[0.2em] text-[#D4AF6E]/90 mb-2.5 sm:mb-3">
              {t.hero.joinLabel}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => onNavigate('customer-login')}
                className="flex items-center justify-between px-5 py-3 sm:py-3.5 rounded-xl bg-[#FBF8F2] text-[#242421] hover:bg-[#EFE8DA] transition-all hover:-translate-y-0.5 shadow-md text-sm font-semibold cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-[#183C32]" />
                  <span>{t.hero.customerCta}</span>
                </span>
                <ArrowRight className="w-4 h-4 text-[#5C2B20]" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('artisan-login')}
                className="flex items-center justify-between px-5 py-3 sm:py-3.5 rounded-xl bg-[#5C2B20] hover:bg-[#472017] text-[#FBF8F2] border border-[#D4AF6E]/60 transition-all hover:-translate-y-0.5 shadow-md text-sm font-semibold cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <Compass className="w-4 h-4 text-[#D4AF6E]" />
                  <span>{t.hero.artisanCta}</span>
                </span>
                <ArrowRight className="w-4 h-4 text-[#D4AF6E]" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Live Heritage Craft Traditions Strip */}
      <div className="bg-[#EFE8DA] border-y border-[#D4AF6E]/40 py-3 overflow-hidden">
        <div className="animate-kalasetu-marquee items-center gap-8">
          {[...HERITAGE_TRADITIONS, ...HERITAGE_TRADITIONS].map((item, idx) => (
            <div key={idx} className="inline-flex items-center gap-8 shrink-0">
              <span className="font-mono text-xs tracking-[0.16em] uppercase text-[#5C2B20] font-medium">
                {item}
              </span>
              <span className="text-[#B99A62] text-xs">✦</span>
            </div>
          ))}
        </div>
      </div>

      {/* Editorial Section 1: 4-Card Asymmetric Mosaic Grid */}
      <section className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-16">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div>
            <h2 className="font-serif-display text-3xl sm:text-5xl text-[#242421]">{t.mosaic.heading}</h2>
            <p className="text-sm sm:text-base text-[#242421]/75 mt-2">{t.mosaic.subheading}</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('heritage')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#EFE8DA] hover:bg-[#E6D3B3] text-sm font-semibold text-[#5C2B20] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4 text-[#B99A62]" />
            <span>Explore India Heritage Atlas</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-5">
          {/* Card 1: Pottery */}
          <button
            type="button"
            onClick={() => onFilterCategory('Pottery & Ceramics')}
            className="group relative lg:col-span-4 lg:row-span-2 min-h-[380px] lg:min-h-[540px] rounded-2xl overflow-hidden text-left border border-[#242421]/10 shadow-sm hover:shadow-xl transition-all duration-300 cursor-pointer"
          >
            <img
              src="/src/assets/images/mosaic_blue_pottery_1797434442554.jpg"
              alt="Jaipur Blue Pottery Ceramic Vase"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#1A0E09]/92 via-[#1A0E09]/25 to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 p-6 text-[#FBF8F2] flex items-end justify-between">
              <div>
                <p className="font-mono text-xs tracking-widest text-[#D4AF6E]">{t.mosaic.c1Sub}</p>
                <h3 className="font-serif-display text-3xl mt-1">{t.mosaic.c1Title}</h3>
              </div>
              <span className="w-9 h-9 rounded-full bg-[#FBF8F2]/15 border border-[#D4AF6E]/40 flex items-center justify-center opacity-80 group-hover:opacity-100 group-hover:translate-x-1 transition-all">
                <ArrowRight className="w-4 h-4 text-[#D4AF6E]" />
              </span>
            </div>
          </button>

          {/* Card 2: Handloom */}
          <button
            type="button"
            onClick={() => onFilterCategory('Textiles')}
            className="group relative lg:col-span-4 min-h-[260px] rounded-2xl overflow-hidden text-left border border-[#242421]/10 shadow-sm hover:shadow-xl transition-all duration-300 cursor-pointer"
          >
            <img
              src="/src/assets/images/mosaic_banarasi_silk_1797434443246.jpg"
              alt="Banarasi Katan Silk Brocade"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#1A0E09]/92 via-[#1A0E09]/25 to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 p-6 text-[#FBF8F2] flex items-end justify-between">
              <div>
                <p className="font-mono text-xs tracking-widest text-[#D4AF6E]">{t.mosaic.c2Sub}</p>
                <h3 className="font-serif-display text-2xl mt-1">{t.mosaic.c2Title}</h3>
              </div>
              <span className="w-8 h-8 rounded-full bg-[#FBF8F2]/15 border border-[#D4AF6E]/40 flex items-center justify-center opacity-80 group-hover:opacity-100 group-hover:translate-x-1 transition-all">
                <ArrowRight className="w-3.5 h-3.5 text-[#D4AF6E]" />
              </span>
            </div>
          </button>

          {/* Card 3: Wooden Crafts */}
          <button
            type="button"
            onClick={() => onFilterCategory('Wooden Crafts')}
            className="group relative lg:col-span-4 min-h-[260px] rounded-2xl overflow-hidden text-left border border-[#242421]/10 shadow-sm hover:shadow-xl transition-all duration-300 cursor-pointer"
          >
            <img
              src="/src/assets/images/mosaic_channapatna_wood_1797434442791.jpg"
              alt="Channapatna Lacquerware Wooden Vessels"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#1A0E09]/92 via-[#1A0E09]/25 to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 p-6 text-[#FBF8F2] flex items-end justify-between">
              <div>
                <p className="font-mono text-xs tracking-widest text-[#D4AF6E]">{t.mosaic.c3Sub}</p>
                <h3 className="font-serif-display text-2xl mt-1">{t.mosaic.c3Title}</h3>
              </div>
              <span className="w-8 h-8 rounded-full bg-[#FBF8F2]/15 border border-[#D4AF6E]/40 flex items-center justify-center opacity-80 group-hover:opacity-100 group-hover:translate-x-1 transition-all">
                <ArrowRight className="w-3.5 h-3.5 text-[#D4AF6E]" />
              </span>
            </div>
          </button>

          {/* Card 4: Traditional Art */}
          <button
            type="button"
            onClick={() => onFilterCategory('Home Decor')}
            className="group relative lg:col-span-8 min-h-[260px] rounded-2xl overflow-hidden text-left border border-[#242421]/10 shadow-sm hover:shadow-xl transition-all duration-300 cursor-pointer"
          >
            <img
              src="/src/assets/images/mosaic_bidri_vase_1797434444041.jpg"
              alt="Bidriware Silver Inlay Vase and Madhubani Artwork"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#1A0E09]/92 via-[#1A0E09]/25 to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 p-6 text-[#FBF8F2] flex items-end justify-between">
              <div>
                <p className="font-mono text-xs tracking-widest text-[#D4AF6E]">{t.mosaic.c4Sub}</p>
                <h3 className="font-serif-display text-3xl mt-1">{t.mosaic.c4Title}</h3>
              </div>
              <span className="w-9 h-9 rounded-full bg-[#FBF8F2]/15 border border-[#D4AF6E]/40 flex items-center justify-center opacity-80 group-hover:opacity-100 group-hover:translate-x-1 transition-all">
                <ArrowRight className="w-4 h-4 text-[#D4AF6E]" />
              </span>
            </div>
          </button>
        </div>
      </section>

      {/* Editorial Section 2: Brand Roots */}
      <section className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-6">
        <div className="bg-[#22140E] text-[#FBF8F2] rounded-2xl border border-[#D4AF6E]/45 p-8 sm:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center shadow-lg">
          <div className="lg:col-span-7">
            <p className="font-mono text-xs tracking-[0.2em] text-[#D4AF6E]">{t.roots.eyebrow}</p>
            <h2 className="font-serif-display text-3xl sm:text-5xl mt-3 leading-tight">{t.roots.title}</h2>
            <p className="text-sm sm:text-base text-[#FBF8F2]/80 mt-4 max-w-2xl leading-relaxed">{t.roots.body}</p>
            <button
              type="button"
              onClick={() => onNavigate('artisans')}
              className="mt-7 inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#C8A15A] hover:bg-[#B89049] text-[#1B0F0A] text-sm font-semibold transition-all hover:-translate-y-0.5 cursor-pointer"
            >
              <span>{t.roots.cta}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
          <div className="lg:col-span-5">
            <img
              src="/src/assets/images/heritage_artisan_portrait_1797434443131.jpg"
              alt="Independent Master Artisan in Courtyard Studio"
              referrerPolicy="no-referrer"
              className="w-full h-72 lg:h-80 object-cover rounded-xl border border-[#D4AF6E]/35"
            />
          </div>
        </div>
      </section>

      {/* Editorial Section 3: Respect to Artisans */}
      <section className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 pt-10 pb-6">
        <div className="bg-[#E6D3B3] text-[#242421] rounded-2xl border border-[#242421]/12 p-8 sm:p-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <h2 className="font-serif-display text-3xl sm:text-4xl text-[#242421]">{t.respect.title}</h2>
            <p className="text-sm sm:text-base text-[#242421]/80 mt-2">{t.respect.body}</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('artisan-login')}
            className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#5C2B20] hover:bg-[#472017] text-[#FBF8F2] text-sm font-semibold transition-all hover:-translate-y-0.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{t.respect.cta}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>
    </div>
  );
}
