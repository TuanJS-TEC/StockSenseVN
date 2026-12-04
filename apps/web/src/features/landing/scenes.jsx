// Motion on the landing page. Each section holds its own picture still behind it, so scrolling draws the next
// scene over the last one (CSS). Here: the hero video, content coming in on scroll, and the wipe on menu clicks.
import { useEffect, useRef, useState } from 'react';

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function HeroVideo() {
  const video = useRef(null);
  const [playing, setPlaying] = useState(() => !still());
  useEffect(() => {
    if (playing) video.current.play().catch(() => setPlaying(false));
    else video.current.pause();
  }, [playing]);
  return <>
    {/* With reduced motion nothing but the poster is downloaded until asked for. */}
    <video ref={video} src="/landing/hero.mp4" poster="/landing/hero.jpg" muted loop playsInline preload="none" aria-hidden="true" />
    <button type="button" className="lp-video-btn" onClick={() => setPlaying((on) => !on)}>{playing ? 'Dừng video nền' : 'Phát video nền'}</button>
  </>;
}

// Sections below the first screen hold their content back until they are scrolled to.
export function useScenes(ref) {
  useEffect(() => {
    const root = ref.current;
    if (still() || !window.IntersectionObserver) return undefined;
    const seen = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('in');
      seen.unobserve(entry.target);
    }), { rootMargin: '0px 0px -12% 0px' });
    root.querySelectorAll('[data-scene]').forEach((section) => seen.observe(section));
    root.classList.add('lp-reveal');
    return () => { seen.disconnect(); root.classList.remove('lp-reveal'); };
  }, [ref]);
}

// A click on an in-page link wipes to the section; without view transitions the page scrolls there.
export function jumpTo(event) {
  const link = event.target.closest('a[href^="#"]');
  const target = link && document.getElementById(link.hash.slice(1));
  if (!target || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
  event.preventDefault();
  window.history.replaceState(window.history.state, '', link.hash);
  target.classList.add('in');
  const land = (behavior) => {
    target.scrollIntoView({ behavior });
    target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  };
  if (still()) land('auto');
  else if (!document.startViewTransition) land('smooth');
  else document.startViewTransition(() => land('instant'));
}
