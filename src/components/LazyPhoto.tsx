import {useEffect, useRef, useState} from 'react';
import {motion} from 'motion/react';
import {Play} from 'lucide-react';
import {loadPhoto, loadVideo, type Variant} from '../lib/photoStore';
import type {Media} from '../types';

type Props = {
  photo: Media;
  /** 'thumb' (default) is ~800px for grids; 'full' is for large display like the hero. */
  variant?: Variant;
  /** Override the photo's own aspect ratio (the image is cropped to fit), e.g. "16 / 9". */
  aspect?: string;
  priority?: boolean;
  onClick?: () => void;
  className?: string;
};

function fmtDuration(s?: number) {
  if (!s && s !== 0) return '';
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Shows a blurred preview, then fetches + decrypts the real image when it nears the viewport. */
export default function LazyPhoto({photo, variant = 'thumb', aspect, priority = false, onClick, className = ''}: Props) {
  const ref = useRef<HTMLButtonElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [loopSrc, setLoopSrc] = useState<string | null>(null);
  const isVideo = photo.kind === 'video';
  const isLoop = isVideo && !!photo.loop; // gif-style: plays inline, silently, on repeat

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let cancelled = false;
    const start = () => {
      loadPhoto(photo.id, variant)
        .then(url => !cancelled && setSrc(url))
        .catch(() => {});
      if (isLoop)
        loadVideo(photo.id)
          .then(url => !cancelled && setLoopSrc(url))
          .catch(() => {});
    };
    if (priority) {
      start();
      return () => {
        cancelled = true;
      };
    }
    const io = new IntersectionObserver(
      entries => {
        if (entries.some(e => e.isIntersecting)) {
          io.disconnect();
          start();
        }
      },
      {rootMargin: '800px 0px'},
    );
    io.observe(el);
    return () => {
      cancelled = true;
      io.disconnect();
    };
  }, [photo.id, variant, priority, isLoop]);

  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      aria-label={
        isLoop
          ? `Open looping clip${photo.caption ? `: ${photo.caption}` : ''}`
          : isVideo
          ? `Play video${photo.caption ? `: ${photo.caption}` : ''}`
          : photo.caption
            ? `Open photo: ${photo.caption}`
            : 'Open photo'
      }
      style={{aspectRatio: aspect ?? `${photo.w} / ${photo.h}`}}
      className={`relative block w-full cursor-zoom-in overflow-hidden bg-stone-200 ${className}`}
    >
      <img
        src={photo.blur}
        alt=""
        aria-hidden
        className="absolute inset-0 h-full w-full scale-110 object-cover blur-md"
      />
      {src && (
        <motion.img
          src={src}
          alt={photo.caption ?? ''}
          initial={{opacity: 0}}
          animate={{opacity: 1}}
          transition={{duration: 0.6}}
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
      {loopSrc && (
        <video
          src={loopSrc}
          autoPlay
          loop
          muted
          playsInline
          aria-hidden
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />
      )}
      {isVideo && !isLoop && (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-2 text-white backdrop-blur">
            <Play className="h-4 w-4 fill-current" aria-hidden />
            <span className="font-sans text-xs tabular-nums">{fmtDuration(photo.duration)}</span>
          </span>
        </span>
      )}
    </button>
  );
}
