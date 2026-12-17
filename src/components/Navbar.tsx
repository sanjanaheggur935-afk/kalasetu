import { useState } from 'react';
import { Heart, Menu, ShoppingBag, X } from 'lucide-react';
import type { Lang, RouteKey, UserAccount } from '../types.ts';
import { TRANSLATIONS } from '../data/translations.ts';
import { BrandMark } from './BrandMark.tsx';

interface NavbarProps {
  activeRoute: RouteKey;
  onNavigate: (route: RouteKey, hashTarget?: string) => void;
  lang: Lang;
  customerUser: UserAccount | null;
  wishlistCount: number;
  cartCount: number;
  onOpenCart: () => void;
}

export function Navbar({
  activeRoute,
  onNavigate,
  lang,
  customerUser,
  wishlistCount,
  cartCount,
  onOpenCart,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const t = TRANSLATIONS[lang].nav;

  const navItems: Array<{ route: RouteKey; label: string }> = [
    { route: 'home', label: t.home },
    { route: 'marketplace', label: t.collections },
    { route: 'artisans', label: t.artisans },
    { route: 'customer-login', label: t.customerLogin },
    { route: 'artisan-login', label: t.artisanLogin },
  ];

  const isActive = (r: RouteKey) => {
    if (r === 'marketplace' && activeRoute === 'product') return true;
    if (r === 'artisans' && activeRoute === 'artisan-detail') return true;
    return activeRoute === r;
  };

  return (
    <header className="sticky top-0 z-40 h-16 bg-[#FBF8F2]/95 backdrop-blur-sm border-b border-[#242421]/10">
      <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-6 lg:px-10 flex items-center justify-between gap-8">
        <BrandMark onClick={() => onNavigate('home')} />

        <nav className="hidden lg:flex items-center gap-7" aria-label="Primary Navigation">
          {navItems.map((item) => {
            const active = isActive(item.route);
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => onNavigate(item.route)}
                className={`h-16 inline-flex items-center text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'text-[#5C2B20] border-[#5C2B20]'
                    : 'text-[#242421]/80 border-transparent hover:text-[#5C2B20]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          {customerUser && (
            <button
              type="button"
              onClick={() => onNavigate('customer-login', 'customer-wishlist')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#EFE8DA]/70 border border-[#5C2B20] text-[#5C2B20] hover:bg-[#EFE8DA] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Heart className="w-3.5 h-3.5 text-[#A65F45]" />
              <span>{t.wishlist}</span>
              <span className="font-mono tabular-nums">({wishlistCount})</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenCart}
            aria-label="Open Cart"
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#5C2B20] text-[#FBF8F2] hover:bg-[#472017] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>{t.cart}</span>
            <span className="font-mono tabular-nums">({cartCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="lg:hidden p-2 border border-[#242421]/15 text-[#242421] hover:bg-[#EFE8DA] cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden bg-[#FBF8F2] border-b border-[#242421]/15 px-4 py-3 flex flex-col gap-1 shadow-lg">
          {navItems.map((item) => (
            <button
              key={item.route}
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onNavigate(item.route);
              }}
              className={`text-left px-3 py-2.5 text-sm font-medium ${
                isActive(item.route) ? 'bg-[#EFE8DA] text-[#5C2B20]' : 'text-[#242421]'
              }`}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onNavigate('heritage');
            }}
            className="text-left px-3 py-2.5 text-sm font-medium text-[#242421]"
          >
            {t.heritage}
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onNavigate('materials');
            }}
            className="text-left px-3 py-2.5 text-sm font-medium text-[#242421]"
          >
            Raw Material Hub
          </button>
          {customerUser && (
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onNavigate('customer-login', 'customer-wishlist');
              }}
              className="text-left px-3 py-2.5 text-sm font-medium text-[#5C2B20]"
            >
              {t.wishlist} ({wishlistCount})
            </button>
          )}
        </div>
      )}
    </header>
  );
}
