"use client";
import { useEffect, useState, useCallback } from "react";
import { X } from "lucide-react";

/** Full-screen photo viewer: the whole image, uncropped. Closes with the X, a click outside the photo, or Esc. */
export default function ImageLightbox({ src, alt, onClose }: { src: string; alt?: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[70] bg-black/90 flex items-center justify-center p-4" onClick={onClose} role="dialog" aria-modal="true" aria-label={alt || "Photo"}>
      <button type="button" onClick={onClose} aria-label="Close"
        className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white">
        <X className="w-6 h-6" />
      </button>
      <img src={src} alt={alt || ""} onClick={e => e.stopPropagation()}
        className="max-w-[95vw] max-h-[90vh] object-contain rounded-lg shadow-2xl select-none" />
      {alt && <p className="absolute bottom-4 inset-x-0 text-center text-sm text-white/80 px-4 truncate">{alt}</p>}
    </div>
  );
}

/** `open(src, alt)` shows the viewer; render `viewer` once in the component. */
export function useLightbox() {
  const [img, setImg] = useState<{ src: string; alt?: string } | null>(null);
  const close = useCallback(() => setImg(null), []);
  const open = useCallback((src: string, alt?: string) => setImg({ src, alt }), []);
  const viewer = img ? <ImageLightbox src={img.src} alt={img.alt} onClose={close} /> : null;
  return { open, viewer };
}
