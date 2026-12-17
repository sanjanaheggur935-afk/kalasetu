import { useMemo, useState } from 'react';
import { Calculator, CheckCircle2, Info, Sparkles, TrendingUp } from 'lucide-react';
import {
  CRAFT_COMPLEXITY_MULTIPLIERS,
  CRAFT_SKILL_HOURLY_RATES,
  type CraftComplexity,
  type CraftSkillTier,
  MAX_PREDICTED_CRAFT_PRICE,
  formatINR,
  predictCraftPrice,
} from '../utils/craftLogic.ts';

interface PriceCalculatorCardProps {
  initialCategory?: string;
  onApplyPrice?: (suggestedPrice: number) => void;
  compact?: boolean;
}

const PRESETS: Array<{
  label: string;
  materialCost: number;
  hoursSpent: number;
  skillTier: CraftSkillTier;
  packagingAndFiringCost: number;
  complexity: CraftComplexity;
  marginPercent: number;
}> = [
  {
    label: 'Blue Pottery Vase',
    materialCost: 220,
    hoursSpent: 4,
    skillTier: 'Master',
    packagingAndFiringCost: 120,
    complexity: 'Intricate',
    marginPercent: 20,
  },
  {
    label: 'Handloom Silk Stole',
    materialCost: 450,
    hoursSpent: 5,
    skillTier: 'Master',
    packagingAndFiringCost: 100,
    complexity: 'Intricate',
    marginPercent: 20,
  },
  {
    label: 'Lacquer Wood Craft',
    materialCost: 160,
    hoursSpent: 3,
    skillTier: 'Journeyman',
    packagingAndFiringCost: 90,
    complexity: 'Standard',
    marginPercent: 20,
  },
  {
    label: 'Folk Painting',
    materialCost: 200,
    hoursSpent: 5,
    skillTier: 'Master',
    packagingAndFiringCost: 130,
    complexity: 'Intricate',
    marginPercent: 20,
  },
];

export function PriceCalculatorCard({ initialCategory, onApplyPrice, compact = false }: PriceCalculatorCardProps) {
  const defaultPreset =
    initialCategory === 'Textiles'
      ? PRESETS[1]
      : initialCategory === 'Wooden Crafts'
      ? PRESETS[2]
      : initialCategory === 'Paintings'
      ? PRESETS[3]
      : PRESETS[0];

  const [materialCost, setMaterialCost] = useState(defaultPreset.materialCost);
  const [hoursSpent, setHoursSpent] = useState(defaultPreset.hoursSpent);
  const [skillTier, setSkillTier] = useState<CraftSkillTier>(defaultPreset.skillTier);
  const [customHourlyRate, setCustomHourlyRate] = useState<string>('');
  const [packagingCost, setPackagingCost] = useState(defaultPreset.packagingAndFiringCost);
  const [complexity, setComplexity] = useState<CraftComplexity>(defaultPreset.complexity);
  const [marginPercent, setMarginPercent] = useState(defaultPreset.marginPercent);
  const [capAtTwoThousand, setCapAtTwoThousand] = useState(true);
  const [appliedPrice, setAppliedPrice] = useState<number | null>(null);

  const prediction = useMemo(
    () =>
      predictCraftPrice({
        materialCost,
        hoursSpent,
        skillTier,
        customHourlyRate: customHourlyRate ? Number(customHourlyRate) : undefined,
        packagingAndFiringCost: packagingCost,
        complexity,
        marginPercent,
        maxPriceCap: capAtTwoThousand ? MAX_PREDICTED_CRAFT_PRICE : null,
      }),
    [materialCost, hoursSpent, skillTier, customHourlyRate, packagingCost, complexity, marginPercent, capAtTwoThousand]
  );

  const applyPreset = (p: (typeof PRESETS)[number]) => {
    setMaterialCost(p.materialCost);
    setHoursSpent(p.hoursSpent);
    setSkillTier(p.skillTier);
    setCustomHourlyRate('');
    setPackagingCost(p.packagingAndFiringCost);
    setComplexity(p.complexity);
    setMarginPercent(p.marginPercent);
    setAppliedPrice(null);
  };

  return (
    <div
      className={`bg-[#FBF8F2] border border-[#B99A62]/45 rounded-2xl ${
        compact ? 'p-4 sm:p-5' : 'p-6 sm:p-7'
      } space-y-5 shadow-[0_2px_14px_rgba(34,20,14,0.04)]`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#242421]/10 pb-4">
        <div>
          <p className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#5C2B20] flex items-center gap-1.5">
            <Calculator className="w-3.5 h-3.5 text-[#B99A62]" />
            <span>Studio Pricing Intelligence</span>
          </p>
          <h3 className="font-serif-display text-2xl sm:text-3xl text-[#22140E] mt-0.5">
            Craft Price Prediction Calculator
          </h3>
          <p className="text-xs text-[#242421]/70 mt-0.5">
            Estimate a dignified retail &amp; bulk workshop price based on your materials, hours, skill lineage, and kiln/crating costs.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => applyPreset(p)}
              className="px-2.5 py-1 rounded-full bg-[#EFE8DA] hover:bg-[#E6D3B3] border border-[#242421]/10 text-[11px] font-medium text-[#22140E] transition-colors cursor-pointer"
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Inputs */}
        <div className="lg:col-span-7 space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block mb-1 font-medium text-[#22140E]">Raw Material Cost (₹)</label>
              <input
                type="number"
                min={0}
                value={materialCost}
                onChange={(e) => {
                  setMaterialCost(Math.max(0, Number(e.target.value)));
                  setAppliedPrice(null);
                }}
                className="w-full rounded-xl px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15 font-mono"
              />
            </div>
            <div>
              <label className="block mb-1 font-medium text-[#22140E]">Crafting Time (Hours)</label>
              <input
                type="number"
                min={0.5}
                step={0.5}
                value={hoursSpent}
                onChange={(e) => {
                  setHoursSpent(Math.max(0.5, Number(e.target.value)));
                  setAppliedPrice(null);
                }}
                className="w-full rounded-xl px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15 font-mono"
              />
            </div>
            <div>
              <label className="block mb-1 font-medium text-[#22140E]">Kiln &amp; Safe Crating (₹)</label>
              <input
                type="number"
                min={0}
                value={packagingCost}
                onChange={(e) => {
                  setPackagingCost(Math.max(0, Number(e.target.value)));
                  setAppliedPrice(null);
                }}
                className="w-full rounded-xl px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15 font-mono"
              />
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label className="font-medium text-[#22140E]">Artisan Skill Tier &amp; Hourly Craft Wage</label>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-[#242421]/65">Custom ₹/hr:</span>
                <input
                  type="number"
                  min={50}
                  placeholder={String(CRAFT_SKILL_HOURLY_RATES[skillTier].rate)}
                  value={customHourlyRate}
                  onChange={(e) => {
                    setCustomHourlyRate(e.target.value);
                    setAppliedPrice(null);
                  }}
                  className="w-20 rounded-lg px-2 py-1 bg-[#F7F2E9] border border-[#242421]/15 font-mono text-[11px]"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(Object.keys(CRAFT_SKILL_HOURLY_RATES) as CraftSkillTier[]).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => {
                    setSkillTier(tier);
                    setCustomHourlyRate('');
                    setAppliedPrice(null);
                  }}
                  className={`px-2.5 py-2 rounded-xl border text-[11px] font-medium text-left transition-colors cursor-pointer ${
                    skillTier === tier && !customHourlyRate
                      ? 'bg-[#183C32] text-[#F7F2E9] border-[#183C32]'
                      : 'bg-[#F7F2E9] border-[#242421]/15 text-[#22140E] hover:border-[#183C32]'
                  }`}
                >
                  {CRAFT_SKILL_HOURLY_RATES[tier].label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div>
              <label className="block mb-1.5 font-medium text-[#22140E]">Heritage Complexity Multiplier</label>
              <select
                value={complexity}
                onChange={(e) => {
                  setComplexity(e.target.value as CraftComplexity);
                  setAppliedPrice(null);
                }}
                className="w-full rounded-xl px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
              >
                {(Object.keys(CRAFT_COMPLEXITY_MULTIPLIERS) as CraftComplexity[]).map((key) => (
                  <option key={key} value={key}>
                    {CRAFT_COMPLEXITY_MULTIPLIERS[key].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <div className="flex justify-between mb-1.5">
                <label className="font-medium text-[#22140E]">Studio Reinvestment Margin</label>
                <span className="font-mono font-semibold text-[#5C2B20]">{marginPercent}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={55}
                step={5}
                value={marginPercent}
                onChange={(e) => {
                  setMarginPercent(Number(e.target.value));
                  setAppliedPrice(null);
                }}
                className="w-full accent-[#183C32] cursor-pointer"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-[11px] text-[#22140E]/85 cursor-pointer select-none pt-1">
            <input
              type="checkbox"
              checked={capAtTwoThousand}
              onChange={(e) => {
                setCapAtTwoThousand(e.target.checked);
                setAppliedPrice(null);
              }}
              className="accent-[#183C32] w-3.5 h-3.5 rounded cursor-pointer"
            />
            <span>Keep predicted price within accessible ₹2,000 direct-to-collector ceiling</span>
          </label>
        </div>

        {/* Right Live Output Readout */}
        <div className="lg:col-span-5 bg-[#22140E] text-[#FBF8F2] rounded-2xl p-5 border border-[#D4AF6E]/40 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#D4AF6E]">
                Predicted Fair Retail Price
              </p>
              <p className="font-serif-display text-4xl font-semibold text-[#FBF8F2] mt-1 tabular-nums">
                {formatINR(prediction.suggestedRetailPrice)}
              </p>
              <p className="font-mono text-[11px] text-[#E6D3B3] mt-0.5">
                Fair band: {formatINR(prediction.minFairPrice)} – {formatINR(prediction.recommendedMaxPrice)}
                {prediction.wasCapped ? ' · Capped ≤ ₹2,000' : ''}
              </p>
            </div>
            <Sparkles className="w-5 h-5 text-[#D4AF6E] shrink-0 mt-1" />
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs pt-2 border-t border-white/10">
            <div className="p-2.5 rounded-xl bg-white/5">
              <p className="text-[10px] text-[#E6D3B3]/80">Direct Artisan Labor</p>
              <p className="font-mono font-semibold mt-0.5">{formatINR(prediction.directLaborValue)}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-white/5">
              <p className="text-[10px] text-[#E6D3B3]/80">Base Workshop Cost</p>
              <p className="font-mono font-semibold mt-0.5">{formatINR(prediction.baseProductionCost)}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-white/5">
              <p className="text-[10px] text-[#E6D3B3]/80">B2B Bulk Unit (10+)</p>
              <p className="font-mono font-semibold text-[#D4AF6E] mt-0.5">
                {formatINR(prediction.wholesaleBulkUnitPrice)}
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-white/5">
              <p className="text-[10px] text-[#E6D3B3]/80">Workshop Profit / Piece</p>
              <p className="font-mono font-semibold text-[#9EE2C0] mt-0.5">
                +{formatINR(prediction.profitOverCost)}
              </p>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#183C32]/70 border border-[#D4AF6E]/25 text-[11px] text-[#FBF8F2]/90 flex items-start gap-2 leading-relaxed">
            <TrendingUp className="w-4 h-4 text-[#D4AF6E] shrink-0 mt-0.5" />
            <span>
              Selling direct on KalaSetu saves ~<strong>{formatINR(prediction.extraDirectEarnings)}</strong> per creation compared to typical ~50% middleman markups.
            </span>
          </div>

          {onApplyPrice ? (
            <button
              type="button"
              onClick={() => {
                onApplyPrice(prediction.suggestedRetailPrice);
                setAppliedPrice(prediction.suggestedRetailPrice);
              }}
              className="w-full py-2.5 px-4 rounded-full bg-[#C8A15A] hover:bg-[#B89049] text-[#1B0F0A] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              {appliedPrice === prediction.suggestedRetailPrice ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Applied {formatINR(prediction.suggestedRetailPrice)} to Workshop Price</span>
                </>
              ) : (
                <span>Apply {formatINR(prediction.suggestedRetailPrice)} to Workshop Price</span>
              )}
            </button>
          ) : (
            <p className="text-[11px] text-[#E6D3B3]/75 flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 shrink-0" />
              <span>Artisans always set and control final pricing in Step 3 of Upload Craft.</span>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
