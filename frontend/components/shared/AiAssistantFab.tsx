'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  BrainCircuit,
  X,
  Send,
  Loader2,
  MessagesSquare,
  Mic,
  Volume2,
  VolumeX,
  LogIn,
  ShoppingCart,
  Copy,
  ArrowRight,
  Trash2,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/store/authStore';
import { useCartStore } from '@/store/cartStore';
import { ChatAction } from '@/types';
import { toast } from 'sonner';

const CartFlow = dynamic(() => import('@/components/resident/CartFlow'), { ssr: false });

const STORAGE_KEY = 'soko-ai-messages';
const MAX_STORED_MESSAGES = 40;

// ── Types ─────────────────────────────────────────────────────────────────────
interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  actions?: ChatAction[];
  suggestions?: string[];
}

function getRoleStarterChips(role?: string | null): string[] {
  switch (role) {
    case 'trader':
      return [
        'My sales analytics',
        'Analyze my stock',
        'Write a description for ripe tomatoes',
        'Trending items',
      ];
    case 'admin':
      return [
        'Market health analytics',
        'Fee defaulters',
        'Open complaints',
        'Delivery fees',
      ];
    case 'delivery':
      return [
        'Available delivery jobs',
        'My rider earnings',
        'Delivery fees',
        'Markets overview',
      ];
    case 'resident':
      return [
        'Traders within 5 km',
        'Find sukuma wiki',
        'Trending items',
        'My reservations',
      ];
    default:
      return [
        'Traders within 5 km',
        'Browse markets',
        'Delivery fees',
        'Trending items',
      ];
  }
}

function getRoleGreetingSubtitle(role?: string | null, speechSupported?: boolean): string {
  const voiceSuffix = speechSupported ? ' You can also speak to me.' : '';
  switch (role) {
    case 'trader':
      return `I can track your sales analytics, analyze stock, update inventory, and write product descriptions.${voiceSuffix}`;
    case 'admin':
      return `I can summarize market health, revenue, fee defaulters, open complaints, and delivery bands.${voiceSuffix}`;
    case 'delivery':
      return `I can show available delivery jobs, your rider earnings, market overviews, and fee bands.${voiceSuffix}`;
    case 'resident':
      return `I can find traders within 5 km, search products, manage your cart, reserve items, and trigger M-Pesa checkout.${voiceSuffix}`;
    default:
      return `Explore markets, nearby traders, products, and live delivery fees. Sign in anytime to reserve, pay, or view your analytics.${voiceSuffix}`;
  }
}

// Web Speech API — use (window as any) to safely access prefixed API across browsers

// ── Custom Markdown renderer ──────────────────────────────────────────────────
function AiMessageRenderer({ text }: { text: string }) {
  const lines = text.split('\n');

  // Render inline markdown: bold, italic, inline images, and plain text
  const parseInline = (line: string, key: number) => {
    // Split on bold, italic, and markdown images  ![alt](url)
    const parts = line.split(/(\!\[[^\]]*\]\([^)]+\)|\*\*[^*]+\*\*|\*[^*]+\*)/g);
    return (
      <span key={key}>
        {parts.map((part, i) => {
          // Markdown image: ![alt](url)
          const imgMatch = part.match(/^\!\[([^\]]*)\]\(([^)]+)\)$/);
          if (imgMatch) {
            const [, alt, src] = imgMatch;
            return (
              <img
                key={i}
                src={src}
                alt={alt}
                className="rounded-xl max-w-full mt-2 mb-1 border border-gray-100 shadow-sm"
                style={{ maxHeight: 160, objectFit: 'cover' }}
              />
            );
          }
          if (part.startsWith('**') && part.endsWith('**')) {
            return <strong key={i} className="font-bold text-green-900">{part.slice(2, -2)}</strong>;
          }
          if (part.startsWith('*') && part.endsWith('*')) {
            return <em key={i} className="italic">{part.slice(1, -1)}</em>;
          }
          return <span key={i}>{part}</span>;
        })}
      </span>
    );
  };

  const elements: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      elements.push(<div key={`gap-${i}`} className="h-1" />);
    } else if (/^#{1,3}\s/.test(line)) {
      const level = line.match(/^(#{1,3})/)?.[1].length ?? 1;
      const content = line.replace(/^#{1,3}\s/, '');
      const cls = level === 1 ? 'text-sm font-black text-green-900 mt-1'
        : level === 2 ? 'text-xs font-black text-green-800 uppercase tracking-wide mt-1'
          : 'text-xs font-bold text-green-700 mt-1';
      elements.push(<p key={i} className={cls}>{parseInline(content, i)}</p>);
    } else if (/^[-*]\s/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s/, ''));
        i++;
      }
      elements.push(
        <ul key={`ul-${i}`} className="space-y-1 mt-1">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2 text-[13px] leading-relaxed">
              <span className="mt-[5px] w-1.5 h-1.5 rounded-full bg-green-500 shrink-0" />
              <span>{parseInline(item, idx)}</span>
            </li>
          ))}
        </ul>
      );
      continue;
    } else if (/^\d+\.\s/.test(line)) {
      // Collect all consecutive numbered lines into one list, preserving true numbers
      const items: Array<{ num: number; text: string }> = [];
      while (i < lines.length && /^\d+\.\s/.test(lines[i].trim())) {
        const m = lines[i].trim().match(/^(\d+)\.\s(.*)/);
        if (m) items.push({ num: parseInt(m[1], 10), text: m[2] });
        i++;
      }
      // Use the actual numbers from the AI output (don't reset to idx+1)
      const startNum = items[0]?.num ?? 1;
      elements.push(
        <ol key={`ol-${i}`} className="space-y-1 mt-1" start={startNum}>
          {items.map((item: { num: number; text: string }, idx: number) => (
            <li key={idx} className="flex items-start gap-2 text-[13px] leading-relaxed">
              <span className="font-black text-green-600 text-[11px] mt-0.5 shrink-0 w-4">{item.num}.</span>
              <span>{parseInline(item.text, idx)}</span>
            </li>
          ))}
        </ol>
      );
      continue;
    } else if (/^---+$/.test(line)) {
      elements.push(<hr key={i} className="border-gray-200 my-2" />);
    } else {
      elements.push(
        <p key={i} className="text-[13px] leading-relaxed text-green-950">
          {parseInline(line, i)}
        </p>
      );
    }
    i++;
  }
  return <div className="space-y-1">{elements}</div>;
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function AiAssistantFab() {
  const [isOpen, setIsOpen] = useState(false);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [showTooltip, setShowTooltip] = useState(false);

  // Voice state
  const [voiceMode, setVoiceMode] = useState(false); // Full-screen voice UI
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [speechSupported, setSpeechSupported] = useState(false);

  const router = useRouter();
  const { user, token } = useAuthStore();
  const queryClient = useQueryClient();
  const cartItems = useCartStore((state) => state.items);
  const addToCart = useCartStore((state) => state.addItem);
  const clearCart = useCartStore((state) => state.clearCart);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const sendMessageRef = useRef<(text: string) => void>(() => {});

  // ── Persist conversation across login redirects ───────────────────────────
  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setMessages(parsed.slice(-MAX_STORED_MESSAGES));
        }
      }
    } catch {
      // Ignore storage errors
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      if (messages.length === 0) {
        window.sessionStorage.removeItem(STORAGE_KEY);
      } else {
        window.sessionStorage.setItem(
          STORAGE_KEY,
          JSON.stringify(messages.slice(-MAX_STORED_MESSAGES))
        );
      }
    } catch {
      // Ignore quota/storage errors
    }
  }, [messages, hydrated]);

  const handleClearChat = () => {
    setMessages([]);
    try {
      window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    toast.success('Chat cleared');
  };

  // ── Replay what the assistant did, as if the resident had tapped it ──────
  // The tools run on the server, but the cart lives in this browser and the
  // order history is React Query cache. Applying the returned actions is what
  // makes an AI reservation show up in "My Orders" and an AI cart add bump the
  // cart badge — no page refresh, no manual checkout step.
  const applyActions = useCallback((actions: ChatAction[] = []) => {
    let addedToCart = 0;
    let cartItemName = '';

    for (const action of actions) {
      switch (action.type) {
        case 'cart_add': {
          const quantity = Math.max(1, Math.floor(Number(action.quantity) || 1));
          for (let i = 0; i < quantity; i++) addToCart(action.product);
          addedToCart += quantity;
          cartItemName = action.product?.name ?? 'Item';
          break;
        }
        case 'cart_clear':
          clearCart();
          break;
        case 'reservation_created':
          queryClient.invalidateQueries({ queryKey: ['reservations'] });
          queryClient.invalidateQueries({ queryKey: ['my-reservations-dashboard'] });
          queryClient.invalidateQueries({ queryKey: ['resident-dashboard-stats'] });
          queryClient.invalidateQueries({ queryKey: ['resident-menu-counts'] });
          queryClient.invalidateQueries({ queryKey: ['resident-menu-counts-mobile'] });
          toast.success(
            action.reservation_code
              ? `Reservation ${action.reservation_code} added to your orders`
              : 'Reservation added to your orders'
          );
          break;
        case 'payment_initiated':
          // The callback flips the reservation to paid server-side; refresh so
          // the list matches as soon as it lands.
          queryClient.invalidateQueries({ queryKey: ['reservations'] });
          queryClient.invalidateQueries({ queryKey: ['my-reservations-dashboard'] });
          toast.success('M-Pesa payment prompt sent');
          break;
        case 'products_changed':
          queryClient.invalidateQueries({ queryKey: ['my-products'] });
          queryClient.invalidateQueries({ queryKey: ['product'] });
          queryClient.invalidateQueries({ queryKey: ['trader-menu-counts'] });
          toast.success('Product inventory updated');
          break;
        case 'login_required':
        case 'open_cart':
        case 'navigate':
        case 'suggestion':
          // Rendered as interactive action buttons on the assistant message
          break;
      }
    }

    if (addedToCart > 0) {
      toast.success(
        `${cartItemName}${addedToCart > 1 ? ` ×${addedToCart}` : ''} added to your cart`
      );
    }
  }, [addToCart, clearCart, queryClient]);

  const handleActionClick = async (action: ChatAction) => {
    switch (action.type) {
      case 'login_required':
        setIsOpen(false);
        router.push(action.redirect || '/login');
        break;
      case 'open_cart':
        setIsOpen(false);
        setIsCartOpen(true);
        break;
      case 'navigate':
        setIsOpen(false);
        router.push(action.path);
        break;
      case 'suggestion':
        try {
          await navigator.clipboard.writeText(action.value);
          toast.success('Description copied to clipboard');
        } catch {
          toast.error('Could not copy automatically. Please select and copy the text.');
        }
        break;
    }
  };

  // ── Speech Support Detection ──────────────────────────────────────────────
  useEffect(() => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SR && window.speechSynthesis) {
      setSpeechSupported(true);
    }
  }, []);

  // ── TTS: Speak AI response ────────────────────────────────────────────────
  const speak = useCallback((text: string) => {
    if (!voiceEnabled || !window.speechSynthesis) return;
    window.speechSynthesis.cancel(); // cancel any ongoing speech
    // Strip markdown for cleaner speech
    const clean = text
      .replace(/\*\*(.+?)\*\*/g, '$1')
      .replace(/\*(.+?)\*/g, '$1')
      .replace(/#{1,3}\s/g, '')
      .replace(/^[-*]\s/gm, '')
      .replace(/^\d+\.\s/gm, '');
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = 'en-KE'; // Kenyan English if available
    utterance.rate = 0.95;
    utterance.pitch = 1.0;
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utterance);
  }, [voiceEnabled]);

  // ── STT: Start listening ──────────────────────────────────────────────────
  const startListening = useCallback(() => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) return;

    // Stop any ongoing speech before listening
    window.speechSynthesis.cancel();

    const recognition = new SR();
    recognitionRef.current = recognition;
    recognition.lang = 'en-KE';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setIsListening(true);
      setVoiceMode(true); // Enter voice mode when listening starts
    };

    recognition.onresult = (event: { results: { [key: number]: { [key: number]: { transcript: string } } } }) => {
      const transcript = event.results[0][0].transcript;
      setIsListening(false);
      sendMessageRef.current(transcript); // Auto-send using latest state
    };

    recognition.onerror = (event: { error: string }) => {
      console.error('Speech recognition error:', event.error);
      setIsListening(false);
      if (event.error !== 'no-speech') {
        toast.error('Could not hear you. Please try again.');
        setVoiceMode(false);
      }
    };

    recognition.onend = () => setIsListening(false);

    try {
      recognition.start();
    } catch (e) {
      // Ignore start errors if already started
    }
  }, []);

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop();
    setIsListening(false);
  }, []);

  const toggleVoiceMode = () => {
    if (voiceMode) {
      setVoiceMode(false);
      stopListening();
      window.speechSynthesis.cancel();
    } else {
      startListening();
    }
  };

  const toggleVoice = () => {
    if (isSpeaking) window.speechSynthesis.cancel();
    setVoiceEnabled(v => !v);
  };

  // ── Scroll & Tooltip ──────────────────────────────────────────────────────
  const scrollToBottom = () => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });

  useEffect(() => { scrollToBottom(); }, [messages, isLoading]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (!isOpen && messages.length === 0) setShowTooltip(true);
    }, 3000);
    return () => clearTimeout(timer);
  }, [isOpen, messages.length]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      window.speechSynthesis?.cancel();
    };
  }, []);

  // ── Send message ──────────────────────────────────────────────────────────
  const sendMessage = async (textToSend: string) => {
    const text = textToSend.trim();
    if (!text || isLoading) return;

    const userMessage: ChatMessage = { role: 'user', content: text };
    const updatedMessages = [...messages, userMessage];

    setInput('');
    setMessages(updatedMessages);
    setIsLoading(true);

    // Get browser geolocation for accurate nearby search
    let browserLocation: { lat: number; lng: number } | null = null;
    try {
      if (navigator.geolocation) {
        browserLocation = await new Promise((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
            () => resolve(null),
            { timeout: 4000, maximumAge: 300000 }
          );
        });
      }
    } catch {
      // location unavailable — backend will fall back to profile location
    }

    let activeToken: string | null = token ?? null;
    if (!activeToken && typeof window !== 'undefined') {
      try {
        const authStorage = window.localStorage.getItem('sokomtaa-auth-storage');
        if (authStorage) {
          const parsed = JSON.parse(authStorage);
          if (typeof parsed?.state?.token === 'string' && parsed.state.token.trim()) {
            activeToken = parsed.state.token.trim();
          }
        }
      } catch {
        // ignore storage parse error
      }
      if (!activeToken) {
        const rawTok = window.localStorage.getItem('sokomtaa_token');
        if (rawTok && rawTok.trim()) activeToken = rawTok.trim();
      }
    }

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (activeToken) headers.Authorization = `Bearer ${activeToken}`;

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          messages: updatedMessages.map(({ role, content }) => ({ role, content })),
          token: activeToken,
          role: user?.role ?? null,
          location: browserLocation,
          cartItems: cartItems.map((item) => ({
            id: item.id,
            name: item.name,
            price: item.active_price ?? item.price,
            unit: item.unit,
            cartQuantity: item.cartQuantity,
            quantity: item.cartQuantity,
            trader_id: item.trader_id,
            market_id: (item as any).market_id ?? item.trader?.market_id,
          })),
        }),
      });

      const data = await res.json();

      if (!res.ok || data.error) throw new Error(data.error || 'Request failed');

      const returnedActions: ChatAction[] = Array.isArray(data.actions) ? data.actions : [];
      const returnedSuggestions: string[] = Array.isArray(data.suggestions) ? data.suggestions : [];

      const aiMessage: ChatMessage = {
        role: 'assistant',
        content: data.response,
        actions: returnedActions,
        suggestions: returnedSuggestions,
      };
      setMessages(prev => [...prev, aiMessage]);

      // Make the assistant's own writes visible in the UI (cart badge, orders).
      applyActions(returnedActions);

      // Speak the response if voice is enabled or we are in voice mode
      if (voiceEnabled || voiceMode) {
        speak(data.response);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Soko AI is currently offline.';
      toast.error(msg);
      setMessages(prev => [
        ...prev,
        { role: 'assistant', content: 'Pole sana! I am having some technical difficulties. Please try again shortly.' },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  sendMessageRef.current = sendMessage;

  const handleSend = () => sendMessage(input);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <>
      {/* Spinning FAB */}
      <div className="fixed bottom-24 right-4 md:right-6 z-40 flex items-center gap-3">
        <AnimatePresence>
          {showTooltip && !isOpen && (
            <motion.div
              initial={{ opacity: 0, x: 20, scale: 0.9 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 10, scale: 0.9 }}
              className="bg-white px-4 py-2 rounded-2xl shadow-xl border border-brand-100 flex items-center gap-2 cursor-pointer relative"
              onClick={() => { setShowTooltip(false); setIsOpen(true); }}
            >
              <span className="text-[11px] font-black text-brand-700 uppercase tracking-widest">Need Help?</span>
              <div className="w-2 h-2 rounded-full bg-brand-500 animate-pulse" />
              <div className="absolute top-1/2 -right-1.5 -translate-y-1/2 border-t-[6px] border-t-transparent border-b-[6px] border-b-transparent border-l-[6px] border-l-white" />
            </motion.div>
          )}
        </AnimatePresence>

        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => { setShowTooltip(false); setIsOpen(true); }}
          className="w-12 h-12 md:w-14 md:h-14 bg-brand-600 text-white rounded-full shadow-2xl flex items-center justify-center border-4 border-white/20 backdrop-blur-sm"
          aria-label="Open AI Assistant"
        >
          <BrainCircuit size={24} />
        </motion.button>
      </div>

      {/* Right-side Drawer */}
      <AnimatePresence>
        {isOpen && (
          <div className="fixed inset-0 z-50 flex justify-end pointer-events-none">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsOpen(false)}
              className="absolute inset-0 bg-black/20 backdrop-blur-sm pointer-events-auto"
            />

            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="w-full md:w-[400px] h-[100dvh] bg-white shadow-2xl overflow-hidden flex flex-col pointer-events-auto relative z-10 border-l border-gray-100"
            >
              {/* Header */}
              <div className="p-5 bg-brand-600 text-white flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 bg-white/20 rounded-xl flex items-center justify-center">
                    <BrainCircuit size={20} />
                  </div>
                  <div>
                    <h3 className="font-black text-sm uppercase tracking-widest">Soko AI</h3>
                    <p className="text-[10px] text-white/70 font-bold uppercase tracking-wider flex items-center gap-1">
                      {isListening ? (
                        <><span className="w-1.5 h-1.5 bg-red-400 rounded-full animate-pulse inline-block" /> Listening...</>
                      ) : isSpeaking ? (
                        <><span className="w-1.5 h-1.5 bg-amber-400 rounded-full animate-pulse inline-block" /> Speaking...</>
                      ) : isLoading ? (
                        <span className="flex items-center gap-0.5">
                          Typing
                          <span className="inline-flex gap-[3px] ml-0.5">
                            <span className="w-1 h-1 bg-white/70 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                            <span className="w-1 h-1 bg-white/70 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                            <span className="w-1 h-1 bg-white/70 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                          </span>
                        </span>
                      ) : (
                        <><span className="w-1.5 h-1.5 bg-green-400 rounded-full inline-block" /> Online</>
                      )}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {/* Clear chat */}
                  {messages.length > 0 && (
                    <button
                      onClick={handleClearChat}
                      className="w-9 h-9 bg-white/10 hover:bg-white/20 rounded-xl flex items-center justify-center transition-colors"
                      aria-label="Clear chat"
                      title="Clear chat"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                  {/* Voice output toggle */}
                  {speechSupported && (
                    <button
                      onClick={toggleVoice}
                      className="w-9 h-9 bg-white/10 hover:bg-white/20 rounded-xl flex items-center justify-center transition-colors"
                      aria-label={voiceEnabled ? 'Mute AI voice' : 'Enable AI voice'}
                      title={voiceEnabled ? 'Mute voice' : 'Enable voice'}
                    >
                      {voiceEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
                    </button>
                  )}
                  <button
                    onClick={() => setIsOpen(false)}
                    className="w-9 h-9 bg-white/10 hover:bg-white/20 rounded-xl flex items-center justify-center transition-colors"
                    aria-label="Close assistant"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {/* Messages Area */}
              <div className="flex-1 overflow-y-auto p-5 space-y-4 no-scrollbar bg-neutral-50/50 relative">
                {/* Voice Mode Overlay */}
                <AnimatePresence>
                  {voiceMode && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 1.05 }}
                      className="absolute inset-0 z-20 bg-brand-900 flex flex-col items-center justify-center p-6 text-center"
                    >
                      <button
                        onClick={toggleVoiceMode}
                        className="absolute top-4 right-4 w-10 h-10 bg-white/10 hover:bg-white/20 rounded-full flex items-center justify-center text-white backdrop-blur-md transition-colors"
                      >
                        <X size={20} />
                      </button>

                      <div className="relative mb-8">
                        {/* Ripples */}
                        {(isListening || isSpeaking) && (
                          <>
                            <div className="absolute inset-0 bg-brand-500 rounded-full animate-ping opacity-20" style={{ animationDuration: '3s' }} />
                            <div className="absolute inset-[-20px] bg-brand-400 rounded-full animate-ping opacity-10" style={{ animationDuration: '3s', animationDelay: '1s' }} />
                          </>
                        )}

                        {/* Central Avatar */}
                        <div className={`w-32 h-32 rounded-full flex items-center justify-center shadow-2xl relative z-10 transition-colors duration-500 ${isListening ? 'bg-red-500' : isSpeaking ? 'bg-amber-500' : 'bg-brand-600'
                          }`}>
                          {isListening ? (
                            <Mic size={50} className="text-white animate-pulse" />
                          ) : isSpeaking ? (
                            <Volume2 size={50} className="text-white animate-bounce" />
                          ) : isLoading ? (
                            <BrainCircuit size={50} className="text-white animate-pulse" />
                          ) : (
                            <BrainCircuit size={50} className="text-white" />
                          )}
                        </div>
                      </div>

                      {/* Status Text */}
                      <h2 className="text-2xl font-black text-white tracking-wide mb-2">
                        {isListening ? 'Listening...' : isSpeaking ? 'Speaking...' : isLoading ? 'Typing...' : 'Ready'}
                      </h2>

                      <p className="text-brand-200 text-sm font-medium max-w-[250px]">
                        {isListening
                          ? 'Go ahead, I am listening to your request.'
                          : isSpeaking
                            ? 'Listen to the response...'
                            : isLoading
                              ? 'Processing your request...'
                              : 'Tap the microphone to speak.'}
                      </p>

                      {/* Manual Trigger */}
                      {!isListening && !isLoading && !isSpeaking && (
                        <button
                          onClick={startListening}
                          className="mt-12 px-8 py-3 bg-white text-brand-900 rounded-full font-bold shadow-xl hover:scale-105 active:scale-95 transition-transform"
                        >
                          Tap to Speak
                        </button>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Normal Chat Messages (Hidden when voice mode is active) */}
                <div className={voiceMode ? 'opacity-0 pointer-events-none' : 'opacity-100'}>
                  {messages.length === 0 && (
                    <div className="text-center py-8 space-y-4">
                      <div className="w-14 h-14 bg-brand-50 text-brand-600 rounded-2xl flex items-center justify-center mx-auto">
                        <MessagesSquare size={28} />
                      </div>
                      <div className="space-y-1.5 px-2">
                        <p className="font-black text-green-950">Habari, {user?.name?.split(' ')[0] || 'rafiki'}!</p>
                        <p className="text-xs text-text-secondary font-medium leading-relaxed">
                          {getRoleGreetingSubtitle(user?.role, speechSupported)}
                        </p>
                      </div>
                      <div className="flex flex-wrap justify-center gap-2 pt-2">
                        {getRoleStarterChips(user?.role).map((tip) => (
                          <button
                            key={tip}
                            onClick={() => sendMessage(tip)}
                            className="px-3.5 py-2 bg-white border border-gray-200 rounded-full text-[11px] font-bold text-brand-700 shadow-sm hover:border-brand-500 active:scale-95 transition-all"
                          >
                            {tip}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {messages.map((msg, i) => {
                    const interactiveActions = (msg.actions ?? []).filter(
                      (a) =>
                        a.type === 'login_required' ||
                        a.type === 'open_cart' ||
                        a.type === 'navigate' ||
                        a.type === 'suggestion'
                    );
                    const isLatestAssistant =
                      msg.role === 'assistant' && i === messages.length - 1 && !isLoading;

                    return (
                      <div key={i} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'} mb-4`}>
                        <div className={`max-w-[88%] p-4 rounded-2xl shadow-sm ${msg.role === 'user'
                          ? 'bg-brand-600 text-white text-sm font-medium rounded-tr-none'
                          : 'bg-white rounded-tl-none border border-gray-100'
                          }`}>
                          {msg.role === 'assistant'
                            ? <AiMessageRenderer text={msg.content} />
                            : msg.content
                          }

                          {msg.role === 'assistant' && interactiveActions.length > 0 && (
                            <div className="mt-3 pt-3 border-t border-gray-100 flex flex-wrap gap-2">
                              {interactiveActions.map((action, idx) => {
                                if (action.type === 'login_required') {
                                  return (
                                    <button
                                      key={idx}
                                      onClick={() => handleActionClick(action)}
                                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-600 text-white text-xs font-bold shadow-sm hover:bg-brand-700 active:scale-95 transition-all"
                                    >
                                      <LogIn size={14} />
                                      Log In to Continue
                                    </button>
                                  );
                                }
                                if (action.type === 'open_cart') {
                                  return (
                                    <button
                                      key={idx}
                                      onClick={() => handleActionClick(action)}
                                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 text-white text-xs font-bold shadow-sm hover:bg-amber-600 active:scale-95 transition-all"
                                    >
                                      <ShoppingCart size={14} />
                                      {action.label || 'Open Cart & Checkout'}
                                    </button>
                                  );
                                }
                                if (action.type === 'navigate') {
                                  return (
                                    <button
                                      key={idx}
                                      onClick={() => handleActionClick(action)}
                                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-50 text-brand-700 border border-brand-200 text-xs font-bold hover:bg-brand-100 active:scale-95 transition-all"
                                    >
                                      {action.label}
                                      <ArrowRight size={13} />
                                    </button>
                                  );
                                }
                                if (action.type === 'suggestion') {
                                  return (
                                    <button
                                      key={idx}
                                      onClick={() => handleActionClick(action)}
                                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-neutral-100 text-green-900 border border-gray-200 text-xs font-bold hover:bg-neutral-200 active:scale-95 transition-all"
                                    >
                                      <Copy size={13} />
                                      Copy Description
                                    </button>
                                  );
                                }
                                return null;
                              })}
                            </div>
                          )}
                        </div>

                        {isLatestAssistant && msg.suggestions && msg.suggestions.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mt-2 max-w-[92%]">
                            {msg.suggestions.map((sug) => (
                              <button
                                key={sug}
                                onClick={() => sendMessage(sug)}
                                className="px-3 py-1.5 bg-white border border-gray-200 rounded-full text-[11px] font-bold text-brand-700 hover:border-brand-500 active:scale-95 transition-all shadow-sm"
                              >
                                {sug}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {isLoading && (
                    <div className="flex justify-start mb-4">
                      <div className="bg-white px-4 py-3 rounded-2xl rounded-tl-none border border-gray-100 shadow-sm flex items-center gap-1.5">
                        <span
                          className="w-2 h-2 bg-brand-400 rounded-full animate-bounce"
                          style={{ animationDelay: '0ms', animationDuration: '1s' }}
                        />
                        <span
                          className="w-2 h-2 bg-brand-500 rounded-full animate-bounce"
                          style={{ animationDelay: '200ms', animationDuration: '1s' }}
                        />
                        <span
                          className="w-2 h-2 bg-brand-600 rounded-full animate-bounce"
                          style={{ animationDelay: '400ms', animationDuration: '1s' }}
                        />
                      </div>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>
              </div>

              {/* Input */}
              <div className="p-4 bg-white border-t border-gray-100 shrink-0">
                <div className="flex items-center gap-2">
                  {/* Mic button */}
                  {speechSupported && (
                    <motion.button
                      whileTap={{ scale: 0.9 }}
                      onClick={toggleVoiceMode}
                      disabled={isLoading}
                      className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-all ${voiceMode
                        ? 'bg-red-500 text-white shadow-lg shadow-red-200'
                        : 'bg-brand-100 text-brand-600 hover:bg-brand-200'
                        }`}
                      aria-label={voiceMode ? 'Exit voice mode' : 'Enter voice mode'}
                    >
                      {voiceMode ? <X size={18} /> : <Mic size={18} />}
                    </motion.button>
                  )}

                  <div className="relative flex-1">
                    <input
                      type="text"
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={handleKeyDown}
                      placeholder={isListening ? 'Listening...' : 'Tuma ujumbe hapa...'}
                      disabled={isLoading || isListening}
                      className="w-full h-11 pl-4 pr-12 bg-neutral-50 rounded-xl text-sm font-medium focus:ring-4 focus:ring-brand-500/10 focus:bg-white outline-none transition-all disabled:opacity-60 border border-transparent focus:border-brand-200"
                    />
                    <button
                      onClick={handleSend}
                      disabled={!input.trim() || isLoading}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 bg-brand-600 text-white rounded-lg flex items-center justify-center disabled:opacity-40 active:scale-90 transition-all"
                      aria-label="Send message"
                    >
                      {isLoading ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Cart & Niletee na Rider checkout modal triggered by AI action */}
      {isCartOpen && <CartFlow onClose={() => setIsCartOpen(false)} />}
    </>
  );
}
