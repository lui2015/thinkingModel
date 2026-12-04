/** 把一张 360×640 的卡片节点画成 1080×1920 PNG。
 *  html-to-image 会把全部计算样式抄进 SVG，容器单位和 3D 属性会让画面空白，
 *  而且图片 decode 可能一直不结束。这里只抄布局需要的属性，再自己栅格化。
 */

const CARD_W = 360;
const CARD_H = 640;
const SCALE = 3;

const KEEP = [
  "width", "height", "max-width", "min-height", "box-sizing",
  "display", "position", "top", "right", "bottom", "left", "z-index",
  "flex", "flex-grow", "flex-shrink", "flex-basis", "flex-direction", "flex-wrap",
  "align-items", "align-self", "justify-content", "gap", "column-gap", "row-gap",
  "margin-top", "margin-right", "margin-bottom", "margin-left",
  "padding-top", "padding-right", "padding-bottom", "padding-left",
  "border-top-width", "border-right-width", "border-bottom-width", "border-left-width",
  "border-top-style", "border-right-style", "border-bottom-style", "border-left-style",
  "border-top-color", "border-right-color", "border-bottom-color", "border-left-color",
  "border-radius", "overflow", "opacity",
  "background-color", "background-image", "background-size", "background-position", "background-repeat",
  "color", "font-family", "font-size", "font-weight", "font-style",
  "line-height", "letter-spacing", "text-align", "white-space", "overflow-wrap",
  "transform", "transform-origin", "box-shadow",
];

let fontCssPromise: Promise<string> | null = null;

function decls(cs: CSSStyleDeclaration): string {
  return KEEP.map((prop) => {
    const value = cs.getPropertyValue(prop);
    return value ? `${prop}:${value}` : "";
  }).filter(Boolean).join(";");
}

function copyBox(source: Element, target: HTMLElement) {
  target.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
  target.style.cssText = decls(getComputedStyle(source));
  // 背面样式自带 rotateY(180deg)，那是给 3D 翻面用的。导出时要正面朝向读者。
  if (source.classList.contains("ic-back")) target.style.transform = "none";
  const sourceKids = source.children;
  const targetKids = target.children;
  for (let i = 0; i < sourceKids.length && i < targetKids.length; i++) {
    copyBox(sourceKids[i], targetKids[i] as HTMLElement);
  }
}

function pseudoCss(source: Element, pseudo: "::before" | "::after", cls: string): string {
  const cs = getComputedStyle(source, pseudo);
  const content = cs.getPropertyValue("content");
  if (!content || content === "none" || content === "normal") return "";
  return `.${cls}${pseudo}{content:${content};${decls(cs)}}`;
}

async function fontCss(): Promise<string> {
  if (!fontCssPromise) fontCssPromise = buildFontCss();
  return fontCssPromise;
}

async function buildFontCss(): Promise<string> {
  const rules: string[] = [];
  for (const sheet of document.styleSheets) {
    let cssRules: CSSRuleList;
    try {
      cssRules = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of cssRules) {
      if (rule.type === CSSRule.FONT_FACE_RULE) rules.push(rule.cssText);
    }
  }
  const embedded = await Promise.all(rules.map(embedFontUrls));
  return embedded.join("\n");
}

async function embedFontUrls(css: string): Promise<string> {
  const matches = [...css.matchAll(/url\((['"]?)([^'")]+)\1\)/g)];
  let next = css;
  await Promise.all(matches.map(async (match) => {
    const raw = match[2];
    if (raw.startsWith("data:")) return;
    try {
      const res = await fetch(new URL(raw, location.origin).href);
      if (!res.ok) return;
      const bytes = new Uint8Array(await res.arrayBuffer());
      let binary = "";
      for (let i = 0; i < bytes.length; i += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      }
      next = next.replace(match[0], `url("data:font/woff2;base64,${btoa(binary)}")`);
    } catch {
      // 字体嵌不进去时退回系统字体，图片仍然能导出
    }
  }));
  return next;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const timer = window.setTimeout(() => reject(new Error("timeout")), 8000);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error("image"));
    };
    img.src = url;
  });
}

export async function captureCardPng(node: HTMLElement): Promise<string> {
  const clone = node.cloneNode(true) as HTMLElement;
  const pseudos: string[] = [];
  const sources = [node, ...node.querySelectorAll("*")];
  const clones = [clone, ...clone.querySelectorAll<HTMLElement>("*")];
  sources.forEach((source, i) => {
    const target = clones[i];
    if (!target) return;
    const cls = `ic-cap-${i}`;
    target.classList.add(cls);
    const before = pseudoCss(source, "::before", cls);
    const after = pseudoCss(source, "::after", cls);
    if (before) pseudos.push(before);
    if (after) pseudos.push(after);
  });
  copyBox(node, clone);
  clone.style.position = "relative";
  clone.style.left = "0";
  clone.style.top = "0";
  clone.style.margin = "0";
  clone.style.transform = "none";
  clone.style.width = `${CARD_W}px`;
  clone.style.height = `${CARD_H}px`;

  const style = document.createElement("style");
  style.textContent = `${await fontCss()}\n${pseudos.join("\n")}`;
  clone.insertBefore(style, clone.firstChild);

  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", String(CARD_W));
  svg.setAttribute("height", String(CARD_H));
  svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const foreign = document.createElementNS("http://www.w3.org/2000/svg", "foreignObject");
  foreign.setAttribute("width", "100%");
  foreign.setAttribute("height", "100%");
  foreign.appendChild(clone);
  svg.appendChild(foreign);

  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
  const img = await loadImage(url);
  const canvas = document.createElement("canvas");
  canvas.width = CARD_W * SCALE;
  canvas.height = CARD_H * SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png");
}
