"use client"

import { useEffect, useId, useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { deleteAutoscuola, saveGroup, searchAutoscuole, updateAutoscuola, updateAutoscuolaInfo } from "@/lib/actions/autoscuole"
import { deleteDocument } from "@/lib/actions/documents"
import { instantFromWall, wallFromInstant, wallLabel } from "@/lib/rome-time"
import { formatProvince } from "@/lib/utils"
import { DateTimePopover } from "@/components/date-time-popover"
import {
  CloseButton,
  Dialog,
  FOCUS,
  Icon,
  OUTLINE_BUTTON,
  PATHS,
  Pending,
  POPOVER,
  ROUND_OUTLINE,
  SOLID_BUTTON,
} from "@/components/sales-ui"
import type { Document } from "@/lib/db/schema"

// Finestre della scheda autoscuola. «Unisci sedi» ed «Elimina» seguono il file di design;
// Informazioni, Documenti, Note, prova e motivo si aprivano dal menu ⋯, tolto su richiesta di Gabriele:
// nessuna pagina le usa più, ma codice e dati restano. Per rimetterle basta aprirle di nuovo dalla scheda.

const TITLE = "text-[22px] font-bold tracking-[-0.2px] text-[#111111]"
const TEXTAREA =
  "w-full resize-y rounded-[14px] bg-white px-4 py-3 text-[15px] leading-[1.5] text-[#222222] shadow-[inset_0_0_0_1px_#dddddd] transition-shadow duration-150 outline-none placeholder:text-[#9a9a9a] focus:shadow-[inset_0_0_0_1.5px_#111111]"
const SAVE_ERROR = "Le modifiche non sono state salvate. Riprova."

function Header({ id, title, onClose, disabled }: { id: string; title: string; onClose: () => void; disabled?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <h2 id={id} className={TITLE}>
        {title}
      </h2>
      <CloseButton onClick={onClose} disabled={disabled} />
    </div>
  )
}

function ErrorText({ children }: { children: string }) {
  if (!children) return null
  return (
    <p role="alert" className="text-[14px] font-medium text-[#c13515]">
      {children}
    </p>
  )
}

function Footer({
  onClose,
  onSave,
  pending,
  disabled,
  label = "Salva",
}: {
  onClose: () => void
  onSave: () => void
  pending: boolean
  disabled: boolean
  label?: string
}) {
  return (
    <div className="flex justify-end gap-2">
      <button type="button" onClick={onClose} disabled={pending} className={`h-12 px-[22px] text-[15px] ${OUTLINE_BUTTON}`}>
        Annulla
      </button>
      <button
        type="button"
        onClick={onSave}
        disabled={disabled || pending}
        aria-busy={pending}
        className={`h-12 px-[22px] text-[15px] ${SOLID_BUTTON} ${disabled ? "bg-[#d4d4d4]" : ""}`}
      >
        <Pending show={pending}>{label}</Pending>
      </button>
    </div>
  )
}

// ── Elimina ──────────────────────────────────────────────────────────
export function DeleteDialog({ id, name, onClose }: { id: string; name: string; onClose: () => void }) {
  const titleId = useId()
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState("")

  function handleDelete() {
    setError("")
    startTransition(async () => {
      try {
        await deleteAutoscuola(id)
        router.push("/pipeline")
      } catch {
        setError("L’autoscuola non è stata eliminata. Riprova.")
      }
    })
  }

  return (
    <Dialog role="alertdialog" labelledBy={titleId} onClose={onClose} locked={isPending} className="w-[440px]">
      <div className="flex flex-col gap-5">
        <div>
          <h2 id={titleId} className={TITLE}>
            Eliminare l&apos;autoscuola?
          </h2>
          <p className="mt-2 text-[15px] leading-[1.5] text-[#6a6a6a]">
            {`${name} va nel cestino con tutto il suo storico. Puoi ripristinarla quando vuoi da Cestino, nel menu dei tre puntini in basso a sinistra.`}
          </p>
        </div>
        <ErrorText>{error}</ErrorText>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={isPending} className={`h-12 px-[22px] text-[15px] ${OUTLINE_BUTTON}`}>
            Annulla
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={isPending}
            aria-busy={isPending}
            className={`flex h-12 cursor-pointer items-center justify-center rounded-full bg-[#c13515] px-[22px] text-[15px] font-semibold text-white transition-colors duration-150 enabled:hover:bg-[#a52c10] disabled:cursor-default ${FOCUS}`}
          >
            <Pending show={isPending}>Elimina</Pending>
          </button>
        </div>
      </div>
    </Dialog>
  )
}

// ── Passa a un collega ───────────────────────────────────────────────
export function HandOverDialog({
  name,
  to,
  onClose,
  onConfirm,
}: {
  name: string
  to: string
  onClose: () => void
  onConfirm: () => void
}) {
  const titleId = useId()
  const first = to.split(" ")[0]
  return (
    <Dialog labelledBy={titleId} onClose={onClose} className="w-[440px]">
      <div className="flex flex-col gap-5">
        <div>
          <h2 id={titleId} className={TITLE}>
            {`Passarla a ${to}?`}
          </h2>
          <p className="mt-2 text-[15px] leading-[1.5] text-[#6a6a6a]">
            {`${name} esce dalla tua Pipeline ed entra in quella di ${first}, con tutto lo storico. Per riaverla dovrà ripassartela ${first}.`}
          </p>
        </div>
        <Footer onClose={onClose} onSave={onConfirm} pending={false} disabled={false} label={`Passa a ${first}`} />
      </div>
    </Dialog>
  )
}

// ── Unisci sedi ──────────────────────────────────────────────────────
export type GroupMember = { id: string; name: string; town: string; province: string; isGroupPrimary: boolean }
type Place = { id: string; name: string; place: string }

const toPlace = (a: { id: string; name: string; town: string; province: string }): Place => ({
  id: a.id,
  name: a.name,
  place: `${a.town}, ${formatProvince(a.province)}`,
})

export function MergeDialog({
  current,
  members,
  onClose,
}: {
  current: { id: string; name: string; town: string; province: string }
  members: GroupMember[]
  onClose: () => void
}) {
  const titleId = useId()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState("")
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<{ query: string; items: Place[] } | null>(null)
  const others = members.filter((m) => m.id !== current.id)
  const initialPrimary = members.find((m) => m.isGroupPrimary)?.id ?? current.id
  const [group, setGroup] = useState<Place[]>([toPlace(current), ...others.map(toPlace)])
  const [primary, setPrimary] = useState(initialPrimary)

  const text = query.trim()
  useEffect(() => {
    if (text.length < 2) return
    let cancelled = false
    const timer = setTimeout(async () => {
      const items = await searchAutoscuole(text, true).catch(() => [])
      if (!cancelled) setResults({ query: text, items: items.map(toPlace) })
    }, 250)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [text])

  const found =
    text.length >= 2 && results?.query === text ? results.items.filter((r) => !group.some((g) => g.id === r.id)) : null
  const hadGroup = others.length > 0
  const changed =
    group.length !== others.length + 1 ||
    group.some((g) => g.id !== current.id && !others.some((o) => o.id === g.id)) ||
    (hadGroup && primary !== initialPrimary)
  const canSave = changed && (group.length > 1 || hadGroup)
  const label = group.length > 1 ? `Unisci ${group.length} sedi` : hadGroup ? "Scollega le sedi" : "Unisci sedi"

  function handleSave() {
    setError("")
    startTransition(async () => {
      try {
        await saveGroup(
          current.id,
          group.map((g) => g.id),
          primary
        )
        onClose()
      } catch {
        setError("Le sedi non sono state salvate. Riprova.")
      }
    })
  }

  return (
    <Dialog labelledBy={titleId} onClose={onClose} locked={isPending} keepOpen={changed} overflow="page" className="w-[580px]">
      <div className="flex flex-col gap-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id={titleId} className={TITLE}>
              Unisci sedi
            </h2>
            <p className="mt-1.5 text-[14px] leading-[1.5] text-[#6a6a6a]">
              Le sedi dello stesso titolare diventano un cliente solo: in pipeline resta una card, quella della
              principale, e stato, venditore, richiamo e prova valgono per tutte. Lo storico le mostra insieme.
            </p>
          </div>
          <CloseButton onClick={onClose} disabled={isPending} />
        </div>

        <div className="relative flex flex-col gap-2">
          <span className="text-[14px] font-semibold text-[#222222]">Aggiungi le sedi da unire</span>
          <label className="flex h-11 items-center gap-2.5 rounded-full px-4 text-[#6a6a6a] shadow-[inset_0_0_0_1px_#dddddd] transition-shadow duration-150 focus-within:shadow-[inset_0_0_0_1.5px_#111111]">
            <Icon paths={PATHS.search} size={18} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cerca per nome o città"
              aria-label="Cerca sede"
              className="min-w-0 flex-1 bg-transparent px-0.5 py-px text-[15px] text-[#222222] outline-none placeholder:text-[#9a9a9a] [&::-webkit-search-cancel-button]:cursor-pointer [&::-webkit-search-cancel-button]:brightness-[0.15] [&::-webkit-search-cancel-button]:grayscale"
            />
          </label>
          {found && (
            <div
              className={`absolute inset-x-0 top-[calc(100%+8px)] z-[5] max-h-[320px] overflow-y-auto rounded-[20px] p-1.5 duration-100 animate-in fade-in ${POPOVER}`}
            >
              {found.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    setGroup([...group, r])
                    setQuery("")
                  }}
                  className={`flex w-full cursor-pointer items-center gap-3 rounded-[14px] px-3 py-2.5 text-left transition-colors duration-[120ms] hover:bg-[#f0f0f0] ${FOCUS}`}
                >
                  <Icon paths={PATHS.building} size={18} className="text-[#6a6a6a]" />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-[15px] font-semibold text-[#111111]">{r.name}</span>
                    <span className="text-[13px] text-[#6a6a6a]">{r.place}</span>
                  </span>
                </button>
              ))}
              {found.length === 0 && <p className="p-3 text-[14px] text-[#6a6a6a]">Nessuna sede trovata.</p>}
            </div>
          )}
        </div>

        <div role="radiogroup" aria-label="Sede principale" className="flex flex-col gap-2">
          <span className="text-[14px] font-semibold text-[#222222]">
            Sedi del gruppo <span className="font-medium text-[#8a8a8a]">(scegli la principale)</span>
          </span>
          {group.map((g) => {
            const main = g.id === primary
            return (
              <div
                key={g.id}
                className={`flex min-h-[76px] items-center gap-3 rounded-[16px] py-2 pr-2 pl-4 ${
                  main ? "shadow-[inset_0_0_0_1.5px_#111111]" : "shadow-[inset_0_0_0_1px_#dddddd]"
                }`}
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={main}
                  onClick={() => setPrimary(g.id)}
                  className={`flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-[8px] text-left ${FOCUS}`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-5 w-5 shrink-0 rounded-full ${main ? "border-[6px] border-[#111111]" : "border-[1.5px] border-[#bdbdbd]"}`}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold text-[#111111]">{g.name}</span>
                    <span className="mt-0.5 block text-[13px] text-[#6a6a6a]">{g.place}</span>
                  </span>
                </button>
                {g.id === current.id ? (
                  <span className="rounded-full bg-[#f0f0f0] px-2.5 py-1 text-[12px] font-semibold whitespace-nowrap text-[#6a6a6a]">
                    Questa scheda
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setGroup(group.filter((x) => x.id !== g.id))
                      if (main) setPrimary(current.id)
                    }}
                    aria-label={`Togli ${g.name} dal gruppo`}
                    className={`h-9 w-9 ${ROUND_OUTLINE}`}
                  >
                    <Icon paths={PATHS.x} size={16} stroke={2} />
                  </button>
                )}
              </div>
            )
          })}
        </div>

        <ErrorText>{error}</ErrorText>
        <Footer onClose={onClose} onSave={handleSave} pending={isPending} disabled={!canSave} label={label} />
      </div>
    </Dialog>
  )
}

// ── Informazioni ─────────────────────────────────────────────────────
const INFO_FIELDS = [
  ["sedi_totali", "Sedi totali"],
  ["istruttori", "Istruttori (full time e part time)"],
  ["veicoli_totali", "Veicoli totali"],
  ["costo_guida_30", "Costo guida (30 minuti)"],
  ["costo_guida_60", "Costo guida (60 minuti)"],
  ["allievi_attivi", "Allievi attivi (circa)"],
  ["guide_medie_giorno", "Guide medie al giorno"],
  ["metodo_prenotazione", "Metodo attuale di prenotazione"],
  ["gestione_chiamate", "Chi risponde al telefono"],
  ["chiamate_perse", "Chiamate perse o fuori orario"],
  ["frequenza_noshow", "Frequenza dei no show"],
  ["penale_noshow", "Penale per no show"],
  ["sistema_promemoria", "Sistema di promemoria attuale"],
  ["metodo_pagamento", "Metodo e momento di pagamento"],
  ["note_prospect", "Note principali sul prospect"],
] as const

export function InfoDialog({
  id,
  info,
  onClose,
}: {
  id: string
  info: Record<string, string> | null
  onClose: () => void
}) {
  const titleId = useId()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState("")
  const [values, setValues] = useState<Record<string, string>>({ ...info })
  const dirty = INFO_FIELDS.some(([key]) => (values[key] ?? "") !== (info?.[key] ?? ""))

  function handleSave() {
    setError("")
    startTransition(async () => {
      try {
        await updateAutoscuolaInfo(id, values)
        onClose()
      } catch {
        setError(SAVE_ERROR)
      }
    })
  }

  return (
    <Dialog labelledBy={titleId} onClose={onClose} locked={isPending} keepOpen={dirty} className="w-[760px]">
      <div className="flex flex-col gap-5">
        <Header id={titleId} title="Informazioni" onClose={onClose} disabled={isPending} />
        <div className="overflow-hidden rounded-[16px] border border-[#ececec]">
          {INFO_FIELDS.map(([key, label], i) => (
            <label
              key={key}
              className={`flex flex-col sm:flex-row ${i < INFO_FIELDS.length - 1 ? "border-b border-[#ececec]" : ""}`}
            >
              <span className="px-4 pt-3 text-[15px] font-medium text-[#222222] sm:flex sm:min-h-[52px] sm:w-[46%] sm:items-center sm:py-2">
                {label}
              </span>
              <input
                value={values[key] ?? ""}
                onChange={(e) => setValues({ ...values, [key]: e.target.value })}
                placeholder="Non specificato"
                className="min-h-11 min-w-0 flex-1 bg-white px-4 text-[15px] text-[#222222] outline-none placeholder:text-[#9a9a9a] hover:bg-[#fafafa] focus:bg-white focus:shadow-[inset_0_0_0_1.5px_#111111] sm:min-h-[52px] sm:border-l sm:border-[#ececec]"
              />
            </label>
          ))}
        </div>
        <ErrorText>{error}</ErrorText>
        <Footer onClose={onClose} onSave={handleSave} pending={isPending} disabled={!dirty} />
      </div>
    </Dialog>
  )
}

// ── Note ─────────────────────────────────────────────────────────────
export function NotesDialog({ id, notes, onClose }: { id: string; notes: string | null; onClose: () => void }) {
  const titleId = useId()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState("")
  const [text, setText] = useState(notes ?? "")
  const dirty = text !== (notes ?? "")

  function handleSave() {
    setError("")
    startTransition(async () => {
      try {
        await updateAutoscuola(id, { notes: text })
        onClose()
      } catch {
        setError(SAVE_ERROR)
      }
    })
  }

  return (
    <Dialog labelledBy={titleId} onClose={onClose} locked={isPending} keepOpen={dirty} className="w-[580px]">
      <div className="flex flex-col gap-5">
        <Header id={titleId} title="Note" onClose={onClose} disabled={isPending} />
        <textarea
          rows={10}
          autoFocus
          aria-labelledby={titleId}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Aggiungi note su questa autoscuola"
          className={TEXTAREA}
        />
        <ErrorText>{error}</ErrorText>
        <Footer onClose={onClose} onSave={handleSave} pending={isPending} disabled={!dirty} />
      </div>
    </Dialog>
  )
}

// ── Periodo di prova ─────────────────────────────────────────────────
export function TrialDialog({ id, start, onClose }: { id: string; start: Date | null; onClose: () => void }) {
  const titleId = useId()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState("")
  const initial = start ? wallFromInstant(start).slice(0, 10) : ""
  const [date, setDate] = useState(initial)
  const [picking, setPicking] = useState(false)
  const dirty = date !== initial

  function handleSave() {
    setError("")
    startTransition(async () => {
      try {
        await updateAutoscuola(id, { trialStartAt: date ? instantFromWall(`${date}T00:00`) : null })
        onClose()
      } catch {
        setError(SAVE_ERROR)
      }
    })
  }

  return (
    <Dialog labelledBy={titleId} onClose={onClose} locked={isPending} keepOpen={dirty} overflow="page" className="w-[440px]">
      <div className="flex flex-col gap-5">
        <Header id={titleId} title="Periodo di prova" onClose={onClose} disabled={isPending} />
        <p className="text-[14px] leading-[1.5] text-[#6a6a6a]">
          La data si imposta da sola quando l’autoscuola entra in «In prova». Alla scadenza scegli tu: «Contratto inviato» o «Non chiuso».
        </p>
        <div className="relative flex flex-col gap-2">
          <span className="text-[14px] font-semibold text-[#222222]">Inizio</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-haspopup="dialog"
              aria-expanded={picking}
              onClick={() => setPicking((v) => !v)}
              className={`flex h-11 flex-1 cursor-pointer items-center gap-2 rounded-[14px] bg-white px-[18px] text-[15px] font-medium ${
                date ? "text-[#222222]" : "text-[#8a8a8a]"
              } ${picking ? "shadow-[inset_0_0_0_1.5px_#111111]" : "shadow-[inset_0_0_0_1px_#dddddd]"} ${FOCUS}`}
            >
              <Icon paths={PATHS.calendar} size={18} className="text-[#6a6a6a]" />
              {date ? wallLabel(`${date}T00:00`, { time: false }) : "Nessuna data"}
            </button>
            {date && (
              <button
                type="button"
                onClick={() => setDate("")}
                aria-label="Togli la data"
                className={`h-11 w-11 ${ROUND_OUTLINE}`}
              >
                <Icon paths={PATHS.x} size={16} stroke={2} />
              </button>
            )}
          </div>
          {picking && (
            <DateTimePopover
              dateOnly
              value={date || wallFromInstant(new Date()).slice(0, 10)}
              onClose={() => setPicking(false)}
              onConfirm={(v) => {
                setPicking(false)
                setDate(v)
              }}
            />
          )}
        </div>
        <ErrorText>{error}</ErrorText>
        <Footer onClose={onClose} onSave={handleSave} pending={isPending} disabled={!dirty} />
      </div>
    </Dialog>
  )
}

// ── Motivo di «Non chiuso» ───────────────────────────────────────────
export function LostReasonView({ reason, onClose }: { reason: string; onClose: () => void }) {
  const titleId = useId()
  return (
    <Dialog labelledBy={titleId} onClose={onClose} className="w-[480px]">
      <div className="flex flex-col gap-5">
        <Header id={titleId} title="Perché non ha chiuso" onClose={onClose} />
        <p className="text-[15px] leading-[1.5] break-words whitespace-pre-line text-[#222222]">{reason}</p>
      </div>
    </Dialog>
  )
}

// ── Documenti ────────────────────────────────────────────────────────
export type DocumentRow = { document: Document; user: { id: string; name: string } }

const ACCEPTED_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/msword",
  "application/vnd.ms-excel",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]
// Limite di Vercel sulle richieste: oltre, il caricamento fallirebbe senza spiegazioni
const MAX_SIZE = 4.4 * 1024 * 1024

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`
}

export function DocumentsDialog({
  id,
  documents,
  onClose,
}: {
  id: string
  documents: DocumentRow[]
  onClose: () => void
}) {
  const titleId = useId()
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [errors, setErrors] = useState<string[]>([])
  const [confirming, setConfirming] = useState<number | null>(null)
  const [isDeleting, startDelete] = useTransition()

  async function upload(files: FileList | null) {
    if (!files?.length || uploading) return
    setUploading(true)
    const problems: string[] = []
    for (const file of Array.from(files)) {
      if (!ACCEPTED_TYPES.includes(file.type)) {
        problems.push(`${file.name}: tipo di file non supportato.`)
        continue
      }
      if (file.size > MAX_SIZE) {
        problems.push(`${file.name}: supera i 4,4 MB.`)
        continue
      }
      const body = new FormData()
      body.append("file", file)
      body.append("autoscuolaId", id)
      const ok = await fetch("/api/upload", { method: "POST", body })
        .then((r) => r.ok)
        .catch(() => false)
      if (!ok) problems.push(`${file.name}: caricamento non riuscito.`)
    }
    setErrors(problems)
    setUploading(false)
    router.refresh()
  }

  async function download(docId: number, name: string) {
    setErrors([])
    try {
      const res = await fetch(`/api/upload/${docId}`)
      if (!res.ok) throw new Error()
      const { url } = await res.json()
      const a = document.createElement("a")
      a.href = url
      a.download = name
      a.target = "_blank"
      a.rel = "noopener noreferrer"
      a.click()
    } catch {
      setErrors([`${name}: non si riesce ad aprire.`])
    }
  }

  function remove(docId: number) {
    setErrors([])
    startDelete(async () => {
      try {
        await deleteDocument(docId)
        setConfirming(null)
      } catch {
        setErrors(["Il documento non è stato eliminato. Riprova."])
      }
    })
  }

  return (
    <Dialog labelledBy={titleId} onClose={onClose} locked={uploading || isDeleting} className="w-[580px]">
      <div className="flex flex-col gap-5">
        <Header id={titleId} title="Documenti" onClose={onClose} disabled={uploading || isDeleting} />
        <button
          type="button"
          disabled={uploading}
          aria-busy={uploading}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragging(false)
            upload(e.dataTransfer.files)
          }}
          className={`flex min-h-[120px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[20px] border border-dashed px-4 text-center transition-colors duration-[120ms] hover:border-[#111111] hover:bg-[#fafafa] disabled:cursor-default ${
            dragging ? "border-[#111111] bg-[#fafafa]" : "border-[#bdbdbd]"
          } ${FOCUS}`}
        >
          <span className="text-[15px] font-semibold text-[#111111]">
            <Pending show={uploading}>{dragging ? "Lascia qui i file" : "Carica o trascina qui i file"}</Pending>
          </span>
          <span className="text-[13px] text-[#6a6a6a]">PDF, Word, Excel e immagini, fino a 4,4 MB</span>
        </button>
        <input
          ref={inputRef}
          type="file"
          multiple
          tabIndex={-1}
          accept=".pdf,.docx,.xlsx,.doc,.xls,.png,.jpg,.jpeg,.webp,.gif"
          className="hidden"
          onChange={(e) => {
            upload(e.target.files).finally(() => {
              if (inputRef.current) inputRef.current.value = ""
            })
          }}
        />
        {errors.length > 0 && (
          <div role="alert" className="flex flex-col gap-1 text-[14px] font-medium break-words text-[#c13515]">
            {errors.map((e) => (
              <span key={e}>{e}</span>
            ))}
          </div>
        )}
        {documents.length === 0 ? (
          <p className="text-[14px] text-[#6a6a6a]">Nessun documento caricato</p>
        ) : (
          <ul className="flex flex-col">
            {documents.map(({ document: doc, user }) => (
              <li key={doc.id} className="flex min-h-[60px] flex-wrap items-center gap-2 border-b border-[#f0f0f0] py-2 last:border-b-0">
                <button
                  type="button"
                  onClick={() => download(doc.id, doc.name)}
                  title="Apri"
                  className={`min-w-0 flex-1 cursor-pointer rounded-[8px] text-left ${FOCUS}`}
                >
                  <span className="block truncate text-[15px] font-semibold text-[#111111] hover:underline">{doc.name}</span>
                  <span className="mt-0.5 block text-[13px] text-[#6a6a6a]">
                    {formatFileSize(doc.size)} · {user.name} ·{" "}
                    {wallLabel(wallFromInstant(doc.createdAt), { time: false })}
                  </span>
                </button>
                {confirming === doc.id ? (
                  <span className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirming(null)}
                      disabled={isDeleting}
                      className={`h-9 px-3.5 text-[13px] ${OUTLINE_BUTTON}`}
                    >
                      Annulla
                    </button>
                    <button
                      type="button"
                      autoFocus
                      onClick={() => remove(doc.id)}
                      disabled={isDeleting}
                      aria-busy={isDeleting}
                      className={`h-9 cursor-pointer rounded-full bg-[#c13515] px-3.5 text-[13px] font-semibold text-white enabled:hover:bg-[#a52c10] ${FOCUS}`}
                    >
                      <Pending show={isDeleting}>Elimina</Pending>
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirming(doc.id)}
                    aria-label={`Elimina ${doc.name}`}
                    title="Elimina"
                    className={`h-9 w-9 ${ROUND_OUTLINE}`}
                  >
                    <Icon paths={PATHS.trash} size={16} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Dialog>
  )
}
