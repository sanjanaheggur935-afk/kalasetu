import type {
  BulkStatus,
  CraftMatchRecommendation,
  OrderStage,
  Product,
} from '../types.ts';

export const FREE_DELIVERY_THRESHOLD = 1000;
export const STANDARD_DELIVERY_FEE = 100;

export const ORDER_ACTIVE_STAGES: OrderStage[] = [
  'Order Placed',
  'Order Confirmed',
  'Artisan Preparing',
  'Quality Checking',
  'Shipped',
  'Out for Delivery',
  'Delivered',
];

export const BULK_PROGRESS_STAGES: BulkStatus[] = [
  'New',
  'Under Review',
  'Quote Sent',
  'Accepted',
  'In Craft Production',
  'Dispatched & Shipped',
  'Delivered',
];

export function validatePasswordStrength(password: string): { valid: boolean; message: string } {
  if (typeof password !== 'string' || password.length < 8) {
    return { valid: false, message: 'Password must be at least 8 characters long.' };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, message: 'Password must include at least one uppercase letter.' };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, message: 'Password must include at least one lowercase letter.' };
  }
  if (!/[0-9]/.test(password)) {
    return { valid: false, message: 'Password must include at least one number.' };
  }
  return { valid: true, message: 'Strong password verified.' };
}

export function calculateDeliveryFee(subtotal: number): number {
  if (!Number.isFinite(subtotal) || subtotal <= 0) return 0;
  return subtotal >= FREE_DELIVERY_THRESHOLD ? 0 : STANDARD_DELIVERY_FEE;
}

export function canCustomerCancelOrder(stage: OrderStage): boolean {
  return stage === 'Order Placed' || stage === 'Order Confirmed';
}

export function canCustomerRequestAfterSales(stage: OrderStage, hasExistingRequest?: boolean): boolean {
  return stage === 'Delivered' && !hasExistingRequest;
}

export function getNextOrderStage(current: OrderStage): OrderStage | null {
  const idx = ORDER_ACTIVE_STAGES.indexOf(current);
  if (idx === -1 || idx >= ORDER_ACTIVE_STAGES.length - 1) return null;
  return ORDER_ACTIVE_STAGES[idx + 1];
}

export function calculateBulkQuoteTotals(params: {
  quantity: number;
  unitPrice: number;
  shippingFee?: number;
  advancePercent?: number;
}): { subtotal: number; totalQuoted: number; advanceAmount: number } {
  const qty = Math.max(2, Math.floor(Number(params.quantity) || 2));
  const unit = Math.max(0, Number(params.unitPrice) || 0);
  const shipping = Math.max(0, Number(params.shippingFee) || 0);
  const pct = Math.min(100, Math.max(0, Number(params.advancePercent ?? 50)));
  const subtotal = Math.round(qty * unit);
  const totalQuoted = Math.round(subtotal + shipping);
  const advanceAmount = Math.round((totalQuoted * pct) / 100);
  return { subtotal, totalQuoted, advanceAmount };
}

export function generateAccessionCode(state: string, title: string, seqHint?: number): string {
  const st = (state || 'IN')
    .replace(/[^a-zA-Z]/g, '')
    .slice(0, 2)
    .toUpperCase()
    .padEnd(2, 'X');
  const ti = (title || 'ART')
    .replace(/[^a-zA-Z]/g, '')
    .slice(0, 3)
    .toUpperCase()
    .padEnd(3, 'K');
  const num = String(seqHint ?? Math.floor(1000 + Math.random() * 8999));
  return `KS-${st}-${ti}-${num}`;
}

export function formatINR(amount: number): string {
  const val = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `₹${val.toLocaleString('en-IN')}`;
}

export function computeCraftSuitabilityFallback(
  responses: {
    interests: string[];
    spaceOrPurpose: string;
    preferredMaterials: string[];
    budgetTier: string;
    appreciationStyle: string;
  },
  liveProducts: Product[]
): CraftMatchRecommendation[] {
  const catalog = [
    {
      tradition: 'Jaipur Blue Pottery',
      state: 'Rajasthan',
      category: 'Pottery & Ceramics',
      materials: ['Quartz Stone', 'Multani Mitti', 'Cobalt Oxide'],
      baseReason: 'Matches an affinity for mineral glazes, architectural tabletop accents, and hand-painted Mughal motifs.',
      steps: ['Inspect cobalt glaze depth & kiln firing story', 'Compare Jaipur ceramic vessels in Collections', 'Pair with natural travertine or teak pedestals'],
    },
    {
      tradition: 'Channapatna Lacquerware',
      state: 'Karnataka',
      category: 'Wooden Crafts',
      materials: ['Ivory Wood', 'Vegetable Dyes', 'Natural Lac'],
      baseReason: 'Ideal for warm tactile interiors valuing non-toxic natural lac finishes and lathe-turned woodcraft.',
      steps: ['Explore hand-turned bowls and sculptural keepsakes', 'Verify GI-protected wood origin on the Craft Passport', 'Commission custom dining or gifting sets directly from the studio'],
    },
    {
      tradition: 'Banarasi Katan Silk & Zari',
      state: 'Uttar Pradesh',
      category: 'Textiles',
      materials: ['Mulberry Silk', 'Silver-Gold Zari'],
      baseReason: 'Suited for heirloom textile collectors seeking multi-week kadhua handloom brocades.',
      steps: ['Check weave density and zari provenance notes', 'Save preferred looms to your Wishlist for comparison', 'Request custom border length via studio commission'],
    },
    {
      tradition: 'Bidriware Silver Inlay',
      state: 'Karnataka',
      category: 'Home Decor',
      materials: ['Zinc-Copper Alloy', 'Pure Silver Wire', 'Bidar Soil'],
      baseReason: 'Distinctive matte-black metallic contrast with fine silver tarkashi inlay for refined collector studies.',
      steps: ['Zoom in 3.0× on the silver wire channels in Product Detail', 'Review Bidar clay oxidation technique', 'Store away from damp moisture per workshop care notes'],
    },
    {
      tradition: 'Madhubani Mithila Painting',
      state: 'Bihar',
      category: 'Paintings',
      materials: ['Handmade Cotton Paper', 'Natural Ochre', 'Indigo Pigment'],
      baseReason: 'Connects deeply with narrative folk mythology, botanical pigments, and archival wall curation.',
      steps: ['Compare Kachni line-work vs Bharni colour-fill traditions', 'Verify acid-free framing care instructions', 'Explore matching Mithila works in Collections'],
    },
  ];

  const interestSet = new Set(responses.interests.map((s) => s.toLowerCase()));
  const matSet = new Set(responses.preferredMaterials.map((s) => s.toLowerCase()));

  return catalog
    .map((item) => {
      let score = 62;
      if (interestSet.has(item.category.toLowerCase())) score += 18;
      if (item.materials.some((m) => Array.from(matSet).some((pm) => m.toLowerCase().includes(pm)))) score += 12;
      if (liveProducts.some((p) => p.category === item.category && p.status === 'active')) score += 4;
      const bounded = Math.min(96, Math.max(55, score));
      return {
        tradition: item.tradition,
        state: item.state,
        category: item.category,
        suitabilityScore: bounded,
        reasoning: `${item.baseReason} (Approximate AI-guided match indicator based on your stated preferences.)`,
        materialsToExplore: item.materials,
        suggestedNextSteps: item.steps,
      };
    })
    .sort((a, b) => b.suitabilityScore - a.suitabilityScore)
    .slice(0, 5);
}

export const LOW_STOCK_THRESHOLD = 5;

export function getStockAlertStatus(stock: number): 'out' | 'low' | 'healthy' {
  if (stock <= 0) return 'out';
  if (stock <= LOW_STOCK_THRESHOLD) return 'low';
  return 'healthy';
}

export type CraftSkillTier = 'Apprentice' | 'Journeyman' | 'Master' | 'NationalAward';
export type CraftComplexity = 'Standard' | 'Intricate' | 'Heirloom';

export const CRAFT_SKILL_HOURLY_RATES: Record<CraftSkillTier, { label: string; rate: number }> = {
  Apprentice: { label: 'Apprentice (₹75/hr)', rate: 75 },
  Journeyman: { label: 'Journeyman (₹110/hr)', rate: 110 },
  Master: { label: 'Master Artisan (₹150/hr)', rate: 150 },
  NationalAward: { label: 'National Awardee (₹200/hr)', rate: 200 },
};

export const CRAFT_COMPLEXITY_MULTIPLIERS: Record<CraftComplexity, { label: string; factor: number }> = {
  Standard: { label: 'Standard Workshop (1.0×)', factor: 1.0 },
  Intricate: { label: 'Intricate / GI Craft (1.1×)', factor: 1.1 },
  Heirloom: { label: 'Museum Heirloom (1.2×)', factor: 1.2 },
};

export const MAX_PREDICTED_CRAFT_PRICE = 2000;

export interface PricePredictionInput {
  materialCost: number;
  hoursSpent: number;
  skillTier: CraftSkillTier;
  customHourlyRate?: number;
  packagingAndFiringCost: number;
  complexity: CraftComplexity;
  marginPercent: number;
  maxPriceCap?: number | null;
}

export interface PricePredictionResult {
  hourlyRate: number;
  directLaborValue: number;
  baseProductionCost: number;
  complexityMultiplier: number;
  adjustedCost: number;
  suggestedRetailPrice: number;
  minFairPrice: number;
  recommendedMaxPrice: number;
  wholesaleBulkUnitPrice: number;
  profitOverCost: number;
  traditionalMiddlemanPayout: number;
  extraDirectEarnings: number;
  wasCapped: boolean;
}

function roundToNearestFifty(val: number): number {
  return Math.max(100, Math.round(val / 50) * 50);
}

export function predictCraftPrice(input: PricePredictionInput): PricePredictionResult {
  const materialCost = Math.max(0, Number(input.materialCost) || 0);
  const hoursSpent = Math.max(0.5, Number(input.hoursSpent) || 0.5);
  const defaultRate = CRAFT_SKILL_HOURLY_RATES[input.skillTier]?.rate ?? 110;
  const hourlyRate = Math.max(30, Number(input.customHourlyRate) > 0 ? Number(input.customHourlyRate) : defaultRate);
  const packagingAndFiringCost = Math.max(0, Number(input.packagingAndFiringCost) || 0);
  const complexityMultiplier = CRAFT_COMPLEXITY_MULTIPLIERS[input.complexity]?.factor ?? 1.0;
  const marginPercent = Math.min(75, Math.max(5, Number(input.marginPercent) || 20));
  const cap = input.maxPriceCap === undefined ? MAX_PREDICTED_CRAFT_PRICE : input.maxPriceCap;

  const directLaborValue = Math.round(hoursSpent * hourlyRate);
  const baseProductionCost = Math.round(materialCost + directLaborValue + packagingAndFiringCost);
  const adjustedCost = Math.round(baseProductionCost * complexityMultiplier);

  const rawRetail = adjustedCost * (1 + marginPercent / 100);
  const uncappedSuggested = roundToNearestFifty(rawRetail);
  const wasCapped = cap !== null && cap > 0 && uncappedSuggested > cap;
  const suggestedRetailPrice = wasCapped ? Math.min(cap!, uncappedSuggested) : uncappedSuggested;

  const rawMinFair = roundToNearestFifty(Math.max(baseProductionCost * 1.05, adjustedCost * 1.02));
  const minFairPrice = Math.min(suggestedRetailPrice, rawMinFair);

  const rawMaxRec = roundToNearestFifty(Math.max(suggestedRetailPrice + 100, suggestedRetailPrice * 1.15));
  const recommendedMaxPrice = cap !== null && cap > 0 ? Math.min(cap, rawMaxRec) : rawMaxRec;

  const wholesaleBulkUnitPrice = Math.min(
    suggestedRetailPrice,
    roundToNearestFifty(Math.max(suggestedRetailPrice * 0.78, Math.min(suggestedRetailPrice, baseProductionCost * 1.05)))
  );

  const profitOverCost = Math.max(0, suggestedRetailPrice - baseProductionCost);
  const traditionalMiddlemanPayout = Math.round(suggestedRetailPrice * 0.5);
  const extraDirectEarnings = Math.max(0, suggestedRetailPrice - traditionalMiddlemanPayout);

  return {
    hourlyRate,
    directLaborValue,
    baseProductionCost,
    complexityMultiplier,
    adjustedCost,
    suggestedRetailPrice,
    minFairPrice,
    recommendedMaxPrice,
    wholesaleBulkUnitPrice,
    profitOverCost,
    traditionalMiddlemanPayout,
    extraDirectEarnings,
    wasCapped,
  };
}

