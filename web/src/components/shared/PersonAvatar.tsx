"use client";
import { useState, useEffect } from "react";

interface PersonAvatarProps {
  personId?: string | null;
  name: string;
  gender?: string;
  size?: "sm" | "md" | "lg";
  shape?: "full" | "2xl";
  refreshKey?: number;
  className?: string;
  /** A photo URL to show instead of the id-based upload (e.g. leadership photos). */
  src?: string | null;
  /** Fill the parent box instead of using a fixed size/shape (size/shape classes are skipped). */
  fill?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<PersonAvatarProps["size"]>, string> = {
  sm: "w-9 h-9 text-sm",
  md: "w-16 h-16 text-2xl",
  lg: "w-24 h-24 text-3xl",
};

const DEFAULT_SHAPE: Record<NonNullable<PersonAvatarProps["size"]>, NonNullable<PersonAvatarProps["shape"]>> = {
  sm: "full",
  md: "2xl",
  lg: "2xl",
};

const SHAPE_CLASSES: Record<NonNullable<PersonAvatarProps["shape"]>, string> = {
  full: "rounded-full",
  "2xl": "rounded-2xl",
};

const PHOTO_UPLOADED_EVENT = "person-photo-uploaded";

// Call this right after a photo upload succeeds so every mounted
// PersonAvatar showing that id refreshes immediately, wherever it is on
// the page — without this, an avatar that already rendered the initials
// fallback (404, no photo yet) has no way to know a photo now exists until
// the page is fully reloaded.
export function notifyPhotoUploaded(personId: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(PHOTO_UPLOADED_EVENT, { detail: { personId } }));
}

// Renders a student/teacher/staff uploaded photo (looked up purely by their
// fixed id — STU-/TCH-/STF- prefixes never collide, no DB column needed)
// with a graceful fallback to the initials circle used everywhere else in
// the app when no photo has been uploaded yet.
export default function PersonAvatar({ personId, name, gender, size = "md", shape, refreshKey, className = "", src: srcProp, fill = false }: PersonAvatarProps) {
  const [failed, setFailed] = useState(false);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    setFailed(false);
  }, [personId, refreshKey, srcProp]);

  useEffect(() => {
    if (!personId) return;
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ personId: string }>).detail;
      if (detail?.personId === personId) {
        setFailed(false);
        setNonce(n => n + 1);
      }
    };
    window.addEventListener(PHOTO_UPLOADED_EVENT, handler);
    return () => window.removeEventListener(PHOTO_UPLOADED_EVENT, handler);
  }, [personId]);

  const sizeClass = fill ? "w-full h-full" : SIZE_CLASSES[size];
  const shapeClass = fill ? "" : SHAPE_CLASSES[shape ?? DEFAULT_SHAPE[size]];
  // A filled avatar takes its background from the parent box, so only the letter colour is set here
  const initialsClass = gender === "Male" ? "bg-blue-400/30" : gender === "Female" ? "bg-rose-400/30" : fill ? "text-blue-500" : "bg-gray-300";

  if ((!personId && !srcProp) || failed) {
    return (
      <div className={`${sizeClass} ${shapeClass} flex items-center justify-center font-black flex-shrink-0 ${initialsClass} ${className}`}>
        {(name || "").trim().charAt(0).toUpperCase() || "?"}
      </div>
    );
  }

  const src = srcProp || `/api/people/photo/${personId}?v=${refreshKey || 0}.${nonce}`;

  return (
    <img
      src={src}
      alt={name}
      onError={() => setFailed(true)}
      className={`${sizeClass} ${shapeClass} object-cover flex-shrink-0 ${className}`}
    />
  );
}
