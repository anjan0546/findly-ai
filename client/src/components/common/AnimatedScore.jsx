import { useEffect, useRef, useState } from 'react';

export function AnimatedScore({ value = 0, suffix = '%', className = '' }) {
  const target = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
  const [display, setDisplay] = useState(target);
  const hasAnimated = useRef(false);
  const elRef = useRef(null);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || hasAnimated.current) {
      setDisplay(target);
      return undefined;
    }

    const node = elRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setDisplay(target);
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting || hasAnimated.current) return;
        hasAnimated.current = true;
        observer.disconnect();

        const duration = 550;
        const start = performance.now();
        const tick = (now) => {
          const progress = Math.min(1, (now - start) / duration);
          const eased = 1 - Math.pow(1 - progress, 3);
          setDisplay(Math.round(eased * target));
          if (progress < 1) {
            requestAnimationFrame(tick);
          }
        };
        setDisplay(0);
        requestAnimationFrame(tick);
      },
      { threshold: 0.25 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [target]);

  return (
    <span ref={elRef} className={className}>
      {display}
      {suffix}
    </span>
  );
}
