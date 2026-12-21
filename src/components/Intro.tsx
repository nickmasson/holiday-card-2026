import {ChevronDown} from 'lucide-react';
import type {CardData} from '../types';

/** Title block that opens the gallery (year, title, subtitle, scroll cue). */
export default function Intro({card}: {card: CardData}) {
  const first = card.chapters[0]?.sections[0]?.id ?? '';
  return (
    <div className="flex flex-col items-center px-6 text-center">
      <p className="font-sans text-xs uppercase tracking-[0.4em] text-pine">{card.year}</p>
      <h1 className="mt-4 text-6xl font-medium text-holly sm:text-8xl">{card.title}</h1>
      {card.subtitle && <p className="mt-6 max-w-xl text-xl italic text-ink/70 sm:text-2xl">{card.subtitle}</p>}
      <a href={`#${first}`} aria-label="Scroll to the first section" className="mt-16 text-pine">
        <ChevronDown className="h-8 w-8 animate-bounce" strokeWidth={1.25} />
      </a>
    </div>
  );
}
