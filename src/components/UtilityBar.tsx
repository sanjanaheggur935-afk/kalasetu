import { ArrowLeft, Sparkles } from 'lucide-react';
import type { ArtisanProfile, Lang, RouteKey, UserAccount } from '../types.ts';
import { LANG_LABELS, TRANSLATIONS } from '../data/translations.ts';

interface UtilityBarProps {
  canGoBack: boolean;
  onGoBack: () => void;
  lang: Lang;
  onChangeLang: (lang: Lang) => void;
  onOpenAi: () => void;
  onNavigate: (route: RouteKey, hashTarget?: string) => void;
  customerUser: UserAccount | null;
  artisanUser: UserAccount | null;
  artisanProfile: ArtisanProfile | null;
  wishlistCount: number;
}

export function UtilityBar({
  canGoBack,
  onGoBack,
  lang,
  onChangeLang,
  onOpenAi,
  onNavigate,
  customerUser,
  artisanUser,
  artisanProfile,
  wishlistCount,
}: UtilityBarProps) {
  const t = TRANSLATIONS[lang];

  return (
    <div className="bg-[#EFE8DA] border-b border-[#242421]/10">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4 min-w-0">
          {canGoBack && (
            <button
              type="button"
              onClick={onGoBack}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C2B20] hover:text-[#472017] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{t.utility.back}</span>
            </button>
          )}
          <span className="text-xs text-[#242421]/75 truncate">{t.utility.archiveLine}</span>
          <div className="hidden md:flex items-center gap-3 text-xs text-[#242421]/70">
            <button
              type="button"
              onClick={() => onNavigate('heritage')}
              className="hover:text-[#5C2B20] whitespace-nowrap cursor-pointer"
            >
              {t.nav.heritage} Atlas
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onNavigate('materials')}
              className="hover:text-[#5C2B20] whitespace-nowrap cursor-pointer"
            >
              Raw Material Hub
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center border border-[#242421]/15 bg-[#FBF8F2]">
            {(['en', 'kn', 'hi'] as Lang[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => onChangeLang(code)}
                className={`px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  lang === code ? 'bg-[#183C32] text-[#F7F2E9]' : 'text-[#242421]/80 hover:bg-[#EFE8DA]'
                }`}
              >
                {LANG_LABELS[code]}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onOpenAi}
            className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium bg-[#FBF8F2] border border-[#B99A62] text-[#183C32] hover:bg-[#183C32] hover:text-[#F7F2E9] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#B99A62]" />
            <span>{t.utility.aiAssistant}</span>
          </button>

          {customerUser && (
            <button
              type="button"
              onClick={() => onNavigate('customer-login', 'customer-wishlist')}
              className="px-2.5 py-1 text-xs font-medium bg-[#FBF8F2] border border-[#242421]/15 text-[#5C2B20] hover:border-[#5C2B20] whitespace-nowrap cursor-pointer"
            >
              {customerUser.name.split(' ')[0]} · {t.nav.wishlist} ({wishlistCount})
            </button>
          )}

          {artisanUser && (
            <button
              type="button"
              onClick={() => onNavigate('artisan-login')}
              className="px-2.5 py-1 text-xs font-medium bg-[#183C32] text-[#F7F2E9] border border-[#183C32] hover:bg-[#112C24] whitespace-nowrap cursor-pointer"
            >
              {artisanProfile?.studioName || artisanUser.name.split(' ')[0]} · {t.nav.artisanLogin}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
