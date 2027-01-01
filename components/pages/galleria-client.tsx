"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { removeGalleryItem, reorderGallery, restoreGalleryItem, saveCaption } from "@/lib/actions/gallery"
import { CAPTION_MAX, type GalleryItem, PHOTO_MAX_BYTES } from "@/lib/gallery"
import { FOCUS, Icon, PATHS, Pending } from "@/components/sales-ui"

// Misure, colori e disposizione del file di design (Galleria.dc.html), 1:1.
// In più: «Annulla» dopo aver tolto una polaroid; il trascinamento funziona anche col tocco (tenendo premuto).

const TILT = [-1.5, 1, -1, 1.5, 1, -1.5, 1.5, -1]
const MAX_SIDE = 1600
const NEW = "new"
const PLUS = ["M12 5l0 14", "M5 12l14 0"]

class PhotoError extends Error {}

/** Riduce la foto e la converte in JPEG: più leggera e senza dati nascosti (es. la posizione). */
async function preparePhoto(file: File): Promise<Blob> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" })
  } catch {
    throw new PhotoError(
      /\.hei[cf]$/i.test(file.name) || /hei[cf]/i.test(file.type)
        ? "Questo browser non apre le foto HEIC: salvala in JPEG e riprova, oppure usa Safari."
        : "Questo file non si apre come foto. Prova con un JPEG o un PNG."
    )
  }
  for (const side of [MAX_SIDE, 1100]) {
    const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement("canvas")
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const ctx = canvas.getContext("2d")
    if (!ctx) break
    // I PNG trasparenti su bianco, non su nero
    ctx.fillStyle = "#ffffff"
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.imageSmoothingQuality = "high"
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86))
    if (blob && blob.size <= PHOTO_MAX_BYTES) {
      bitmap.close()
      return blob
    }
  }
  bitmap.close()
  throw new PhotoError("Questa foto è troppo grande. Provane una più piccola.")
}

function moved<T>(list: T[], from: number, to: number): T[] {
  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

type Drag = { id: string; over: string | null; width: number; x: number; y: number }

export function GalleriaClient({ items: serverItems }: { items: GalleryItem[] }) {
  const router = useRouter()
  const [items, setItems] = useState(serverItems)
  const [loaded, setLoaded] = useState(serverItems)
  const [busy, setBusy] = useState<string[]>([])
  const [error, setError] = useState("")
  const [removed, setRemoved] = useState<string | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [announce, setAnnounce] = useState("")
  const fileRef = useRef<HTMLInputElement>(null)
  const target = useRef(NEW)
  const gridRef = useRef<HTMLDivElement>(null)
  const ghostRef = useRef<HTMLDivElement>(null)
  const justDragged = useRef(false)
  const stopDrag = useRef<(() => void) | null>(null)

  if (loaded !== serverItems) {
    setLoaded(serverItems)
    setItems(serverItems)
  }

  useEffect(() => () => stopDrag.current?.(), [])

  useEffect(() => {
    if (!removed) return
    const timer = setTimeout(() => setRemoved(null), 8000)
    return () => clearTimeout(timer)
  }, [removed])

  // ── Foto ───────────────────────────────────────────────────────────
  function choosePhoto(id: string) {
    if (justDragged.current || busy.includes(id)) return
    target.current = id
    fileRef.current?.click()
  }

  async function upload(file: File) {
    const id = target.current
    setError("")
    setBusy((b) => [...b, id])
    try {
      const body = new FormData()
      body.append("file", await preparePhoto(file), "foto.jpg")
      if (id !== NEW) body.append("id", id)
      const res = await fetch("/api/gallery", { method: "POST", body })
      if (!res.ok) throw new Error()
      const { item } = (await res.json()) as { item: GalleryItem }
      setItems((list) =>
        id === NEW
          ? list.some((x) => x.id === item.id)
            ? list
            : [...list, item]
          : list.map((x) => (x.id === id ? { ...x, photo: item.photo } : x))
      )
      router.refresh()
    } catch (e) {
      setError(e instanceof PhotoError ? e.message : "La foto non è stata caricata. Riprova.")
    } finally {
      setBusy((b) => b.filter((x) => x !== id))
    }
  }

  // ── Togliere, rimettere, riordinare ────────────────────────────────
  async function remove(id: string) {
    const before = items
    setError("")
    setItems((list) => list.filter((x) => x.id !== id))
    try {
      await removeGalleryItem(id)
      setRemoved(id)
    } catch {
      setItems(before)
      setError("La polaroid non è stata tolta. Riprova.")
    }
  }

  async function restore(id: string) {
    setRemoved(null)
    setError("")
    try {
      await restoreGalleryItem(id)
    } catch {
      setError("La polaroid non è stata rimessa. Riprova.")
      setRemoved(id)
    }
  }

  async function reorder(from: number, to: number) {
    if (from === to || from < 0 || to < 0 || to >= items.length) return
    const before = items
    const next = moved(items, from, to)
    setError("")
    setItems(next)
    setAnnounce(`Spostata in posizione ${to + 1} di ${next.length}`)
    try {
      await reorderGallery(next.map((x) => x.id))
    } catch {
      setItems(before)
      setError("Il nuovo ordine non è stato salvato. Riprova.")
    }
  }

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>, id: string) {
    const origin = e.target as Element
    if (e.button !== 0 || !e.isPrimary || stopDrag.current || origin.closest("[data-no-drag]")) return
    const cell = e.currentTarget
    const touch = e.pointerType !== "mouse"
    const start = { x: e.clientX, y: e.clientY }
    const pointer = { ...start }
    const rect = cell.getBoundingClientRect()
    const offset = { x: start.x - rect.left, y: start.y - rect.top }
    let active = false
    let over: string | null = null
    let frame = 0
    const scroller = cell.closest<HTMLElement>(".overflow-y-auto")

    function begin() {
      active = true
      navigator.vibrate?.(10)
      setDrag({ id, over: null, width: rect.width, x: pointer.x - offset.x, y: pointer.y - offset.y })
      frame = requestAnimationFrame(follow)
    }

    function follow() {
      const ghost = ghostRef.current
      if (ghost) ghost.style.transform = `translate(${pointer.x - offset.x}px, ${pointer.y - offset.y}px)`
      // Vicino ai bordi la pagina scorre da sola
      if (scroller) {
        const box = scroller.getBoundingClientRect()
        if (pointer.y < box.top + 70) scroller.scrollTop -= 12
        else if (pointer.y > box.bottom - 70) scroller.scrollTop += 12
      }
      const hit = document.elementFromPoint(pointer.x, pointer.y)?.closest<HTMLElement>("[data-item]")
      const next = hit && gridRef.current?.contains(hit) ? (hit.dataset.item ?? null) : null
      if (next !== over) {
        over = next
        setDrag((d) => d && { ...d, over: next })
      }
      frame = requestAnimationFrame(follow)
    }

    function onMove(ev: PointerEvent) {
      if (ev.pointerId !== e.pointerId) return
      pointer.x = ev.clientX
      pointer.y = ev.clientY
      const distance = Math.hypot(pointer.x - start.x, pointer.y - start.y)
      if (active) ev.preventDefault()
      else if (touch && distance > 10) finish(false)
      else if (!touch && distance > 6) begin()
    }
    // Col tocco, mentre si trascina la pagina non deve scorrere
    const onTouchMove = (ev: TouchEvent) => active && ev.preventDefault()
    const onUp = (ev: PointerEvent) => ev.pointerId === e.pointerId && finish(true)
    const onCancel = (ev: PointerEvent) => ev.pointerId === e.pointerId && finish(false)
    const onMenu = (ev: Event) => touch && ev.preventDefault()
    const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && finish(false)

    function finish(drop: boolean) {
      stopDrag.current = null
      clearTimeout(hold)
      cancelAnimationFrame(frame)
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onUp)
      window.removeEventListener("pointercancel", onCancel)
      window.removeEventListener("keydown", onKey)
      cell.removeEventListener("touchmove", onTouchMove)
      cell.removeEventListener("contextmenu", onMenu)
      if (!active) return
      setDrag(null)
      // Il clic che segue il rilascio non deve aprire la scelta della foto
      justDragged.current = true
      setTimeout(() => (justDragged.current = false), 50)
      if (drop && over && over !== id) dropRef.current(id, over)
    }

    const hold = touch ? setTimeout(begin, 350) : undefined
    stopDrag.current = () => finish(false)
    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onUp)
    window.addEventListener("pointercancel", onCancel)
    window.addEventListener("keydown", onKey)
    cell.addEventListener("touchmove", onTouchMove, { passive: false })
    cell.addEventListener("contextmenu", onMenu)
  }

  // Sempre con l'elenco aggiornato, anche se cambia durante il trascinamento
  const dropRef = useRef<(from: string, to: string) => void>(() => {})
  useEffect(() => {
    dropRef.current = (from, to) =>
      reorder(
        items.findIndex((x) => x.id === from),
        items.findIndex((x) => x.id === to)
      )
  })

  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>, index: number) {
    if (!e.altKey || (e.target as Element).closest("input")) return
    const to = { ArrowLeft: index - 1, ArrowRight: index + 1 }[e.key]
    if (to === undefined) return
    e.preventDefault()
    const button = e.target as HTMLElement
    reorder(index, to)
    requestAnimationFrame(() => button.focus())
  }

  const dragged = drag ? items.find((x) => x.id === drag.id) : undefined

  return (
    <div className="@container min-h-full bg-white leading-[normal] text-[#222222]">
      <div className="mx-auto max-w-[1180px] px-4 pt-8 pb-16 sm:px-7">
        <h1 className="text-[28px] font-bold tracking-[-0.3px] text-[#111111]">The Office Gallery</h1>
        <p className="mt-1.5 text-[15px] text-[#6a6a6a]">
          Quando ci vediamo, quando lavoriamo insieme e i momenti epici. Clicca su una polaroid per caricare una foto,
          trascinala per spostarla, o usa il + per aggiungerne una nuova.
        </p>
        {error && (
          <p role="alert" className="mt-3 text-[14px] font-medium text-[#c13515]">
            {error}
          </p>
        )}
        <p aria-live="polite" className="sr-only">
          {announce}
        </p>

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          tabIndex={-1}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ""
            if (file) upload(file)
          }}
        />

        <div
          ref={gridRef}
          className="relative mt-9 grid grid-cols-1 gap-x-8 gap-y-10 @[480px]:grid-cols-2 @[760px]:grid-cols-3 @[900px]:grid-cols-4"
        >
          {items.map((item, index) => (
            <div
              key={item.id}
              data-item={item.id}
              onPointerDown={(e) => onPointerDown(e, item.id)}
              onKeyDown={(e) => onKeyDown(e, index)}
              className={`flex min-w-0 cursor-grab touch-pan-y flex-col items-center rounded-[8px] transition-opacity duration-150 select-none [-webkit-touch-callout:none] ${
                drag?.id === item.id ? "opacity-35" : ""
              } ${drag?.over === item.id && drag.id !== item.id ? "outline-2 outline-offset-10 outline-[#bdbdbd] outline-dashed" : ""}`}
            >
              <Polaroid
                item={item}
                index={index}
                busy={busy.includes(item.id)}
                onPhoto={() => choosePhoto(item.id)}
                onRemove={() => remove(item.id)}
                onError={setError}
              />
            </div>
          ))}
          <div className="flex min-h-60 items-center justify-center">
            <button
              type="button"
              onClick={() => choosePhoto(NEW)}
              disabled={busy.includes(NEW)}
              aria-busy={busy.includes(NEW)}
              aria-label="Aggiungi una foto"
              title="Aggiungi una foto"
              className={`flex h-16 w-16 cursor-pointer items-center justify-center rounded-full bg-[#111111] text-white transition-colors duration-150 enabled:hover:bg-[#2b2b2b] disabled:cursor-default ${FOCUS}`}
            >
              <Pending show={busy.includes(NEW)}>
                <Icon paths={PLUS} size={28} />
              </Pending>
            </button>
          </div>
        </div>
      </div>

      {drag && dragged && (
        <div
          ref={ghostRef}
          aria-hidden="true"
          style={{ width: drag.width, transform: `translate(${drag.x}px, ${drag.y}px)` }}
          className="pointer-events-none fixed top-0 left-0 z-50 opacity-90"
        >
          <div className="rounded-[4px] bg-white px-3 pt-3 pb-1.5 shadow-[inset_0_0_0_1px_#e3e3e3]">
            <div className="relative aspect-square overflow-hidden rounded-[2px] bg-[#f2f2f2]">
              {dragged.photo && <Photo src={dragged.photo} alt="" />}
            </div>
            <div className="mt-1 h-11 truncate text-center text-[15px] leading-11 font-semibold">{dragged.caption}</div>
          </div>
        </div>
      )}

      {removed && (
        <div className="pointer-events-none fixed inset-x-4 bottom-6 z-40 flex justify-center md:left-[248px]">
          <div
            role="status"
            className="pointer-events-auto flex h-12 items-center gap-1 rounded-full bg-[#111111] pr-1.5 pl-5 text-[14px] font-medium text-white duration-200 animate-in fade-in slide-in-from-bottom-2"
          >
            Polaroid tolta
            <button
              type="button"
              onClick={() => restore(removed)}
              className="h-9 cursor-pointer rounded-full px-3.5 font-semibold transition-colors duration-150 hover:bg-[#2b2b2b] focus-visible:outline-2 focus-visible:outline-white"
            >
              Annulla
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function Photo({ src, alt }: { src: string; alt: string }) {
  return (
    // La foto passa da una route con login: next/image la metterebbe in una cache pubblica
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      draggable={false}
      className="absolute inset-0 block h-full w-full bg-[#f2f2f2] object-cover"
    />
  )
}

function Polaroid({
  item,
  index,
  busy,
  onPhoto,
  onRemove,
  onError,
}: {
  item: GalleryItem
  index: number
  busy: boolean
  onPhoto: () => void
  onRemove: () => void
  onError: (message: string) => void
}) {
  const name = item.caption || `Polaroid ${index + 1}`
  return (
    <div
      style={{ transform: `rotate(${TILT[index % TILT.length]}deg)` }}
      className="group relative w-full rounded-[4px] bg-white px-3 pt-3 pb-1.5 shadow-[inset_0_0_0_1px_#e3e3e3]"
    >
      <button
        type="button"
        data-no-drag
        onClick={onRemove}
        disabled={busy}
        aria-label={`Togli ${name}`}
        title="Togli"
        className={`absolute -top-3 -right-3 z-[3] flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-[#ececec] text-[#6a6a6a] transition-[opacity,transform,background-color,color] duration-150 after:absolute after:-inset-1.5 hover:bg-[#dddddd] hover:text-[#222222] focus-visible:scale-100 focus-visible:opacity-100 [@media(hover:hover)_and_(not_(any-pointer:coarse))]:scale-[0.85] [@media(hover:hover)_and_(not_(any-pointer:coarse))]:opacity-0 [@media(hover:hover)_and_(not_(any-pointer:coarse))]:group-hover:scale-100 [@media(hover:hover)_and_(not_(any-pointer:coarse))]:group-hover:opacity-100 ${FOCUS}`}
      >
        <Icon paths={PATHS.x} size={16} stroke={2.2} />
      </button>
      <div className="relative aspect-square overflow-hidden rounded-[2px]">
        <button
          type="button"
          onClick={onPhoto}
          aria-busy={busy}
          aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight"
          aria-label={`${item.photo ? "Sostituisci la foto" : "Carica una foto"}: ${name}`}
          className="group/photo absolute inset-0 block w-full cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#111111]"
        >
          {item.photo ? (
            <Photo src={item.photo} alt={item.caption} />
          ) : (
            <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#f2f2f2] text-[13px] font-semibold text-[#8a8a8a] transition-colors duration-150 group-hover/photo:bg-[#e9e9e9] group-hover/photo:text-[#222222]">
              <Icon paths={PLUS} size={22} />
              Carica una foto
            </span>
          )}
          {busy && (
            <span className="absolute inset-0 flex items-center justify-center bg-white/70 text-[#111111]">
              <Pending show>
                <span className="px-4">…</span>
              </Pending>
            </span>
          )}
        </button>
      </div>
      <Caption item={item} onError={onError} />
    </div>
  )
}

function Caption({ item, onError }: { item: GalleryItem; onError: (message: string) => void }) {
  const [text, setText] = useState(item.caption)
  const [saved, setSaved] = useState(item.caption)

  // Modificata da qualcun altro, se qui non c'è una modifica in corso
  if (saved !== item.caption) {
    setSaved(item.caption)
    if (text === saved) setText(item.caption)
  }

  async function save() {
    const value = text.trim()
    if (value !== text) setText(value)
    if (value === item.caption) return
    try {
      await saveCaption(item.id, value)
    } catch {
      onError("La didascalia non è stata salvata. Riprova.")
    }
  }

  return (
    <input
      data-no-drag
      value={text}
      maxLength={CAPTION_MAX}
      onChange={(e) => setText(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !e.nativeEvent.isComposing) e.currentTarget.blur()
        if (e.key === "Escape") setText(item.caption)
      }}
      placeholder="Aggiungi una didascalia"
      aria-label="Didascalia"
      className="mt-1 block h-11 w-full cursor-text rounded-[8px] bg-transparent text-center text-[15px] font-semibold text-ellipsis text-[#222222] outline-none select-text placeholder:text-[#b0b0b0] focus-visible:shadow-[inset_0_-1.5px_0_#111111]"
    />
  )
}
