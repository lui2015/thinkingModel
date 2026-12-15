"use client";

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { SCROLL_MESSAGE_TYPE } from "@/lib/scroll-notifier";

type Doc = {
  id: string;
  title: string;
  summary: string;
  category: string;
  htmlUrl: string;
  htmlName: string;
  updatedAt: string;
};

type Draft = Doc & { file: File | null };

const API_STATE = "/thinkingModel/api/communication/state";
const API_UPLOAD = "/thinkingModel/api/communication/upload";
const API_HTML = "/thinkingModel/api/communication/html";
const MAX_FILE_SIZE = 2 * 1024 * 1024;
const UNCATEGORIZED = "未分类";
const ALL_CATEGORIES = "全部";

const fieldClass =
  "w-full rounded-xl border border-border bg-surface-alt px-3 py-2.5 text-sm text-text placeholder:text-text-light focus:outline-none focus:ring-2 focus:ring-primary/40";

function uid() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizedCategory(value: unknown) {
  return typeof value === "string" && value.trim() && value.trim() !== UNCATEGORIZED
    ? value.trim()
    : UNCATEGORIZED;
}

function emptyDraft(): Draft {
  return {
    id: uid(),
    title: "",
    summary: "",
    category: UNCATEGORIZED,
    htmlUrl: "",
    htmlName: "",
    updatedAt: "",
    file: null,
  };
}

function normalize(raw: unknown): Doc | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Partial<Doc>;
  if (typeof item.title !== "string" || !item.title.trim()) return null;
  const htmlUrl = typeof item.htmlUrl === "string" && /^https?:\/\//i.test(item.htmlUrl) ? item.htmlUrl : "";
  if (!htmlUrl) return null;
  return {
    id: typeof item.id === "string" && item.id ? item.id : uid(),
    title: item.title.trim(),
    summary: typeof item.summary === "string" ? item.summary : "",
    category: normalizedCategory(item.category),
    htmlUrl,
    htmlName: typeof item.htmlName === "string" ? item.htmlName : "文档.html",
    updatedAt: typeof item.updatedAt === "string" ? item.updatedAt : new Date().toISOString(),
  };
}

function proxiedHtmlUrl(url: string) {
  return `${API_HTML}?url=${encodeURIComponent(url)}`;
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit" });
}

async function uploadHtml(file: File) {
  const form = new FormData();
  form.append("file", file);
  const response = await fetch(API_UPLOAD, { method: "POST", body: form });
  if (!response.ok) throw new Error("upload failed");
  const data = (await response.json()) as { ok?: boolean; url?: string };
  if (!data.ok || !data.url) throw new Error("upload failed");
  return data.url;
}

async function persistDocuments(documents: Doc[], categories: string[]) {
  const response = await fetch(API_STATE, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ documents, categories }),
  });
  if (!response.ok) throw new Error("save failed");
}

async function removeHtml(url: string) {
  const response = await fetch(`${API_HTML}?url=${encodeURIComponent(url)}`, { method: "DELETE" });
  if (!response.ok) throw new Error("delete failed");
}

export default function CommunicationClient() {
  const [documents, setDocuments] = useState<Doc[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [activeCategory, setActiveCategory] = useState(ALL_CATEGORIES);
  const [loading, setLoading] = useState(true);
  const [manageMode, setManageMode] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<Doc | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [saving, setSaving] = useState(false);
  const [categoryManagerOpen, setCategoryManagerOpen] = useState(false);
  const [categoryDraft, setCategoryDraft] = useState("");
  const [editingCategory, setEditingCategory] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [viewer, setViewer] = useState<Doc | null>(null);
  const [viewerHeaderHidden, setViewerHeaderHidden] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const response = await fetch(API_STATE, { cache: "no-store" });
        const data = (await response.json()) as { documents?: unknown; categories?: unknown };
        const list = Array.isArray(data.documents)
          ? data.documents.map(normalize).filter((doc): doc is Doc => doc !== null)
          : [];
        const storedCategories = Array.isArray(data.categories)
          ? data.categories.filter((item): item is string => typeof item === "string" && item.trim() !== UNCATEGORIZED).map((item) => item.trim())
          : [];
        const fallbackCategories = [...new Set(list.map((doc) => doc.category).filter((name) => name !== UNCATEGORIZED))];
        if (active) {
          setDocuments(list);
          setCategories(storedCategories.length ? storedCategories : fallbackCategories);
        }
      } catch {
        if (active) setNotice("云端文档加载失败，请稍后重试");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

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
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (viewer) {
        setViewer(null);
        setViewerHeaderHidden(false);
      } else if (editorOpen) {
        setEditorOpen(false);
        setEditing(null);
      } else if (categoryManagerOpen) {
        setCategoryManagerOpen(false);
        setCategoryDraft("");
        setEditingCategory(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [categoryManagerOpen, editorOpen, viewer]);

  const commit = async (list: Doc[], nextCategories: string[] = categories) => {
    setDocuments(list);
    setCategories(nextCategories);
    try {
      await persistDocuments(list, nextCategories);
    } catch {
      setNotice("保存失败，请重试");
    }
  };

  const openAdd = () => {
    setEditing(null);
    setDraft(emptyDraft());
    setEditorOpen(true);
  };

  const openEdit = (doc: Doc) => {
    setEditing(doc);
    setDraft({ ...doc, file: null });
    setEditorOpen(true);
  };

  const openDoc = (doc: Doc) => {
    if (manageMode) {
      openEdit(doc);
      return;
    }
    setViewerHeaderHidden(false);
    setViewer(doc);
  };

  const closeEditor = () => {
    setEditorOpen(false);
    setEditing(null);
    setDraft(emptyDraft());
  };

  const pickFile = (file?: File | null) => {
    if (!file) return;
    if (!/\.html?$/i.test(file.name) && file.type !== "text/html") {
      setNotice("请选择 HTML 文件");
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setNotice("HTML 文件不能超过 2MB");
      return;
    }
    setDraft((current) => ({ ...current, file, htmlName: file.name }));
  };

  const onFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    pickFile(event.target.files?.[0]);
    event.target.value = "";
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(false);
    pickFile(event.dataTransfer.files?.[0]);
  };

  const saveDoc = async () => {
    if (!draft.title.trim()) {
      setNotice("请填写文档标题");
      return;
    }
    if (!draft.file && !draft.htmlUrl) {
      setNotice("请选择 HTML 文件");
      return;
    }
    setSaving(true);
    try {
      let htmlUrl = draft.htmlUrl;
      if (draft.file) htmlUrl = await uploadHtml(draft.file);
      const record: Doc = {
        id: editing?.id ?? draft.id,
        title: draft.title.trim(),
        summary: draft.summary.trim(),
        category: normalizedCategory(draft.category),
        htmlUrl,
        htmlName: draft.file?.name ?? draft.htmlName ?? "文档.html",
        updatedAt: new Date().toISOString(),
      };
      const list = editing
        ? documents.map((doc) => (doc.id === record.id ? record : doc))
        : [record, ...documents];
      await commit(list);
      closeEditor();
      setNotice(editing ? "文档已更新" : "文档已添加");
    } catch {
      setNotice("保存失败，请重试");
    } finally {
      setSaving(false);
    }
  };

  const deleteDoc = async (doc: Doc) => {
    if (!window.confirm(`删除“${doc.title}”？`)) return;
    try {
      await removeHtml(doc.htmlUrl);
    } catch {
      setNotice("云端文件删除失败，但已从列表移除");
    }
    await commit(documents.filter((item) => item.id !== doc.id));
  };

  const openCategoryManager = () => {
    setEditingCategory(null);
    setCategoryDraft("");
    setCategoryManagerOpen(true);
  };

  const closeCategoryManager = () => {
    setEditingCategory(null);
    setCategoryDraft("");
    setCategoryManagerOpen(false);
  };

  const saveCategory = async () => {
    const name = categoryDraft.trim();
    if (!name || name === UNCATEGORIZED) {
      setNotice("请输入有效的分类名称");
      return;
    }
    if (categories.includes(name)) {
      setNotice("该分类已存在");
      return;
    }
    await commit(documents, [...categories, name]);
    setCategoryDraft("");
    setNotice("分类已添加");
  };

  const startRenameCategory = (name: string) => {
    setEditingCategory(name);
    setCategoryDraft(name);
  };

  const renameCategory = async () => {
    if (!editingCategory) return;
    const name = categoryDraft.trim();
    if (!name || name === UNCATEGORIZED) {
      setNotice("请输入有效的分类名称");
      return;
    }
    if (name !== editingCategory && categories.includes(name)) {
      setNotice("该分类已存在");
      return;
    }
    const nextCategories = categories.map((item) => (item === editingCategory ? name : item));
    const nextDocs = documents.map((doc) => (doc.category === editingCategory ? { ...doc, category: name } : doc));
    await commit(nextDocs, nextCategories);
    if (activeCategory === editingCategory) setActiveCategory(name);
    setEditingCategory(null);
    setCategoryDraft("");
    setNotice("分类已重命名");
  };

  const deleteCategory = async (name: string) => {
    if (!window.confirm(`删除分类“${name}”？该分类下的文档会回到未分类。`)) return;
    const nextDocs = documents.map((doc) => (doc.category === name ? { ...doc, category: UNCATEGORIZED } : doc));
    await commit(nextDocs, categories.filter((item) => item !== name));
    if (activeCategory === name) setActiveCategory(ALL_CATEGORIES);
    setNotice("分类已删除");
  };

  const visibleDocuments = activeCategory === ALL_CATEGORIES
    ? documents
    : documents.filter((doc) => doc.category === activeCategory);

  return (
    <main className="min-h-screen px-4 pb-16 pt-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-text sm:text-3xl">学什么</h1>
          </div>
          <div className="flex items-center gap-2">
            {manageMode && (
              <>
                <button
                  type="button"
                  onClick={openCategoryManager}
                  className="rounded-xl border border-border bg-card px-4 py-2 text-sm font-medium text-text transition-colors hover:border-primary/40"
                >
                  分类管理
                </button>
                <button
                  type="button"
                  onClick={openAdd}
                  className="rounded-xl bg-primary px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90"
                >
                  ＋ 新增文档
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setManageMode((value) => !value)}
              className="rounded-xl border border-border bg-card px-4 py-2 text-sm font-medium text-text transition-colors hover:border-primary/40"
            >
              {manageMode ? "✓ 完成" : "✎ 管理"}
            </button>
          </div>
        </div>

        {notice && (
          <div className="mt-5 rounded-xl border border-primary/30 bg-primary/10 px-4 py-2.5 text-sm text-primary">
            {notice}
          </div>
        )}

        {!loading && documents.length > 0 && (
          <div className="mt-6 flex flex-wrap items-center gap-2">
            {[ALL_CATEGORIES, UNCATEGORIZED, ...categories].map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => setActiveCategory(name)}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                  activeCategory === name
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-card text-text-secondary hover:text-text"
                }`}
              >
                {name}
              </button>
            ))}
          </div>
        )}

        {loading ? (
          <div className="mt-12 text-center text-sm text-text-light">正在加载文档…</div>
        ) : documents.length === 0 ? (
          <div className="mt-12 rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center">
            <span className="text-5xl opacity-60">💬</span>
            <p className="mt-4 text-sm text-text-secondary">还没有文档，点击右上角“管理”后新增。</p>
          </div>
        ) : visibleDocuments.length === 0 ? (
          <div className="mt-12 rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center text-sm text-text-secondary">
            该分类暂无文档。
          </div>
        ) : (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visibleDocuments.map((doc) => (
              <div key={doc.id} className="group relative rounded-2xl border border-border bg-card p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg">
                <button type="button" onClick={() => openDoc(doc)} className="w-full text-left">
                  <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-2xl text-primary">📄</span>
                  <span className="mt-4 block truncate text-base font-semibold text-text">{doc.title}</span>
                  <span className="mt-2 block min-h-[40px] text-sm leading-relaxed text-text-secondary line-clamp-2">
                    {doc.summary || "点击打开文档学习"}
                  </span>
                  <span className="mt-4 flex items-center gap-2">
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] text-primary">{doc.category}</span>
                    <span className="text-xs text-text-light">{formatDate(doc.updatedAt)}</span>
                  </span>
                </button>
                {manageMode && (
                  <div className="absolute right-3 top-3 flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEdit(doc)}
                      className="rounded-lg border border-border bg-surface-alt px-2 py-1 text-xs text-text-secondary hover:text-text"
                    >
                      编辑
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteDoc(doc)}
                      className="rounded-lg border border-red-500/30 bg-red-500/10 px-2 py-1 text-xs text-red-500 hover:bg-red-500/20"
                    >
                      删除
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {editorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) closeEditor(); }}>
          <div role="dialog" aria-modal="true" aria-label="编辑文档" className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-text">{editing ? "编辑文档" : "新增文档"}</h2>
              <button type="button" onClick={closeEditor} className="rounded-lg px-2 py-1 text-text-light hover:bg-surface-alt hover:text-text" aria-label="关闭">✕</button>
            </div>
            <div className="mt-5 space-y-4">
              <label className="block text-sm text-text-secondary">
                标题
                <input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} className={`${fieldClass} mt-1.5`} placeholder="例如：结构化表达入门" maxLength={80} />
              </label>
              <label className="block text-sm text-text-secondary">
                简介
                <textarea value={draft.summary} onChange={(event) => setDraft({ ...draft, summary: event.target.value })} className={`${fieldClass} mt-1.5 min-h-[80px] resize-y`} placeholder="简要说明这份文档的内容" maxLength={240} />
              </label>
              <label className="block text-sm text-text-secondary">
                分类
                <select
                  value={draft.category || UNCATEGORIZED}
                  onChange={(event) => setDraft({ ...draft, category: event.target.value })}
                  className={`${fieldClass} mt-1.5`}
                >
                  <option value={UNCATEGORIZED}>{UNCATEGORIZED}</option>
                  {categories.map((name) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
              </label>
              <div>
                <input ref={fileRef} type="file" accept=".html,.htm,text/html" onChange={onFileChange} className="hidden" aria-label="HTML 文档文件" />
                <div
                  onDragOver={(event) => { event.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={onDrop}
                  className={`rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors ${dragOver ? "border-primary bg-primary/10" : "border-border bg-surface-alt"}`}
                >
                  <button type="button" onClick={() => fileRef.current?.click()} className="text-sm font-medium text-primary hover:underline">
                    选择 HTML 文件
                  </button>
                  <span className="mt-1 block text-xs text-text-light">或将文件拖到这里，最大 2MB</span>
                  {draft.htmlName && <span className="mt-2 block truncate text-xs text-text-secondary">当前文件：{draft.htmlName}</span>}
                </div>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" onClick={closeEditor} className="rounded-xl border border-border px-4 py-2 text-sm text-text-secondary hover:text-text">取消</button>
              <button type="button" onClick={() => void saveDoc()} disabled={saving} className="rounded-xl bg-primary px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
                {saving ? "保存中…" : "保存"}
              </button>
            </div>
          </div>
        </div>
      )}

      {categoryManagerOpen && (
        <div className="fixed inset-0 z-[55] flex items-center justify-center bg-black/60 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) closeCategoryManager(); }}>
          <div role="dialog" aria-modal="true" aria-label="分类管理" className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-text">分类管理</h2>
              <button type="button" onClick={closeCategoryManager} className="rounded-lg px-2 py-1 text-text-light hover:bg-surface-alt hover:text-text" aria-label="关闭">✕</button>
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <input
                value={categoryDraft}
                onChange={(event) => setCategoryDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  event.preventDefault();
                  void (editingCategory ? renameCategory() : saveCategory());
                }}
                className={`${fieldClass} flex-1`}
                placeholder="输入分类名称"
                maxLength={24}
              />
              <button
                type="button"
                onClick={() => void (editingCategory ? renameCategory() : saveCategory())}
                className="rounded-xl bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90"
              >
                {editingCategory ? "保存" : "添加"}
              </button>
              {editingCategory && (
                <button
                  type="button"
                  onClick={() => { setEditingCategory(null); setCategoryDraft(""); }}
                  className="rounded-xl border border-border px-4 py-2 text-sm text-text-secondary hover:text-text"
                >
                  取消
                </button>
              )}
            </div>
            <p className="mt-2 text-xs text-text-light">“未分类”为固定分类，不能重命名或删除。</p>
            <div className="mt-4 max-h-72 space-y-2 overflow-y-auto">
              <div className="flex items-center justify-between rounded-xl border border-border bg-surface-alt px-3 py-2 text-sm text-text-secondary">
                <span>{UNCATEGORIZED}</span>
                <span className="text-xs text-text-light">固定</span>
              </div>
              {categories.length === 0 ? (
                <p className="py-6 text-center text-sm text-text-light">还没有自定义分类</p>
              ) : categories.map((name) => (
                <div key={name} className="flex items-center justify-between rounded-xl border border-border px-3 py-2 text-sm text-text">
                  <span className="truncate">{name}</span>
                  <span className="ml-3 flex shrink-0 gap-2">
                    <button type="button" onClick={() => startRenameCategory(name)} className="text-xs text-primary hover:underline">重命名</button>
                    <button type="button" onClick={() => void deleteCategory(name)} className="text-xs text-red-500 hover:underline">删除</button>
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-6 flex justify-end">
              <button type="button" onClick={closeCategoryManager} className="rounded-xl border border-border px-4 py-2 text-sm text-text-secondary hover:text-text">完成</button>
            </div>
          </div>
        </div>
      )}

      {viewer && (
        <div className="fixed inset-0 z-[60] flex bg-card">
          <div role="dialog" aria-modal="true" aria-label={`${viewer.title} 文档`} className="flex h-full w-full flex-col overflow-hidden">
            <div className={`flex shrink-0 items-center justify-between overflow-hidden px-6 transition-all duration-200 ${viewerHeaderHidden ? "max-h-0 py-0 opacity-0 pointer-events-none" : "max-h-16 border-b border-border py-3 opacity-100"}`}>
              <div className="flex items-center gap-2 text-sm font-semibold text-text">
                <span className="text-xl">📄</span>
                {viewer.title}
              </div>
              <button
                type="button"
                onClick={() => { setViewer(null); setViewerHeaderHidden(false); }}
                className="rounded-lg px-2 py-1 text-text-light hover:bg-surface-alt hover:text-text"
                aria-label="关闭"
              >
                ✕
              </button>
            </div>
            <iframe
              ref={iframeRef}
              title={`${viewer.title} 文档`}
              src={proxiedHtmlUrl(viewer.htmlUrl)}
              sandbox="allow-scripts allow-popups"
              className="h-full w-full flex-1 border-0 bg-white"
            />
          </div>
        </div>
      )}
    </main>
  );
}
