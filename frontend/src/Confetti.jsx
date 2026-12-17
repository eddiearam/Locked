import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

// A short, quiet burst of green for a win. Skipped when the user prefers less motion.
const COLOURS = ["#16a34a", "#22c55e", "#4ade80", "#86efac", "#15803d", "#bbf7d0"];

export default function Confetti() {
  const ref = useRef(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    const canvas = ref.current;
    const ctx = canvas.getContext("2d");
    const dpr = window.devicePixelRatio || 1;
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);

    const pieces = Array.from({ length: 110 }, (_, i) => {
      const side = i % 2 === 0 ? -1 : 1;
      const angle = (-90 + side * (20 + Math.random() * 45)) * (Math.PI / 180);
      const speed = 9 + Math.random() * 8;
      return {
        x: w / 2 + side * Math.random() * 30,
        y: h * 0.34,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        w: 5 + Math.random() * 4,
        h: 9 + Math.random() * 7,
        r: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.3,
        tilt: Math.random() * Math.PI,
        c: COLOURS[i % COLOURS.length],
      };
    });

    const t0 = performance.now();
    let frame;
    const draw = (now) => {
      const t = now - t0;
      ctx.clearRect(0, 0, w, h);
      const fade = t < 1700 ? 1 : Math.max(0, 1 - (t - 1700) / 900);
      for (const p of pieces) {
        p.vx *= 0.985;
        p.vy = p.vy * 0.985 + 0.32;
        p.x += p.vx;
        p.y += p.vy;
        p.r += p.vr;
        p.tilt += 0.12;
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.scale(1, Math.cos(p.tilt));
        ctx.fillStyle = p.c;
        ctx.beginPath();
        ctx.roundRect(-p.w / 2, -p.h / 2, p.w, p.h, 2);
        ctx.fill();
        ctx.restore();
      }
      if (fade > 0) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);

  return createPortal(
    <canvas ref={ref} className="confetti" aria-hidden="true" style={{ width: "100%", height: "100%" }} />,
    document.body
  );
}
