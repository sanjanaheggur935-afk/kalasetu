import { useState, type FormEvent } from 'react';
import type { Lang, RouteKey } from '../types.ts';
import { LANG_LABELS, TRANSLATIONS } from '../data/translations.ts';
import { apiFetch } from '../lib/api.ts';

interface FooterProps {
  lang: Lang;
  onChangeLang: (lang: Lang) => void;
  onNavigate: (route: RouteKey) => void;
}

export function Footer({ lang, onChangeLang, onNavigate }: FooterProps) {
  const [email, setEmail] = useState('');
  const [subMsg, setSubMsg] = useState('');
  const t = TRANSLATIONS[lang];

  const handleSubscribe = async (e: FormEvent) => {
    e.preventDefault();
    setSubMsg('');
    try {
      await apiFetch('/api/store/newsletter', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setSubMsg('Thank you for joining the KalaSetu Chronicle.');
      setEmail('');
    } catch (err) {
      setSubMsg(err instanceof Error ? err.message : 'Unable to subscribe.');
    }
  };

  return (
    <footer className="bg-[#21140E] text-[#FBF8F2] border-t border-[#D4AF6E]/20 mt-16">
      <div className="max-w-[1200px] mx-auto px-6 py-14 text-center">
        <h2 className="font-serif-display text-4xl font-semibold text-[#D4AF6E] tracking-tight">KalaSetu</h2>
        <p className="font-serif-display italic text-lg text-[#FBF8F2]/90 mt-2">{t.footer.tagline}</p>
        <p className="text-sm text-[#FBF8F2]/70 max-w-xl mx-auto mt-2">{t.footer.mission}</p>

        <nav className="flex flex-wrap items-center justify-center gap-6 mt-8 text-sm text-[#FBF8F2]/85" aria-label="Footer Navigation">
          <button type="button" onClick={() => onNavigate('home')} className="hover:text-[#D4AF6E] cursor-pointer">
            {t.nav.home}
          </button>
          <button type="button" onClick={() => onNavigate('marketplace')} className="hover:text-[#D4AF6E] cursor-pointer">
            {t.nav.collections}
          </button>
          <button type="button" onClick={() => onNavigate('artisans')} className="hover:text-[#D4AF6E] cursor-pointer">
            {t.nav.artisans}
          </button>
          <button type="button" onClick={() => onNavigate('heritage')} className="hover:text-[#D4AF6E] cursor-pointer">
            {t.nav.heritage}
          </button>
          <button type="button" onClick={() => onNavigate('customer-login')} className="hover:text-[#D4AF6E] cursor-pointer">
            {t.nav.customerLogin}
          </button>
          <button type="button" onClick={() => onNavigate('artisan-login')} className="hover:text-[#D4AF6E] cursor-pointer">
            {t.nav.artisanLogin}
          </button>
        </nav>

        <form onSubmit={handleSubscribe} className="mt-8 max-w-md mx-auto flex flex-col sm:flex-row gap-2">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Collector email for seasonal craft dispatches..."
            aria-label="Collector newsletter email"
            className="flex-1 px-3.5 py-2 text-sm bg-[#22140E] border border-[#D4AF6E]/35 text-[#FBF8F2] placeholder:text-[#FBF8F2]/50 focus:outline-none focus:border-[#D4AF6E]"
          />
          <button
            type="submit"
            className="px-5 py-2 text-xs font-semibold bg-[#C8A15A] text-[#21140E] hover:bg-[#B89049] transition-colors whitespace-nowrap cursor-pointer"
          >
            Join Chronicle
          </button>
        </form>
        {subMsg && <p className="text-xs text-[#D4AF6E] mt-2">{subMsg}</p>}

        <div className="mt-8 flex items-center justify-center gap-2">
          {(['en', 'kn', 'hi'] as Lang[]).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => onChangeLang(code)}
              className={`px-3 py-1 text-xs border transition-colors cursor-pointer ${
                lang === code
                  ? 'bg-[#D4AF6E] text-[#21140E] border-[#D4AF6E] font-semibold'
                  : 'border-[#D4AF6E]/30 text-[#FBF8F2]/80 hover:border-[#D4AF6E]'
              }`}
            >
              {LANG_LABELS[code]}
            </button>
          ))}
        </div>

        <p className="text-xs text-[#FBF8F2]/55 mt-8">
          © {new Date().getFullYear()} KalaSetu. {t.footer.rights}
        </p>
      </div>
    </footer>
  );
}
