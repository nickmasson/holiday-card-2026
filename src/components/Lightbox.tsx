import {useEffect, useRef, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {ChevronLeft, ChevronRight, Loader2, X} from 'lucide-react';
import {loadPhoto, loadVideo} from '../lib/photoStore';
import type {Media} from '../types';

type Props = {
  photos: Media[];
  index: number | null;
  onClose: () => void;
  onIndex: (i: number) => void;
};

export default function Lightbox({photos, index, onClose, onIndex}: Props) {
  const open = index !== null;
  const photo = open ? photos[index] : null;
  const [src, setSrc] = useState<string | null>(null);
  const [videoSrc, setVideoSrc] = useState<string | null>(null);
  const touch = useRef<{x: number; y: number} | null>(null);

  // Load the current item (thumbnail first if it is already cached from the grid, then full size;
  // videos load their file only once opened) and warm the neighbouring photos.
  useEffect(() => {
    if (index === null) return;
    let cancelled = false;
    const item = photos[index];
    setSrc(null);
    setVideoSrc(null);
    loadPhoto(item.id, 'thumb')
      .then(u => !cancelled && setSrc(s => s ?? u))
      .catch(() => {});
    loadPhoto(item.id, 'full')
      .then(u => !cancelled && setSrc(u))
      .catch(() => {});
    if (item.kind === 'video') {
      loadVideo(item.id)
        .then(u => !cancelled && setVideoSrc(u))
        .catch(() => {});
    }
    for (const n of [index - 1, index + 1]) {
      if (photos[n]) loadPhoto(photos[n].id, 'full').catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [index, photos]);

  // Keyboard + scroll lock.
  useEffect(() => {
    if (index === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      // Leave arrow keys alone while a video's controls have focus (they seek).
      if ((e.target as HTMLElement | null)?.tagName === 'VIDEO') return;
      if (e.key === 'ArrowLeft' && index > 0) onIndex(index - 1);
      if (e.key === 'ArrowRight' && index < photos.length - 1) onIndex(index + 1);
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [index, photos.length, onClose, onIndex]);

  const btn =
    'absolute z-10 rounded-full bg-white/10 p-3 text-white backdrop-blur transition hover:bg-white/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white';
  const isVideo = photo?.kind === 'video';

  return (
    <AnimatePresence>
      {open && photo && index !== null && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={isVideo ? 'Video viewer' : 'Photo viewer'}
          initial={{opacity: 0}}
          animate={{opacity: 1}}
          exit={{opacity: 0}}
          transition={{duration: 0.2}}
          onClick={onClose}
          // Swipe left/right for next/previous, swipe down to close (not while touching a video's controls).
          onTouchStart={e => {
            if ((e.target as HTMLElement).tagName === 'VIDEO') return;
            const t = e.touches[0];
            touch.current = {x: t.clientX, y: t.clientY};
          }}
          onTouchEnd={e => {
            const s = touch.current;
            touch.current = null;
            if (!s) return;
            const t = e.changedTouches[0];
            const dx = t.clientX - s.x;
            const dy = t.clientY - s.y;
            if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
              if (dx < 0 && index < photos.length - 1) onIndex(index + 1);
              else if (dx > 0 && index > 0) onIndex(index - 1);
            } else if (dy > 90 && dy > Math.abs(dx)) {
              onClose();
            }
          }}
          className="fixed inset-0 z-50 flex touch-none flex-col items-center justify-center bg-black/92 p-4"
        >
          {/* TEMP: photo number */}
          <span className="pointer-events-none absolute left-4 top-4 z-10 rounded bg-white/20 px-2 py-1 font-sans text-sm font-bold tabular-nums text-white">
            {index + 1}
          </span>
          <button type="button" aria-label="Close" onClick={onClose} className={`${btn} right-4 top-4`}>
            <X className="h-5 w-5" />
          </button>
          {index > 0 && (
            <button
              type="button"
              aria-label="Previous"
              onClick={e => {
                e.stopPropagation();
                onIndex(index - 1);
              }}
              className={`${btn} left-3 top-1/2 -translate-y-1/2`}
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
          )}
          {index < photos.length - 1 && (
            <button
              type="button"
              aria-label="Next"
              onClick={e => {
                e.stopPropagation();
                onIndex(index + 1);
              }}
              className={`${btn} right-3 top-1/2 -translate-y-1/2`}
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          )}

          <div onClick={e => e.stopPropagation()} className="flex max-h-full max-w-full flex-col items-center">
            <div
              className="relative max-h-[82dvh] max-w-full overflow-hidden rounded-sm"
              style={{aspectRatio: `${photo.w} / ${photo.h}`, height: '82dvh'}}
            >
              <img src={photo.blur} alt="" aria-hidden className="absolute inset-0 h-full w-full object-contain blur-md" />
              {isVideo && videoSrc ? (
                <video
                  key={photo.id}
                  src={videoSrc}
                  poster={src ?? undefined}
                  controls
                  autoPlay
                  loop={!!photo?.loop}
                  playsInline
                  className="absolute inset-0 h-full w-full bg-black object-contain"
                />
              ) : (
                <>
                  {src && <img src={src} alt={photo.caption ?? ''} className="absolute inset-0 h-full w-full object-contain" />}
                  {isVideo && (
                    <span className="absolute inset-0 flex items-center justify-center">
                      <span className="flex items-center gap-2 rounded-full bg-black/60 px-4 py-2 font-sans text-xs text-white">
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                        Loading video{photo.bytes ? ` (${(photo.bytes / 1048576).toFixed(1)} MB)` : ''}…
                      </span>
                    </span>
                  )}
                </>
              )}
            </div>
            {photo.caption && <p className="mt-3 max-w-xl text-center text-sm italic text-white/80">{photo.caption}</p>}
            <p className="mt-2 font-sans text-xs tracking-widest text-white/40">
              {index + 1} / {photos.length}
            </p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
