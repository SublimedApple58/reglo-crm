// Video da far vedere a chi ha prenotato una demo (Gabriele, 12/12/2026): l'intro di Gabriele
// («Cosa succede nella nostra call») e le testimonianze delle autoscuole. Servono a farli presentare
// alla call, a far venire chi decide e a farli arrivare pronti. Si vedono:
// - nella pagina della demo, che si apre appena prenotano (/prenota/demo/<token>);
// - nella mail di conferma, come miniature con il tasto play che aprono /prenota/video?v=<id>;
// - al follow up del giorno prima: il link /prenota/video è nella descrizione dell'evento, il sales lo manda.
// Per aggiungerne uno: il file in public/video/ (mp4 compresso, 1280px, +faststart) con il fotogramma
// .jpg accanto, la miniatura per la mail in public/email/ (con il tasto play disegnato sopra), poi una
// riga qui. Modulo puro: lo leggono anche le email.

export type DemoVideo = {
  id: string
  kind: "intro" | "testimonianza"
  /** Chi parla, mostrato sotto la miniatura. */
  name: string
  /** Autoscuola (testimonianze) o ruolo (intro). */
  role: string
  /** File in public/. */
  src: string
  poster: string
  /** Miniatura con il tasto play per le email, in public/email/. */
  emailThumb: string
  /** «0:50» */
  duration: string
}

export const DEMO_VIDEOS: DemoVideo[] = [
  // L'intro di Gabriele va qui, per prima, quando è pronta (kind "intro").
  {
    id: "stefano",
    kind: "testimonianza",
    name: "Stefano",
    role: "Autoscuola Ricca di Savigliano",
    src: "/video/stefano-autoscuola-ricca.mp4",
    poster: "/video/stefano-autoscuola-ricca.jpg",
    emailThumb: "/email/video-stefano.jpg",
    duration: "0:50",
  },
]

export const introVideo = () => DEMO_VIDEOS.find((v) => v.kind === "intro") ?? null
export const testimonials = () => DEMO_VIDEOS.filter((v) => v.kind === "testimonianza")

/** Pagina pubblica con tutti i video; con `id` apre subito quel video. */
export const VIDEO_PATH = "/prenota/video"
export const videoPath = (id?: string) => (id ? `${VIDEO_PATH}?v=${encodeURIComponent(id)}` : VIDEO_PATH)
