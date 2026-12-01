export const CAPTION_MAX = 80
/** Dopo la riduzione nel browser una foto pesa molto meno; Vercel si ferma comunque a 4,5 MB. */
export const PHOTO_MAX_BYTES = 4 * 1024 * 1024

export type GalleryItem = {
  id: string
  caption: string
  /** Indirizzo della foto (solo con login), o null se la polaroid è vuota. */
  photo: string | null
}

/** Cambia a ogni sostituzione, così il browser non mostra la foto vecchia. */
export function photoUrl(id: string, imageKey: string | null): string | null {
  if (!imageKey) return null
  return `/api/gallery/${encodeURIComponent(id)}?v=${imageKey.replace(/^.*\//, "").slice(0, 12)}`
}
