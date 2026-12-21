import {useEffect, useState} from 'react';
import {motion} from 'motion/react';
import LazyPhoto from './LazyPhoto';
import type {Media, Section} from '../types';

const reveal = {
  initial: {opacity: 0, y: 28},
  whileInView: {opacity: 1, y: 0},
  viewport: {once: true, margin: '-60px'},
  transition: {duration: 0.7, ease: 'easeOut' as const},
};

/** Column count by viewport, mobile-first: [phone, >=640px, >=1024px]. */
function useColumns([phone, sm, lg]: [number, number, number]) {
  const count = () => {
    const w = typeof window === 'undefined' ? 0 : window.innerWidth;
    return w >= 1024 ? lg : w >= 640 ? sm : phone;
  };
  const [n, setN] = useState(count);
  useEffect(() => {
    const on = () => setN(count());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  });
  return n;
}

// TEMP: numbered badge so photos can be referenced during review. Remove with the TEMP tags below.
const Tag = ({n}: {n: number}) => (
  <span className="pointer-events-none absolute left-1.5 top-1.5 z-10 rounded bg-black/70 px-1.5 py-0.5 font-sans text-xs font-bold tabular-nums text-white">
    {n}
  </span>
);

const CAPTION_INK = '#f6ecd8'; // pastel beige

/** First few words of a caption, for the corner teaser. `more` is true when the full text is longer. */
function teaserOf(text: string) {
  const words = text.trim().split(/\s+/);
  let teaser = words.slice(0, 3).join(' ');
  if (teaser.length > 26) teaser = teaser.slice(0, 25).trimEnd();
  return {teaser, more: teaser.length < text.trim().length};
}

type PhotoProps = {
  p: Media;
  n: number; // gallery-wide photo number (TEMP badge)
  onClick: () => void;
  variant?: 'thumb' | 'full';
  aspect?: string;
  className?: string; // classes for the photo itself
  wrapClass?: string; // classes for the wrapper
};

/**
 * A gallery photo. If it has a caption: a few words sit in the bottom-right corner with an ellipsis;
 * on hover (desktop) or after tapping the teaser (touch) the full text appears along the bottom, on a
 * darkened copy of the photo itself so as little as possible is hidden.
 */
function Photo({p, n, onClick, variant, aspect, className = '', wrapClass = ''}: PhotoProps) {
  const [shown, setShown] = useState(false); // touch: caption pinned open
  const cap = p.caption?.trim();
  const {teaser, more} = cap ? teaserOf(cap) : {teaser: '', more: false};

  return (
    <div className={`group/ph relative ${wrapClass}`}>
      <Tag n={n} /> {/* TEMP */}
      <LazyPhoto photo={p} variant={variant} aspect={aspect} onClick={onClick} className={className} />
      {cap && !more && (
        // short caption: nothing to expand, show it whole in the corner
        <span
          className="pointer-events-none absolute bottom-1.5 right-1.5 z-10 max-w-[85%] rounded bg-black/35 px-1.5 py-0.5 font-sans text-[0.7rem] leading-tight backdrop-blur-[2px]"
          style={{color: CAPTION_INK, textShadow: '0 1px 2px rgba(0,0,0,.7)'}}
        >
          {cap}
        </span>
      )}
      {cap && more && (
        <>
          <button
            type="button"
            aria-label="Show caption"
            onClick={() => setShown(true)}
            className={`absolute bottom-1.5 right-1.5 z-10 max-w-[80%] truncate rounded bg-black/35 px-1.5 py-0.5 font-sans text-[0.7rem] leading-tight backdrop-blur-[2px] transition-opacity group-hover/ph:opacity-0 ${shown ? 'opacity-0' : ''}`}
            style={{color: CAPTION_INK, textShadow: '0 1px 2px rgba(0,0,0,.7)'}}
          >
            {teaser}&hellip;
          </button>
          <div
            role={shown ? 'button' : undefined}
            onClick={shown ? () => setShown(false) : undefined}
            className={`absolute inset-x-0 bottom-0 z-10 rounded-b-sm px-3 pb-2.5 pt-2 font-sans text-[0.8rem] leading-snug opacity-0 transition-opacity duration-300 group-hover/ph:opacity-100 sm:text-sm ${
              shown ? 'opacity-100' : 'pointer-events-none'
            }`}
            style={{
              color: CAPTION_INK,
              textShadow: '0 1px 3px rgba(0,0,0,.8)',
              // darken the photo underneath rather than covering it
              backdropFilter: 'brightness(0.5) saturate(1.1)',
              WebkitBackdropFilter: 'brightness(0.5) saturate(1.1)',
              backgroundColor: 'rgba(0,0,0,0.12)',
            }}
          >
            {cap}
          </div>
        </>
      )}
    </div>
  );
}

type Entry = {p: Media; i: number}; // i = index within the section

/** Masonry that reads in order: each next photo goes to the currently shortest column, so the sequence
 * runs across rows (chronological) rather than down one column and then the next. */
function Masonry({
  entries,
  cols: colCount,
  gap,
  render,
}: {
  entries: Entry[];
  cols: number;
  gap: string;
  render: (e: Entry) => React.ReactNode;
}) {
  const n = Math.max(1, Math.min(colCount, entries.length));
  const cols: Entry[][] = Array.from({length: n}, () => []);
  const heights = new Array(n).fill(0);
  for (const e of entries) {
    const k = heights.indexOf(Math.min(...heights));
    cols[k].push(e);
    heights[k] += e.p.h / e.p.w;
  }
  return (
    <div className={`flex items-start ${gap}`}>
      {cols.map((col, k) => (
        <div key={k} className={`flex min-w-0 flex-1 flex-col ${gap}`}>
          {col.map(e => (
            <motion.div key={e.p.id} {...reveal}>
              {render(e)}
            </motion.div>
          ))}
        </div>
      ))}
    </div>
  );
}

function useViewportWidth() {
  const [w, setW] = useState(() => (typeof window === 'undefined' ? 390 : window.innerWidth));
  useEffect(() => {
    const on = () => setW(window.innerWidth);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  });
  return w;
}

/**
 * Justified rows: photos are packed into rows that share one height and fill the width exactly, so a
 * group tiles with no gaps. Each row takes the next photo only if that brings its height closer to the
 * target, so on a phone a landscape usually gets a row to itself and portraits pair up.
 */
function JustifiedRows({
  entries,
  width,
  target,
  maxPerRow,
  gap,
  render,
}: {
  entries: Entry[];
  width: number; // available width in px
  target: number; // preferred row height in px
  maxPerRow: number; // keep phone rows to two photos so they stay large
  gap: number;
  render: (e: Entry) => React.ReactNode;
}) {
  const n = entries.length;
  const asp = entries.map(e => e.p.w / e.p.h);
  const height = (i: number, j: number) => {
    // natural height of a row made of photos i..j-1
    let a = 0;
    for (let k = i; k < j; k++) a += asp[k];
    return (width - gap * (j - i - 1)) / a;
  };
  // Optimal split into consecutive rows: minimise how far each row's height strays from the target.
  const best: number[] = [0];
  const from: number[] = [0];
  for (let j = 1; j <= n; j++) {
    best[j] = Infinity;
    for (let i = Math.max(0, j - maxPerRow); i < j; i++) {
      const c = best[i] + (height(i, j) - target) ** 2;
      if (c < best[j]) {
        best[j] = c;
        from[j] = i;
      }
    }
  }
  const rows: {items: Entry[]; sum: number}[] = [];
  for (let j = n; j > 0; j = from[j]) {
    const items = entries.slice(from[j], j);
    rows.unshift({items, sum: items.reduce((t, e) => t + e.p.w / e.p.h, 0)});
  }

  return (
    <div className="flex flex-col" style={{gap}}>
      {rows.map(({items, sum: total}, r) => {
        // a short last row is not stretched to full width: cap its height and centre it
        const natural = height(items.length, total);
        const cap = r === rows.length - 1 && rows.length > 1 && natural > target * 1.3;
        const h = cap ? target * 1.3 : natural;
        return (
          <motion.div
            key={items[0].p.id}
            {...reveal}
            className={`flex ${cap ? 'justify-center' : ''}`}
            style={{gap}}
          >
            {items.map(e => {
              const a = e.p.w / e.p.h;
              return (
                <div key={e.p.id} className="min-w-0" style={cap ? {width: h * a} : {flex: `${a * 1000} 1 0%`}} /* scaled: grow values below 1 in total would not fill the row */>
                  {render(e)}
                </div>
              );
            })}
          </motion.div>
        );
      })}
    </div>
  );
}

type Props = {
  section: Section;
  accent: string;
  /** Index of this section's first item in the gallery-wide list (for the lightbox). */
  offset: number;
  onOpen: (globalIndex: number) => void;
  /** True when the section sits under a chapter heading (slightly smaller title). */
  compact?: boolean;
  /** Show a quiet timeline cue on moments (used for trips, where order tells a story). */
  timeline?: boolean;
};

export default function SectionView({section, accent, offset, onOpen, compact = false, timeline = false}: Props) {
  const {items, layout} = section;
  const closing = layout === 'closing';
  const tight = layout === 'tight';

  const open = (i: number) => () => onOpen(offset + i);
  const photo = (p: Media, i: number, extra: Partial<PhotoProps> = {}) => (
    <Photo key={p.id} p={p} n={offset + i + 1} onClick={open(i)} {...extra} />
  );

  // 'feature' leads with a wide feature image: the photo flagged "hero" in card.json, else the first
  // clearly-landscape photo.
  const flagged = items.findIndex(p => p.hero && p.kind === 'photo');
  const heroIdx =
    layout !== 'feature'
      ? -1
      : flagged >= 0
        ? flagged
        : items.findIndex(p => p.kind === 'photo' && p.w > p.h * 1.2);

  // Split the remaining photos, in order, into plain runs and "moments" (consecutive photos that share a
  // `group` id). A moment renders as one dark card with its own caption.
  type Block = {group?: string; entries: Entry[]};
  const blocks: Block[] = [];
  items.forEach((p, i) => {
    if (i === heroIdx) return;
    const last = blocks[blocks.length - 1];
    if (last && last.group === p.group) last.entries.push({p, i});
    else blocks.push({group: p.group, entries: [{p, i}]});
  });

  const plainCols = useColumns(tight ? [2, 3, 4] : [2, 2, 3]);
  const vw = useViewportWidth();
  // width available inside a moment card: the page column minus the section padding and the card padding
  const sm = vw >= 640;
  const momentWidth = Math.min(vw - (sm ? 64 : 32), 1152) - (sm ? 24 : 12);
  const momentTarget = vw >= 1024 ? 400 : sm ? 300 : 210;
  const gap = tight ? 'gap-2 sm:gap-3' : 'gap-3 sm:gap-4';

  return (
    <section id={section.id} className="scroll-mt-14 px-4 py-16 sm:px-8 md:py-24">
      <div className={`mx-auto ${closing ? 'max-w-5xl' : 'max-w-6xl'}`}>
        <motion.header
          {...reveal}
          className={
            closing
              ? 'mb-10 text-center md:mb-14'
              : 'mb-10 grid gap-6 md:mb-14 md:grid-cols-[1fr_1.25fr] md:gap-16'
          }
        >
          <div>
            {section.kicker && (
              <p className="font-sans text-xs uppercase tracking-[0.3em]" style={{color: accent}}>
                {section.kicker}
              </p>
            )}
            <h2
              className={`mt-2 font-medium leading-none ${compact ? 'text-5xl sm:text-7xl' : 'text-6xl sm:text-8xl'}`}
              style={{color: accent}}
            >
              {section.title}
            </h2>
          </div>
          {section.story && (
            <p
              className={`whitespace-pre-line text-xl leading-relaxed text-ink/85 sm:text-2xl ${
                closing ? 'mx-auto mt-6 max-w-2xl' : 'self-end'
              }`}
            >
              {section.story}
            </p>
          )}
        </motion.header>

        {heroIdx >= 0 && (
          <motion.div {...reveal} className="mb-4 sm:mb-6">
            {photo(items[heroIdx], heroIdx, {variant: 'full', aspect: '16 / 9', className: 'rounded-sm shadow-lg'})}
          </motion.div>
        )}

        {section.quote && (
          <motion.blockquote
            {...reveal}
            className="mx-auto my-12 max-w-3xl text-center text-3xl italic leading-snug sm:my-16 sm:text-4xl"
            style={{color: accent}}
          >
            &ldquo;{section.quote}&rdquo;
          </motion.blockquote>
        )}

        {layout === 'strip' ? (
          <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-4 sm:-mx-8 sm:px-8">
            {items.map((p, i) => (
              <div
                key={p.id}
                className="shrink-0 snap-center"
                style={{height: '58dvh', aspectRatio: `${p.w} / ${p.h}`, maxWidth: '88vw'}}
              >
                {photo(p, i, {variant: 'full', wrapClass: 'h-full', className: 'h-full rounded-sm shadow-md'})}
              </div>
            ))}
          </div>
        ) : closing ? (
          <div className="flex flex-wrap justify-center gap-4">
            {items.map((p, i) => (
              <motion.div key={p.id} {...reveal} className="w-full sm:w-[calc(33.333%-0.7rem)]">
                {photo(p, i, {variant: 'full', className: 'rounded-sm shadow-lg'})}
              </motion.div>
            ))}
          </div>
        ) : (
          <div className={`flex flex-col ${gap}`}>
            {blocks.map((b, k) => {
              const g = b.group ? section.groups?.[b.group] : undefined;
              if (!b.group && b.entries.length === 1) {
                // a lone photo between moments: cap its height so a portrait doesn't fill the screen
                const {p, i} = b.entries[0];
                return (
                  <motion.div key={k} {...reveal} className="mx-auto w-full" style={{maxWidth: Math.max(240, (p.w / p.h) * 520)}}>
                    {photo(p, i, {className: 'rounded-sm shadow-md'})}
                  </motion.div>
                );
              }
              if (!b.group) {
                return (
                  <Masonry
                    key={k}
                    entries={b.entries}
                    cols={plainCols}
                    gap={gap}
                    render={({p, i}) => photo(p, i, {className: 'rounded-sm shadow-md'})}
                  />
                );
              }
              return (
                <motion.figure
                  key={k}
                  {...reveal}
                  className="my-3 rounded-xl border border-gold/40 bg-[#f1e8d6] p-1.5 sm:my-5 sm:p-3"
                >
                  {(g?.title || timeline) && (
                    <div className="mb-1.5 flex items-center gap-3 px-1 pt-0.5 sm:mb-2.5">
                      {g?.title && (
                        <span className="font-sans text-[0.65rem] uppercase tracking-[0.25em] text-ink/60 sm:text-xs">
                          {g.title}
                        </span>
                      )}
                      {timeline && (
                        // trips only: a hairline ending in an arrowhead, "time moves this way"
                        <span aria-hidden className="flex flex-1 items-center text-gold/70">
                          <span className="h-px flex-1 bg-gold/50" />
                          <svg viewBox="0 0 8 10" className="-ml-px h-2.5 w-2 fill-none stroke-current" strokeWidth="1.2">
                            <path d="M1 1l5 4-5 4" />
                          </svg>
                        </span>
                      )}
                    </div>
                  )}
                  <JustifiedRows
                    entries={b.entries}
                    width={momentWidth}
                    target={momentTarget}
                    maxPerRow={vw >= 1024 ? 5 : sm ? 3 : 2}
                    gap={sm ? 8 : 6}
                    render={({p, i}) => photo(p, i, {className: 'rounded-sm'})}
                  />
                  {g?.caption && (
                    <figcaption className="mx-auto mt-2.5 max-w-2xl px-2 pb-1 text-center text-base italic leading-snug text-ink/80 sm:mt-3 sm:text-lg">
                      {g.caption}
                    </figcaption>
                  )}
                </motion.figure>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
