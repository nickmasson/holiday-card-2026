import {useEffect, useState} from 'react';
import {ChevronDown} from 'lucide-react';

export type NavItem = {id: string; label: string; color: string};

/** Id of the section currently under the nav bar (the last one whose top has scrolled past it). */
function useActiveSection(ids: string[]) {
  const [active, setActive] = useState(ids[0] ?? '');
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      let current = ids[0] ?? '';
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= 120) current = id;
      }
      setActive(current);
    };
    const on = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', on, {passive: true});
    window.addEventListener('resize', on);
    return () => {
      window.removeEventListener('scroll', on);
      window.removeEventListener('resize', on);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [ids.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  return active;
}

/**
 * Sticky section navigation. Phone (mobile-first): a slim bar showing the current section; tapping it
 * opens a list of every section. Wider screens: the usual row of tabs.
 */
export default function SectionNav({items}: {items: NavItem[]}) {
  const active = useActiveSection(items.map(i => i.id));
  const [open, setOpen] = useState(false);
  const current = items.find(i => i.id === active) ?? items[0];

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <nav aria-label="Sections" className="sticky top-0 z-30 border-y border-stone-300/60 bg-paper/90 backdrop-blur">
      {/* phone */}
      <div className="sm:hidden">
        <button
          type="button"
          aria-expanded={open}
          aria-controls="section-menu"
          onClick={() => setOpen(o => !o)}
          className="flex w-full items-center justify-between gap-3 px-4 py-3 font-sans text-xs uppercase tracking-[0.2em] text-ink"
        >
          <span className="flex items-center gap-2.5">
            <span className="h-2 w-2 rounded-full" style={{backgroundColor: current?.color}} />
            {current?.label}
          </span>
          <span className="flex items-center gap-2 text-ink/50">
            {items.findIndex(i => i.id === current?.id) + 1} / {items.length}
            <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
          </span>
        </button>
        {open && (
          <>
            {/* tap outside to close */}
            <button
              type="button"
              aria-label="Close menu"
              onClick={() => setOpen(false)}
              className="fixed inset-0 top-[44px] -z-10 cursor-default bg-black/20"
            />
            <ul id="section-menu" className="border-t border-stone-300/60 bg-paper pb-1">
              {items.map(i => (
                <li key={i.id}>
                  <a
                    href={`#${i.id}`}
                    onClick={() => setOpen(false)}
                    className={`flex items-center gap-3 px-4 py-3.5 font-sans text-sm uppercase tracking-[0.18em] ${
                      i.id === current?.id ? 'text-ink' : 'text-ink/65'
                    }`}
                  >
                    <span className="h-2 w-2 rounded-full" style={{backgroundColor: i.color}} />
                    {i.label}
                  </a>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      {/* tablet / desktop */}
      <ul className="mx-auto hidden w-max items-center gap-9 px-4 py-3 font-sans text-xs uppercase tracking-[0.25em] sm:flex">
        {items.map(i => (
          <li key={i.id} className="whitespace-nowrap">
            <a
              href={`#${i.id}`}
              className={`border-b pb-0.5 transition hover:text-holly ${
                i.id === current?.id ? 'border-current text-ink' : 'border-transparent text-ink/65'
              }`}
              style={i.id === current?.id ? {borderColor: i.color} : undefined}
            >
              {i.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
