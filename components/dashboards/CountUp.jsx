"use client";
import { useEffect, useRef, useState } from "react";

const fmt = {
  number: (n) => Math.round(n).toLocaleString("en-NG"),
  naira: (n) => "₦" + Math.round(n).toLocaleString("en-NG"),
};
/** Counts up once when scrolled into view. Shows the final value straight away for reduced-motion users. */
export default function CountUp({ value, format = "number", duration = 900 }) {
  const ref = useRef(null),
    [v, setV] = useState(value),
    done = useRef(false);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    setV(0);
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting || done.current) return;
        done.current = true;
        io.disconnect();
        const t0 = performance.now();
        const tick = (t) => {
          const p = Math.min(1, (t - t0) / duration);
          setV(value * (1 - Math.pow(1 - p, 3)));
          if (p < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      },
      { threshold: 0.3 }
    );
    if (ref.current) io.observe(ref.current);
    return () => io.disconnect();
  }, [value, duration]);
  return <span ref={ref}>{(fmt[format] || fmt.number)(v)}</span>;
}
