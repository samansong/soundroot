"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { IconChevronLeft, IconChevronRight, IconX } from "@/components/icons";

type Photo = { id: string; caption: string; width: number; height: number; url: string; thumbUrl: string };

/** Photo mosaic (desktop) / swipeable strip (phone), opening a full-screen viewer. */
export function Gallery({ photos, name }: { photos: Photo[]; name: string }) {
  const [open, setOpen] = useState<number | null>(null);
  if (!photos.length) return null;
  const shown = photos.slice(0, 5);
  const extra = photos.length - shown.length;
  return (
    <section aria-label={`Photos of ${name}`}>
      <div className={`gallery gallery-${Math.min(shown.length, 5)}`}>
        {shown.map((p, i) => (
          <button key={p.id} type="button" className="gallery-tile" onClick={() => setOpen(i)} aria-label={`Open photo ${i + 1} of ${photos.length}${p.caption ? `: ${p.caption}` : ""}`}>
            <img src={i === 0 ? p.url : p.thumbUrl} alt={p.caption || `${name} — photo ${i + 1}`} loading={i === 0 ? "eager" : "lazy"} />
            {i === shown.length - 1 && extra > 0 && <span className="gallery-more">+{extra} more</span>}
            {p.caption && <span className="gallery-cap">{p.caption}</span>}
          </button>
        ))}
      </div>
      {photos.length > 1 && <button type="button" className="btn btn-sm btn-glass gallery-all" onClick={() => setOpen(0)}>View all {photos.length} photos</button>}
      {open !== null && <Lightbox photos={photos} start={open} name={name} onClose={() => setOpen(null)} />}
    </section>
  );
}

function Lightbox({ photos, start, name, onClose }: { photos: Photo[]; start: number; name: string; onClose: () => void }) {
  const [i, setI] = useState(start);
  const touch = useRef<number | null>(null);
  const go = useCallback((d: number) => setI((x) => (x + d + photos.length) % photos.length), [photos.length]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); };
    window.addEventListener("keydown", k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); document.body.style.overflow = prev; };
  }, [go, onClose]);
  const p = photos[i];
  return createPortal(
    <div className="lightbox" role="dialog" aria-modal="true" aria-label={`${name} photos`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => { if (touch.current === null) return; const dx = e.changedTouches[0].clientX - touch.current; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); touch.current = null; }}>
      <div className="lb-top">
        <span className="small">{i + 1} / {photos.length}</span>
        <button type="button" className="photo-btn" onClick={onClose} aria-label="Close"><IconX width={18} /></button>
      </div>
      <img key={p.id} className="lb-img" src={p.url} alt={p.caption || `${name} — photo ${i + 1}`} />
      {p.caption && <div className="lb-cap">{p.caption}</div>}
      {photos.length > 1 && (
        <>
          <button type="button" className="lb-nav prev photo-btn" onClick={() => go(-1)} aria-label="Previous photo"><IconChevronLeft width={20} /></button>
          <button type="button" className="lb-nav next photo-btn" onClick={() => go(1)} aria-label="Next photo"><IconChevronRight width={20} /></button>
        </>
      )}
    </div>,
    document.body,
  );
}
