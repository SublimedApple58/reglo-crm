/** Popup «Novità» in corso. Per un nuovo popup basta cambiarlo: si salva in users.novita_seen. */
export const NOVITA_ID = "2026-12"

/** Foto dell'ultimo passaggio. Restano su R2 anche se la polaroid viene tolta dalla galleria. */
export const NOVITA_PHOTOS = {
  milano: "gallery/41eb827eb33e9cfe0955de9d7d9c199c.jpg",
  gatto: "gallery/f11839bfe66aeefd9ab51bee455c5430.jpg",
  notaio: "gallery/25a736d963bbf65bde8222c4c31699b7.jpg",
  torta: "gallery/c939bd4c7fb08b8e53cc15abc7a11552.jpg",
}

export type NovitaPhoto = keyof typeof NOVITA_PHOTOS
