import { GoogleGenAI } from '@google/genai';

function getAiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY;
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey: key,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
      timeout: 9_500,
    },
  });
}

// Simple sliding-window rate limiter (25 requests per minute per key)
const rateBuckets = new Map<string, number[]>();

export function checkAiRateLimit(key: string): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  const recent = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= 25) return false;
  recent.push(now);
  rateBuckets.set(key, recent);
  return true;
}

function parseDataUrlImage(dataUrl: string): { mimeType: string; data: string } | null {
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) return null;
  return {
    mimeType: match[1] === 'image/jpg' ? 'image/jpeg' : match[1],
    data: match[2],
  };
}

function parseAiJson<T>(rawText: string | undefined): T {
  const trimmed = (rawText || '').trim();
  if (!trimmed) {
    throw new Error('Gemini AI returned an empty response.');
  }
  const cleaned = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned) as T;
}

async function withAiTimeout<T>(promise: Promise<T>, ms = 10_500): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error('GEMINI_TIMEOUT: AI analysis took too long. Please retry or click Skip & Enter Manually.'));
        }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

type FastInteractionPayload = {
  input:
    | string
    | Array<
        | { type: 'image'; mime_type: string; data: string }
        | { type: 'text'; text: string }
      >;
  system_instruction?: string;
  response_format?: {
    type: 'text';
    mime_type: 'application/json';
    schema: Record<string, unknown>;
  };
};

// Ordered fast non-paid Gemini Flash / Flash-Lite models compatible with v1beta interactions.
// Fast-fail (maxRetries: 0) prevents exponential backoff hangs that cause nginx 504 timeouts.
const FAST_GEMINI_MODELS = [
  'gemini-3.1-flash-lite-preview',
  'gemini-3-flash-preview',
  'gemini-3.5-flash',
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
] as const;

async function executeFastInteraction(
  ai: GoogleGenAI,
  payload: FastInteractionPayload,
  totalDeadlineMs = 19_500
): Promise<string> {
  const startedAt = Date.now();
  let lastErr: unknown = null;

  for (const model of FAST_GEMINI_MODELS) {
    const remaining = totalDeadlineMs - (Date.now() - startedAt);
    if (remaining < 2_000) break;

    const perAttemptMs = Math.min(9_500, remaining);
    try {
      const interaction = await withAiTimeout(
        ai.interactions.create(
          {
            model,
            input: payload.input,
            ...(payload.system_instruction ? { system_instruction: payload.system_instruction } : {}),
            store: false,
            ...(model === 'gemini-4-hydrogen' ? { generation_config: { thinking_level: 'low' } } : {}),
            ...(payload.response_format ? { response_format: payload.response_format } : {}),
          },
          { maxRetries: 0, timeout: perAttemptMs }
        ),
        perAttemptMs + 500
      );

      if (interaction.output_text?.trim()) {
        return interaction.output_text.trim();
      }
      lastErr = new Error(`Model ${model} returned an empty response.`);
    } catch (err) {
      lastErr = err;
    }
  }

  const rawMsg = lastErr instanceof Error ? lastErr.message : String(lastErr || 'AI service unavailable.');
  if (rawMsg.startsWith('GEMINI_')) {
    throw new Error(rawMsg);
  }
  if (/429|rate limit|quota/i.test(rawMsg)) {
    throw new Error('GEMINI_RATE_LIMIT: AI quota limit reached right now. Please enter craft details manually or retry later.');
  }
  if (/503|high demand|service_unavailable|unavailable/i.test(rawMsg)) {
    throw new Error('GEMINI_BUSY: Gemini AI is experiencing temporary high demand. Please retry shortly or enter details manually.');
  }
  if (/timeout|aborted/i.test(rawMsg)) {
    throw new Error('GEMINI_TIMEOUT: AI analysis timed out quickly to keep your session responsive. Please retry or skip to manual entry.');
  }
  throw lastErr instanceof Error ? lastErr : new Error(rawMsg);
}

export async function analyzeCraftPhotoForCatalog(params: {
  imageDataUrl: string;
  notes?: string;
}): Promise<{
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
}> {
  const ai = getAiClient();
  if (!ai) {
    throw new Error('GEMINI_UNAVAILABLE: Gemini AI API key is not configured in Settings > Secrets.');
  }
  const parsed = parseDataUrlImage(params.imageDataUrl);
  const prompt = `You are a curatorial cataloguer for KalaSetu, a luxury Indian handmade craft marketplace.
Examine the uploaded workshop craft photo${params.notes ? ` and the artisan's notes: "${params.notes}"` : ''}.
Return ONLY a valid JSON object describing this creation. Do NOT invent price, stock, or prepDays.
Choose category strictly from: Pottery & Ceramics, Textiles, Wooden Crafts, Paintings, Home Decor, Jewellery.`;

  const input = parsed
    ? [
        { type: 'image' as const, mime_type: parsed.mimeType, data: parsed.data },
        { type: 'text' as const, text: prompt },
      ]
    : prompt;

  const text = await executeFastInteraction(ai, {
    input,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          category: { type: 'string' },
          subcategory: { type: 'string' },
          materials: { type: 'array', items: { type: 'string' } },
          technique: { type: 'string' },
          dimensions: { type: 'string' },
          description: { type: 'string' },
          story: { type: 'string' },
          careInstructions: { type: 'string' },
          tags: { type: 'array', items: { type: 'string' } },
        },
        required: [
          'title',
          'category',
          'subcategory',
          'materials',
          'technique',
          'dimensions',
          'description',
          'story',
          'careInstructions',
          'tags',
        ],
      },
    },
  });

  return parseAiJson(text);
}

export async function runAiSmartSearch(params: {
  queryText: string;
  imageDataUrl?: string;
  products: Array<{
    id: string;
    title: string;
    category: string;
    state: string;
    materials: string[];
    price: number;
    description: string;
  }>;
}): Promise<{ matchedIds: string[]; interpretation: string }> {
  const ai = getAiClient();
  if (!ai) {
    throw new Error('GEMINI_UNAVAILABLE: Gemini AI search requires GEMINI_API_KEY in Settings > Secrets.');
  }

  const catalogDigest = params.products.slice(0, 60).map((p) => ({
    id: p.id,
    title: p.title,
    category: p.category,
    state: p.state,
    materials: p.materials,
    price: p.price,
  }));

  const prompt = `You are KalaSetu's Smart Craft & Visual Lens Search Engine.
User query: "${params.queryText || 'Find visually similar Indian handmade crafts'}"
Live Marketplace Catalog JSON: ${JSON.stringify(catalogDigest)}
Return the matching product IDs ordered by relevance, and a concise 1-sentence interpretation explaining what you searched for.`;

  const parsed = params.imageDataUrl ? parseDataUrlImage(params.imageDataUrl) : null;
  const input = parsed
    ? [
        { type: 'image' as const, mime_type: parsed.mimeType, data: parsed.data },
        { type: 'text' as const, text: prompt },
      ]
    : prompt;

  const text = await executeFastInteraction(ai, {
    input,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          matchedIds: { type: 'array', items: { type: 'string' } },
          interpretation: { type: 'string' },
        },
        required: ['matchedIds', 'interpretation'],
      },
    },
  });

  return parseAiJson(text);
}

export async function runCraftConciergeAssistant(params: {
  message: string;
  history: Array<{ sender: 'user' | 'assistant'; content: string }>;
  catalogSummary: Array<{
    id: string;
    title: string;
    category: string;
    state: string;
    price: number;
    artisanName: string;
  }>;
  currentProduct?: { title: string; category: string; state: string; price: number; story: string } | null;
  userContext?: { name: string; role: string; background?: string; interests?: string[] } | null;
  giftFinder?: { occasion: string; recipient: string; maxBudget: number } | null;
}): Promise<{ reply: string; recommendedProductIds: string[] }> {
  const ai = getAiClient();
  if (!ai) {
    throw new Error('GEMINI_UNAVAILABLE: KalaSetu AI Assistant requires GEMINI_API_KEY in Settings > Secrets.');
  }

  const systemInstruction = `You are KalaSetu AI Assistant, a knowledgeable, warm, and honest Indian craft heritage concierge and workshop advisor.
Always:
- Consider the user's actual background, preferences, and current catalog availability.
- Explain recommendations clearly without unnecessary jargon.
- Never invent fake prices, certifications, salary/income guarantees, or non-existent catalog items.
- Only cite product IDs present in the Live Catalog Context provided below.
- If the catalog has no live items yet, honestly tell the user and suggest exploring the Heritage Atlas or inviting artisans to publish pieces.`;

  const prompt = `
User Context: ${JSON.stringify(params.userContext || { role: 'guest' })}
Current Viewing Piece: ${JSON.stringify(params.currentProduct || null)}
Gift Finder Parameters: ${JSON.stringify(params.giftFinder || null)}
Recent Conversation: ${JSON.stringify(params.history.slice(-8))}
Live Catalog Context (${params.catalogSummary.length} active pieces): ${JSON.stringify(params.catalogSummary.slice(0, 40))}
User Message: ${params.message}

Respond with JSON containing "reply" (practical, warm, concise markdown-free prose) and "recommendedProductIds" (array of matching product IDs from the Live Catalog Context).`;

  const text = await executeFastInteraction(ai, {
    input: prompt,
    system_instruction: systemInstruction,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          reply: { type: 'string' },
          recommendedProductIds: { type: 'array', items: { type: 'string' } },
        },
        required: ['reply', 'recommendedProductIds'],
      },
    },
  });

  return parseAiJson(text);
}

export async function generateArtisanSalesInsights(params: {
  studioName: string;
  state: string;
  specialization: string;
  productsCount: number;
  lowStockTitles: string[];
  totalRevenue: number;
  ordersCount: number;
  bulkCount: number;
}): Promise<{ summary: string; actionSteps: string[]; skillFocus: string[] }> {
  const ai = getAiClient();
  if (!ai) {
    throw new Error('GEMINI_UNAVAILABLE: AI Studio Insights requires GEMINI_API_KEY in Settings > Secrets.');
  }

  const prompt = `You are an honest studio advisor for independent Indian artisans on KalaSetu.
Studio: ${params.studioName} (${params.state}, specializing in ${params.specialization}).
Metrics: ${params.productsCount} listed pieces, ₹${params.totalRevenue} recorded order volume, ${params.ordersCount} orders, ${params.bulkCount} bulk enquiries, low-stock items: ${JSON.stringify(params.lowStockTitles)}.
Provide realistic, beginner-friendly studio recommendations without guaranteeing sales or income.
Return JSON with: "summary" (2-3 sentences), "actionSteps" (3-4 practical steps), "skillFocus" (2-3 workshop/digital skills to strengthen).`;

  const text = await executeFastInteraction(ai, {
    input: prompt,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          summary: { type: 'string' },
          actionSteps: { type: 'array', items: { type: 'string' } },
          skillFocus: { type: 'array', items: { type: 'string' } },
        },
        required: ['summary', 'actionSteps', 'skillFocus'],
      },
    },
  });

  return parseAiJson(text);
}

export async function runAiCraftDiscoveryMatch(params: {
  responses: {
    interests: string[];
    spaceOrPurpose: string;
    preferredMaterials: string[];
    budgetTier: string;
    appreciationStyle: string;
  };
  catalogSummary: Array<{ id: string; title: string; category: string; state: string; price: number }>;
}): Promise<{
  recommendations: Array<{
    tradition: string;
    state: string;
    category: string;
    suitabilityScore: number;
    reasoning: string;
    materialsToExplore: string[];
    suggestedNextSteps: string[];
  }>;
}> {
  const ai = getAiClient();
  if (!ai) {
    throw new Error('GEMINI_UNAVAILABLE: Craft Discovery AI requires GEMINI_API_KEY in Settings > Secrets.');
  }

  const prompt = `Analyze this KalaSetu collector/learner craft discovery profile and recommend 5 authentic Indian craft traditions:
Responses: ${JSON.stringify(params.responses)}
Live Catalog Context: ${JSON.stringify(params.catalogSummary.slice(0, 30))}
Provide 5 recommendations with suitabilityScore (55-98, explicitly an approximate AI-generated suitability indicator, not a guarantee), clear reasoning, materialsToExplore, and 3 realistic suggestedNextSteps.`;

  const text = await executeFastInteraction(ai, {
    input: prompt,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          recommendations: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                tradition: { type: 'string' },
                state: { type: 'string' },
                category: { type: 'string' },
                suitabilityScore: { type: 'number' },
                reasoning: { type: 'string' },
                materialsToExplore: { type: 'array', items: { type: 'string' } },
                suggestedNextSteps: { type: 'array', items: { type: 'string' } },
              },
              required: [
                'tradition',
                'state',
                'category',
                'suitabilityScore',
                'reasoning',
                'materialsToExplore',
                'suggestedNextSteps',
              ],
            },
          },
        },
        required: ['recommendations'],
      },
    },
  });

  return parseAiJson(text);
}
