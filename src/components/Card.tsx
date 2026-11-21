import {useState} from 'react';
import {motion} from 'motion/react';
import {TreePine} from 'lucide-react';
import type {CardData} from '../lib/crypto';

const face =
  'absolute inset-0 flex flex-col items-center rounded-xl border-[6px] border-double border-gold bg-paper p-6 text-center shadow-2xl [backface-visibility:hidden]';

export default function Card({card}: {card: CardData}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="[perspective:1400px]">
      <motion.div
        role="button"
        tabIndex={0}
        aria-label={open ? 'Close the holiday card' : 'Open the holiday card'}
        onClick={() => setOpen(o => !o)}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setOpen(o => !o);
          }
        }}
        animate={{rotateY: open ? -180 : 0}}
        transition={{duration: 0.9, ease: [0.4, 0.1, 0.2, 1]}}
        style={{transformStyle: 'preserve-3d'}}
        className="relative aspect-[5/7] w-full cursor-pointer"
      >
        <section className={`${face} justify-center`}>
          <TreePine className="h-16 w-16 text-pine" strokeWidth={1.25} />
          <h1 className="my-2 text-5xl font-medium tracking-wide text-holly sm:text-6xl">Happy Holidays</h1>
          <div className="text-sm tracking-[0.4em] text-pine">{card.year}</div>
          <p className="mt-6 font-sans text-xs italic text-neutral-500">tap to open</p>
        </section>

        <section className={`${face} justify-start overflow-y-auto [transform:rotateY(180deg)]`}>
          {card.photos.length > 0 && (
            <div
              onClick={e => e.stopPropagation()}
              className="mb-4 flex w-full shrink-0 snap-x snap-mandatory gap-2 overflow-x-auto"
            >
              {card.photos.map((src, i) => (
                <img
                  key={i}
                  src={src}
                  alt={`Family photo ${i + 1}`}
                  className="aspect-[4/3] w-full shrink-0 snap-center rounded-md border-4 border-white object-cover shadow-md"
                />
              ))}
            </div>
          )}
          <p className="my-2 whitespace-pre-line text-lg leading-relaxed sm:text-xl">{card.message}</p>
          <div className="mt-2 text-2xl italic text-holly">With love,</div>
          <div className="mt-1 text-sm text-pine">
            {card.family}
            {card.members && <> &middot; {card.members}</>}
          </div>
        </section>
      </motion.div>
    </div>
  );
}
