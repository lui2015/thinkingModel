export const SCROLL_MESSAGE_TYPE = "thinkingmodel-learn-scroll";

const INJECTED_SCRIPT = `<script>
(function () {
  if (window.__tmScrollNotifier) return;
  window.__tmScrollNotifier = true;
  var pending = false;
  var y = 0;
  function getY(e) {
    var target = e && e.target;
    if (target && target !== document && target !== document.documentElement && typeof target.scrollTop === "number") {
      return target.scrollTop;
    }
    return window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
  }
  function send() {
    pending = false;
    try { parent.postMessage({ type: "thinkingmodel-learn-scroll", y: y }, "*"); } catch (err) {}
  }
  function onScroll(e) {
    y = getY(e);
    if (!pending) { pending = true; requestAnimationFrame(send); }
  }
  document.addEventListener("scroll", onScroll, true);
  window.addEventListener("scroll", onScroll, { passive: true });
  send();
})();
<\/script>`;

export function withScrollNotifier(html: string) {
  if (html.includes(SCROLL_MESSAGE_TYPE)) return html;
  if (/<\/body\s*>/i.test(html)) {
    return html.replace(/<\/body\s*>/i, `${INJECTED_SCRIPT}</body>`);
  }
  return `${html}${INJECTED_SCRIPT}`;
}
