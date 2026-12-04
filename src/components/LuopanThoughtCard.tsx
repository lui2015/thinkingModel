"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LuopanMeta, LuopanQuote } from "@/lib/luopan-quotes";

const API_QUOTE = "/thinkingModel/api/luopan/quote";
const BATCH = 6;
const MAX_CARDS = 18;
const PARTICLE_COUNT = 14;

/** 六张牌各有细微色差，整组仍是罗胖卡片的暖橙基调 */
const PALETTES = [
  "linear-gradient(145deg,#F6B23C 0%,#D9761F 52%,#8A3B12 100%)",
  "linear-gradient(145deg,#F5A65B 0%,#C25A20 52%,#6B2F16 100%)",
  "linear-gradient(145deg,#E8903A 0%,#B4501C 52%,#632A15 100%)",
  "linear-gradient(145deg,#FFC45C 0%,#DF7A22 52%,#93401A 100%)",
  "linear-gradient(145deg,#F2A24A 0%,#C9631D 52%,#7A3416 100%)",
  "linear-gradient(145deg,#EBA260 0%,#B85A23 52%,#5E2C18 100%)",
];

/** 用种子生成光斑偏移：渲染期保持纯函数，SSR 与客户端结果一致 */
function makeParticles(seed: number) {
  let state = seed * 9301 + 49297;
  const rand = () => {
    state = (state * 9301 + 49297) % 233280;
    return state / 233280;
  };
  return Array.from({ length: PARTICLE_COUNT }).map(() => {
    const angle = rand() * Math.PI * 2;
    const distance = 60 + rand() * 90;
    return {
      px: `${Math.cos(angle) * distance}px`,
      py: `${Math.sin(angle) * distance}px`,
      size: 4 + rand() * 6,
      delay: rand() * 120,
    };
  });
}

function uniqueById(quotes: LuopanQuote[], exclude: Set<string>): LuopanQuote[] {
  const seen = new Set(exclude);
  const result: LuopanQuote[] = [];
  for (const quote of quotes) {
    if (seen.has(quote.id)) continue;
    seen.add(quote.id);
    result.push(quote);
  }
  return result;
}

interface Props {
  initialQuotes: LuopanQuote[];
  fallbackPool: LuopanQuote[];
  meta: LuopanMeta;
}

export default function LuopanThoughtCard({ initialQuotes, fallbackPool, meta }: Props) {
  const [deck, setDeck] = useState<LuopanQuote[]>(initialQuotes);
  const [flipped, setFlipped] = useState<Set<string>>(() => new Set());
  const [dealKey, setDealKey] = useState(0);
  const [burstKey, setBurstKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [noMore, setNoMore] = useState(false);
  const cursorRef = useRef(0);
  const aliveRef = useRef(true);

  useEffect(() => () => {
    aliveRef.current = false;
  }, []);

  const particles = useMemo(() => makeParticles(burstKey), [burstKey]);

  /** 接口不可用时，在服务端预置的跨年份池里循环取牌 */
  const takeFallback = useCallback((count: number, exclude: Set<string>): LuopanQuote[] => {
    if (!fallbackPool.length) return [];
    const result: LuopanQuote[] = [];
    const seen = new Set(exclude);
    for (let guard = 0; guard < fallbackPool.length * 2 && result.length < count; guard += 1) {
      const quote = fallbackPool[cursorRef.current % fallbackPool.length];
      cursorRef.current += 1;
      if (!seen.has(quote.id)) {
        seen.add(quote.id);
        result.push(quote);
      }
    }
    return result;
  }, [fallbackPool]);

  const fetchBatch = useCallback(async (count: number, excludeIds: string[]): Promise<LuopanQuote[]> => {
    try {
      const url = `${API_QUOTE}?count=${count}&exclude=${encodeURIComponent(excludeIds.join(","))}`;
      const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(1800) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { quotes?: LuopanQuote[] };
      if (Array.isArray(data.quotes) && data.quotes.length) return data.quotes;
    } catch {
      // 交给下面的离线兜底池
    }
    return takeFallback(count, new Set(excludeIds));
  }, [takeFallback]);

  const shuffle = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setBurstKey((k) => k + 1);
    const exclude = deck.map((quote) => quote.id);
    const next = await fetchBatch(BATCH, exclude);
    if (!aliveRef.current) return;
    const picked = uniqueById(next, new Set()).slice(0, BATCH);
    setDeck(picked.length ? picked : deck);
    setFlipped(new Set());
    setNoMore(false);
    setDealKey((k) => k + 1);
    setBusy(false);
  }, [busy, deck, fetchBatch]);

  const loadMore = useCallback(async () => {
    if (busy || deck.length >= MAX_CARDS || noMore) return;
    setBusy(true);
    const exclude = deck.map((quote) => quote.id);
    const next = await fetchBatch(BATCH, exclude);
    if (!aliveRef.current) return;
    const additions = uniqueById(next, new Set(exclude));
    if (additions.length) {
      setDeck((prev) => [...prev, ...additions].slice(0, MAX_CARDS));
    } else {
      setNoMore(true);
    }
    setBusy(false);
  }, [busy, deck, fetchBatch, noMore]);

  const toggleFlip = useCallback((id: string) => {
    setFlipped((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  /** 直接改 DOM 样式，避免鼠标移动时整组卡片反复重渲染 */
  const handleTilt = (event: React.PointerEvent<HTMLDivElement>) => {
    const el = event.currentTarget;
    const rect = el.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width - 0.5;
    const py = (event.clientY - rect.top) / rect.height - 0.5;
    el.style.transform = `perspective(900px) rotateX(${(-py * 9).toFixed(2)}deg) rotateY(${(px * 11).toFixed(2)}deg) translateY(-6px)`;
  };

  const resetTilt = (event: React.PointerEvent<HTMLDivElement>) => {
    event.currentTarget.style.transform = "";
  };

  const canLoadMore = deck.length < MAX_CARDS && !noMore;

  return (
    <div
      className="relative overflow-hidden rounded-3xl p-5 sm:p-8 text-white shadow-xl"
      style={{
        background: "linear-gradient(135deg,#2A1408 0%,#3B1D0C 48%,#170C06 100%)",
        boxShadow: "0 24px 50px -22px #C2591A66",
      }}
    >
      <div
        className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full opacity-20 blur-2xl"
        style={{ background: "radial-gradient(circle,#F0A028 0%,transparent 70%)" }}
      />
      <div
        className="pointer-events-none absolute -left-16 bottom-0 h-64 w-64 rounded-full opacity-10 blur-2xl"
        style={{ background: "radial-gradient(circle,#FEE440 0%,transparent 70%)" }}
      />
      <div className="pointer-events-none absolute right-8 top-2 text-[110px] leading-none opacity-[0.06] select-none">
        🎙️
      </div>

      {/* 品牌 / 数量 / 换一组 / 查看全部 */}
      <div className="relative flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 backdrop-blur-sm px-3 py-1 text-xs font-semibold ring-1 ring-white/20">
            <span>🎙️</span>
            <span>罗胖思考 · 60 秒</span>
          </span>
          <span className="text-xs text-white/65 tabular-nums" aria-live="polite">
            一次翻开 {deck.length} 张 · 共 {meta.count} 条
          </span>
          <Link
            href="/luopan"
            title={`查看全部 ${meta.count} 条金句`}
            className="inline-flex items-center gap-1 rounded-full bg-white/15 hover:bg-white/25 ring-1 ring-white/20 px-3 py-1 text-xs font-semibold transition-colors"
          >
            <span>查看全部 {meta.count} 条</span>
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </Link>
        </div>

        <div className="relative shrink-0">
          {burstKey > 0 && (
            <div
              key={`burst-${burstKey}`}
              className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10"
              aria-hidden
            >
              <span
                className="daily-ring absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full"
                style={{ boxShadow: "0 0 0 2px #fff, 0 0 18px 4px #F0A028" }}
              />
              {particles.map((p, i) => (
                <span
                  key={i}
                  className="daily-particle absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
                  style={
                    {
                      width: p.size,
                      height: p.size,
                      background: i % 2 === 0 ? "#fff" : "#FEE440",
                      boxShadow: `0 0 8px ${i % 2 === 0 ? "#fff" : "#FEE440"}`,
                      animationDelay: `${p.delay}ms`,
                      ["--px" as string]: p.px,
                      ["--py" as string]: p.py,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={shuffle}
            disabled={busy}
            aria-label="换一组金句"
            title="换一组金句"
            className="relative z-20 inline-flex items-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 active:scale-95 backdrop-blur-sm ring-1 ring-white/20 px-3 py-1.5 text-xs font-medium transition-all disabled:cursor-not-allowed"
          >
            <svg
              className={`w-3.5 h-3.5 transition-transform ${busy ? "animate-[spin_0.8s_cubic-bezier(.22,1,.36,1)]" : ""}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0A8.003 8.003 0 014.582 15m15.837 0H15"
              />
            </svg>
            <span>换一组</span>
          </button>
        </div>
      </div>

      <p className="relative mb-5 text-xs text-white/60">
        轻点卡片翻面看「一句话看点」· 鼠标悬停会微微倾斜 · 下方还能查看更多
      </p>

      {/* 多张卡组 */}
      <div className="relative grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {deck.map((quote, index) => {
          const isFlipped = flipped.has(quote.id);
          const palette = PALETTES[index % PALETTES.length];
          const faceStyle: React.CSSProperties = {
            backgroundImage: `linear-gradient(180deg, rgba(60,22,0,.02), rgba(40,12,0,.34)), ${palette}`,
          };
          return (
            <div
              key={`${quote.id}-${dealKey}`}
              className="lp-tilt"
              onPointerMove={handleTilt}
              onPointerLeave={resetTilt}
            >
              <div className="lp-deal" style={{ animationDelay: `${(index % 6) * 55}ms` }}>
                <button
                  type="button"
                  className={`lp-card ${isFlipped ? "lp-flipped" : ""}`}
                  aria-pressed={isFlipped}
                  aria-label={`第 ${quote.no} 条金句：${quote.title}，${isFlipped ? "已翻面" : "点击翻面看一句话看点"}`}
                  onClick={() => toggleFlip(quote.id)}
                >
                  <div className="lp-inner">
                    <div className="lp-face lp-front" style={faceStyle}>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-white/80 tabular-nums">
                        <span>第 {quote.no} / {meta.count} 条</span>
                        <span>{quote.dateLabel}</span>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                        <span className="rounded-full bg-white/20 px-2 py-0.5 font-medium ring-1 ring-white/20"># {quote.topic}</span>
                        <span className="rounded-full bg-white/10 px-2 py-0.5 ring-1 ring-white/20">{quote.year} 年 · 60″</span>
                      </div>
                      <h3 className="mt-3 text-lg font-extrabold leading-snug line-clamp-2">{quote.title}</h3>
                      <p className="mt-2 text-xs leading-relaxed text-white/90 line-clamp-3 whitespace-pre-line">
                        &ldquo;{quote.text}&rdquo;
                      </p>
                      <div className="mt-auto pt-3 flex items-center justify-between gap-2 text-[11px] text-white/75">
                        <span className="truncate">{quote.tags.slice(0, 2).map((tag) => `#${tag}`).join(" ")}</span>
                        <span className="shrink-0">轻点翻面 ↻</span>
                      </div>
                    </div>

                    <div className="lp-face lp-back" style={faceStyle}>
                      <div className="text-[11px] uppercase tracking-[0.15em] text-white/75 font-semibold">
                        一句话看点
                      </div>
                      <p className="mt-2 text-sm font-semibold leading-relaxed line-clamp-3">{quote.highlight}</p>
                      <div className="my-3 h-px bg-white/25" />
                      <div className="text-[11px] uppercase tracking-[0.15em] text-white/75 font-semibold">
                        金句原文 · 未改写
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-white/90 line-clamp-5 whitespace-pre-line">
                        {quote.text}
                      </p>
                      <div className="mt-auto pt-2 text-[11px] text-white/75">再点一次返回正面 ↺</div>
                    </div>
                  </div>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* 来源 / 查看更多 */}
      <div className="relative mt-6 flex flex-wrap items-end justify-between gap-4">
        <p className="text-xs text-white/70 leading-relaxed flex-1 min-w-[12rem]">
          摘自 2012–2022 罗胖 60 秒语音记录 · 共 {meta.count} 条 / {meta.totalChars} 字 · 正文与年月取自原表
        </p>
        <div className="flex items-center gap-3 shrink-0">
          {canLoadMore && (
            <button
              type="button"
              onClick={loadMore}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 ring-1 ring-white/20 px-4 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed"
            >
              <span>查看更多卡片（{deck.length}/{MAX_CARDS}）</span>
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 5v14m0 0l-6-6m6 6l6-6" />
              </svg>
            </button>
          )}
          <Link
            href="/luopan"
            className="text-xs font-medium text-white/85 hover:text-white underline underline-offset-4"
          >
            浏览全部 {meta.count} 条 →
          </Link>
        </div>
      </div>
    </div>
  );
}
