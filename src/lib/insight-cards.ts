/**
 * 认知卡片：数据结构、配色与「用户上传信息 → 卡片」的解析层。
 * 这里保持纯函数，不引用 models 数据，避免整份模型库被打进客户端 bundle。
 */

export interface InsightPalette {
  id: string;
  name: string;
  color: string;
  soft: string;
  bg: string;
  deep: string;
}

/** 参考截图的四套主色 + 一套品牌色 */
export const insightPalettes: InsightPalette[] = [
  { id: "amber", name: "暖橘", color: "#DF5A31", soft: "#FBE0C9", bg: "#FFF9F1", deep: "#7A2B12" },
  { id: "blue", name: "靛蓝", color: "#3B4BE0", soft: "#DCE3FF", bg: "#F7F9FF", deep: "#1E2A8A" },
  { id: "green", name: "青绿", color: "#2F8C6B", soft: "#D8EFE3", bg: "#F5FBF7", deep: "#18543F" },
  { id: "purple", name: "紫罗兰", color: "#6B3AE0", soft: "#E6DAFF", bg: "#FBF8FF", deep: "#3B1C86" },
  { id: "pink", name: "洋红", color: "#D62E7E", soft: "#FBD9E9", bg: "#FFF7FB", deep: "#82154B" },
];

export function getPalette(id: string): InsightPalette {
  return insightPalettes.find((p) => p.id === id) ?? insightPalettes[0];
}

export function paletteStyle(id: string): React.CSSProperties {
  const p = getPalette(id);
  return {
    "--ic-color": p.color,
    "--ic-soft": p.soft,
    "--ic-bg": p.bg,
    "--ic-deep": p.deep,
  } as React.CSSProperties;
}

export interface InsightCard {
  id: string;
  topic: string;
  title: string;
  highlight: string;
  plain: string;
  howto: string;
  detail: string;
  icon: string;
  source: string;
  paletteId: string;
  category: string;
  subtitle: string;
  scenes: string[];
  steps: string[];
  pitfalls: string[];
  modelSlug?: string;
  modelTitle?: string;
  origin: "builtin" | "custom";
}

export const CARD_STORAGE_KEY = "mm-insight-cards";
export const MAX_CUSTOM_CARDS = 200;
export const MAX_IMPORT_CARDS = 100;
export const MAX_UPLOAD_BYTES = 1024 * 1024;

/** 把标题拆成「正文 + 高亮词（+ 尾部标点）」，用于复刻参考图的大字高亮效果 */
export interface TitleParts {
  head: string;
  focus: string;
  tail: string;
}

export function splitTitle(title: string, highlight?: string): TitleParts {
  const wanted = highlight?.trim();
  if (wanted) {
    const at = title.indexOf(wanted);
    if (at >= 0) {
      return {
        head: title.slice(0, at),
        focus: wanted,
        tail: title.slice(at + wanted.length),
      };
    }
  }

  const body = title.replace(/[。！？!?，,；;：:、"'“”\s]+$/g, "");
  const tail = title.slice(body.length);
  const marks = ["，", ",", "；", ";", "：", ":", "、", "—", "–"];
  let last = -1;
  for (const m of marks) last = Math.max(last, body.lastIndexOf(m));

  if (last >= 1) {
    const focus = body.slice(last + 1);
    if (focus.length >= 2 && focus.length <= 16) {
      return { head: body.slice(0, last + 1), focus, tail };
    }
  }
  const n = Math.min(6, Math.max(2, Math.floor(body.length / 3)));
  return { head: body.slice(0, body.length - n), focus: body.slice(body.length - n), tail };
}

function clean(value: unknown, max: number): string {
  if (typeof value !== "string" && typeof value !== "number") return "";
  return String(value)
    .replace(/<[^>]*>/g, "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

const FIELD_ALIASES: Record<string, keyof DraftFields> = {
  标题: "title", 题目: "title", 金句: "title", headline: "title", title: "title", name: "title",
  高亮: "highlight", 重点: "highlight", 强调: "highlight", highlight: "highlight",
  标签: "topic", 主题: "topic", 分类: "topic", topic: "topic", tag: "topic", label: "topic", category: "topic",
  大白话: "plain", 解读: "plain", 正文: "plain", 说明: "plain", 内容: "plain",
  plain: "plain", summary: "plain", intro: "plain", introduction: "plain", description: "plain", content: "plain",
  怎么用: "howto", 用法: "howto", 建议: "howto", 行动: "howto",
  howto: "howto", tip: "howto", action: "howto", usage: "howto",
  署名: "source", 来源: "source", 作者: "source", source: "source", author: "source", by: "source",
  配色: "paletteId", 主题色: "paletteId", palette: "paletteId", paletteid: "paletteId", color: "paletteId",
};

interface DraftFields {
  title: string;
  highlight: string;
  topic: string;
  plain: string;
  howto: string;
  source: string;
  paletteId: string;
}

function pickValue(obj: Record<string, unknown>, field: keyof DraftFields): string {
  for (const [key, value] of Object.entries(obj)) {
    if (FIELD_ALIASES[key.trim().toLowerCase()] === field) return clean(value, 400);
  }
  return "";
}

function newId(index: number): string {
  return `custom-${Date.now().toString(36)}-${index}-${Math.random().toString(36).slice(2, 7)}`;
}

/** 把任意一条上传记录规范化成卡片；信息不足时返回 null */
export function draftToCard(raw: unknown, index: number): InsightCard | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  const title = clean(pickValue(obj, "title") || obj.title, 60);
  if (!title) return null;
  const plain = clean(pickValue(obj, "plain"), 300);
  const howto = clean(pickValue(obj, "howto"), 180);
  if (!plain && !howto) return null;

  const highlight = clean(pickValue(obj, "highlight"), 30);
  const paletteRaw = clean(pickValue(obj, "paletteId"), 20).toLowerCase();
  const paletteId = insightPalettes.some((p) => p.id === paletteRaw)
    ? paletteRaw
    : insightPalettes[index % insightPalettes.length].id;
  const storedId = typeof obj.id === "string" && obj.id.startsWith("custom-")
    ? obj.id.slice(0, 80)
    : "";

  return {
    id: storedId || newId(index),
    topic: clean(pickValue(obj, "topic"), 20) || "关于我的洞察",
    title,
    highlight: highlight || splitTitle(title).focus,
    plain: plain || howto,
    howto: howto || "把它记下来，下一次遇到类似情境时主动用一次。",
    detail: plain || howto,
    icon: "✦",
    source: clean(pickValue(obj, "source"), 24) || "我的上传",
    paletteId,
    category: "custom",
    subtitle: "来自我上传的信息",
    scenes: [],
    steps: [],
    pitfalls: [],
    origin: "custom",
  };
}

export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"' && field === "") {
      quoted = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch !== "\r") {
      field += ch;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ""));
}

function looksLikeCsv(text: string): boolean {
  const first = text.split(/\r?\n/, 1)[0] ?? "";
  if (!first.includes(",")) return false;
  return first.split(",").some((cell) => Boolean(FIELD_ALIASES[cell.replace(/["'\s]/g, "").toLowerCase()]));
}

function fromCsv(text: string): InsightCard[] {
  const rows = parseCsvRows(text);
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  return rows
    .slice(1)
    .map((cells, i) => {
      const obj: Record<string, unknown> = {};
      headers.forEach((h, j) => {
        obj[h] = cells[j] ?? "";
      });
      return draftToCard(obj, i);
    })
    .filter((c): c is InsightCard => c !== null);
}

/** 支持「标签: / 标题: / 大白话: / 怎么用:」块，以及 `|` 分隔的一行一张卡 */
function fromStructuredText(text: string): InsightCard[] {
  const cards: InsightCard[] = [];
  let draft: Record<string, unknown> = {};
  let extras: string[] = [];

  const flush = () => {
    if (extras.length && !draft.plain) draft.plain = extras.join(" ");
    const card = draftToCard(draft, cards.length);
    if (card) cards.push(card);
    draft = {};
    extras = [];
  };

  text.split(/\r?\n/).forEach((raw) => {
    const line = raw.trim();
    if (!line || /^-{3,}$/.test(line)) {
      flush();
      return;
    }

    const labeled = line.match(/^(?:[-*#]+\s*)?([\u4e00-\u9fa5A-Za-z_]{1,12})\s*[:：]\s*(.+)$/);
    const key = labeled?.[1]?.trim().toLowerCase() ?? "";
    const field = FIELD_ALIASES[key];
    if (labeled && field) {
      if (draft[field]) flush(); // 同名标签再次出现，视为下一张卡片
      draft[field] = labeled[2].trim();
      return;
    }

    if (line.includes("|")) {
      const cells = line.split("|").map((c) => c.trim());
      if (cells[0] && FIELD_ALIASES[cells[0].toLowerCase()]) return; // 表头
      flush();
      const obj: Record<string, unknown> = {};
      if (cells.length >= 4) {
        obj.topic = cells[0];
        obj.title = cells[1];
        obj.plain = cells[2];
        obj.howto = cells[3];
        if (cells[4]) obj.source = cells[4];
      } else if (cells.length === 3) {
        obj.title = cells[0];
        obj.plain = cells[1];
        obj.howto = cells[2];
      } else if (cells.length === 2) {
        obj.title = cells[0];
        obj.plain = cells[1];
      }
      const card = draftToCard(obj, cards.length);
      if (card) cards.push(card);
      return;
    }

    if (/^#{1,6}\s+/.test(line)) {
      if (draft.title) flush();
      draft.title = line.replace(/^#{1,6}\s+/, "");
      return;
    }
    const plainLine = line.replace(/^[-*•]\s*/, "");
    if (!draft.title) draft.title = plainLine;
    else extras.push(plainLine);
  });
  flush();

  if (cards.length) return cards;

  // 兜底：整段文字当作一张卡片，首行做标题，其余做「大白话」
  const [first = "", ...rest] = text.split(/\r?\n/).map((l) => l.trim());
  return [
    draftToCard(
      {
        topic: "关于我的洞察",
        title: first || "我的一段洞察",
        plain: rest.filter(Boolean).join(" ") || first,
        howto: "把它记下来，下一次遇到类似情境时主动用一次。",
      },
      0,
    ),
  ].filter((c): c is InsightCard => c !== null);
}

export interface ParseResult {
  cards: InsightCard[];
  error?: string;
  warning?: string;
}

/** 解析 .txt / .md / .csv / .json 文件内容 */
export function parseCardSource(filename: string, text: string): ParseResult {
  const content = text.replace(/^\uFEFF/, "").trim();
  if (!content) return { cards: [], error: "文件内容为空，请换一个文件试试" };

  const ext = filename.toLowerCase().split(".").pop() ?? "";
  if (ext === "json" || content.startsWith("[") || content.startsWith("{")) {
    let data: unknown;
    try {
      data = JSON.parse(content);
    } catch {
      return { cards: [], error: "JSON 格式有误，请检查引号和逗号" };
    }
    const list = Array.isArray(data)
      ? data
      : data && typeof data === "object" && Array.isArray((data as { cards?: unknown }).cards)
        ? ((data as { cards: unknown[] }).cards)
        : [data];
    const cards = list
      .slice(0, MAX_IMPORT_CARDS)
      .map((item, i) => draftToCard(item, i))
      .filter((c): c is InsightCard => c !== null);
    if (!cards.length) {
      return { cards: [], error: "没有识别到卡片：每张至少需要「标题」和「大白话 / 怎么用」" };
    }
    return {
      cards,
      warning: list.length > MAX_IMPORT_CARDS ? `单次最多导入 ${MAX_IMPORT_CARDS} 张，已截取前 ${MAX_IMPORT_CARDS} 张` : undefined,
    };
  }

  const parsed = ext === "csv" || looksLikeCsv(content) ? fromCsv(content) : fromStructuredText(content);
  if (!parsed.length) return { cards: [], error: "没有识别到卡片内容，请按示例格式填写" };
  return {
    cards: parsed.slice(0, MAX_IMPORT_CARDS),
    warning:
      parsed.length > MAX_IMPORT_CARDS
        ? `单次最多导入 ${MAX_IMPORT_CARDS} 张，已截取前 ${MAX_IMPORT_CARDS} 张`
        : undefined,
  };
}

export const TEXT_EXAMPLE = `关于决策 | 别急着选，先问代价 | 每个选项都在偷偷收费，只是账单来得有早有晚。 | 下次纠结时，把「一年后要付什么」写在选项旁边。
关于成长 | 学新词短期没用，长期却是版图扩张 | 今天既不加薪也不涨粉，像往空地里丢了一粒种子。 | 每天挑一个陌生词，用它写一句自己的观察。

标签：关于关系
标题：多和让你有收获的人相处
大白话：饭局上被拿来衬别人的排场，你花的时间只换来一句「看他多阔」。
怎么用：约人之前先想一想：这顿饭我能带走什么？`;
