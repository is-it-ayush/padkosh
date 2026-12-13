import { useEffect, useRef, useState } from "react";
import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceRadial,
  forceSimulation,
  forceX,
  forceY,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from "d3-force";
import { normaliseHi, type TermResponse } from "@padkosh/shared";

// token: a shared English word; htoken: a shared Hindi word, hanging off the translation that has it
type Kind = "center" | "tr" | "token" | "htoken" | "nb";

interface N extends SimulationNodeDatum {
  key: string;
  kind: Kind;
  label: string;
  sub?: string | null;
  termId?: number;
}
type L = SimulationLinkDatum<N> & { kind: Kind };

function build(data: TermResponse, lang: string): { nodes: N[]; links: L[] } {
  const { term, neighbours } = data;
  const nodes: N[] = [];
  const links: L[] = [];
  const own = term.translations.filter((t) => t.lang === lang);
  const center: N = { key: "c", kind: "center", label: term.en, sub: own[0]?.text, fx: 0, fy: 0 };
  nodes.push(center);
  const trs = own.slice(0, 6).map((t, i) => {
    const n: N = { key: `tr${i}`, kind: "tr", label: t.text };
    nodes.push(n);
    links.push({ source: center, target: n, kind: "tr" });
    return { n, words: normaliseHi(t.text).split(" ") };
  });
  const hwords = new Map<string, N>();
  for (const nb of neighbours) {
    for (const w of nb.sharedHi) {
      if (hwords.has(w)) continue;
      const hn: N = { key: `htok:${w}`, kind: "htoken", label: w };
      hwords.set(w, hn);
      nodes.push(hn);
      links.push({ source: trs.find((t) => t.words.includes(w))?.n ?? center, target: hn, kind: "htoken" });
    }
  }
  const tokens = new Map<string, N>();
  for (const nb of neighbours) {
    for (const s of nb.shared) {
      if (!tokens.has(s)) {
        const tn: N = { key: `tok:${s}`, kind: "token", label: s };
        tokens.set(s, tn);
        nodes.push(tn);
        links.push({ source: center, target: tn, kind: "token" });
      }
    }
  }
  for (const nb of neighbours) {
    const n: N = { key: `nb${nb.id}`, kind: "nb", label: nb.en, sub: nb.text, termId: nb.id };
    nodes.push(n);
    for (const s of nb.shared) links.push({ source: tokens.get(s)!, target: n, kind: "nb" });
    for (const w of nb.sharedHi) links.push({ source: hwords.get(w)!, target: n, kind: "nb" });
  }
  return { nodes, links };
}

function css(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/**
 * Canvas force graph of a term's lexical neighbourhood:
 * centre term → its translations, centre → shared English words and translation → shared Hindi
 * words → related terms.
 */
export function TermGraph({
  data,
  lang,
  onOpen,
}: {
  data: TermResponse;
  lang: string;
  onOpen: (id: number) => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const openRef = useRef(onOpen);
  openRef.current = onOpen;
  const [expanded, setExpanded] = useState(false);
  const expandedRef = useRef(expanded);
  expandedRef.current = expanded;
  const refit = useRef<() => void>(() => {});
  const clearSel = useRef<() => void>(() => {});
  const [sel, setSel] = useState<{ label: string; sub?: string | null; termId?: number } | null>(null);

  useEffect(() => {
    const el = canvas.current!;
    const box = wrap.current!;
    const ctx = el.getContext("2d")!;
    const { nodes, links } = build(data, lang);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const nbCount = nodes.filter((n) => n.kind === "nb").length;
    // ring big enough to give each related term ~70px of arc
    const nbRing = Math.max(170, (nbCount * 46) / (2 * Math.PI));
    const dense = nbCount > 16;

    let w = 0;
    let h = 0;
    const view = { x: 0, y: 0, k: 1 };
    let userMoved = false;
    let hover: N | null = null; // mouse hover
    let picked: N | null = null; // tap / click selection
    const focus = () => hover ?? picked;
    const select = (n: N | null) => {
      picked = n;
      setSel(n && n.kind === "nb" ? { label: n.label, sub: n.sub, termId: n.termId } : null);
      draw();
    };
    clearSel.current = () => select(null);
    let colors = { ink: "", muted: "", paper: "", signal: "#e30613" };
    const readColors = () => {
      colors = { ink: css("--ink"), muted: css("--muted"), paper: css("--paper"), signal: "#e30613" };
    };
    readColors();

    const neighbourSet = (n: N | null): Set<N> => {
      const s = new Set<N>();
      if (!n) return s;
      s.add(n);
      for (const l of links) {
        const a = l.source as N;
        const b = l.target as N;
        if (a === n) s.add(b);
        if (b === n) s.add(a);
      }
      return s;
    };

    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.translate(w / 2 + view.x, h / 2 + view.y);
      ctx.scale(view.k, view.k);
      const f = focus();
      const lit = neighbourSet(f);
      const dim = (n: N) => f !== null && !lit.has(n);
      // keep text and dots at screen size when zoomed out, so a phone stays legible
      const u = 1 / Math.min(1, view.k);
      const compact = w < 640;
      const showNbLabel = (n: N) => (f ? lit.has(n) : !compact || nbCount <= 12);

      for (const l of links) {
        const a = l.source as N;
        const b = l.target as N;
        const on = f && lit.has(a) && lit.has(b) && (a === f || b === f);
        ctx.globalAlpha = f ? (on ? 1 : 0.08) : l.kind === "nb" ? 0.35 : 0.6;
        ctx.strokeStyle = on || l.kind === "tr" ? colors.signal : colors.ink;
        ctx.lineWidth = on ? 1.5 / view.k : 1 / view.k;
        ctx.beginPath();
        ctx.moveTo(a.x!, a.y!);
        ctx.lineTo(b.x!, b.y!);
        ctx.stroke();
      }

      ctx.textBaseline = "middle";
      const font = (wt: number, px: number, fam: "en" | "hi") =>
        `${wt} ${px * u}px ${fam === "en" ? "'Inter Variable'" : "'Noto Sans Devanagari Variable'"}, sans-serif`;
      for (const n of nodes) {
        ctx.globalAlpha = dim(n) ? 0.15 : 1;
        const x = n.x!;
        const y = n.y!;
        ctx.textAlign = "left";
        switch (n.kind) {
          case "center": {
            ctx.fillStyle = colors.signal;
            ctx.beginPath();
            ctx.arc(x, y, 9 * u, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = colors.ink;
            ctx.font = font(700, 16, "en");
            ctx.fillText(n.label, x + 16 * u, y - 8 * u);
            if (n.sub) {
              ctx.font = font(600, 15, "hi");
              ctx.fillStyle = colors.signal;
              ctx.fillText(n.sub, x + 16 * u, y + 11 * u);
            }
            break;
          }
          case "tr": {
            ctx.strokeStyle = colors.signal;
            ctx.lineWidth = 1.5 * u;
            ctx.fillStyle = colors.paper;
            ctx.beginPath();
            ctx.arc(x, y, 5 * u, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = colors.ink;
            ctx.font = font(500, 14, "hi");
            ctx.fillText(n.label, x + 10 * u, y);
            break;
          }
          case "token": {
            ctx.fillStyle = colors.ink;
            ctx.fillRect(x - 4 * u, y - 4 * u, 8 * u, 8 * u);
            ctx.font = font(700, 10, "en");
            ctx.letterSpacing = `${u}px`;
            ctx.fillText(n.label.toUpperCase(), x + 9 * u, y);
            ctx.letterSpacing = "0px";
            break;
          }
          case "htoken": {
            ctx.fillStyle = colors.signal;
            ctx.fillRect(x - 4 * u, y - 4 * u, 8 * u, 8 * u);
            ctx.fillStyle = colors.ink;
            ctx.font = font(600, 13, "hi");
            ctx.fillText(n.label, x + 9 * u, y);
            break;
          }
          case "nb": {
            const on = n === f;
            ctx.fillStyle = on ? colors.signal : colors.paper;
            ctx.strokeStyle = on ? colors.signal : colors.ink;
            ctx.lineWidth = u;
            ctx.beginPath();
            ctx.arc(x, y, (on ? 5 : 3.5) * u, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            if (!showNbLabel(n)) break;
            // labels point away from the centre, so the ring reads outward on both sides
            const left = x < 0;
            ctx.textAlign = left ? "right" : "left";
            const tx = x + (left ? -8 : 8) * u;
            ctx.fillStyle = on ? colors.signal : colors.ink;
            ctx.font = font(on ? 600 : 400, 12, "en");
            ctx.fillText(n.label, tx, y - 6 * u);
            if (n.sub && (!dense || on)) {
              ctx.fillStyle = colors.muted;
              ctx.font = font(400, 12, "hi");
              ctx.fillText(n.sub, tx, y + 8 * u);
            }
            break;
          }
        }
      }
      ctx.textAlign = "left";
      ctx.globalAlpha = 1;
    };

    const sim = forceSimulation<N>(nodes)
      .force(
        "link",
        forceLink<N, L>(links)
          .distance((l) => (l.kind === "tr" ? 70 : l.kind === "token" ? 120 : l.kind === "htoken" ? 60 : 90))
          .strength((l) => (l.kind === "nb" ? 0.03 : 0.9)),
      )
      .force("charge", forceManyBody<N>().strength((n) => (n.kind === "nb" ? -120 : -300)))
      .force("collide", forceCollide<N>((n) => (n.kind === "nb" ? 30 : 22)))
      .force(
        "radial",
        forceRadial<N>((n) => (n.kind === "tr" ? 80 : n.kind === "token" ? 120 : n.kind === "htoken" ? 135 : nbRing), 0, 0).strength((n) =>
          n.kind === "nb" ? 0.8 : 0.3,
        ),
      )
      .force("x", forceX<N>(0).strength(0.01))
      .force("y", forceY<N>(0).strength(0.02))
      .on("tick", draw);
    if (reduced) {
      sim.stop();
      sim.tick(300);
    }

    const resize = () => {
      const r = box.getBoundingClientRect();
      w = r.width;
      h = r.height;
      const dpr = window.devicePixelRatio || 1;
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
      el.style.width = `${w}px`;
      el.style.height = `${h}px`;
      if (!userMoved) fit();
      draw();
    };
    const fit = () => {
      // ring plus outward labels; on narrow screens labels are drawn at screen size, so fit the ring itself
      const margin = w < 640 ? 70 : 150;
      view.k = Math.min(1, (h / 2 - 24) / (nbRing + 30), (w / 2 - 12) / (nbRing + margin));
      view.x = 0;
      view.y = 0;
    };
    refit.current = () => {
      userMoved = false;
      resize();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(box);
    resize();

    // theme changes repaint with new colours
    const mo = new MutationObserver(() => {
      readColors();
      draw();
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    const toWorld = (e: PointerEvent | WheelEvent) => {
      const r = el.getBoundingClientRect();
      return {
        x: (e.clientX - r.left - w / 2 - view.x) / view.k,
        y: (e.clientY - r.top - h / 2 - view.y) / view.k,
      };
    };
    const pick = (e: PointerEvent): N | null => {
      const p = toWorld(e);
      let best: N | null = null;
      let bd = ((e.pointerType === "mouse" ? 14 : 24) / view.k) ** 2;
      for (const n of nodes) {
        const d = (n.x! - p.x) ** 2 + (n.y! - p.y) ** 2;
        if (d < bd) {
          bd = d;
          best = n;
        }
      }
      return best;
    };

    // Inline on a touch screen the page must keep scrolling, so only taps are handled there;
    // dragging, panning and pinching need the expanded view (or a mouse).
    const gestures = (e: PointerEvent) => e.pointerType === "mouse" || expandedRef.current;
    const pts = new Map<number, { x: number; y: number }>();
    let pinch: { d: number; k: number } | null = null;
    let drag: { node: N | null; sx: number; sy: number; vx: number; vy: number; moved: boolean } | null = null;

    const zoomAt = (cx: number, cy: number, k: number) => {
      const r = el.getBoundingClientRect();
      const mx = cx - r.left - w / 2;
      const my = cy - r.top - h / 2;
      k = Math.min(3, Math.max(0.25, k));
      view.x = mx - ((mx - view.x) * k) / view.k;
      view.y = my - ((my - view.y) * k) / view.k;
      view.k = k;
      userMoved = true;
      draw();
    };
    const spread = () => {
      const [a, b] = [...pts.values()];
      return { d: Math.hypot(a!.x - b!.x, a!.y - b!.y), cx: (a!.x + b!.x) / 2, cy: (a!.y + b!.y) / 2 };
    };

    const down = (e: PointerEvent) => {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2 && gestures(e)) {
        const s = spread();
        pinch = { d: s.d, k: view.k };
        if (drag?.node) drag.node.fx = drag.node.fy = null;
        drag = null;
        return;
      }
      const node = pick(e);
      drag = { node, sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y, moved: false };
      if (!gestures(e)) return;
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // pointer already gone (e.g. synthetic or cancelled)
      }
      if (node && node.kind !== "center") {
        node.fx = node.x;
        node.fy = node.y;
        if (!reduced) sim.alphaTarget(0.2).restart();
      }
    };
    const move = (e: PointerEvent) => {
      if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pts.size === 2) {
        const s = spread();
        zoomAt(s.cx, s.cy, (pinch.k * s.d) / pinch.d);
        return;
      }
      if (drag) {
        const dx = e.clientX - drag.sx;
        const dy = e.clientY - drag.sy;
        if (Math.abs(dx) + Math.abs(dy) > 6) drag.moved = true;
        if (!gestures(e)) return;
        if (drag.node && drag.node.kind !== "center") {
          const p = toWorld(e);
          drag.node.fx = p.x;
          drag.node.fy = p.y;
          if (reduced) {
            drag.node.x = p.x;
            drag.node.y = p.y;
          }
        } else if (!drag.node) {
          userMoved = true;
          view.x = drag.vx + dx;
          view.y = drag.vy + dy;
        }
        draw();
        return;
      }
      if (e.pointerType !== "mouse") return;
      const n = pick(e);
      if (n !== hover) {
        hover = n;
        el.style.cursor = n?.kind === "nb" ? "pointer" : n ? "grab" : "move";
        draw();
      }
    };
    const up = (e: PointerEvent) => {
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (!drag) return;
      const { node, moved } = drag;
      drag = null;
      if (node && node.kind !== "center") {
        node.fx = null;
        node.fy = null;
        sim.alphaTarget(0);
      }
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      if (moved) return;
      if (e.pointerType === "mouse") {
        // mouse: hover already previews, so a click opens
        if (node?.kind === "nb" && node.termId) openRef.current(node.termId);
        else select(node && node.kind !== "center" ? node : null);
      } else {
        // touch: first tap selects (highlights + card), tapping the same term again opens it
        if (node && node === picked && node.kind === "nb" && node.termId) openRef.current(node.termId);
        else select(node && node.kind !== "center" ? node : null);
      }
    };
    const cancel = (e: PointerEvent) => {
      pts.delete(e.pointerId);
      pinch = null;
      if (drag?.node) drag.node.fx = drag.node.fy = null;
      drag = null;
    };
    const leave = () => {
      if (!drag && hover) {
        hover = null;
        draw();
      }
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomAt(e.clientX, e.clientY, view.k * Math.exp(-e.deltaY * 0.0015));
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", cancel);
    el.addEventListener("pointerleave", leave);
    el.addEventListener("wheel", wheel, { passive: false });

    // fonts may arrive after first paint
    void document.fonts?.ready.then(draw);

    return () => {
      setSel(null);
      sim.stop();
      ro.disconnect();
      mo.disconnect();
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", cancel);
      el.removeEventListener("pointerleave", leave);
      el.removeEventListener("wheel", wheel);
    };
  }, [data, lang]);

  // expanded: refit, lock page scroll, Escape closes
  useEffect(() => {
    refit.current();
    if (!expanded) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [expanded]);

  return (
    <div
      ref={wrap}
      className={`overflow-hidden bg-paper ${
        expanded
          ? "fixed inset-0 z-50 touch-none"
          : "relative h-[440px] w-full touch-pan-y border border-rule sm:h-[600px]"
      }`}
    >
      <canvas
        ref={canvas}
        role="img"
        aria-label={`Graph of terms related to ${data.term.en}. The same terms are listed below.`}
      />
      <button
        type="button"
        onClick={() => setExpanded((x) => !x)}
        className="label absolute top-3 right-3 border border-rule bg-paper px-2.5 py-1.5 transition-colors hover:bg-ink hover:text-paper"
      >
        {expanded ? "Close ✕" : "Expand ⤢"}
      </button>
      {sel ? (
        <div className="absolute inset-x-3 bottom-3 flex items-center gap-3 border border-rule bg-paper p-3">
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{sel.label}</p>
            {sel.sub && (
              <p lang={lang} className="truncate text-muted">
                {sel.sub}
              </p>
            )}
          </div>
          <button type="button" onClick={() => clearSel.current()} className="label px-2 py-2" aria-label="Clear selection">
            ✕
          </button>
          {sel.termId && (
            <button
              type="button"
              onClick={() => onOpen(sel.termId!)}
              className="shrink-0 bg-signal px-3 py-2 text-sm font-semibold text-paper"
            >
              Open →
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="label pointer-events-none absolute bottom-3 left-3 flex flex-wrap gap-x-4 gap-y-1 pr-3">
            <span className="flex items-center gap-1.5">
              <i className="inline-block size-2.5 rounded-full bg-signal" /> term
            </span>
            <span className="flex items-center gap-1.5">
              <i className="inline-block size-2.5 rounded-full border-[1.5px] border-signal" /> translation
            </span>
            <span className="flex items-center gap-1.5">
              <i className="inline-block size-2 bg-ink" /> shared word
            </span>
            {data.neighbours.some((n) => n.sharedHi.length) && (
              <span className="flex items-center gap-1.5">
                <i className="inline-block size-2 bg-signal" /> shared Hindi word
              </span>
            )}
            <span className="flex items-center gap-1.5">
              <i className="inline-block size-2 rounded-full border border-ink" /> related
            </span>
          </div>
          <p className="label pointer-events-none absolute top-3 left-3 sm:hidden">
            {expanded ? "pinch · drag · tap" : "tap a dot"}
          </p>
          <p className="label pointer-events-none absolute right-3 bottom-3 hidden lg:block">
            drag · scroll to zoom · click to open
          </p>
        </>
      )}
    </div>
  );
}
