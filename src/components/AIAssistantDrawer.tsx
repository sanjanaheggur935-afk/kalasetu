import { useEffect, useState, type FormEvent } from 'react';
import { Gift, MessageSquare, Send, Sparkles, Trash2, X } from 'lucide-react';
import type { ChatMessage, Product, UserAccount } from '../types.ts';
import { apiFetch } from '../lib/api.ts';
import { formatINR } from '../utils/craftLogic.ts';

interface AIAssistantDrawerProps {
  open: boolean;
  initialTab: 'chat' | 'gift';
  onOpen: (tab?: 'chat' | 'gift') => void;
  onClose: () => void;
  products: Product[];
  currentProduct: Product | null;
  signedInUser: UserAccount | null;
  onInspectProduct: (product: Product) => void;
}

const SUGGESTED_QUESTIONS = [
  'Which live craft pieces fit under ₹3,500?',
  'How does KalaSetu verify Indian artisan studios?',
  'How should I care for handmade ceramics & weaves?',
  'Tell me about Geographical Indication (GI) heritage clusters.',
];

export function AIAssistantDrawer({
  open,
  initialTab,
  onOpen,
  onClose,
  products,
  currentProduct,
  signedInUser,
  onInspectProduct,
}: AIAssistantDrawerProps) {
  const [tab, setTab] = useState<'chat' | 'gift'>(initialTab);
  const [messages, setMessages] = useState<Array<ChatMessage & { recommendedIds?: string[] }>>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Gift Finder State
  const [occasion, setOccasion] = useState('Housewarming');
  const [recipient, setRecipient] = useState('Art & Design Collector');
  const [maxBudget, setMaxBudget] = useState(5000);
  const [giftResult, setGiftResult] = useState<{ reply: string; recommendedProductIds: string[] } | null>(null);
  const [giftLoading, setGiftLoading] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!open || !signedInUser) return;
    apiFetch<{ messages: ChatMessage[] }>('/api/ai/chat-history')
      .then((res) => setMessages(res.messages))
      .catch(() => {
        // ignore silent load error
      });
  }, [open, signedInUser?.id]);

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;
    setError('');
    setInput('');
    const tempUserMsg: ChatMessage = {
      id: `local_${Date.now()}`,
      roleContext: signedInUser?.role || 'guest',
      sender: 'user',
      content: trimmed,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, tempUserMsg]);
    setLoading(true);
    try {
      const res = await apiFetch<{ reply: string; recommendedProductIds: string[] }>('/api/ai/assistant', {
        method: 'POST',
        body: JSON.stringify({
          message: trimmed,
          currentProductId: currentProduct?.id,
          clientHistory: messages.slice(-8).map((m) => ({ sender: m.sender, content: m.content })),
        }),
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `ai_${Date.now()}`,
          roleContext: signedInUser?.role || 'guest',
          sender: 'assistant',
          content: res.reply,
          recommendedIds: res.recommendedProductIds,
          createdAt: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Assistant request failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleClearChat = async () => {
    setMessages([]);
    setError('');
    if (signedInUser) {
      await apiFetch('/api/ai/chat-history', { method: 'DELETE' }).catch(() => {});
    }
  };

  const handleFindGift = async (e: FormEvent) => {
    e.preventDefault();
    setGiftLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ reply: string; recommendedProductIds: string[] }>('/api/ai/assistant', {
        method: 'POST',
        body: JSON.stringify({
          message: `Recommend authentic gifts from the live catalog for ${occasion} for ${recipient} within ₹${maxBudget}.`,
          giftFinder: { occasion, recipient, maxBudget },
        }),
      });
      setGiftResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gift finder unavailable.');
    } finally {
      setGiftLoading(false);
    }
  };

  return (
    <>
      {/* Persistent Bottom-Right Trigger */}
      <button
        type="button"
        aria-label="KalaSetu AI Assistant"
        onClick={() => onOpen('chat')}
        className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-40 px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-full bg-[#183C32] text-[#F7F2E9] border border-[#B99A62]/60 shadow-lg hover:bg-[#112C24] transition-colors inline-flex items-center gap-1.5 sm:gap-2 text-xs font-semibold cursor-pointer"
      >
        <Sparkles className="w-4 h-4 text-[#D4AF6E]" />
        <span className="sm:hidden">AI Concierge</span>
        <span className="hidden sm:inline">KalaSetu AI Assistant</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 bg-[#1B0F0A]/70 flex justify-end" role="dialog" aria-modal="true" aria-label="KalaSetu AI Assistant">
          <div className="bg-[#FBF8F2] w-full max-w-lg h-full flex flex-col border-l border-[#242421]/15">
            <div className="p-5 bg-[#183C32] text-[#F7F2E9] flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#D4AF6E]" />
                  <h2 className="font-serif-display text-2xl">KalaSetu AI Assistant</h2>
                </div>
                <p className="text-[11px] text-[#E6D3B3]">
                  Craft Heritage Concierge & Curated Gift Finder
                </p>
              </div>
              <button type="button" onClick={onClose} aria-label="Close AI Assistant" className="p-1.5 hover:bg-white/10 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex border-b border-[#242421]/10 bg-[#EFE8DA]">
              <button
                type="button"
                onClick={() => setTab('chat')}
                className={`flex-1 py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  tab === 'chat' ? 'bg-[#FBF8F2] text-[#5C2B20] border-b-2 border-[#5C2B20]' : ''
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Craft Concierge Chat
              </button>
              <button
                type="button"
                onClick={() => setTab('gift')}
                className={`flex-1 py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  tab === 'gift' ? 'bg-[#FBF8F2] text-[#5C2B20] border-b-2 border-[#5C2B20]' : ''
                }`}
              >
                <Gift className="w-3.5 h-3.5" />
                Gift Finder
              </button>
            </div>

            {error && <div className="mx-4 mt-3 p-3 bg-[#A65F45]/15 text-[#7A341C] text-xs">{error}</div>}

            {tab === 'chat' ? (
              <>
                <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
                  {currentProduct && (
                    <div className="p-2.5 bg-[#EFE8DA] border border-[#242421]/10 text-[11px]">
                      Viewing piece: <strong>{currentProduct.title}</strong> ({currentProduct.state})
                    </div>
                  )}

                  {messages.length === 0 && (
                    <div className="space-y-3 py-2">
                      <p className="text-[#242421]/75 leading-relaxed">
                        Ask about regional Indian craft traditions, care guidance, gift budgeting, or live verified workshop creations.
                      </p>
                      <div className="space-y-1.5">
                        {SUGGESTED_QUESTIONS.map((q) => (
                          <button
                            key={q}
                            type="button"
                            onClick={() => sendMessage(q)}
                            className="w-full text-left px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15 hover:border-[#183C32] cursor-pointer"
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {messages.map((m) => (
                    <div key={m.id} className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}>
                      <div
                        className={`max-w-[88%] p-3 leading-relaxed ${
                          m.sender === 'user'
                            ? 'bg-[#5C2B20] text-[#FBF8F2]'
                            : 'bg-[#EFE8DA] text-[#242421] border border-[#242421]/10'
                        }`}
                      >
                        {m.content}
                      </div>
                      {m.recommendedIds && m.recommendedIds.length > 0 && (
                        <div className="mt-2 space-y-1.5 w-full max-w-[88%]">
                          {m.recommendedIds.map((id) => {
                            const prod = products.find((p) => p.id === id);
                            if (!prod) return null;
                            return (
                              <div key={prod.id} className="p-2.5 bg-[#F7F2E9] border border-[#242421]/15 flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="font-semibold truncate">{prod.title}</p>
                                  <p className="font-mono text-[11px] text-[#5C2B20]">
                                    {formatINR(prod.price)} · {prod.state}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onInspectProduct(prod);
                                    onClose();
                                  }}
                                  className="px-2.5 py-1 bg-[#183C32] text-[#F7F2E9] text-[11px] font-semibold shrink-0 cursor-pointer"
                                >
                                  Inspect Piece
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ))}
                  {loading && <p className="text-[#242421]/60 italic">Consulting heritage archive...</p>}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    sendMessage(input);
                  }}
                  className="p-4 border-t border-[#242421]/10 bg-[#F7F2E9] space-y-2"
                >
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      placeholder="Ask KalaSetu AI Assistant..."
                      className="flex-1 px-3 py-2 text-xs bg-[#FBF8F2] border border-[#242421]/15"
                    />
                    <button
                      type="submit"
                      disabled={loading || !input.trim()}
                      aria-label="Send message"
                      className="px-4 py-2 bg-[#183C32] text-[#F7F2E9] text-xs font-semibold disabled:opacity-45 cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </div>
                  {messages.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearChat}
                      className="text-[11px] text-[#242421]/65 hover:text-[#7A341C] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" /> Clear Conversation
                    </button>
                  )}
                </form>
              </>
            ) : (
              <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
                <form onSubmit={handleFindGift} className="space-y-3 bg-[#F7F2E9] border border-[#242421]/12 p-4">
                  <div>
                    <label className="block font-medium mb-1">Occasion</label>
                    <select
                      value={occasion}
                      onChange={(e) => setOccasion(e.target.value)}
                      className="w-full px-3 py-2 bg-[#FBF8F2] border border-[#242421]/15"
                    >
                      <option>Housewarming</option>
                      <option>Wedding & Heirloom</option>
                      <option>Corporate Appreciation</option>
                      <option>Festive Gifting</option>
                      <option>Collector Milestone</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Recipient</label>
                    <input
                      type="text"
                      value={recipient}
                      onChange={(e) => setRecipient(e.target.value)}
                      className="w-full px-3 py-2 bg-[#FBF8F2] border border-[#242421]/15"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Maximum Budget (₹)</label>
                    <input
                      type="number"
                      min={500}
                      value={maxBudget}
                      onChange={(e) => setMaxBudget(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-[#FBF8F2] border border-[#242421]/15 font-mono"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={giftLoading}
                    className="w-full py-2.5 bg-[#5C2B20] text-[#FBF8F2] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {giftLoading ? 'Curating Gifts...' : 'Find Matching Heirloom Gifts'}
                  </button>
                </form>

                {giftResult && (
                  <div className="space-y-3">
                    <div className="p-4 bg-[#EFE8DA] border border-[#B99A62]/40 leading-relaxed">
                      {giftResult.reply}
                    </div>
                    {giftResult.recommendedProductIds.map((id) => {
                      const prod = products.find((p) => p.id === id);
                      if (!prod) return null;
                      return (
                        <div key={prod.id} className="p-3 bg-[#F7F2E9] border border-[#242421]/15 flex items-center justify-between gap-2">
                          <div>
                            <p className="font-serif-display text-lg">{prod.title}</p>
                            <p className="font-mono text-[11px] text-[#5C2B20]">
                              {formatINR(prod.price)} · {prod.state}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              onInspectProduct(prod);
                              onClose();
                            }}
                            className="px-3 py-1.5 bg-[#183C32] text-[#F7F2E9] font-semibold cursor-pointer"
                          >
                            Inspect Piece
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
