import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { DEFAULT_TIMING, animFor } from './specs';
import type { Shape } from './rig';

const ease = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * x);
const html = (shapes: Shape[]) => shapes.map(s =>
  `<path d="${s.d}" fill="${s.fill ?? 'none'}"${s.stroke ? ` stroke="${s.stroke}" stroke-width="${s.sw ?? 1}" stroke-linecap="round"` : ''}${s.op != null ? ` opacity="${s.op}"` : ''}/>`).join('');

/** Hareket animasyonu. still: tek kare (liste önizlemesi). onPhase: aşama/nefes yazısı için. */
export default function ExerciseAnim({ id, still, paused, speed = 1, className = '', onPhase }: {
  id: string; still?: number; paused?: boolean; speed?: number; className?: string;
  onPhase?: (phase: string, breath: string) => void;
}) {
  const spec = animFor(id);
  const svg = useRef<SVGSVGElement>(null);
  const g = useRef<SVGGElement>(null);
  const state = useRef({ paused: !!paused, speed, clock: 0, last: 0, visible: true, phase: '' });
  state.current.paused = !!paused;
  state.current.speed = speed;

  // Görünüm kutusu: birkaç karenin sınırlarına göre
  useLayoutEffect(() => {
    if (!spec || !g.current || !svg.current) return;
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const t of still != null ? [still] : [0, 0.5, 1]) {
      g.current.innerHTML = html(spec.frame(t));
      const b = g.current.getBBox();
      x1 = Math.min(x1, b.x); y1 = Math.min(y1, b.y); x2 = Math.max(x2, b.x + b.width); y2 = Math.max(y2, b.y + b.height);
    }
    const pad = 10, w = x2 - x1 + 2 * pad, h = y2 - y1 + 2 * pad;
    if (Number.isFinite(w)) svg.current.setAttribute('viewBox', `${(x1 - pad).toFixed(0)} ${(y1 - pad).toFixed(0)} ${w.toFixed(0)} ${h.toFixed(0)}`);
    g.current.innerHTML = html(spec.frame(still ?? 0));
  }, [spec, still]);

  useEffect(() => {
    if (!spec || still != null) return;
    const st = state.current;
    st.clock = 0; st.last = performance.now();
    const [h0, go, h1, back] = spec.timing ?? DEFAULT_TIMING;
    const total = h0 + go + h1 + back;
    let raf = 0;
    const io = new IntersectionObserver(([e]) => { st.visible = e.isIntersecting; }, { threshold: 0.05 });
    if (svg.current) io.observe(svg.current);
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - st.last) / 1000); st.last = now;
      if (!st.paused && st.visible && !document.hidden) {
        st.clock += dt * st.speed;
        const c = st.clock % total;
        let t: number, ph: string, br: string;
        if (c < h0) { t = 0; ph = 'Hazır'; br = spec.breath[0]; }
        else if (c < h0 + go) { t = ease((c - h0) / go); ph = spec.phases[0]; br = spec.breath[0]; }
        else if (c < h0 + go + h1) { t = 1; ph = spec.phases[0]; br = spec.breath[0]; }
        else { t = 1 - ease((c - h0 - go - h1) / back); ph = spec.phases[1]; br = spec.breath[1]; }
        if (g.current) g.current.innerHTML = html(spec.frame(t));
        if (onPhase && ph + br !== st.phase) { st.phase = ph + br; onPhase(ph, br); }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); io.disconnect(); };
  }, [spec, still, onPhase]);

  if (!spec) return null;
  return (
    <svg ref={svg} viewBox="0 0 320 290" className={className} preserveAspectRatio="xMidYMid meet" role="img" aria-label="Hareket animasyonu">
      <g ref={g} />
    </svg>
  );
}
