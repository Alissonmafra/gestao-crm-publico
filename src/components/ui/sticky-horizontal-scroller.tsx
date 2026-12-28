import { useEffect, useLayoutEffect, useRef, useState, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';

interface StickyHorizontalScrollerProps {
  children: ReactNode;
  className?: string;
  contentClassName?: string;
  bottomOffset?: number;
}

/**
 * Wraps wide content with a horizontal scroll area. A proxy scrollbar is
 * rendered via a portal at `position: fixed` on the bottom of the viewport.
 *
 * Auto-detects the real scrollable element inside the wrapped content (e.g.
 * shadcn `<Table>` uses an inner `div.overflow-auto`), so syncing actually
 * moves the data horizontally.
 */
export function StickyHorizontalScroller({
  children,
  className,
  contentClassName,
  bottomOffset,
}: StickyHorizontalScrollerProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const proxyRef = useRef<HTMLDivElement>(null);
  const spacerRef = useRef<HTMLDivElement>(null);
  const scrollTargetRef = useRef<HTMLElement | null>(null);
  const syncingRef = useRef<'content' | 'proxy' | null>(null);
  const rafRef = useRef<number | null>(null);

  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);
  const [layout, setLayout] = useState<{ left: number; width: number }>({
    left: 0,
    width: 0,
  });
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    setMounted(true);
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = () => setIsMobile(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Find the deepest scrollable element (scrollWidth > clientWidth) inside wrapper.
  const findScrollTarget = (): HTMLElement | null => {
    const root = wrapperRef.current;
    if (!root) return null;
    const candidates: HTMLElement[] = [root];
    const all = root.querySelectorAll<HTMLElement>('*');
    all.forEach((el) => {
      const style = window.getComputedStyle(el);
      if (
        (style.overflowX === 'auto' || style.overflowX === 'scroll') &&
        el.scrollWidth > el.clientWidth + 1
      ) {
        candidates.push(el);
      }
    });
    // Prefer the one with the largest overflow ratio
    candidates.sort(
      (a, b) => b.scrollWidth - b.clientWidth - (a.scrollWidth - a.clientWidth)
    );
    const best = candidates[0];
    if (!best || best.scrollWidth <= best.clientWidth + 1) return null;
    return best;
  };

  useLayoutEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;

    const detachScroll = (el: HTMLElement | null) => {
      if (!el) return;
      el.removeEventListener('scroll', onContentScroll);
    };
    const attachScroll = (el: HTMLElement | null) => {
      if (!el) return;
      el.addEventListener('scroll', onContentScroll, { passive: true });
    };

    const update = () => {
      rafRef.current = null;
      const target = findScrollTarget();
      if (target !== scrollTargetRef.current) {
        detachScroll(scrollTargetRef.current);
        scrollTargetRef.current = target;
        attachScroll(target);
      }
      if (!target) {
        setVisible(false);
        return;
      }
      const r = target.getBoundingClientRect();
      const sw = target.scrollWidth;
      const cw = target.clientWidth;
      const hasOverflow = sw > cw + 1;
      const inView = r.bottom > 0 && r.top < window.innerHeight && r.width > 0;
      setVisible(hasOverflow && inView);
      setLayout({ left: r.left, width: r.width });
      const spacer = spacerRef.current;
      if (spacer) spacer.style.width = `${sw}px`;
      const proxy = proxyRef.current;
      if (proxy && proxy.scrollLeft !== target.scrollLeft) {
        syncingRef.current = 'content';
        proxy.scrollLeft = target.scrollLeft;
      }
    };

    const schedule = () => {
      if (rafRef.current != null) return;
      rafRef.current = requestAnimationFrame(update);
    };

    update();

    const ro = new ResizeObserver(schedule);
    ro.observe(wrapper);
    const mo = new MutationObserver(schedule);
    mo.observe(wrapper, { childList: true, subtree: true, attributes: true });

    window.addEventListener('scroll', schedule, true);
    window.addEventListener('resize', schedule);

    return () => {
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener('scroll', schedule, true);
      window.removeEventListener('resize', schedule);
      detachScroll(scrollTargetRef.current);
      scrollTargetRef.current = null;
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function onContentScroll() {
    if (syncingRef.current === 'proxy') {
      syncingRef.current = null;
      return;
    }
    const proxy = proxyRef.current;
    const target = scrollTargetRef.current;
    if (!proxy || !target) return;
    syncingRef.current = 'content';
    proxy.scrollLeft = target.scrollLeft;
  }

  const onProxyScroll = () => {
    if (syncingRef.current === 'content') {
      syncingRef.current = null;
      return;
    }
    const proxy = proxyRef.current;
    const target = scrollTargetRef.current;
    if (!proxy || !target) return;
    syncingRef.current = 'proxy';
    target.scrollLeft = proxy.scrollLeft;
  };

  const effectiveBottom = bottomOffset ?? (isMobile ? 64 : 0);

  return (
    <div ref={wrapperRef} className={cn('relative', className, contentClassName)}>
      {children}

      {mounted &&
        createPortal(
          <div
            ref={proxyRef}
            onScroll={onProxyScroll}
            data-sticky-hscroll
            style={{
              position: 'fixed',
              left: layout.left,
              width: layout.width,
              bottom: effectiveBottom,
              display: visible ? 'block' : 'none',
            }}
            className={cn(
              'z-[60] h-4 overflow-x-scroll overflow-y-hidden',
              'bg-background border-t-2 border-cta shadow-lg'
            )}
          >
            <style>{`
              [data-sticky-hscroll]::-webkit-scrollbar { height: 14px; }
              [data-sticky-hscroll]::-webkit-scrollbar-track {
                background: hsl(var(--muted));
              }
              [data-sticky-hscroll]::-webkit-scrollbar-thumb {
                background: hsl(var(--cta));
                border-radius: 7px;
                border: 2px solid hsl(var(--background));
              }
              [data-sticky-hscroll]::-webkit-scrollbar-thumb:hover {
                background: hsl(var(--cta-hover));
              }
              [data-sticky-hscroll] {
                scrollbar-color: hsl(var(--cta)) hsl(var(--muted));
                scrollbar-width: auto;
              }
            `}</style>
            <div ref={spacerRef} className="h-px" />
          </div>,
          document.body
        )}
    </div>
  );
}
