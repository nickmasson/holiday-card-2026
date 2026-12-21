import {useCallback, useMemo, useState} from 'react';
import {motion} from 'motion/react';
import Intro from './Intro';
import Lightbox from './Lightbox';
import SectionView from './SectionView';
import type {CardData, Section} from '../types';

// One accent colour per section, keyed by section id; unknown ids cycle through the fallback list.
const ACCENTS: Record<string, string> = {
  'labyrinth-canyon-canoe-trip': '#b5532b',
  'the-tetons': '#3f6c8f',
  outdoors: '#5b8a4f',
  workshop: '#a8741f',
  'in-town': '#2f7f7a',
  coda: '#6b6f7a',
};
const FALLBACK = ['#b5532b', '#3f6c8f', '#5b8a4f', '#a8741f', '#2f7f7a', '#8a5a7a'];

export default function Gallery({card, showIntro = true}: {card: CardData; showIntro?: boolean}) {
  const [open, setOpen] = useState<number | null>(null);
  const close = useCallback(() => setOpen(null), []);

  // Flatten every section so the lightbox can step through everything in page order.
  const {flat, offsets, sections} = useMemo(() => {
    const sections: Section[] = card.chapters.flatMap(c => c.sections);
    const flat = sections.flatMap(s => s.items);
    const offsets: Record<string, number> = {};
    let n = 0;
    for (const s of sections) {
      offsets[s.id] = n;
      n += s.items.length;
    }
    return {flat, offsets, sections};
  }, [card]);

  const accentOf = (s: Section) => ACCENTS[s.id] ?? FALLBACK[sections.indexOf(s) % FALLBACK.length];

  return (
    <div className="min-h-dvh bg-paper text-ink">
      {showIntro && (
        <header className="flex min-h-[85dvh] flex-col items-center justify-center">
          <Intro card={card} />
        </header>
      )}

      <nav aria-label="Sections" className="sticky top-0 z-30 border-y border-stone-300/60 bg-paper/85 backdrop-blur">
        <div className="overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <ul className="mx-auto flex w-max items-center gap-6 px-4 py-3 font-sans text-xs uppercase tracking-[0.25em] sm:gap-9">
            {sections.map(s => (
              <li key={s.id} className="whitespace-nowrap">
                <a href={`#${s.id}`} className="text-ink/70 transition hover:text-holly">
                  {s.nav || s.title}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </nav>

      <main>
        {card.chapters.map(ch => {
          const multi = ch.sections.length > 1;
          return (
            <div key={ch.id}>
              {multi && (
                <motion.div
                  initial={{opacity: 0, y: 28}}
                  whileInView={{opacity: 1, y: 0}}
                  viewport={{once: true, margin: '-60px'}}
                  transition={{duration: 0.7, ease: 'easeOut'}}
                  className="mx-auto max-w-3xl px-6 pt-20 text-center md:pt-28"
                >
                  <p className="font-sans text-xs uppercase tracking-[0.4em] text-ink/50">Chapter</p>
                  <h2 className="mt-3 text-5xl font-medium text-ink sm:text-6xl">{ch.title}</h2>
                  {ch.story && <p className="mt-6 whitespace-pre-line text-xl leading-relaxed text-ink/80">{ch.story}</p>}
                </motion.div>
              )}
              {ch.sections.map(s => (
                <SectionView
                  key={s.id}
                  section={s}
                  accent={accentOf(s)}
                  offset={offsets[s.id]}
                  onOpen={setOpen}
                  compact={multi}
                  timeline={ch.id === 'trips'}
                />
              ))}
            </div>
          );
        })}
      </main>

      <footer className="px-6 py-28 text-center">
        <div className="mx-auto max-w-2xl">
          {card.closing.message && (
            <p className="whitespace-pre-line text-2xl leading-relaxed sm:text-3xl">{card.closing.message}</p>
          )}
        </div>
      </footer>

      <Lightbox photos={flat} index={open} onClose={close} onIndex={setOpen} />
    </div>
  );
}
