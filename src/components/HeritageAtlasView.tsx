import { useMemo, useState } from 'react';
import { ArrowRight, Award, Search, ShieldCheck, X } from 'lucide-react';
import { HERITAGE_CLUSTERS, type HeritageCluster } from '../data/indiaData.ts';

interface HeritageAtlasViewProps {
  onExploreState: (state: string) => void;
}

export function HeritageAtlasView({ onExploreState }: HeritageAtlasViewProps) {
  const [selectedCluster, setSelectedCluster] = useState<HeritageCluster>(HERITAGE_CLUSTERS[0]);
  const [passportCluster, setPassportCluster] = useState<HeritageCluster | null>(null);
  const [stateFilter, setStateFilter] = useState('All');
  const [craftFilter, setCraftFilter] = useState('All');
  const [materialQuery, setMaterialQuery] = useState('');

  const compendium = useMemo(() => {
    return HERITAGE_CLUSTERS.filter((c) => {
      if (stateFilter !== 'All' && c.state !== stateFilter) return false;
      if (craftFilter !== 'All' && c.craftType !== craftFilter) return false;
      if (materialQuery.trim()) {
        const q = materialQuery.toLowerCase();
        return (
          c.title.toLowerCase().includes(q) ||
          c.materials.some((m) => m.toLowerCase().includes(q)) ||
          c.technique.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [stateFilter, craftFilter, materialQuery]);

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-10">
      <div className="border-b border-[#242421]/10 pb-6">
        <p className="font-mono text-xs tracking-widest text-[#5C2B20] uppercase">Living Geographical Index</p>
        <h1 className="font-serif-display text-4xl sm:text-5xl text-[#242421] mt-1">
          Interactive India Craft Heritage Atlas
        </h1>
        <p className="text-sm text-[#242421]/75 mt-2">
          Select any regional craft cluster node across India to inspect GI protection, lineage, materials, and Digital Craft Passports.
        </p>
      </div>

      {/* Interactive SVG Atlas + Detail Card */}
      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-6 bg-[#FBF8F2] border border-[#242421]/15 p-6">
          <div className="flex items-center justify-between text-xs font-mono text-[#242421]/70 mb-3">
            <span>INDIA REGIONAL CRAFT CLUSTERS</span>
            <span>CLICK ANY NODE</span>
          </div>
          <svg
            viewBox="0 0 540 580"
            className="w-full h-auto max-h-[500px] bg-[#EFE8DA]/60 border border-[#242421]/10"
            role="img"
            aria-label="Interactive India Craft Atlas Map"
          >
            {/* Stylized India Silhouette Polygon */}
            <path
              d="M155 45 L210 55 L245 95 L295 130 L345 150 L415 155 L485 180 L470 235 L425 250 L395 240 L385 280 L355 320 L315 365 L275 425 L245 495 L215 545 L185 510 L155 445 L130 375 L105 320 L70 285 L95 245 L110 190 L135 130 Z"
              fill="#F7F2E9"
              stroke="#B99A62"
              strokeWidth="2"
            />
            {HERITAGE_CLUSTERS.map((c) => {
              const active = selectedCluster.id === c.id;
              return (
                <g
                  key={c.id}
                  onClick={() => setSelectedCluster(c)}
                  className="cursor-pointer"
                  role="button"
                  tabIndex={0}
                  aria-label={`${c.state}: ${c.title}`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') setSelectedCluster(c);
                  }}
                >
                  <circle
                    cx={c.cx}
                    cy={c.cy}
                    r={active ? 11 : 7}
                    fill={active ? '#5C2B20' : '#183C32'}
                    stroke="#FBF8F2"
                    strokeWidth="2"
                  />
                  <text
                    x={c.cx + 12}
                    y={c.cy + 4}
                    fontSize="10"
                    fill="#242421"
                    fontWeight={active ? '700' : '500'}
                  >
                    {c.state}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="lg:col-span-6 bg-[#FBF8F2] border border-[#242421]/15 p-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-mono text-[#5C2B20] font-semibold">{selectedCluster.giTag}</span>
            <span className="text-[#242421]/70">{selectedCluster.state}</span>
          </div>
          <h2 className="font-serif-display text-3xl sm:text-4xl text-[#242421]">{selectedCluster.title}</h2>
          <p className="text-xs font-medium text-[#183C32]">{selectedCluster.lineage}</p>

          <div className="space-y-3 text-sm text-[#242421]/85 leading-relaxed pt-2 border-t border-[#242421]/10">
            <p>{selectedCluster.history}</p>
            <div className="bg-[#EFE8DA] p-4 border border-[#242421]/10 text-xs space-y-1.5">
              <p>
                <strong>Traditional Technique:</strong> {selectedCluster.technique}
              </p>
              <p>
                <strong>Key Materials:</strong> {selectedCluster.materials.join(', ')}
              </p>
            </div>
          </div>

          <div className="pt-3 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onExploreState(selectedCluster.state)}
              className="px-5 py-2.5 bg-[#183C32] hover:bg-[#112C24] text-[#F7F2E9] text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <span>Explore {selectedCluster.state} Creations</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setPassportCluster(selectedCluster)}
              className="px-5 py-2.5 bg-[#EFE8DA] border border-[#B99A62] text-[#242421] text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-[#5C2B20]" />
              <span>View Digital Craft Passport</span>
            </button>
          </div>
        </div>
      </div>

      {/* Cultural Heritage Compendium */}
      <section className="mt-14 pt-10 border-t border-[#242421]/10">
        <h2 className="font-serif-display text-3xl text-[#242421]">Cultural Heritage Compendium</h2>
        <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3 bg-[#FBF8F2] border border-[#242421]/12 p-4">
          <select
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            aria-label="Filter compendium by state"
            className="px-3 py-2 text-xs bg-[#F7F2E9] border border-[#242421]/15"
          >
            <option value="All">All States</option>
            {Array.from(new Set(HERITAGE_CLUSTERS.map((c) => c.state))).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            value={craftFilter}
            onChange={(e) => setCraftFilter(e.target.value)}
            aria-label="Filter compendium by craft type"
            className="px-3 py-2 text-xs bg-[#F7F2E9] border border-[#242421]/15"
          >
            <option value="All">All Craft Types</option>
            {Array.from(new Set(HERITAGE_CLUSTERS.map((c) => c.craftType))).map((ct) => (
              <option key={ct} value={ct}>
                {ct}
              </option>
            ))}
          </select>
          <div className="relative">
            <Search className="w-4 h-4 text-[#242421]/50 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={materialQuery}
              onChange={(e) => setMaterialQuery(e.target.value)}
              placeholder="Search material (silver, indigo, quartz)..."
              aria-label="Search compendium materials"
              className="w-full pl-9 pr-3 py-2 text-xs bg-[#F7F2E9] border border-[#242421]/15"
            />
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {compendium.map((c) => (
            <article key={c.id} className="bg-[#FBF8F2] border border-[#242421]/12 p-5 flex flex-col justify-between">
              <div>
                <p className="font-mono text-[11px] text-[#5C2B20]">
                  {c.state} · {c.giTag}
                </p>
                <h3 className="font-serif-display text-2xl text-[#242421] mt-1">{c.title}</h3>
                <p className="text-xs text-[#242421]/75 mt-2 line-clamp-3">{c.history}</p>
              </div>
              <div className="mt-4 pt-3 border-t border-[#242421]/10 flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => setPassportCluster(c)}
                  className="font-semibold text-[#5C2B20] hover:underline cursor-pointer"
                >
                  Preview Passport
                </button>
                <button
                  type="button"
                  onClick={() => onExploreState(c.state)}
                  className="font-semibold text-[#183C32] hover:underline cursor-pointer"
                >
                  Marketplace →
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Digital Craft Passport Modal */}
      {passportCluster && (
        <div className="fixed inset-0 z-50 bg-[#1B0F0A]/75 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Digital Craft Passport">
          <div className="bg-[#FBF8F2] border-2 border-[#B99A62] max-w-lg w-full p-7 relative">
            <button
              type="button"
              onClick={() => setPassportCluster(null)}
              aria-label="Close Digital Craft Passport"
              className="absolute top-4 right-4 p-1.5 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-xs font-mono text-[#5C2B20]">
              <Award className="w-4 h-4 text-[#B99A62]" />
              <span>KALASETU DIGITAL CRAFT PASSPORT</span>
            </div>
            <h3 className="font-serif-display text-3xl text-[#242421] mt-2">{passportCluster.title}</h3>
            <p className="font-mono text-xs text-[#183C32] mt-1">
              Serial: {passportCluster.passportSerial} · {passportCluster.giTag}
            </p>

            <div className="mt-5 p-4 bg-[#EFE8DA] border border-[#242421]/10 flex items-center gap-4">
              {/* Crisp Verification Matrix SVG */}
              <svg viewBox="0 0 64 64" className="w-16 h-16 shrink-0 bg-[#FBF8F2] p-1 border border-[#242421]/20" aria-hidden="true">
                <rect x="4" y="4" width="18" height="18" fill="none" stroke="#242421" strokeWidth="3" />
                <rect x="10" y="10" width="6" height="6" fill="#242421" />
                <rect x="42" y="4" width="18" height="18" fill="none" stroke="#242421" strokeWidth="3" />
                <rect x="48" y="10" width="6" height="6" fill="#242421" />
                <rect x="4" y="42" width="18" height="18" fill="none" stroke="#242421" strokeWidth="3" />
                <rect x="10" y="48" width="6" height="6" fill="#242421" />
                <path d="M28 8 H36 M28 20 H36 M28 32 H56 M32 42 V56 M44 42 H58 V56" stroke="#183C32" strokeWidth="3" />
              </svg>
              <div className="text-xs space-y-1">
                <p><strong>Origin State:</strong> {passportCluster.state}</p>
                <p><strong>Lineage:</strong> {passportCluster.lineage}</p>
                <p><strong>Materials:</strong> {passportCluster.materials.join(', ')}</p>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const st = passportCluster.state;
                  setPassportCluster(null);
                  onExploreState(st);
                }}
                className="px-5 py-2 text-xs font-semibold bg-[#183C32] text-[#F7F2E9] cursor-pointer"
              >
                Explore Live Creations
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
