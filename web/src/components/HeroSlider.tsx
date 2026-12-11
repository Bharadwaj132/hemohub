import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/** Auto-playing slider: advances every `intervalMs` (default 6 s), pauses on hover/focus, supports touch swipe. */
export function HeroSlider({ slides, intervalMs = 6000 }: { slides: ReactNode[]; intervalMs?: number }) {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const count = slides.length;

  const go = useCallback((next: number) => setIndex((next + count) % count), [count]);

  useEffect(() => {
    if (paused || count < 2) return;
    const timer = window.setTimeout(() => go(index + 1), intervalMs);
    return () => window.clearTimeout(timer);
  }, [index, paused, count, intervalMs, go]);

  return (
    <section
      className="hh-slider"
      aria-roledescription="carousel"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current === null) return;
        const delta = (e.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
        touchStartX.current = null;
        if (Math.abs(delta) > 40) {
          go(delta < 0 ? index + 1 : index - 1);
        }
      }}
    >
      <div className="hh-slider-track" style={{ transform: `translateX(-${index * 100}%)` }}>
        {slides.map((slide, i) => (
          <div
            key={i}
            className="hh-slide"
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} / ${count}`}
            aria-hidden={i !== index}
          >
            {slide}
          </div>
        ))}
      </div>
      <button
        type="button"
        className="hh-slider-arrow left"
        aria-label={t('landing.prevSlideAria')}
        onClick={() => go(index - 1)}
      >
        <ChevronLeft size={34} strokeWidth={1.2} />
      </button>
      <button
        type="button"
        className="hh-slider-arrow right"
        aria-label={t('landing.nextSlideAria')}
        onClick={() => go(index + 1)}
      >
        <ChevronRight size={34} strokeWidth={1.2} />
      </button>
      <div className="hh-slider-dots">
        {slides.map((_, i) => (
          <button
            key={i}
            type="button"
            className={i === index ? 'active' : ''}
            aria-label={t('landing.goToSlideAria', { num: i + 1 })}
            onClick={() => go(i)}
          />
        ))}
      </div>
    </section>
  );
}
