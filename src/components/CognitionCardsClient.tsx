"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  CARD_STORAGE_KEY,
  MAX_CUSTOM_CARDS,
  MAX_UPLOAD_BYTES,
  TEXT_EXAMPLE,
  draftToCard,
  getPalette,
  insightPalettes,
  paletteStyle,
  parseCardSource,
  splitTitle,
  type InsightCard,
} from "@/lib/insight-cards";
import { captureCardPng } from "@/lib/capture-card";

interface CategoryOption {
  id: string;
  name: string;
  icon: string;
}

interface Props {
  cards: InsightCard[];
  categories: CategoryOption[];
  embedded?: boolean;
  wide?: boolean;
}

type DeckSource = "library" | "mine";
type Tab = "form" | "paste" | "file";
interface Notice {
  type: "ok" | "error";
  text: string;
}

const emptyForm = {
  topic: "",
  title: "",
  highlight: "",
  plain: "",
  howto: "",
  source: "",
  paletteId: "amber",
};

/* 自定义卡片存 localStorage：用外部 store，避免 hydration 不一致与 effect 里的 setState */
const EMPTY_CARDS: InsightCard[] = [];
const customListeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedCards: InsightCard[] = EMPTY_CARDS;
let memoryCards: InsightCard[] = EMPTY_CARDS;

function readCustomCards(): InsightCard[] {
  let raw: string | null;
  try {
    raw = localStorage.getItem(CARD_STORAGE_KEY);
  } catch {
    return memoryCards;
  }
  if (raw === cachedRaw) return cachedCards;
  cachedRaw = raw;
  if (!raw) {
    cachedCards = EMPTY_CARDS;
    return cachedCards;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    cachedCards = Array.isArray(parsed)
      ? parsed
        .map((item, i) => draftToCard(item, i))
        .filter((c): c is InsightCard => c !== null)
        .slice(0, MAX_CUSTOM_CARDS)
      : EMPTY_CARDS;
  } catch {
    cachedCards = EMPTY_CARDS;
  }
  return cachedCards;
}

function subscribeCustom(callback: () => void) {
  customListeners.add(callback);
  return () => { customListeners.delete(callback); };
}

function saveCustomCards(list: InsightCard[]) {
  memoryCards = list;
  cachedRaw = undefined;
  try {
    localStorage.setItem(CARD_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // 隐私模式下无法写入，用内存兜底
  }
  customListeners.forEach((cb) => cb());
}

function CardFront({
  card,
  index,
  total,
}: {
  card: InsightCard;
  index: number;
  total: number;
}) {
  const parts = splitTitle(card.title, card.highlight);
  return (
    <div className="ic-face ic-front" style={paletteStyle(card.paletteId)}>
      <span className="ic-deco ic-deco-a" />
      <span className="ic-deco ic-deco-b" />
      <span className="ic-deco ic-deco-arc" />
      <span className="ic-deco ic-deco-c" />
      <span className="ic-watermark" aria-hidden="true">INSIGHT</span>
      <span className="ic-frame" aria-hidden="true" />

      <div className="ic-inner">
        <header className="ic-head">
          <div className="ic-brand">
            <span className="ic-brand-bar" />
            <div>
              <div className="ic-brand-cn">认知卡片</div>
              <div className="ic-brand-en">DAILY INSIGHT</div>
            </div>
          </div>
          <span className="ic-ring" aria-hidden="true" />
        </header>

        <div className="ic-topic">{card.topic}</div>
        <div className="ic-quote" aria-hidden="true">&ldquo;</div>
        <h2 className="ic-title">
          {parts.head}
          <em>{parts.focus}</em>
          {parts.tail}
        </h2>
        <div className="ic-rule" aria-hidden="true"><span /><i /></div>

        <section className="ic-section">
          <h3 className="ic-label"><span />— 大白话</h3>
          <p className="ic-plain">{card.plain}</p>
        </section>

        {card.howto && (
          <div className="ic-tipbox">
            <span className="ic-tip-badge">TIP</span>
            <div className="ic-tip-label">— 怎么用</div>
            <p className="ic-tip-text">{card.howto}</p>
          </div>
        )}

        <div className="ic-page">{String(index + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}</div>
        <footer className="ic-foot">
          <span>by {card.source}</span>
          <span className="ic-dots" aria-hidden="true"><i /><i /><i /></span>
        </footer>
      </div>
    </div>
  );
}

function CardBack({ card }: { card: InsightCard }) {
  return (
    <div className="ic-face ic-back" style={paletteStyle(card.paletteId)}>
      <span className="ic-back-glow" />
      <div className="ic-inner ic-back-inner">
        <header className="ic-back-head">
          <div>
            <div className="ic-brand-cn">模型解读</div>
            <div className="ic-brand-en">THE DETAIL</div>
          </div>
          <span className="ic-back-num">{card.origin === "custom" ? "MY CARD" : "MODEL"}</span>
        </header>

        <div className="ic-back-hero">
          <span className="ic-back-icon">{card.icon}</span>
          <div>
            <h3>{card.modelTitle ?? card.title}</h3>
            <p>{card.subtitle}</p>
          </div>
        </div>

        <div className="ic-back-block">
          <div className="ic-back-label">💡 核心洞察</div>
          <p>{card.detail}</p>
        </div>

        {card.scenes.length > 0 && (
          <div className="ic-back-block">
            <div className="ic-back-label">📌 适用场景</div>
            <ul>{card.scenes.map((s, i) => <li key={i}>{s}</li>)}</ul>
          </div>
        )}
        {card.steps.length > 0 && (
          <div className="ic-back-block">
            <div className="ic-back-label">🪜 实操步骤</div>
            <ul>{card.steps.map((s, i) => <li key={i}>{s}</li>)}</ul>
          </div>
        )}
        {card.pitfalls.length > 0 && (
          <div className="ic-back-block">
            <div className="ic-back-label">⚡ 常见误区</div>
            <ul>{card.pitfalls.map((s, i) => <li key={i}>{s}</li>)}</ul>
          </div>
        )}

        {card.modelSlug && (
          <Link
            href={`/models/${card.modelSlug}`}
            className="ic-back-link"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
          >
            查看完整模型 →
          </Link>
        )}
        <footer className="ic-back-foot">双击翻回正面 · 滚轮 / 拖动换卡 · 单击收起</footer>
      </div>
    </div>
  );
}

/** 扇形两侧露出的牌：扑克牌式角标 + 精简信息 */
function FanSideFace({ card, rank }: { card: InsightCard; rank: number }) {
  return (
    <div className="ic-face ic-side" style={paletteStyle(card.paletteId)}>
      <span className="ic-deco ic-deco-a" />
      <span className="ic-deco ic-deco-c" />
      <span className="ic-side-frame" aria-hidden="true" />
      <div className="ic-corner ic-corner-tl" aria-hidden="true">
        <b>{String(rank).padStart(2, "0")}</b><span>✦</span>
      </div>
      <div className="ic-corner ic-corner-br" aria-hidden="true">
        <b>{String(rank).padStart(2, "0")}</b><span>✦</span>
      </div>
      <div className="ic-side-body">
        <div className="ic-side-brand">认知卡片 <small>DAILY INSIGHT</small></div>
        <span className="ic-side-icon">{card.icon}</span>
        <div className="ic-side-topic">{card.topic}</div>
        <h3 className="ic-side-title">{card.title}</h3>
        <div className="ic-side-rule" />
        <span className="ic-side-suit" aria-hidden="true">✦</span>
      </div>
    </div>
  );
}

export default function CognitionCardsClient({ cards, categories, embedded = false, wide = false }: Props) {
  const Heading = embedded ? "h2" : "h1";
  const custom = useSyncExternalStore(subscribeCustom, readCustomCards, () => EMPTY_CARDS);
  const [source, setSource] = useState<DeckSource>("library");
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [introOpen, setIntroOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [shufflePhase, setShufflePhase] = useState<null | "gather" | "split" | "riffle" | "land" | "deal">(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("form");
  const [form, setForm] = useState(emptyForm);
  const [paste, setPaste] = useState("");
  const [fileName, setFileName] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [saving, setSaving] = useState(false);

  const lock = useRef(false);
  const timers = useRef<number[]>([]);
  const deckRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef<HTMLDivElement>(null);
  const zoomCardRef = useRef<HTMLDivElement>(null);
  const exportRef = useRef<HTMLDivElement>(null);
  const dragStart = useRef<{ x: number; id: number } | null>(null);
  const dragMoved = useRef(false);
  const clickTimer = useRef<number | null>(null);
  const wheelAccum = useRef(0);
  const wheelLastAt = useRef(0);
  const wheelCooldown = useRef(0);
  /** 当前指针是否在中间大卡片上：空白区域和侧牌上的滚轮不再切牌 */
  const hoveringActive = useRef(false);

  /** 单击动作延后执行，给双击留出判定窗口；双击时取消耗时任务，避免放大与翻面同时发生 */
  const cancelClick = useCallback(() => {
    if (clickTimer.current !== null) {
      window.clearTimeout(clickTimer.current);
      clickTimer.current = null;
    }
  }, []);

  const scheduleClick = useCallback((fn: () => void) => {
    cancelClick();
    clickTimer.current = window.setTimeout(() => {
      clickTimer.current = null;
      fn();
    }, 260);
  }, [cancelClick]);

  useEffect(() => () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    if (clickTimer.current !== null) window.clearTimeout(clickTimer.current);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 3600);
    return () => window.clearTimeout(t);
  }, [notice]);

  const deck = useMemo(() => {
    const base = source === "mine"
      ? custom
      : cards.filter((c) => category === "all" || c.category === category);
    const q = query.trim().toLowerCase();
    if (!q) return base;
    return base.filter((c) =>
      `${c.title} ${c.topic} ${c.plain} ${c.modelTitle ?? ""}`.toLowerCase().includes(q)
    );
  }, [cards, category, custom, query, source]);

  const safeIndex = deck.length ? ((index % deck.length) + deck.length) % deck.length : 0;
  const current = deck[safeIndex];
  const accent = getPalette(current?.paletteId ?? "amber");
  /** 卡片被删除 / 筛选后为空时不展示放大层，避免锁住页面滚动 */
  const showingZoom = zoomed && Boolean(current);

  /**
   * 以当前牌为中心，左右各展开 3 张。
   * 牌够多时两侧再各藏 1 张：切牌时沿弧线淡入淡出，而不是在边缘直接卸载，避免留下残影。
   */
  const fanCards = useMemo(() => {
    if (!deck.length) return [] as { offset: number; card: InsightCard; edge: boolean }[];
    const visible = Math.min(3, Math.floor((deck.length - 1) / 2));
    const span = deck.length >= visible * 2 + 3 ? visible + 1 : visible;
    const out: { offset: number; card: InsightCard; edge: boolean }[] = [];
    for (let offset = -span; offset <= span; offset++) {
      out.push({
        offset,
        card: deck[(safeIndex + offset + deck.length) % deck.length],
        edge: Math.abs(offset) > visible,
      });
    }
    return out;
  }, [deck, safeIndex]);

  /** 筛选条件变化时，回到第一张并中断正在进行的换牌动画 */
  const resetDeck = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    lock.current = false;
    cancelClick();
    setShufflePhase(null);
    setZoomed(false);
    setFlipped(false);
    setIndex(0);
  };

  const addCards = (incoming: InsightCard[]) => {
    if (!incoming.length) return;
    const room = MAX_CUSTOM_CARDS - custom.length;
    if (room <= 0) {
      setNotice({ type: "error", text: `最多保存 ${MAX_CUSTOM_CARDS} 张，请先删除一些卡片` });
      return;
    }
    const added = incoming.slice(0, room);
    saveCustomCards([...added, ...custom]);
    resetDeck();
    setSource("mine");
    setCategory("all");
    setQuery("");
    setPanelOpen(false);
    setNotice({
      type: "ok",
      text: `已生成 ${added.length} 张卡片${incoming.length > room ? `（上限 ${MAX_CUSTOM_CARDS} 张）` : ""}，开始翻阅吧`,
    });
  };

  /** 换牌：同一批牌沿弧线重排，边缘牌淡入淡出，不在移动中途拆掉合成层 */
  const goTo = useCallback((target: number) => {
    if (lock.current) return;
    cancelClick();
    lock.current = true;
    setFlipped(false);
    setIndex(target);
    timers.current.push(window.setTimeout(() => { lock.current = false; }, 280));
  }, [cancelClick]);

  const go = useCallback((dir: 1 | -1) => {
    if (deck.length < 2) return;
    goTo((safeIndex + dir + deck.length) % deck.length);
  }, [deck.length, goTo, safeIndex]);

  /** 洗牌：收拢成一叠 → 左右拆开 → 交错落下 → 再扇开到新的一张 */
  const shuffle = useCallback(() => {
    if (deck.length < 2 || lock.current) return;
    let next = safeIndex;
    while (next === safeIndex) next = Math.floor(Math.random() * deck.length);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      goTo(next);
      return;
    }
    cancelClick();
    setZoomed(false);
    setFlipped(false);
    lock.current = true;
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    const at = (ms: number, fn: () => void) => {
      timers.current.push(window.setTimeout(fn, ms));
    };
    setShufflePhase("gather");
    at(300, () => setIndex(next));
    at(380, () => setShufflePhase("split"));
    at(700, () => setShufflePhase("riffle"));
    at(1080, () => setShufflePhase("land"));
    at(1560, () => setShufflePhase("deal"));
    at(2140, () => {
      setShufflePhase(null);
      lock.current = false;
    });
  }, [cancelClick, deck.length, goTo, safeIndex]);

  const toggleFlip = useCallback(() => {
    if (!lock.current) setFlipped((f) => !f);
  }, []);

  const closeZoom = useCallback(() => {
    cancelClick();
    setZoomed(false);
  }, [cancelClick]);

  /** 把当前看到的这一面导出成 1080×1920 的图片。用离屏节点，避开放大层的 3D 翻面 */
  const downloadCard = useCallback(async () => {
    const node = exportRef.current;
    if (!node || !current || saving) return;
    setSaving(true);
    try {
      const dataUrl = await captureCardPng(node);
      const safeName = current.title.replace(/[\\/:*?"<>|\s]+/g, "").slice(0, 24) || "card";
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `认知卡片-${String(safeIndex + 1).padStart(2, "0")}-${safeName}${flipped ? "-解读" : ""}.png`;
      a.click();
    } catch {
      setNotice({ type: "error", text: "卡片导出失败，请再试一次" });
    } finally {
      setSaving(false);
    }
  }, [current, flipped, safeIndex, saving]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPanelOpen(false);
        closeZoom();
        return;
      }
      if (panelOpen) return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      const typing = target?.closest("input, textarea, select, [contenteditable]");
      if (typing) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        go(1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        go(-1);
      } else if (e.key === " " && !target?.closest("button, a")) {
        e.preventDefault();
        toggleFlip();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeZoom, go, panelOpen, toggleFlip]);

  /** 滚轮 / 触控板横滑切牌：React 的 onWheel 是被动监听，这里用原生监听才能阻止页面滚动 */
  useEffect(() => {
    const nodes = [stageRef.current, zoomRef.current].filter(
      (n): n is HTMLDivElement => n !== null
    );
    if (!nodes.length) return;
    const onWheel = (e: WheelEvent) => {
      if (panelOpen || deck.length < 2 || !current) return;
      const inFan = stageRef.current?.contains(e.target as Node) ?? false;
      if (inFan && !hoveringActive.current) return;
      const dominant = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      const delta = dominant * unit;
      if (!delta) return;
      e.preventDefault();
      const now = performance.now();
      if (now - wheelLastAt.current > 220) wheelAccum.current = 0;
      wheelLastAt.current = now;
      if (now < wheelCooldown.current) {
        wheelAccum.current = 0;
        return;
      }
      wheelAccum.current += delta;
      if (Math.abs(wheelAccum.current) < 36) return;
      const dir: 1 | -1 = wheelAccum.current > 0 ? 1 : -1;
      wheelAccum.current = 0;
      wheelCooldown.current = now + 340;
      cancelClick();
      go(dir);
    };
    nodes.forEach((n) => n.addEventListener("wheel", onWheel, { passive: false }));
    return () => nodes.forEach((n) => n.removeEventListener("wheel", onWheel));
  }, [cancelClick, current, deck.length, go, panelOpen, showingZoom]);

  useEffect(() => {
    if (!showingZoom) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    zoomCardRef.current?.focus({ preventScroll: true });
    return () => { document.body.style.overflow = previous; };
  }, [showingZoom]);

  const setDeckVar = (name: string, value: string) => {
    deckRef.current?.style.setProperty(name, value);
  };

  const releaseDrag = () => {
    dragStart.current = null;
    setDeckVar("--drag-x", "0px");
  };

  /** 滑动已经交给牌阵本身时，拖拽位移立刻归零，避免两段位移动画叠在一起发虚 */
  const snapDrag = () => {
    const node = deckRef.current;
    if (node) node.style.transition = "none";
    setDeckVar("--drag-x", "0px");
    if (node) {
      requestAnimationFrame(() => {
        if (deckRef.current) deckRef.current.style.transition = "";
      });
    }
  };

  const onFanPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lock.current) return;
    if ((e.target as HTMLElement).closest("a, button")) return;
    if (!(e.target as HTMLElement).closest(".ic-fan-card.is-active")) return;
    dragStart.current = { x: e.clientX, id: e.pointerId };
    dragMoved.current = false;
  };

  const onFanPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = dragStart.current;
    if (!start || start.id !== e.pointerId) return;
    const dx = e.clientX - start.x;
    if (Math.abs(dx) > 6) dragMoved.current = true;
    setDeckVar("--drag-x", `${Math.max(-110, Math.min(110, dx * 0.32)).toFixed(1)}px`);
  };

  const onFanPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = dragStart.current;
    dragStart.current = null;
    setDeckVar("--drag-x", "0px");
    if (!start || start.id !== e.pointerId) return;
    const dx = e.clientX - start.x;
    if (Math.abs(dx) > 64) {
      snapDrag();
      go(dx < 0 ? 1 : -1);
    }
    if (dragMoved.current) {
      window.setTimeout(() => { dragMoved.current = false; }, 0);
    }
  };

  const onFanPointerLeave = () => {
    releaseDrag();
    dragMoved.current = false;
    hoveringActive.current = false;
  };

  const submitForm = (e: React.FormEvent) => {
    e.preventDefault();
    const card = draftToCard(form, custom.length);
    if (!card) {
      setNotice({ type: "error", text: "请至少填写「标题」和「大白话 / 怎么用」" });
      return;
    }
    addCards([card]);
    setForm(emptyForm);
  };

  const submitPaste = () => {
    const result = parseCardSource("paste.txt", paste);
    if (result.error) {
      setNotice({ type: "error", text: result.error });
      return;
    }
    addCards(result.cards);
    setPaste("");
  };

  const handleFile = async (file?: File) => {
    if (!file) return;
    const ext = file.name.toLowerCase().split(".").pop() ?? "";
    if (!["txt", "md", "csv", "json"].includes(ext)) {
      setNotice({ type: "error", text: "仅支持 .txt / .md / .csv / .json 文件" });
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setNotice({ type: "error", text: "文件不能超过 1 MB" });
      return;
    }
    const text = await file.text();
    setFileName(`${file.name} · ${(file.size / 1024).toFixed(1)} KB`);
    const result = parseCardSource(file.name, text);
    if (result.error) {
      setNotice({ type: "error", text: result.error });
      return;
    }
    if (result.warning) setNotice({ type: "ok", text: result.warning });
    addCards(result.cards);
  };

  const inputClass = "w-full rounded-lg border border-border bg-surface-alt px-3 py-2 text-sm text-text placeholder:text-text-light focus:outline-none focus:ring-2 focus:ring-primary/40";
  const labelClass = "block text-xs font-semibold text-text-secondary mb-1.5";

  return (
    <>
      <section
        className="relative overflow-hidden border-b border-border"
        style={{ background: "linear-gradient(to bottom, var(--hero-from), var(--hero-via) 60%, var(--hero-to))" }}
      >
        <div className={`${wide ? "max-w-7xl" : "max-w-6xl"} mx-auto px-4 sm:px-6 lg:px-8 ${introOpen ? "pt-10 pb-7" : "py-3"}`}>
          {!introOpen ? (
            <button
              type="button"
              onClick={() => { setIntroOpen(true); setFiltersOpen(true); }}
              aria-expanded={false}
              className="group flex w-full items-center justify-between gap-4 rounded-2xl border border-border bg-card/80 px-4 py-3 text-left shadow-sm backdrop-blur transition-all hover:border-primary/40 hover:shadow-md"
            >
              <span className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-lg text-primary">✦</span>
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-text">认知卡片</span>
                  <span className="block truncate text-xs text-text-light">
                    把 {cards.length} 个思维模型翻成随手刷的洞察卡 · 点击展开
                  </span>
                </span>
              </span>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-surface-alt px-3 py-1.5 text-xs font-medium text-text-secondary transition-colors group-hover:text-text">
                展开
                <svg className="h-3.5 w-3.5 transition-transform group-hover:translate-y-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 9l6 6 6-6" />
                </svg>
              </span>
            </button>
          ) : (
            <>
              <div className="mb-4 flex justify-end">
                <button
                  type="button"
                  onClick={() => setIntroOpen(false)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-text-secondary hover:text-text hover:border-primary/40 transition-colors"
                >
                  收起
                  <svg className="h-3.5 w-3.5 rotate-180" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 9l6 6 6-6" />
                  </svg>
                </button>
              </div>
              <div className="flex flex-wrap items-start justify-between gap-5">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 text-primary px-3 py-1 text-xs font-bold tracking-wide">
                ✦ DAILY INSIGHT
              </span>
              <Heading className="mt-4 text-3xl sm:text-4xl font-black tracking-tight text-text">认知卡片</Heading>
              <p className="mt-2 max-w-xl text-sm sm:text-base text-text-secondary leading-relaxed">
                把 {cards.length} 个思维模型翻成一张张能随手刷的洞察卡；也可以上传自己的内容，生成专属卡片。
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={shuffle}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-sm font-medium text-text-secondary hover:text-text hover:border-primary/40 transition-colors"
              >
                🎲 随机一张
              </button>
              <button
                type="button"
                onClick={() => { setZoomed(false); setPanelOpen(true); }}
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-primary to-primary-dark px-4 py-2 text-sm font-semibold text-white shadow-md hover:opacity-90 active:scale-95 transition-all"
              >
                ＋ 上传信息生成卡片
              </button>
            </div>
          </div>

          <div className="mt-7">
            <button
              type="button"
              onClick={() => setFiltersOpen((open) => !open)}
              aria-expanded={filtersOpen}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-text-secondary hover:text-text hover:border-primary/40 transition-colors"
            >
              <svg className={`h-3.5 w-3.5 transition-transform ${filtersOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 9l6 6 6-6" />
              </svg>
              {filtersOpen ? "收起筛选" : "筛选卡片"}
              {(source !== "library" || category !== "all" || Boolean(query.trim())) && (
                <span className="ml-0.5 h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
              )}
            </button>

            {filtersOpen && (
              <>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <div className="inline-flex rounded-xl border border-border bg-card p-1">
                    <button
                      type="button"
                      onClick={() => { resetDeck(); setSource("library"); }}
                      className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors ${source === "library" ? "bg-primary/10 text-primary" : "text-text-secondary hover:text-text"}`}
                    >
                      精选卡片 <span className="text-xs opacity-70">{cards.length}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { resetDeck(); setSource("mine"); }}
                      className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors ${source === "mine" ? "bg-primary/10 text-primary" : "text-text-secondary hover:text-text"}`}
                    >
                      我的卡片 <span className="text-xs opacity-70">{custom.length}</span>
                    </button>
                  </div>
                  <div className="relative min-w-[180px] flex-1 max-w-xs">
                    <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-light" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                    <input
                      value={query}
                      onChange={(e) => { resetDeck(); setQuery(e.target.value); }}
                      placeholder="搜索卡片内容…"
                      className="w-full rounded-xl border border-border bg-card pl-9 pr-3 py-2 text-sm text-text placeholder:text-text-light focus:outline-none focus:ring-2 focus:ring-primary/40"
                    />
                  </div>
                </div>

                {source === "library" && (
                  <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                    <button
                      type="button"
                      onClick={() => { resetDeck(); setCategory("all"); }}
                      className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${category === "all" ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-text-secondary hover:text-text"}`}
                    >
                      ✨ 全部
                    </button>
                    {categories.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => { resetDeck(); setCategory(c.id); }}
                        className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${category === c.id ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-text-secondary hover:text-text"}`}
                      >
                        {c.icon} {c.name}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
            </>
          )}
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pb-16">
        {current ? (
          <>
            <div
              ref={stageRef}
              className="ic-fan-stage"
              data-shuffle={shufflePhase ?? undefined}
              style={{ "--fan-accent": accent.color, "--fan-accent-soft": accent.soft } as React.CSSProperties}
              onPointerDown={onFanPointerDown}
              onPointerMove={onFanPointerMove}
              onPointerUp={onFanPointerUp}
              onPointerCancel={releaseDrag}
              onPointerLeave={onFanPointerLeave}
            >
              <div className="ic-fan-grid" aria-hidden="true" />
              <div className="ic-fan-halo" aria-hidden="true" />
              <span className="ic-fan-spark ic-fan-spark-a" aria-hidden="true" />
              <span className="ic-fan-spark ic-fan-spark-b" aria-hidden="true" />
              <span className="ic-fan-spark ic-fan-spark-c" aria-hidden="true" />

              <div className="ic-fan-deck" ref={deckRef}>
                {fanCards.map(({ offset, card, edge }) => {
                  const abs = Math.abs(offset);
                  const active = offset === 0;
                  const rank = ((safeIndex + offset + deck.length) % deck.length) + 1;
                  const depth = Math.min(abs, 3);
                  const toRight = offset > 0;
                  const riffleI = (3 - depth) * 2 + (toRight ? 1 : 0);
                  return (
                    <div
                      key={card.id}
                      className={`ic-fan-card ${active ? "is-active" : "is-side"} ${active && flipped ? "is-flipped" : ""}`}
                      data-abs={abs}
                      data-edge={edge ? "1" : "0"}
                      data-side={toRight ? "r" : "l"}
                      aria-hidden={!active || undefined}
                      style={{
                        ...(active ? {} : paletteStyle(card.paletteId)),
                        "--fan-offset": offset,
                        "--fan-rot": `${offset * 9}deg`,
                        "--fan-scale": `${1 - depth * 0.045}`,
                        "--fan-arc": `${depth * depth * 4}px`,
                        "--abs": abs,
                        "--riffle-i": riffleI,
                        "--riffle-kick": toRight ? "18px" : "-18px",
                        "--pile-x": toRight
                          ? "calc(-50% + min(28vw, 188px))"
                          : "calc(-50% - min(28vw, 188px))",
                        "--pile-rot": toRight
                          ? `calc(${offset} * 2.2deg + 6deg)`
                          : `calc(${offset} * 2.2deg - 6deg)`,
                        zIndex: edge ? 0 : 20 - depth,
                      } as React.CSSProperties}
                      onPointerEnter={() => { if (active) hoveringActive.current = true; }}
                      onPointerLeave={() => { if (active) hoveringActive.current = false; }}
                      onClick={(e) => {
                        if (!active) return;
                        if (dragMoved.current) { cancelClick(); return; }
                        if (e.detail > 1) return;
                        scheduleClick(() => setZoomed(true));
                      }}
                      onDoubleClick={(e) => {
                        if (!active) return;
                        e.preventDefault();
                        e.stopPropagation();
                        cancelClick();
                        if (dragMoved.current) return;
                        toggleFlip();
                      }}
                      onKeyDown={active ? (e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          cancelClick();
                          setZoomed(true);
                        }
                      } : undefined}
                      role={active ? "button" : undefined}
                      tabIndex={active ? 0 : undefined}
                      aria-label={active ? `放大第 ${rank} 张：${card.title}（双击翻面、滚轮切换）` : undefined}
                    >
                      {active ? (
                        <div className={`ic-3d ${flipped ? "is-flipped" : ""}`}>
                          <CardFront card={card} index={safeIndex} total={deck.length} />
                          <CardBack card={card} />
                        </div>
                      ) : (
                        <FanSideFace card={card} rank={rank} />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
              <button type="button" onClick={() => go(-1)} disabled={deck.length < 2} className="ic-ctrl">
                <span className="text-base leading-none">←</span> 上一张
              </button>
              <button
                type="button"
                onClick={shuffle}
                disabled={deck.length < 2}
                className={`ic-ctrl ic-ctrl-main${shufflePhase ? " is-busy" : ""}`}
                aria-busy={shufflePhase ? true : undefined}
              >
                ✦ 洗牌
              </button>
              <button type="button" onClick={() => go(1)} disabled={deck.length < 2} className="ic-ctrl">
                下一张 <span className="text-base leading-none">→</span>
              </button>
            </div>
          </>
        ) : (
          <div className="w-full max-w-md mx-auto text-center rounded-2xl border border-dashed border-border bg-card/60 p-10">
            <div className="text-4xl">🗂️</div>
            <h3 className="mt-3 text-lg font-bold text-text">
              {source === "mine" ? "还没有你的卡片" : "没有匹配的卡片"}
            </h3>
            <p className="mt-2 text-sm text-text-secondary">
              {source === "mine"
                ? "上传一段文字、CSV 或 JSON，就能生成自己的认知卡片。"
                : "换个关键词，或者切换到全部分类试试。"}
            </p>
            <button
              type="button"
              onClick={() => {
                if (source === "mine") { setZoomed(false); setPanelOpen(true); }
                else {
                  resetDeck();
                  setQuery("");
                  setCategory("all");
                }
              }}
              className="mt-5 rounded-full bg-gradient-to-r from-primary to-primary-dark px-5 py-2 text-sm font-semibold text-white hover:opacity-90"
            >
              {source === "mine" ? "＋ 生成第一张卡片" : "查看全部卡片"}
            </button>
          </div>
        )}

        {current && (
          <>
            <div className="mt-5 flex items-center gap-3 max-w-sm mx-auto">
              <div className="flex-1 h-1.5 rounded-full bg-surface-alt overflow-hidden">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-500"
                  style={{ width: `${((safeIndex + 1) / deck.length) * 100}%` }}
                />
              </div>
              <span className="text-xs tabular-nums text-text-secondary">
                {safeIndex + 1} / {deck.length}
              </span>
              <button
                type="button"
                onClick={toggleFlip}
                className="ml-1 text-xs font-medium text-primary hover:text-primary-dark"
              >
                {flipped ? "看正面" : "翻面看解读"} ↻
              </button>
            </div>
            <p className="mt-3 text-center text-xs text-text-light">
              在大卡片上滚轮 / 左右拖动切换 · 单击放大 · 双击翻面看解读 · ← → 切牌 · 空格翻面 · Esc 关闭
            </p>
          </>
        )}
      </section>

      {panelOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-6"
          onClick={() => setPanelOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="上传信息生成认知卡片"
            className="w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden rounded-2xl border border-border bg-surface-solid shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 px-5 sm:px-6 py-4 border-b border-border">
              <div>
                <h2 className="text-lg font-bold text-text">上传信息，生成我的认知卡片</h2>
                <p className="mt-1 text-xs text-text-secondary">
                  支持手动填写、粘贴文本、上传 .txt / .md / .csv / .json；卡片只保存在当前浏览器
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPanelOpen(false)}
                aria-label="关闭"
                className="rounded-full p-2 text-text-secondary hover:bg-surface-alt transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="flex gap-1 px-5 sm:px-6 pt-4">
              {([
                { id: "form", label: "✍️ 手动填写" },
                { id: "paste", label: "📋 粘贴文本" },
                { id: "file", label: "📎 上传文件" },
              ] as { id: Tab; label: string }[]).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs sm:text-sm font-medium transition-colors ${tab === t.id ? "bg-primary/10 text-primary" : "text-text-secondary hover:bg-surface-alt"}`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5">
              {tab === "form" && (
                <form onSubmit={submitForm} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass} htmlFor="ic-topic">主题标签（如：关于决策）</label>
                      <input id="ic-topic" className={inputClass} value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} placeholder="关于成长" maxLength={20} />
                    </div>
                    <div>
                      <label className={labelClass} htmlFor="ic-source">署名</label>
                      <input id="ic-source" className={inputClass} value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} placeholder="我的笔记" maxLength={24} />
                    </div>
                  </div>
                  <div>
                    <label className={labelClass} htmlFor="ic-title">标题 * （一句有冲击力的话）</label>
                    <input id="ic-title" className={inputClass} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="学新词短期没用，长期却是版图扩张" maxLength={60} required />
                  </div>
                  <div>
                    <label className={labelClass} htmlFor="ic-highlight">高亮词（可选，标题里的一个片段）</label>
                    <input id="ic-highlight" className={inputClass} value={form.highlight} onChange={(e) => setForm({ ...form, highlight: e.target.value })} placeholder="版图扩张" maxLength={30} />
                  </div>
                  <div>
                    <label className={labelClass} htmlFor="ic-plain">大白话 *</label>
                    <textarea id="ic-plain" className={`${inputClass} min-h-[80px] resize-y`} value={form.plain} onChange={(e) => setForm({ ...form, plain: e.target.value })} placeholder="背一个新词，今天既不加薪也不涨粉，像往空地里丢了一粒种子。" maxLength={300} />
                  </div>
                  <div>
                    <label className={labelClass} htmlFor="ic-howto">怎么用（可选）</label>
                    <textarea id="ic-howto" className={`${inputClass} min-h-[64px] resize-y`} value={form.howto} onChange={(e) => setForm({ ...form, howto: e.target.value })} placeholder="每天挑一个陌生词，用它写一句自己的观察。" maxLength={180} />
                  </div>
                  <div>
                    <span className={labelClass}>卡片配色</span>
                    <div className="flex flex-wrap gap-2">
                      {insightPalettes.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setForm({ ...form, paletteId: p.id })}
                          title={p.name}
                          className={`w-9 h-9 rounded-full border-2 transition-all ${form.paletteId === p.id ? "scale-110 border-text" : "border-transparent"}`}
                          style={{ backgroundColor: p.color }}
                        >
                          <span className="sr-only">{p.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <button type="submit" className="w-full rounded-xl bg-gradient-to-r from-primary to-primary-dark px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90 active:scale-[0.99] transition-all">
                    生成卡片并开始翻阅
                  </button>
                </form>
              )}

              {tab === "paste" && (
                <div className="space-y-3">
                  <p className="text-xs leading-relaxed text-text-secondary">
                    一行一张卡：<code className="px-1 rounded bg-surface-alt">标签 | 标题 | 大白话 | 怎么用</code>；
                    也可以用「标签：/ 标题：/ 大白话：/ 怎么用：」分块书写，块之间空一行。
                  </p>
                  <textarea
                    className={`${inputClass} min-h-[190px] resize-y font-mono text-xs leading-relaxed`}
                    value={paste}
                    onChange={(e) => setPaste(e.target.value)}
                    placeholder="关于决策 | 别急着选，先问代价 | 每个选项都在偷偷收费 | 把一年后的代价写在选项旁边"
                  />
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setPaste(TEXT_EXAMPLE)} className="rounded-lg border border-border px-3 py-2 text-xs font-medium text-text-secondary hover:text-text hover:border-primary/40">
                      填入示例
                    </button>
                    <button type="button" onClick={submitPaste} className="flex-1 rounded-lg bg-gradient-to-r from-primary to-primary-dark px-4 py-2 text-sm font-semibold text-white hover:opacity-90">
                      解析并生成卡片
                    </button>
                  </div>
                </div>
              )}

              {tab === "file" && (
                <div className="space-y-3">
                  <label
                    className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border bg-surface-alt/50 px-6 py-10 text-center cursor-pointer hover:border-primary/50 transition-colors"
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      void handleFile(e.dataTransfer.files[0]);
                    }}
                  >
                    <span className="text-3xl">📥</span>
                    <span className="text-sm font-semibold text-text">点击选择文件，或拖放到这里</span>
                    <span className="text-xs text-text-secondary">.txt / .md / .csv / .json，最大 1 MB，单次最多 100 张</span>
                    <input
                      type="file"
                      accept=".txt,.md,.csv,.json,text/plain,application/json,text/csv"
                      className="hidden"
                      onChange={(e) => {
                        void handleFile(e.target.files?.[0]);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  {fileName && <p className="text-xs text-text-secondary">已选择：{fileName}</p>}
                  <div className="rounded-xl border border-border bg-card p-4 text-xs leading-relaxed text-text-secondary">
                    <p className="font-semibold text-text mb-2">文件格式说明</p>
                    <p>• CSV：表头用 <code>标签,标题,大白话,怎么用</code>（也支持英文 topic,title,plain,howto）</p>
                    <p>• JSON：数组，每项含 <code>title</code> 和 <code>plain / howto</code>，可选 <code>highlight、topic、source、palette</code></p>
                    <p>• TXT / MD：同「粘贴文本」的格式，也支持纯文字（首行标题，其余内容做大白话）</p>
                  </div>
                </div>
              )}

              <div className="mt-6 border-t border-border pt-4">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-bold text-text">我的卡片（{custom.length}）</h3>
                  {custom.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm("确定清空所有上传的卡片吗？")) {
                          saveCustomCards([]);
                          setNotice({ type: "ok", text: "已清空我的卡片" });
                        }
                      }}
                      className="text-xs text-text-light hover:text-primary"
                    >
                      清空全部
                    </button>
                  )}
                </div>
                {custom.length === 0 ? (
                  <p className="text-xs text-text-light">还没有上传过卡片。</p>
                ) : (
                  <ul className="space-y-1.5 max-h-40 overflow-y-auto">
                    {custom.map((c) => (
                      <li key={c.id} className="flex items-center gap-2 rounded-lg bg-surface-alt px-3 py-2">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: insightPalettes.find((p) => p.id === c.paletteId)?.color }} />
                        <span className="flex-1 truncate text-xs text-text">{c.title}</span>
                        <button
                          type="button"
                          onClick={() => saveCustomCards(custom.filter((x) => x.id !== c.id))}
                          aria-label={`删除 ${c.title}`}
                          className="text-xs text-text-light hover:text-primary"
                        >
                          删除
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {showingZoom && current && (
        <div
          ref={zoomRef}
          className="ic-zoom"
          role="dialog"
          aria-modal="true"
          aria-label={`放大查看：${current.title}`}
          onClick={(e) => { if (e.target === e.currentTarget) closeZoom(); }}
        >
          <div className="ic-zoom-bar">
            <span className="ic-zoom-count">
              {String(safeIndex + 1).padStart(2, "0")} / {String(deck.length).padStart(2, "0")}
            </span>
            <span className="ic-zoom-hint">滚轮切牌 · 双击翻面 · 单击卡片 / 空白处或 Esc 收起</span>
            <button type="button" className="ic-zoom-close" onClick={closeZoom} aria-label="收起放大的卡片">✕</button>
          </div>

          <div
            ref={zoomCardRef}
            className="ic-zoom-card"
            style={paletteStyle(current.paletteId)}
            role="button"
            tabIndex={0}
            aria-label={flipped ? "放大查看卡片背面，双击翻回正面" : "放大查看卡片正面，双击翻面看解读"}
            onClick={(e) => {
              e.stopPropagation();
              if (e.detail > 1) return;
              scheduleClick(closeZoom);
            }}
            onDoubleClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              cancelClick();
              toggleFlip();
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                e.stopPropagation();
                toggleFlip();
              }
            }}
          >
            <div className={`ic-3d ${flipped ? "is-flipped" : ""}`}>
              <CardFront card={current} index={safeIndex} total={deck.length} />
              <CardBack card={current} />
            </div>
          </div>

          <div className="ic-zoom-actions">
            <button type="button" className="ic-ctrl" onClick={() => go(-1)} disabled={deck.length < 2}>← 上一张</button>
            <button type="button" className="ic-ctrl ic-ctrl-main" onClick={toggleFlip}>
              {flipped ? "看正面" : "翻面看解读"} ↻
            </button>
            <button
              type="button"
              className="ic-ctrl"
              onClick={(e) => { e.stopPropagation(); void downloadCard(); }}
              disabled={saving}
            >
              {saving ? "导出中…" : "下载卡片"}
            </button>
            <button type="button" className="ic-ctrl" onClick={() => go(1)} disabled={deck.length < 2}>下一张 →</button>
          </div>
        </div>
      )}

      {showingZoom && current && (
        <div
          ref={exportRef}
          className="ic-export-host"
          style={paletteStyle(current.paletteId)}
          aria-hidden
        >
          {flipped ? (
            <CardBack card={current} />
          ) : (
            <CardFront card={current} index={safeIndex} total={deck.length} />
          )}
        </div>
      )}

      {notice && (
        <div
          role="status"
          className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] max-w-[90vw] rounded-full px-5 py-2.5 text-sm font-medium text-white shadow-xl ${notice.type === "error" ? "bg-red-600" : "bg-gradient-to-r from-primary to-primary-dark"}`}
        >
          {notice.text}
        </div>
      )}
    </>
  );
}
