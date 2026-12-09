import { useEffect, useRef } from "react";

/** A local screensaver: no requests, subscriptions or operational data. */
export function UnavailableAmbient() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const surface = canvas?.parentElement;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !surface || !ctx) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let width = 1, height = 1, scale = 1, frame = 0, last = 0, elapsed = 0;
    let pointer: { x: number; y: number; at: number } | null = null;
    const ripples: Array<{ x: number; y: number; born: number }> = [];
    const points = Array.from({ length: 34 }, (_, i) => ({
      x: ((i * 0.61803398875) % 1), y: ((i * 0.38196601125 + 0.17) % 1),
      speed: 0.014 + (i % 5) * 0.003, radius: 1 + (i % 3) * 0.5,
    }));
    function resize() {
      const rect = surface!.getBoundingClientRect();
      width = rect.width; height = rect.height;
      // Soft light needs no 4K backing buffer; cap work on TV and mobile alike.
      scale = Math.min(1.5, devicePixelRatio || 1, 1600 / Math.max(width, height));
      canvas!.width = Math.max(1, Math.round(width * scale));
      canvas!.height = Math.max(1, Math.round(height * scale));
      ctx!.setTransform(scale, 0, 0, scale, 0, 0);
    }
    function move(event: PointerEvent) {
      const rect = surface!.getBoundingClientRect();
      pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top, at: elapsed };
    }
    function tap(event: PointerEvent) {
      move(event);
      if (reduced.matches || !pointer) return;
      ripples.push({ x: pointer.x, y: pointer.y, born: elapsed });
      if (ripples.length > 5) ripples.shift();
    }
    function leave() { pointer = null; }
    function draw(now: number) {
      frame = requestAnimationFrame(draw);
      if (now - last < 32) return;
      elapsed += Math.min((now - last) / 1000 || 0, 0.05); last = now;
      ctx!.clearRect(0, 0, width, height);
      const t = elapsed;
      // Three long, narrow currents drift across the whole surface continuously.
      for (let band = 0; band < 3; band++) {
        const sweep = (((t * 0.045 + band / 3) % 1.6) - 0.3) * width;
        ctx!.beginPath();
        for (let step = 0; step <= 40; step++) {
          const y = (step / 40) * height;
          const x = sweep + Math.sin(y / Math.max(height, 1) * 4 + t * 0.28 + band) * width * 0.12;
          step === 0 ? ctx!.moveTo(x, y) : ctx!.lineTo(x, y);
        }
        ctx!.strokeStyle = "rgba(131,172,180,0.075)";
        ctx!.lineWidth = 34; ctx!.stroke();
        ctx!.strokeStyle = "rgba(163,198,204,0.29)";
        ctx!.lineWidth = 1; ctx!.stroke();
      }
      const lightX = ((t * 0.031 + 0.1) % 1.3 - 0.15) * width;
      const lightY = height * (0.5 + 0.3 * Math.sin(t * 0.2));
      const glow = ctx!.createRadialGradient(lightX, lightY, 0, lightX, lightY, Math.min(width, height) * 0.5);
      glow.addColorStop(0, "rgba(112,164,177,0.12)"); glow.addColorStop(1, "rgba(112,164,177,0)");
      ctx!.fillStyle = glow; ctx!.fillRect(0, 0, width, height);
      // A drifting power emblem makes the continuous motion visible from a TV.
      const orbX = width * (0.5 + 0.38 * Math.sin(t * 0.18 - 1.3));
      const orbY = height * (0.5 + 0.32 * Math.sin(t * 0.23 + 0.7));
      const radius = width < 600 ? 17 : 24;
      ctx!.beginPath(); ctx!.arc(orbX, orbY, radius, -Math.PI / 2 + 0.65, Math.PI * 1.5 - 0.65);
      ctx!.moveTo(orbX, orbY - radius - 3); ctx!.lineTo(orbX, orbY - 3);
      ctx!.strokeStyle = "rgba(166,203,210,0.48)"; ctx!.lineWidth = 1.5; ctx!.lineCap = "round"; ctx!.stroke();
      for (const [i, point] of points.entries()) {
        let x = ((point.x + t * point.speed) % 1.1 - 0.05) * width;
        let y = point.y * height + Math.sin(t * 0.35 + i) * Math.min(35, height * 0.05);
        if (pointer && t - pointer.at < 4) {
          const dx = x - pointer.x, dy = y - pointer.y, distance = Math.hypot(dx, dy);
          if (distance < 150 && distance > 0) {
            const force = (1 - distance / 150) * 42;
            x += dx / distance * force; y += dy / distance * force;
          }
        }
        ctx!.beginPath(); ctx!.arc(x, y, point.radius, 0, Math.PI * 2);
        ctx!.fillStyle = `rgba(172,202,208,${0.22 + 0.13 * Math.sin(t * 0.6 + i)})`; ctx!.fill();
      }
      for (let i = ripples.length - 1; i >= 0; i--) {
        const ripple = ripples[i], age = t - ripple.born;
        if (age > 2.4) { ripples.splice(i, 1); continue; }
        for (let ring = 0; ring < 2; ring++) {
          const radius = age * 85 - ring * 18;
          if (radius <= 0) continue;
          ctx!.beginPath(); ctx!.arc(ripple.x, ripple.y, radius, 0, Math.PI * 2);
          ctx!.strokeStyle = `rgba(177,214,219,${(1 - age / 2.4) * 0.35})`;
          ctx!.lineWidth = 1; ctx!.stroke();
        }
      }
    }
    function start() {
      cancelAnimationFrame(frame); frame = 0; last = performance.now();
      if (reduced.matches) ctx!.clearRect(0, 0, width, height);
      else if (!document.hidden) frame = requestAnimationFrame(draw);
    }
    resize(); start();
    const observer = new ResizeObserver(resize); observer.observe(surface);
    surface.addEventListener("pointermove", move, { passive: true });
    surface.addEventListener("pointerdown", tap, { passive: true });
    surface.addEventListener("pointerleave", leave);
    reduced.addEventListener("change", start);
    document.addEventListener("visibilitychange", start);
    return () => {
      cancelAnimationFrame(frame); observer.disconnect();
      surface.removeEventListener("pointermove", move); surface.removeEventListener("pointerdown", tap);
      surface.removeEventListener("pointerleave", leave); reduced.removeEventListener("change", start);
      document.removeEventListener("visibilitychange", start);
    };
  }, []);
  return <canvas ref={canvasRef} className="panel-power-ambient" aria-hidden="true" />;
}
