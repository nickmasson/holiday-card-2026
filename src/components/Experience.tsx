import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {easeInOut, motion, useMotionValue, useScroll, useTransform} from 'motion/react';
import {ChevronDown, TreePine} from 'lucide-react';
import Gallery from './Gallery';
import Intro from './Intro';
import LazyPhoto from './LazyPhoto';
import Snow from './Snow';
import type {CardData, GreetingCard} from '../types';

// How far (in viewport heights) you scroll between "card is open" and "arrived in the gallery".
const TRAVEL = 170;

/**
 * The greeting card, then the gallery:
 *  1. front of the card  ->  tap to open (it flips)
 *  2. back of the card (message) with a "scroll to photos!" cue; scrolling carries the message up and
 *     out of the card
 *  3. once the text has gone, scrolling zooms the card until it fills the screen and dissolves into the gallery's title
 *  4. the gallery follows
 * Implemented with a tall scroll "runway" containing a sticky full-screen stage whose contents are
 * driven by scroll progress.
 */
export default function Experience({card}: {card: CardData}) {
  // Not persisted: a reload always starts again at the front of the card.
  const [opened, setOpened] = useState(false);
  const [flipDone, setFlipDone] = useState(false);
  const runway = useRef<HTMLDivElement>(null);
  const cardEl = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(4); // scale at which the card covers the whole viewport
  // The message scrolls up inside the card until it has completely gone, and only then does the card
  // zoom. `overflowPx` is how far the text has to travel (its own height); the runway grows by that
  // much, and `fA` is the share of the whole scroll spent on the text.
  const viewEl = useRef<HTMLDivElement>(null);
  const msgEl = useRef<HTMLDivElement>(null);
  const [overflowPx, setOverflowPx] = useState(0);
  const overflowMV = useMotionValue(0);
  const fA = useMotionValue(0);

  // Greeting-card content (falls back to the closing text for older manifests).
  const face: GreetingCard = card.card ?? {
    title: 'Happy Holidays',
    message: card.closing.message,
    signoff: card.closing.signoff,
    family: card.closing.family,
    members: card.closing.members,
  };

  useLayoutEffect(() => {
    const measure = () => {
      const el = cardEl.current;
      if (el) setZoom(Math.max(window.innerWidth / el.offsetWidth, window.innerHeight / el.offsetHeight) * 1.3);
      const view = viewEl.current;
      const msg = msgEl.current;
      if (view && msg) {
        const over = Math.ceil(msg.offsetHeight + 8); // enough to carry every line out of the top of the card
        const travel = (TRAVEL / 100) * window.innerHeight;
        setOverflowPx(over);
        overflowMV.set(over);
        fA.set(over > 0 ? over / (over + travel) : 0);
      }
    };
    measure();
    window.addEventListener('resize', measure);
    const ro = new ResizeObserver(measure);
    if (msgEl.current) ro.observe(msgEl.current);
    document.fonts?.ready.then(measure);
    return () => {
      window.removeEventListener('resize', measure);
      ro.disconnect();
    };
  }, [overflowMV, fA]);

  // The page can't scroll until the card is opened (the runway is always full height, so the
  // scroll progress below is valid from the start).
  useEffect(() => {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; // reload starts at the top
    const root = document.documentElement;
    if (!opened) {
      window.scrollTo(0, 0);
      root.style.overflow = 'hidden';
    } else {
      root.style.overflow = '';
    }
    return () => {
      root.style.overflow = '';
    };
  }, [opened]);

  const {scrollYProgress: p} = useScroll({target: runway, offset: ['start start', 'end end']});
  // Function-based transforms (not ranged arrays on `p`) so motion computes them in JS: the ranged form
  // can be handed to the browser's native scroll timeline, which maps the offsets differently.
  const ramp = (v: number, a: number, b: number) => Math.min(1, Math.max(0, (v - a) / (b - a)));
  // Phase 1 (0..fA): the message scrolls inside the card. Phase 2: `q` runs 0..1 for the zoom.
  const textY = useTransform(() => (fA.get() > 0 ? -overflowMV.get() * ramp(p.get(), 0, fA.get()) : 0));
  const q = useTransform(() => (fA.get() > 0 ? ramp(p.get(), fA.get(), 1) : p.get()));
  const scale = useTransform(q, [0, 0.72], [1, zoom], {ease: easeInOut});
  const messageOpacity = useTransform(q, v => 1 - ramp(v, 0.04, 0.34));
  const paperOpacity = useTransform(q, v => ramp(v, 0.55, 0.78));
  const introOpacity = useTransform(q, v => ramp(v, 0.74, 0.95));
  const introY = useTransform(q, v => 28 * (1 - ramp(v, 0.74, 1)));

  const open = () => {
    if (opened) return;
    setOpened(true);
  };

  const face_ =
    'absolute inset-0 flex flex-col rounded-xl border-[6px] border-double border-gold bg-paper p-5 shadow-2xl [backface-visibility:hidden] sm:p-7';

  return (
    <>
      <div ref={runway} style={{height: `calc(${100 + TRAVEL}dvh + ${overflowPx}px)`}}
        // on phones the gallery rises under the bottom of the title screen, so the nav follows the title closely
        className="relative -mb-[32dvh] sm:mb-0">
        <div className={`sticky top-0 h-dvh overflow-hidden ${opened ? '' : 'touch-none'}`}>
          <Snow className="absolute inset-0" />

          {/* The card: scaled up by scroll progress */}
          <div className="absolute inset-0 flex items-center justify-center">
            <motion.div style={{scale}} className="[perspective:1400px]">
              <motion.div
                ref={cardEl}
                role="button"
                tabIndex={opened ? -1 : 0}
                aria-label={opened ? 'Holiday card, open' : 'Open the holiday card'}
                onClick={open}
                onKeyDown={e => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    open();
                  }
                }}
                initial={false}
                animate={{rotateY: opened ? -180 : 0}}
                transition={{duration: 0.9, ease: [0.4, 0.1, 0.2, 1]}}
                onAnimationComplete={() => opened && setFlipDone(true)}
                style={{transformStyle: 'preserve-3d'}}
                className={`relative aspect-[5/7] w-[min(86vw,30rem,calc(76dvh*5/7))] ${opened ? '' : 'cursor-pointer'}`}
              >
                {/* Front */}
                <section className={`${face_} items-center justify-center text-center`}>
                  <TreePine className="h-14 w-14 text-pine sm:h-16 sm:w-16" strokeWidth={1.25} />
                  <h1 className="my-2 text-5xl font-medium tracking-wide text-holly sm:text-6xl">{face.title}</h1>
                  <div className="text-sm tracking-[0.4em] text-pine">{card.year}</div>
                  <p className="mt-6 font-sans text-xs italic text-neutral-500">tap to open</p>
                </section>

                {/* Back */}
                <section className={`${face_} text-left [transform:rotateY(180deg)]`}>
                  <motion.div style={{opacity: messageOpacity}} className="flex h-full w-full flex-col">
                    {/* the message: scrolls up inside the card as you scroll the page */}
                    <div
                      ref={viewEl}
                      className={`relative min-h-0 flex-1 overflow-hidden ${
                        overflowPx > 0 ? '[mask-image:linear-gradient(to_bottom,transparent,black_5%,black_90%,transparent)]' : ''
                      }`}
                    >
                      <motion.div ref={msgEl} style={{y: textY}} className="flex min-h-full flex-col justify-center py-3">
                        {face.photo && (
                          <div className="mb-3 w-full overflow-hidden rounded-md border-4 border-white shadow-md">
                            <LazyPhoto photo={face.photo} variant="full" priority aspect="4 / 3" className="cursor-default" />
                          </div>
                        )}
                        <p className="whitespace-pre-line text-[clamp(1rem,2.15dvh,1.2rem)] leading-relaxed">{face.message}</p>
                        <p className="mt-4 whitespace-pre-line text-[clamp(1rem,2.15dvh,1.2rem)] leading-relaxed">
                          {face.signoff ?? 'With love,'}
                          {'\n'}
                          {face.family}
                          {face.members && <> &middot; {face.members}</>}
                        </p>
                      </motion.div>
                    </div>
                    <div className="flex flex-col items-center pt-2 text-center text-neutral-500">
                      <span className="font-sans text-[0.65rem] uppercase leading-snug tracking-[0.3em]">
                        Scroll
                        <br />
                        to photos!
                      </span>
                      <ChevronDown className={`h-5 w-5 ${flipDone ? 'animate-bounce' : 'opacity-0'}`} strokeWidth={1.5} />
                    </div>
                  </motion.div>
                </section>
              </motion.div>
            </motion.div>
          </div>

          {/* Paper fills the screen, then the gallery's title appears on it */}
          <motion.div style={{opacity: paperOpacity}} className="pointer-events-none absolute inset-0 bg-paper" />
          <motion.div
            style={{opacity: introOpacity, y: introY}}
            className="pointer-events-none absolute inset-0 flex items-center justify-center bg-transparent"
          >
            <Intro card={card} />
          </motion.div>
        </div>
      </div>

      {opened && <Gallery card={card} showIntro={false} />}
    </>
  );
}
