"use client";

/* eslint-disable @next/next/no-img-element -- 本地 data URL 头像，不适合 next/image 优化 */
import { useEffect, useRef, useState, useSyncExternalStore, type ChangeEvent, type DragEvent } from "react";
import { SCROLL_MESSAGE_TYPE, withScrollNotifier } from "@/lib/scroll-notifier";

type Person = {
  id: string;
  name: string;
  avatar: string;
  avatarImage: string;
  color: string;
  link: string;
  html: string;
  htmlUrl: string;
  htmlName: string;
};

const STORAGE_KEY = "thinkingmodel-learn-people-v1";
const API_STATE = "/thinkingModel/api/learn/state";
const API_UPLOAD = "/thinkingModel/api/learn/upload";
const API_HTML = "/thinkingModel/api/learn/html";

function proxiedHtmlUrl(url: string) {
  return `${API_HTML}?url=${encodeURIComponent(url)}`;
}

const PALETTE = [
  { label: "琥珀", value: "#f2a93b" },
  { label: "玫红", value: "#f472b6" },
  { label: "紫罗兰", value: "#a78bfa" },
  { label: "青蓝", value: "#38bdf8" },
  { label: "青绿", value: "#34d399" },
];

function uid() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function emptyPerson(): Person {
  return {
    id: uid(),
    name: "",
    avatar: "🧑‍🏫",
    avatarImage: "",
    color: PALETTE[0].value,
    link: "",
    html: "",
    htmlUrl: "",
    htmlName: "",
  };
}

const DEFAULT_PEOPLE: Person[] = [
  { id: "seed-munger", name: "查理·芒格", avatar: "🧓", avatarImage: "", color: PALETTE[0].value, link: "", html: "", htmlUrl: "", htmlName: "" },
  { id: "seed-feynman", name: "理查德·费曼", avatar: "🧑‍🔬", avatarImage: "", color: PALETTE[3].value, link: "", html: "", htmlUrl: "", htmlName: "" },
  { id: "seed-naval", name: "纳瓦尔", avatar: "🧔", avatarImage: "", color: PALETTE[4].value, link: "", html: "", htmlUrl: "", htmlName: "" },
];

function normalize(raw: unknown): Person | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as Partial<Person>;
  if (typeof p.name !== "string") return null;
  return {
    id: typeof p.id === "string" ? p.id : uid(),
    name: p.name,
    avatar: typeof p.avatar === "string" && p.avatar.trim() ? p.avatar : "🧑‍🏫",
    avatarImage: typeof p.avatarImage === "string" && (p.avatarImage.startsWith("data:image/") && p.avatarImage.length < 400000 || /^https?:\/\//i.test(p.avatarImage)) ? p.avatarImage : "",
    color: typeof p.color === "string" && p.color.trim() ? p.color : PALETTE[0].value,
    link: typeof p.link === "string" ? p.link : "",
    html: typeof p.html === "string" ? p.html : "",
    htmlUrl: typeof p.htmlUrl === "string" && /^https?:\/\//i.test(p.htmlUrl) ? p.htmlUrl : "",
    htmlName: typeof p.htmlName === "string" ? p.htmlName : "",
  };
}

function safeUrl(value: string) {
  const raw = value.trim();
  if (!raw) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

function resizeAvatar(file: File) {
  return new Promise<string>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      try {
        const naturalWidth = img.naturalWidth || img.width;
        const naturalHeight = img.naturalHeight || img.height;
        if (!naturalWidth || !naturalHeight) throw new Error("empty image");
        const scale = Math.min(160 / naturalWidth, 160 / naturalHeight);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(naturalHeight * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("no canvas context");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/webp", 0.82));
      } catch (error) {
        reject(error);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("image load failed"));
    };
    img.src = url;
  });
}

async function dataUrlToBlob(dataUrl: string) {
  const response = await fetch(dataUrl);
  return await response.blob();
}

async function uploadToCos(blob: Blob, filename: string, kind: "avatar" | "html") {
  const form = new FormData();
  form.append("kind", kind);
  form.append("file", blob, filename);
  const response = await fetch(API_UPLOAD, { method: "POST", body: form });
  if (!response.ok) throw new Error("upload failed");
  const data = (await response.json()) as { ok?: boolean; url?: string };
  if (!data.ok || !data.url) throw new Error("upload failed");
  return data.url;
}

async function persistPeople(list: Person[]) {
  const response = await fetch(API_STATE, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ people: list }),
  });
  if (!response.ok) throw new Error("save failed");
}

async function migratePeople(list: Person[]): Promise<Person[]> {
  const migrated: Person[] = [];
  for (const person of list) {
    let avatarImage = person.avatarImage;
    if (avatarImage.startsWith("data:image/")) {
      try {
        avatarImage = await uploadToCos(await dataUrlToBlob(avatarImage), "avatar.webp", "avatar");
      } catch {
        // 保留原 data URL，下次再试
      }
    }
    let html = person.html;
    let htmlUrl = person.htmlUrl;
    if (!htmlUrl && html) {
      try {
        htmlUrl = await uploadToCos(new Blob([html], { type: "text/html" }), "page.html", "html");
        html = "";
      } catch {
        // 保留原内联 HTML，下次再试
      }
    }
    migrated.push({ ...person, avatarImage, html, htmlUrl });
  }
  return migrated;
}

const fieldClass =
  "w-full rounded-xl border border-border bg-surface-alt px-3 py-2.5 text-sm text-text placeholder:text-text-light focus:outline-none focus:ring-2 focus:ring-primary/40";

const EMPTY_PEOPLE: Person[] = [];
const peopleListeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedPeople: Person[] = EMPTY_PEOPLE;
let memoryPeople: Person[] = EMPTY_PEOPLE;
let cosLoaded = false;

function readPeople(): Person[] {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return memoryPeople;
  }
  if (raw === cachedRaw) return cachedPeople;
  cachedRaw = raw;
  if (raw === null) {
    cachedPeople = DEFAULT_PEOPLE;
    return cachedPeople;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    cachedPeople = Array.isArray(parsed)
      ? parsed.map(normalize).filter((p): p is Person => p !== null)
      : EMPTY_PEOPLE;
  } catch {
    cachedPeople = EMPTY_PEOPLE;
  }
  return cachedPeople;
}

function subscribePeople(callback: () => void) {
  peopleListeners.add(callback);
  return () => { peopleListeners.delete(callback); };
}

function savePeople(list: Person[]) {
  memoryPeople = list;
  cachedRaw = undefined;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // 隐私模式下无法写入，用内存兜底
  }
  peopleListeners.forEach((cb) => cb());
}

export default function LearnClient() {
  const people = useSyncExternalStore(subscribePeople, readPeople, () => EMPTY_PEOPLE);
  const [draft, setDraft] = useState<Person>(emptyPerson);
  const [editing, setEditing] = useState<Person | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [manageMode, setManageMode] = useState(false);
  const [viewer, setViewer] = useState<Person | null>(null);
  const [viewerHeaderHidden, setViewerHeaderHidden] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const avatarFileRef = useRef<HTMLInputElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const closeViewer = () => {
    setViewer(null);
    setViewerHeaderHidden(false);
  };

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 3200);
    return () => window.clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: unknown; y?: unknown } | null;
      if (!data || data.type !== SCROLL_MESSAGE_TYPE) return;
      if (iframeRef.current && event.source !== iframeRef.current.contentWindow) return;
      const y = Number(data.y);
      setViewerHeaderHidden(Number.isFinite(y) ? y > 40 : false);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    if (cosLoaded) return;
    cosLoaded = true;
    void (async () => {
      try {
        const response = await fetch(API_STATE, { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as { people?: unknown };
        const serverPeople = Array.isArray(data.people)
          ? data.people.map(normalize).filter((p): p is Person => p !== null)
          : [];
        if (serverPeople.length) {
          savePeople(serverPeople);
          return;
        }

        let raw: string | null = null;
        try {
          raw = window.localStorage.getItem(STORAGE_KEY);
        } catch {
          return;
        }
        if (!raw) return;
        const parsed: unknown = JSON.parse(raw);
        if (!Array.isArray(parsed)) return;
        const localPeople = parsed.map(normalize).filter((p): p is Person => p !== null);
        if (!localPeople.length) return;
        const migrated = await migratePeople(localPeople);
        savePeople(migrated);
        await persistPeople(migrated);
        setNotice("旧数据已迁移到 COS");
      } catch {
        // 云端不可用时继续使用浏览器缓存
      }
    })();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (viewer) closeViewer();
      else if (editorOpen) {
        setEditorOpen(false);
        setEditing(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editorOpen, viewer]);

  const openAdd = () => {
    setEditing(null);
    setEditorOpen(true);
    setDraft({ ...emptyPerson(), color: PALETTE[people.length % PALETTE.length].value });
  };

  const openEdit = (person: Person) => {
    setEditing(person);
    setEditorOpen(true);
    setDraft({ ...person });
  };

  const closeEditor = () => {
    setEditorOpen(false);
    setEditing(null);
    setDragOver(false);
    setDraft(emptyPerson());
  };

  const save = () => {
    const name = draft.name.trim();
    if (!name) {
      setNotice("请先填写人物名称");
      return;
    }
    const next = { ...draft, name };
    const updated = editing ? people.map((p) => (p.id === editing.id ? next : p)) : [...people, next];
    savePeople(updated);
    closeEditor();
    setNotice(editing ? "人物已更新，已同步 COS" : "人物已加入星图，已同步 COS");
    void persistPeople(updated).catch(() => setNotice("本地已更新，但 COS 同步失败"));
  };

  const remove = () => {
    if (!editing) return;
    if (!window.confirm(`确定删除「${editing.name}」吗？`)) return;
    const updated = people.filter((p) => p.id !== editing.id);
    savePeople(updated);
    closeEditor();
    setNotice("人物已删除，已同步 COS");
    void persistPeople(updated).catch(() => setNotice("本地已删除，但 COS 同步失败"));
  };

  const handleAvatarFile = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      setNotice("请选择图片文件");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setNotice("头像图片请勿超过 8MB");
      return;
    }
    try {
      const dataUrl = await resizeAvatar(file);
      if (dataUrl.length > 400000) {
        setNotice("头像压缩后仍过大，请换一张图片");
        return;
      }
      const url = await uploadToCos(await dataUrlToBlob(dataUrl), "avatar.webp", "avatar");
      setDraft((d) => ({ ...d, avatarImage: url }));
      setNotice("头像已上传到 COS，保存后生效");
    } catch {
      setNotice("头像上传失败，请重试");
    }
  };

  const handleAvatar = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) void handleAvatarFile(file);
  };

  const handleHtmlFile = async (file: File) => {
    setDragOver(false);
    if (!/\.html?$/i.test(file.name) && file.type !== "text/html") {
      setNotice("仅支持 .html 或 .htm 文件");
      return;
    }
    if (file.size > 1024 * 1024) {
      setNotice("HTML 文件请勿超过 1MB");
      return;
    }
    try {
      const url = await uploadToCos(file, file.name, "html");
      setDraft((d) => ({ ...d, html: "", htmlUrl: url, htmlName: file.name }));
      setNotice("HTML 已上传到 COS，保存后点击头像即可查看");
    } catch {
      setNotice("HTML 上传失败，请重试");
    }
  };

  const handleHtml = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) void handleHtmlFile(file);
  };

  const dropHtml = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleHtmlFile(file);
  };

  const openPerson = (person: Person) => {
    if (manageMode) {
      openEdit(person);
      return;
    }
    if (person.htmlUrl || person.html) {
      setViewerHeaderHidden(false);
      setViewer(person);
      return;
    }
    if (person.link.trim()) {
      const url = safeUrl(person.link);
      if (!url) {
        setNotice("链接格式不正确，请使用 http/https 地址");
        return;
      }
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }
    openEdit(person);
  };

  return (
    <div className="min-h-screen">
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10 pb-10 sm:pb-14">
        <div
          className="relative overflow-hidden rounded-3xl border border-border p-6 shadow-2xl sm:p-10"
          style={{
            background:
              "radial-gradient(circle at 14% 22%, color-mix(in srgb, var(--color-primary) 13%, transparent), transparent 38%), radial-gradient(circle at 86% 78%, color-mix(in srgb, var(--color-secondary) 12%, transparent), transparent 42%), var(--color-card)",
          }}
        >
          <div className="pointer-events-none absolute inset-0 opacity-30" aria-hidden="true">
            <svg className="h-full w-full" viewBox="0 0 1000 500" preserveAspectRatio="none">
              <path d="M120 120 Q300 240 500 140 T880 180" fill="none" stroke="var(--color-border)" strokeWidth="1" strokeDasharray="4 10" />
              <path d="M180 360 Q420 220 620 330 T920 260" fill="none" stroke="var(--color-border)" strokeWidth="1" strokeDasharray="4 10" />
            </svg>
          </div>

          <div className="relative mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-text">我的师承星图</h2>
              <p className="mt-1 text-xs text-text-light">
                共 {people.length} 位 · {manageMode ? "点击头像编辑，完成后退出编辑" : "点击头像打开链接或 HTML 页面"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setManageMode((v) => !v)}
              aria-pressed={manageMode}
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-primary to-primary-dark px-4 py-2 text-sm font-semibold text-white shadow-md hover:opacity-90 active:scale-95 transition-all"
            >
              {manageMode ? "✓ 完成" : "✎ 编辑"}
            </button>
          </div>

          {people.length === 0 ? (
            <div className="relative flex flex-col items-center justify-center py-16 text-center">
              <span className="text-5xl opacity-60">✦</span>
              <p className="mt-4 text-sm text-text-secondary">
                {manageMode ? "星图还空着，点击下方按钮添加第一位人物。" : "星图还空着，点击右上角“编辑”添加人物。"}
              </p>
              {manageMode && (
                <button type="button" onClick={openAdd} className="mt-5 rounded-full border border-border bg-card px-4 py-2 text-sm font-medium text-text hover:border-primary/40 transition-colors">
                  添加第一位人物
                </button>
              )}
            </div>
          ) : (
            <div className="relative flex flex-wrap items-start justify-center gap-x-8 gap-y-10 sm:gap-x-12">
              {people.map((person, i) => (
                <div
                  key={person.id}
                  className="learn-avatar group relative flex w-24 flex-col items-center gap-2.5"
                  style={{ animation: `learn-rise 520ms ease-out ${Math.min(i, 8) * 45}ms both` }}
                >
                  <button
                    type="button"
                    onClick={() => openPerson(person)}
                    aria-label={manageMode ? `编辑 ${person.name}` : `打开 ${person.name}`}
                    className="flex flex-col items-center gap-2.5"
                  >
                    <span
                      className="relative flex h-20 w-20 items-center justify-center rounded-full border text-3xl shadow-lg transition-all duration-300 group-hover:-translate-y-1.5 group-hover:scale-105"
                      style={{
                        borderColor: manageMode ? "var(--color-primary)" : person.color,
                        background: `color-mix(in srgb, ${person.color} 15%, var(--color-card))`,
                        boxShadow: `0 0 0 6px color-mix(in srgb, ${person.color} 8%, transparent), 0 18px 36px -20px ${person.color}`,
                      }}
                    >
                      <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full">
                        {person.avatarImage ? (
                          <img src={person.avatarImage} alt="" className="h-full w-full object-cover" />
                        ) : (
                          person.avatar
                        )}
                      </span>
                      <span className="absolute -bottom-1 -right-1 rounded-full border border-border bg-card px-1.5 py-0.5 text-[10px] font-semibold text-text-light">
                        {manageMode ? "编辑" : person.htmlUrl || person.html ? "HTML" : person.link ? "↗" : "打开"}
                      </span>
                    </span>
                    <span className="max-w-full truncate text-sm font-semibold text-text">{person.name}</span>
                  </button>
                </div>
              ))}
              {manageMode && (
                <button
                  type="button"
                  onClick={openAdd}
                  className="group flex w-24 flex-col items-center gap-2.5"
                >
                  <span className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-dashed border-border text-2xl text-text-light transition-all duration-300 group-hover:-translate-y-1.5 group-hover:border-primary/60 group-hover:text-primary">
                    ＋
                  </span>
                  <span className="text-xs text-text-light">添加</span>
                </button>
              )}
            </div>
          )}
        </div>

        <p className="mt-5 text-center text-xs text-text-light">
          数据统一保存在 Lighthouse COS · 当前浏览器仅作缓存
        </p>
      </section>

      {editorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) closeEditor(); }}>
          <div role="dialog" aria-modal="true" aria-label="编辑人物" className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-bold text-text">{editing ? "编辑人物" : "添加人物"}</h3>
              <button type="button" onClick={closeEditor} className="rounded-lg px-2 py-1 text-text-light hover:bg-surface-alt hover:text-text" aria-label="关闭">✕</button>
            </div>

            <div className="grid gap-4 sm:grid-cols-[96px_1fr]">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-text-secondary">头像字符 / 图片</label>
                <input value={draft.avatar} maxLength={4} onChange={(e) => setDraft({ ...draft, avatar: e.target.value })} className={`${fieldClass} text-center text-2xl`} placeholder="🧑‍🏫" />
                <input ref={avatarFileRef} type="file" accept="image/*" onChange={handleAvatar} className="hidden" aria-label="头像图片文件" />
                <div className="mt-2 flex flex-col items-start gap-1.5">
                  {draft.avatarImage && <img src={draft.avatarImage} alt="头像预览" className="h-10 w-10 rounded-full border border-border object-cover" />}
                  <button type="button" onClick={() => avatarFileRef.current?.click()} aria-label="上传头像" className="rounded-xl border border-border bg-surface-alt px-2 py-1.5 text-xs text-text-secondary hover:text-text hover:border-primary/40 transition-colors">
                    上传头像
                  </button>
                  {draft.avatarImage && (
                    <button type="button" onClick={() => setDraft((d) => ({ ...d, avatarImage: "" }))} className="text-xs text-text-light hover:text-text">
                      清除图片
                    </button>
                  )}
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-text-secondary">人物名称</label>
                <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className={fieldClass} placeholder="例如：查理·芒格" />
              </div>
            </div>

            <div className="mt-4">
              <label className="mb-1.5 block text-xs font-semibold text-text-secondary">标记颜色</label>
              <div className="flex flex-wrap gap-2">
                {PALETTE.map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => setDraft({ ...draft, color: p.value })}
                    className={`h-8 w-8 rounded-full border-2 transition-transform ${draft.color === p.value ? "scale-110 border-text" : "border-transparent hover:scale-105"}`}
                    style={{ backgroundColor: p.value }}
                    title={p.label}
                    aria-label={p.label}
                  />
                ))}
              </div>
            </div>

            <div className="mt-4">
              <label className="mb-1.5 block text-xs font-semibold text-text-secondary">跳转链接（可选）</label>
              <input value={draft.link} onChange={(e) => setDraft({ ...draft, link: e.target.value })} className={fieldClass} placeholder="https://example.com" />
            </div>

            <div className="mt-4">
              <label className="mb-1.5 block text-xs font-semibold text-text-secondary">上传 HTML（可选，优先于链接）</label>
              <input ref={fileRef} type="file" accept=".html,.htm,text/html" onChange={handleHtml} className="hidden" />
              <div
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragOver(false);
                }}
                onDrop={dropHtml}
                data-testid="html-dropzone"
                className={`mt-1 rounded-xl border-2 border-dashed p-3 transition-colors ${dragOver ? "border-primary bg-primary/10" : "border-border bg-surface-alt/40"}`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => fileRef.current?.click()} className="rounded-xl border border-border bg-surface-alt px-3 py-2 text-sm text-text-secondary hover:text-text hover:border-primary/40 transition-colors">
                    选择 HTML 文件，或拖到这里
                  </button>
                  {draft.htmlName && (
                    <>
                      <span className="rounded-lg bg-primary/10 px-2.5 py-1 text-xs text-primary">{draft.htmlName} 已载入</span>
                      <button type="button" onClick={() => setDraft({ ...draft, html: "", htmlUrl: "", htmlName: "" })} className="text-xs text-text-light hover:text-text">清除</button>
                    </>
                  )}
                </div>
                <p className="mt-2 text-xs text-text-light">支持 .html / .htm，最大 1MB</p>
              </div>
            </div>

            <div className="mt-6 flex items-center gap-2">
              <button type="button" onClick={save} className="flex-1 rounded-xl bg-gradient-to-r from-primary to-primary-dark px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90">保存</button>
              {editing && (
                <button type="button" onClick={remove} className="rounded-xl border border-red-500/40 px-4 py-2.5 text-sm font-medium text-red-400 hover:bg-red-500/10">删除</button>
              )}
              <button type="button" onClick={closeEditor} className="rounded-xl border border-border px-4 py-2.5 text-sm text-text-secondary hover:text-text">取消</button>
            </div>
          </div>
        </div>
      )}

      {viewer && (
        <div className="fixed inset-0 z-[60] flex bg-card" onMouseDown={(e) => { if (e.target === e.currentTarget) closeViewer(); }}>
          <div role="dialog" aria-modal="true" aria-label={`${viewer.name} 的 HTML 页面`} className="flex h-full w-full flex-col overflow-hidden">
            <div className={`flex shrink-0 items-center justify-between overflow-hidden px-6 transition-all duration-200 ${viewerHeaderHidden ? "max-h-0 py-0 opacity-0 pointer-events-none" : "max-h-16 border-b border-border py-3 opacity-100"}`}>
              <div className="flex items-center gap-2 text-sm font-semibold text-text">
                {viewer.avatarImage ? (
                  <img src={viewer.avatarImage} alt="" className="h-8 w-8 rounded-full object-cover" />
                ) : (
                  <span className="text-xl">{viewer.avatar}</span>
                )}{" "}
                {viewer.name}
              </div>
              <button type="button" onClick={() => closeViewer()} className="rounded-lg px-2 py-1 text-text-light hover:bg-surface-alt hover:text-text" aria-label="关闭">✕</button>
            </div>
            <iframe
              ref={iframeRef}
              title={`${viewer.name} 的 HTML 页面`}
              src={viewer.htmlUrl ? proxiedHtmlUrl(viewer.htmlUrl) : undefined}
              srcDoc={viewer.htmlUrl ? undefined : withScrollNotifier(viewer.html)}
              sandbox="allow-scripts allow-popups"
              referrerPolicy="no-referrer"
              className="min-h-0 flex-1 border-0 bg-white"
            />
          </div>
        </div>
      )}

      {notice && (
        <div className="fixed bottom-6 left-1/2 z-[70] -translate-x-1/2 rounded-full border border-border bg-card px-4 py-2 text-sm text-text shadow-lg">
          {notice}
        </div>
      )}
    </div>
  );
}
