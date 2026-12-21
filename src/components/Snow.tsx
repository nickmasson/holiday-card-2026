import {useEffect, useRef} from 'react';

type Flake = {x: number; y: number; r: number; s: number; d: number};

export default function Snow({className = 'fixed inset-0 z-0'}: {className?: string}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cv = ref.current!;
    const ctx = cv.getContext('2d')!;
    let flakes: Flake[] = [];
    let raf = 0;

    const resize = () => {
      cv.width = window.innerWidth;
      cv.height = window.innerHeight;
      flakes = Array.from({length: Math.min(140, Math.floor(cv.width / 8))}, () => ({
        x: Math.random() * cv.width,
        y: Math.random() * cv.height,
        r: Math.random() * 2.5 + 0.8,
        s: Math.random() * 0.8 + 0.3,
        d: Math.random() * Math.PI * 2,
      }));
    };

    const tick = () => {
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      for (const f of flakes) {
        f.y += f.s;
        f.d += 0.01;
        f.x += Math.sin(f.d) * 0.4;
        if (f.y > cv.height) {
          f.y = -5;
          f.x = Math.random() * cv.width;
        }
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(tick);
    };

    resize();
    tick();
    window.addEventListener('resize', resize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className={`pointer-events-none ${className}`} />;
}
