"use client"

import { useEffect, useMemo, useRef, useState, useTransition } from "react"
import Link from "next/link"
import { assignAutoscuola, createActivity, setCallback, updateActivity, updateAutoscuola, updateAutoscuolaStage } from "@/lib/actions/autoscuole"
import { CallbackCalendar, CallbackDialog, ContactSwitch } from "@/components/callback-picker"
import { type CallbackContact, isCallbackContact } from "@/lib/callback"
import { createGoogleTask } from "@/lib/actions/calendar"
import { getStage, STAGES, stageChangeText, stageIdFromLabel } from "@/lib/constants"
import { STAGE_PROMPTS } from "@/lib/stage-rules"
import {
  instantFromWall,
  nextQuarter,
  storedFromWall,
  wallFromInstant,
  wallFromStored,
  wallLabel,
} from "@/lib/rome-time"
import { formatCity, formatProvince } from "@/lib/utils"
import { DateTimePopover } from "@/components/date-time-popover"
import { getDemoToClose, type PendingDemo } from "@/lib/actions/demo-outcome"
import { DemoOutcomeDialog } from "@/components/demo-outcome-dialog"
import { StageMoveDialog, type StageMoveValue } from "@/components/stage-move-dialog"
import { MeetingDialog } from "@/components/meeting-dialog"
import { DEMO_OUTCOMES } from "@/lib/demo-outcome"
import { CallScript } from "@/components/call-script"
import { SCRIPT_ACTIVITY_TITLE, type ScriptState } from "@/lib/script"
import {
  DeleteDialog,
  type GroupMember,
  HandOverDialog,
  LostReasonView,
  MergeDialog,
  TrialDialog,
} from "@/components/pages/autoscuola-dialogs"
import {
  ArrowText,
  Dot,
  FIELD,
  FOCUS,
  Icon,
  OUTLINE_BUTTON,
  PATHS,
  Pending,
  type Person,
  POPOVER,
  ROUND_OUTLINE,
  SalesAvatar,
  SegmentedTabs,
  SelectMenu,
  SOLID_BUTTON,
} from "@/components/sales-ui"
import { Linkify } from "@/components/ui/linkify"
import type { Activity, Autoscuola } from "@/lib/db/schema"

// Misure, colori e disposizione del file di design (Dettaglio.dc.html), 1:1.
// Il cestino è solo per gli admin. Il menu ⋯ ha solo periodo di prova e motivo di «Non chiuso», e si vede solo
// se c'è almeno una voce. «Interessi» (quiz, rinnovi) è stato tolto (Gabriele, 9/12/2026). Informazioni, Documenti e Note non si aprono più: restano in autoscuola-dialogs.tsx.
// In più, perché già c'erano: modifica delle attività; scadenza dei task; quanto manca al follow up.

export type ActivityRow = Activity & { userName: string }

const SMALL_OUTLINE = `h-9 px-3.5 text-[13px] ${OUTLINE_BUTTON}`
const SECTION_TITLE = "text-[15px] font-semibold text-[#111111]"
const SEPARATOR = <div className="h-2 bg-[#f7f7f7]" />
const DASHED = (size: number) => (
  <span
    aria-hidden="true"
    style={{ width: size, height: size }}
    className="inline-block shrink-0 rounded-full border-[1.5px] border-dashed border-[#bdbdbd]"
  />
)

type DialogName = "meeting" | "merge" | "delete" | "trial" | "reason"

export function AutoscuolaClient({
  autoscuola,
  salesPerson,
  activities,
  isAdmin,
  googleConnected,
  people,
  currentUser,
  calendarColleagues,
  groupMembers,
  territory,
  sellers,
  script,
}: {
  autoscuola: Autoscuola
  salesPerson: Person | null
  activities: ActivityRow[]
  isAdmin: boolean
  googleConnected: boolean
  people: Person[]
  currentUser: { id: string; name: string }
  calendarColleagues: { id: string; name: string }[]
  groupMembers: GroupMember[]
  /** Regione dell'autoscuola e sales che la segue. */
  territory: { region: string; owner: { id: string; name: string } | null } | null
  /** Sales a cui un admin può assegnarla. */
  sellers: Person[]
  script: ScriptState
}) {
  const [dialog, setDialog] = useState<DialogName | null>(null)
  const [view, setView] = useState<"script" | "storico">("script")
  const [moreOpen, setMoreOpen] = useState(false)
  const moreRef = useRef<HTMLDivElement>(null)
  const [stageId, setStageId] = useState(autoscuola.stageId)
  const [serverStage, setServerStage] = useState(autoscuola.stageId)
  const [stageError, setStageError] = useState("")
  const [isStagePending, startStage] = useTransition()
  const close = () => setDialog(null)

  // Lo stato può cambiare anche dal server (es. programmando un follow up)
  if (serverStage !== autoscuola.stageId) {
    setServerStage(autoscuola.stageId)
    setStageId(autoscuola.stageId)
  }

  useEffect(() => {
    if (!moreOpen) return
    moreRef.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus()
    function onPointerDown(e: PointerEvent) {
      if (!moreRef.current?.contains(e.target as Node)) setMoreOpen(false)
    }
    document.addEventListener("pointerdown", onPointerDown)
    return () => document.removeEventListener("pointerdown", onPointerDown)
  }, [moreOpen])

  const [moveTo, setMoveTo] = useState<string | null>(null)
  /** Passata a Post demo: si chiede quanto è durata la demo. */
  const [demoDone, setDemoDone] = useState<PendingDemo | null>(null)

  function changeStage(next: string, value?: StageMoveValue) {
    // Da richiamare: prima il prossimo richiamo, lo stato cambia solo dopo Conferma
    // Appuntamento: prima «Fissa l'appuntamento»; la Demo creata sposta lo stato (sul server)
    if (next === "appuntamento" && next !== stageId) {
      setMoveTo(next)
      return
    }
    if (next === "da_richiamare" && next !== stageId) {
      setMoveTo(next)
      return
    }
    // Motivo, durata della prova o mese: prima la finestra, lo stato cambia solo dopo Conferma
    if (STAGE_PROMPTS[next] && !value) {
      setMoveTo(next)
      return
    }
    const previous = stageId
    setStageError("")
    if (!value) setStageId(next)
    startStage(async () => {
      try {
        await updateAutoscuolaStage(autoscuola.id, next, { ...value, via: "scheda" })
        setStageId(next)
        if (next === "post_demo" && next !== previous) setDemoDone(await getDemoToClose(autoscuola.id).catch(() => null))
      } catch {
        setStageId(previous)
        setStageError("Lo stato non è stato salvato. Riprova.")
      }
      if (value) setMoveTo(null)
    })
  }

  const menu: { name: DialogName; label: string; paths: string[] }[] = []
  if (stageId === "in_prova" || autoscuola.trialStartAt) {
    menu.push({ name: "trial", label: "Periodo di prova", paths: PATHS.clock })
  }
  if (stageId === "non_chiuso" && autoscuola.lostReason) {
    menu.push({
      name: "reason",
      label: "Perché non ha chiuso",
      paths: ["M8 9h8", "M8 13h6", "M18 4a3 3 0 0 1 3 3v8a3 3 0 0 1 -3 3h-5l-5 3v-3h-2a3 3 0 0 1 -3 -3v-8a3 3 0 0 1 3 -3z"],
    })
  }
  const hasMenu = menu.length > 0
  // «Elimina» e «Unisci sedi»: gli admin su tutte, i sales sulle proprie (il server ricontrolla)
  const canManage = isAdmin || autoscuola.assignedTo === currentUser.id
  // Lo stato si apre a filo del suo bottone: 60px per ogni cerchio alla sua destra
  const stagePanelRight = ["sm:right-[60px]", "sm:right-[120px]", "sm:right-[180px]"][Number(canManage) + Number(hasMenu)]

  function onMenuKey(e: React.KeyboardEvent) {
    if (e.key === "Escape" || e.key === "Tab") {
      setMoreOpen(false)
      if (e.key === "Escape") moreRef.current?.querySelector("button")?.focus()
      return
    }
    const items = [...(moreRef.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])]
    const index = items.indexOf(document.activeElement as HTMLElement)
    const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: items.length - 1 }[e.key]
    if (next === undefined) return
    e.preventDefault()
    items[(next + items.length) % items.length]?.focus()
  }

  // Da 1100px (colonne affiancate anche con la barra laterale aperta) la pagina è alta quanto lo schermo:
  // testata e colonna destra restano ferme, scorre solo lo script/storico, con una sfumatura in alto (Gabriele)
  return (
    <div className="flex min-h-[calc(100dvh-3rem)] flex-wrap bg-white leading-[normal] text-[#222222] md:min-h-screen min-[1100px]:h-screen min-[1100px]:flex-nowrap min-[1100px]:overflow-hidden">
      <div className="min-w-0 flex-[999_1_460px] max-sm:basis-full min-[1100px]:flex min-[1100px]:min-h-0 min-[1100px]:flex-col">
        <div className="px-4 pt-5 sm:px-8">
          <Link
            href="/pipeline"
            className={`-ml-2 inline-flex h-9 items-center gap-1.5 rounded-full pr-3 pl-2 text-[14px] font-medium text-[#6a6a6a] transition-colors duration-[120ms] hover:bg-[#f0f0f0] hover:text-[#111111] ${FOCUS}`}
          >
            <Icon size={18} paths={["M5 12h14", "M5 12l6 6", "M5 12l6 -6"]} />
            Pipeline
          </Link>
          <div className="mt-4 flex flex-wrap items-start gap-4">
            <div className="min-w-[240px] flex-1">
              <h1 className="text-[28px] leading-[1.2] font-bold tracking-[-0.3px] break-words text-[#111111]">
                {autoscuola.name}
              </h1>
              <p className="mt-1.5 text-[15px] text-[#6a6a6a]">
                {`${autoscuola.town}, ${formatProvince(autoscuola.province)}`}
              </p>
            </div>
            {/* Su telefono, se i cerchi sono tre, si accorcia la scritta dello stato.
                Script/Storico sta accanto allo stato, alto uguale (52px, Gabriele); su telefono e tablet in verticale va a capo */}
            <div className="relative flex items-center gap-2 max-[1100px]:max-w-full max-[1100px]:flex-wrap max-[1100px]:[&>:nth-child(2)]:min-w-0">
              {/* Due viste (specifiche sezione 6): si apre su Script */}
              <SegmentedTabs
                label="Vista"
                value={view}
                onChange={setView}
                options={[
                  { value: "script", label: "Script" },
                  { value: "storico", label: "Storico" },
                ]}
                className="w-[220px] shrink-0 max-[1100px]:w-full"
                textClass="!h-11 text-[15px] font-semibold"
              />
              <SelectMenu
                label="Stato"
                value={stageId}
                options={STAGES.map((s) => ({ value: s.id, label: s.label, leading: <Dot color={s.color} /> }))}
                buttonLeading={<Dot color={getStage(stageId).color} size={9} />}
                onChange={changeStage}
                disabled={isStagePending}
                check
                anchored={false}
                buttonClass="h-[52px] max-w-full gap-2 rounded-full pr-4 pl-[18px] text-[15px] font-semibold whitespace-nowrap"
                panelClass={`left-0 w-[260px] gap-0 sm:left-auto !max-h-[420px] ${stagePanelRight}`}
                optionClass="px-3"
              />
              <button
                type="button"
                onClick={() => setDialog("meeting")}
                aria-label="Fissa meeting"
                title="Fissa meeting"
                className={`flex h-[52px] w-[52px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#111111] text-white transition-colors duration-150 hover:bg-[#2b2b2b] ${FOCUS}`}
              >
                <Icon paths={PATHS.calendar} size={22} />
              </button>
              {canManage && (
                <button
                  type="button"
                  onClick={() => setDialog("delete")}
                  aria-label="Elimina autoscuola"
                  title="Elimina autoscuola"
                  className={`h-[52px] w-[52px] hover:text-[#c13515] ${ROUND_OUTLINE}`}
                >
                  <Icon paths={PATHS.trash} size={20} />
                </button>
              )}
              {hasMenu && (
                <div ref={moreRef} onKeyDown={moreOpen ? onMenuKey : undefined} className="contents">
                  <button
                    type="button"
                    onClick={() => setMoreOpen((v) => !v)}
                    aria-haspopup="menu"
                    aria-expanded={moreOpen}
                    aria-label="Altre azioni"
                    title="Altre azioni"
                    className={`h-[52px] w-[52px] ${ROUND_OUTLINE}`}
                  >
                    <Icon
                      size={20}
                      paths={[
                        "M4 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0",
                        "M11 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0",
                        "M18 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0",
                      ]}
                    />
                  </button>
                  {moreOpen && (
                    <div
                      role="menu"
                      className={`absolute top-[calc(100%+8px)] right-0 z-20 w-[220px] rounded-[20px] p-1.5 duration-100 animate-in fade-in ${POPOVER}`}
                    >
                      {menu.map((item) => (
                        <button
                          key={item.name}
                          type="button"
                          role="menuitem"
                          tabIndex={-1}
                          onClick={() => {
                            setMoreOpen(false)
                            setDialog(item.name)
                          }}
                          className="flex h-10 w-full cursor-pointer items-center gap-2.5 rounded-[12px] px-3 text-left text-[14px] font-semibold text-[#222222] outline-none hover:bg-[#f0f0f0] focus-visible:bg-[#f0f0f0]"
                        >
                          <Icon paths={item.paths} size={18} />
                          {item.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
          {stageError && (
            <p role="alert" className="mt-3 text-[14px] font-medium text-[#c13515]">
              {stageError}
            </p>
          )}
        </div>

        <div className="px-4 pt-6 pb-12 sm:px-8 min-[1100px]:min-h-0 min-[1100px]:flex-1 min-[1100px]:overflow-y-auto min-[1100px]:[mask-image:linear-gradient(to_bottom,transparent_0,black_28px)]">
          {view === "script" ? (
            <CallScript
              autoscuolaId={autoscuola.id}
              initial={script}
              values={{
                autoscuola: autoscuola.name,
                venditore: currentUser.name.split(" ")[0] ?? "",
                città: formatCity(autoscuola).replace(/\s*\([A-Z]{2}\)$/, ""),
                titolare: autoscuola.owner ?? "",
              }}
            />
          ) : (
            <>
              <Composer autoscuola={autoscuola} googleConnected={googleConnected} />
              <Feed activities={activities} currentUserId={currentUser.id} isAdmin={isAdmin} />
            </>
          )}
        </div>
      </div>

      <aside className="min-w-0 flex-[1_1_300px] border-[#efefef] max-sm:basis-full max-sm:border-t sm:max-w-[380px] sm:border-l min-[1100px]:overflow-y-auto min-[1100px]:overscroll-contain">
        <Contacts autoscuola={autoscuola} />
        {SEPARATOR}
        <section className="p-6">
          {canManage ? (
            <>
              <h2 className={`mb-3 ${SECTION_TITLE}`}>Assegnata a</h2>
              <AssignedTo
                autoscuola={autoscuola}
                current={salesPerson}
                sellers={sellers}
                territory={territory}
                handOver={!isAdmin}
              />
            </>
          ) : (
            <h2 className={SECTION_TITLE}>Setter e closer</h2>
          )}
          <div className={`grid grid-cols-2 gap-3 ${canManage ? "mt-5" : "mt-3"}`}>
            <RoleMenu label="Setter" field="setter" autoscuola={autoscuola} people={people} />
            <RoleMenu label="Closer" field="closer" autoscuola={autoscuola} people={people} alignRight />
          </div>
        </section>
        {SEPARATOR}
        <Callback key={`${autoscuola.followUpAt}`} autoscuola={autoscuola} />
        {/* «Interessi» (quiz, rinnovi) tolto dalla scheda (Gabriele, 9/12/2026): i dati restano nel DB */}
        {(canManage || groupMembers.length > 0) && (
          <>
            {/* Senza fascia grigia sopra; «Unisci sedi» come «Programma un richiamo» (Gabriele) */}
            <section className="px-6 pt-2 pb-6">
              <h2 className={SECTION_TITLE}>Sedi collegate</h2>
              {groupMembers.length === 0 && <p className="mt-2 text-[14px] text-[#6a6a6a]">Nessuna sede collegata</p>}
              {groupMembers.map((m) => (
                <div key={m.id} className="flex min-h-11 items-center gap-2.5 border-b border-[#f0f0f0]">
                  <Icon paths={PATHS.building} size={17} className="text-[#6a6a6a]" />
                  {m.id === autoscuola.id ? (
                    <span className="min-w-0 flex-1 text-[14px] text-[#222222]">{m.name}</span>
                  ) : (
                    <Link
                      href={`/autoscuola/${m.id}`}
                      className={`min-w-0 flex-1 rounded-[6px] py-2 text-[14px] text-[#222222] hover:underline ${FOCUS}`}
                    >
                      {m.name}
                    </Link>
                  )}
                  {m.isGroupPrimary && (
                    <span className="rounded-full bg-[#f0f0f0] px-2 py-[3px] text-[11px] font-semibold text-[#6a6a6a]">
                      Principale
                    </span>
                  )}
                </div>
              ))}
              {canManage && (
                <button
                  type="button"
                  onClick={() => setDialog("merge")}
                  className={`mt-4 h-11 w-full px-[18px] text-[14px] ${OUTLINE_BUTTON}`}
                >
                  <Icon paths={PATHS.plus} size={18} />
                  Unisci sedi
                </button>
              )}
            </section>
          </>
        )}
      </aside>

      {dialog === "meeting" && (
        <MeetingDialog
          autoscuola={autoscuola}
          colleagues={calendarColleagues}
          currentUserName={currentUser.name}
          googleConnected={googleConnected}
          onClose={close}
        />
      )}
      {dialog === "merge" && <MergeDialog current={autoscuola} members={groupMembers} onClose={close} />}
      {dialog === "delete" && <DeleteDialog id={autoscuola.id} name={autoscuola.name} onClose={close} />}
      {dialog === "trial" && <TrialDialog id={autoscuola.id} start={autoscuola.trialStartAt} onClose={close} />}
      {dialog === "reason" && <LostReasonView reason={autoscuola.lostReason ?? ""} onClose={close} />}
      {moveTo === "appuntamento" && (
        <MeetingDialog
          autoscuola={autoscuola}
          heading="Fissa l'appuntamento"
          initialPreset="demo"
          colleagues={calendarColleagues}
          currentUserName={currentUser.name}
          googleConnected={googleConnected}
          onCreated={(kind) => kind === "demo" && setStageId("appuntamento")}
          onClose={() => setMoveTo(null)}
        />
      )}
      {moveTo === "da_richiamare" && (
        <CallbackDialog
          initialContact={isCallbackContact(autoscuola.callbackContact) ? autoscuola.callbackContact : "titolare"}
          isPending={isStagePending}
          onClose={() => setMoveTo(null)}
          onConfirm={(wall, contact) =>
            startStage(async () => {
              try {
                await setCallback(autoscuola.id, wall, contact, "scheda")
                setStageId("da_richiamare")
                setMoveTo(null)
              } catch {
                setStageError("Il richiamo non è stato salvato. Riprova.")
                setMoveTo(null)
              }
            })
          }
        />
      )}
      {demoDone && <DemoOutcomeDialog demo={demoDone} done onClose={() => setDemoDone(null)} />}
      {moveTo && STAGE_PROMPTS[moveTo] && (
        <StageMoveDialog
          prompt={STAGE_PROMPTS[moveTo]!}
          autoscuolaName={autoscuola.name}
          isPending={isStagePending}
          onConfirm={(value) => changeStage(moveTo, value)}
          onClose={() => setMoveTo(null)}
        />
      )}
    </div>
  )
}

// ── Nuova attività ───────────────────────────────────────────────────
type Kind = "note" | "call" | "email" | "meeting" | "task"

const KINDS: { value: Kind; label: string }[] = [
  { value: "note", label: "Nota" },
  { value: "call", label: "Chiamata" },
  { value: "email", label: "Email" },
  { value: "meeting", label: "Meeting" },
  { value: "task", label: "Task" },
]
const KIND_TITLES = {
  note: "Nota",
  call: "Chiamata registrata",
  email: "Email registrata",
  meeting: "Meeting registrato",
}

function Composer({ autoscuola, googleConnected }: { autoscuola: Autoscuola; googleConnected: boolean }) {
  const [kind, setKind] = useState<Kind>("note")
  const [text, setText] = useState("")
  const [due, setDue] = useState<string | null>(null)
  const [picking, setPicking] = useState(false)
  const [error, setError] = useState("")
  const [isPending, startTransition] = useTransition()
  const empty = !text.trim()

  function send() {
    const body = text.trim()
    if (!body || isPending) return
    setError("")
    startTransition(async () => {
      try {
        if (kind === "task") {
          if (!googleConnected) {
            setError("Per creare un task collega Google: esci e rientra con il tuo account Google.")
            return
          }
          const dueDate = instantFromWall(due ?? nextQuarter()).toISOString()
          await createGoogleTask({
            title: body,
            notes: `Autoscuola: ${autoscuola.name}\nLink CRM: /autoscuola/${autoscuola.id}`,
            dueDate,
          })
          await createActivity({
            autoscuolaId: autoscuola.id,
            type: "note",
            title: body,
            body: null,
            scheduledAt: dueDate,
          })
        } else {
          await createActivity({ autoscuolaId: autoscuola.id, type: kind, title: KIND_TITLES[kind], body })
        }
        setText("")
        setDue(null)
      } catch {
        setError("L’attività non è stata registrata. Riprova.")
      }
    })
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        send()
      }}
      className="relative rounded-[20px] p-4 shadow-[inset_0_0_0_1px_#dddddd] transition-shadow duration-150 has-[textarea:focus]:shadow-[inset_0_0_0_1.5px_#111111]"
    >
      <textarea
        rows={3}
        aria-label="Registra un'attività"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return
          e.preventDefault()
          send()
        }}
        placeholder="Com'è andata? Scrivi qui l'attività"
        className="block min-h-[72px] w-full resize-none bg-transparent p-0.5 text-[15px] leading-[1.5] text-[#222222] outline-none placeholder:text-[#9a9a9a]"
      />
      <div className="mt-[13px] flex flex-wrap items-center gap-2">
        <SegmentedTabs
          label="Tipo di attività"
          value={kind}
          options={KINDS}
          onChange={setKind}
          textClass="text-[13px]"
          className="w-[488px]"
        />
        {kind === "task" && (
          <div className="relative">
            <button
              type="button"
              aria-haspopup="dialog"
              aria-expanded={picking}
              onClick={() => {
                if (!due) setDue(nextQuarter())
                setPicking((v) => !v)
              }}
              className={`h-11 px-4 text-[13px] ${OUTLINE_BUTTON}`}
            >
              <Icon paths={PATHS.calendar} size={16} className="text-[#6a6a6a]" />
              {due ? wallLabel(due) : "Scadenza"}
            </button>
            {picking && due && (
              <DateTimePopover
                value={due}
                onClose={() => setPicking(false)}
                onConfirm={(value) => {
                  setPicking(false)
                  setDue(value)
                }}
              />
            )}
          </div>
        )}
        <div className="flex-1" />
        <button
          type="submit"
          disabled={empty || isPending}
          aria-busy={isPending}
          aria-label="Registra attività"
          title="Registra attività"
          className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white transition-colors duration-150 after:absolute after:-inset-0.5 ${
            empty ? "cursor-default bg-[#d4d4d4]" : "cursor-pointer bg-[#111111] enabled:hover:bg-[#2b2b2b]"
          } ${FOCUS}`}
        >
          <Pending show={isPending}>
            <Icon paths={["M12 19V5", "M6 11l6 -6l6 6"]} size={20} stroke={2.3} />
          </Pending>
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-[14px] font-medium text-[#c13515]">
          {error}
        </p>
      )}
    </form>
  )
}

// ── Storico ──────────────────────────────────────────────────────────
const FEED_ICONS = {
  call: PATHS.phone,
  email: PATHS.mail,
  meeting: PATHS.video,
  note: ["M8 9h8", "M8 13h6", "M18 4a3 3 0 0 1 3 3v8a3 3 0 0 1 -3 3h-5l-5 3v-3h-2a3 3 0 0 1 -3 -3v-8a3 3 0 0 1 3 -3z"],
  task: ["M9 11l3 3l8 -8", "M20 12v6a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2h9"],
  stage_change: ["M7 10h14l-4 -4", "M17 14h-14l4 4"],
}

const LEGACY_STAGE = /(?:Stage cambiato|passaggio automatico) a "([a-z_]+)"(?: — (Motivo: [\s\S]*))?/

/** Stato di arrivo di un cambio, nel formato vecchio (id tra virgolette) o nuovo («A → B»). */
function stageTarget(body: string | null): string | null {
  const legacy = body?.match(LEGACY_STAGE)
  if (legacy) return legacy[1]
  const label = body?.split("\n")[0].split("→")[1]?.trim()
  return label ? stageIdFromLabel(label) : null
}

/**
 * I vecchi cambi salvavano solo l'arrivo: la partenza è l'arrivo del cambio precedente,
 * e solo se è diverso (altrimenti manca un passaggio e non la inventiamo).
 */
/** Voci scritte dal CRM (cambi di stato, assegnazione, richiamo): non si modificano e le frecce si disegnano. */
function isSystemRow(a: ActivityRow) {
  return (
    a.type === "stage_change" ||
    (a.type === "call" && (a.title === SCRIPT_ACTIVITY_TITLE || a.title.startsWith("Chiamata in Focus"))) ||
    (a.type === "note" && (a.title === "Assegnazione cambiata" || a.title.startsWith("Richiamo programmato") || a.title === "Richiamo tolto"))
  )
}

function readableStageChanges(activities: ActivityRow[]) {
  const texts = new Map<number, string>()
  const oldestFirst = activities
    .filter((a) => a.type === "stage_change")
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() || a.id - b.id)
  let previous: string | null = null
  for (const a of oldestFirst) {
    const legacy = a.body?.match(LEGACY_STAGE)
    const target = stageTarget(a.body)
    if (legacy) {
      texts.set(a.id, stageChangeText(previous, legacy[1]) + (legacy[2] ? `\n${legacy[2]}` : ""))
    }
    previous = target
  }
  return texts
}

function isFollowUp(a: Activity) {
  return a.type === "meeting" && a.title.startsWith("Follow-up con ")
}

/** « · Fatta, 50 min» accanto all'orario, se l'esito è di quell'orario. */
function outcomeText(a: Activity) {
  if (!a.outcome || !a.outcomeFor || !a.scheduledAt || new Date(a.outcomeFor).getTime() !== new Date(a.scheduledAt).getTime()) return ""
  const label = DEMO_OUTCOMES.find((o) => o.id === a.outcome)?.label
  return label ? ` · ${label}${a.outcomeMinutes ? `, ${a.outcomeMinutes} min` : ""}` : ""
}

function createdLabel(date: Date) {
  return new Date(date).toLocaleString("it-IT", {
    timeZone: "Europe/Rome",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  })
}

function Feed({
  activities,
  currentUserId,
  isAdmin,
}: {
  activities: ActivityRow[]
  currentUserId: string
  isAdmin: boolean
}) {
  // Le voci già presenti all'apertura non si animano, quelle nuove sì
  const [known] = useState(() => new Set(activities.map((a) => a.id)))
  const stageTexts = useMemo(() => readableStageChanges(activities), [activities])

  if (activities.length === 0) return null
  return (
    <ol className="relative mt-7">
      <span aria-hidden="true" className="absolute top-2 bottom-2 left-[17px] w-px bg-[#efefef]" />
      {activities.map((a) => (
        <FeedItem
          key={a.id}
          activity={a}
          isNew={!known.has(a.id)}
          stageText={stageTexts.get(a.id)}
          canEdit={!isSystemRow(a) && a.status !== "cancelled" && (isAdmin || a.userId === currentUserId)}
        />
      ))}
    </ol>
  )
}

function FeedItem({
  activity: a,
  isNew,
  stageText,
  canEdit,
}: {
  activity: ActivityRow
  isNew: boolean
  stageText?: string
  canEdit: boolean
}) {
  const [editing, setEditing] = useState<string | null>(null)
  const [error, setError] = useState("")
  const [isPending, startTransition] = useTransition()

  // I task sono note senza testo, con la scadenza; il loro testo è nel titolo
  const isTask = a.type === "note" && a.body === null && a.scheduledAt !== null
  const cancelled = a.status === "cancelled"
  const title = isTask ? "Task" : a.type === "stage_change" && stageText ? "Stato cambiato" : a.title
  // Nei follow-up il testo è solo il link a questa stessa scheda (serve nell'evento Google)
  const body = isTask
    ? a.title
    : isFollowUp(a)
      ? a.body?.replace(/^Link CRM: \S+$/m, "").trim()
      : (stageText ?? a.body)
  const when = a.scheduledAt ? (isFollowUp(a) ? wallFromStored(a.scheduledAt) : wallFromInstant(a.scheduledAt)) : null

  function save() {
    const text = editing?.trim()
    if (!text || isPending) return
    setError("")
    startTransition(async () => {
      try {
        await updateActivity(a.id, text)
        setEditing(null)
      } catch {
        setError("La modifica non è stata salvata. Riprova.")
      }
    })
  }

  return (
    <li className={`group relative flex gap-4 pb-6 ${isNew ? "feed-in" : ""}`}>
      <span
        aria-hidden="true"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#6a6a6a] shadow-[inset_0_0_0_1px_#dddddd]"
      >
        <Icon paths={FEED_ICONS[isTask ? "task" : a.type]} size={17} />
      </span>
      <div className={`min-w-0 flex-1 pt-0.5 ${canEdit ? "[@media(any-pointer:coarse)]:pr-10" : ""}`}>
        <div className="text-[13px] text-[#6a6a6a]">{`${a.userName} · ${createdLabel(a.createdAt)}`}</div>
        <div
          className={`mt-0.5 text-[15px] font-semibold break-words ${cancelled ? "text-[#8a8a8a] line-through" : "text-[#111111]"}`}
        >
          {title}
        </div>
        {when && (
          <div className="mt-1 flex items-center gap-1.5 text-[13px] text-[#6a6a6a]">
            <Icon paths={PATHS.clock} size={15} />
            {wallLabel(when)}
            {cancelled && " · Annullato"}
            {!cancelled && outcomeText(a)}
          </div>
        )}
        {editing !== null ? (
          <div className="mt-2">
            <textarea
              rows={3}
              autoFocus
              aria-label="Testo dell'attività"
              value={editing}
              onChange={(e) => setEditing(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape" && !isPending) setEditing(null)
              }}
              className="block w-full resize-y rounded-[14px] px-4 py-3 text-[15px] leading-[1.5] text-[#222222] shadow-[inset_0_0_0_1px_#dddddd] outline-none focus:shadow-[inset_0_0_0_1.5px_#111111]"
            />
            {error && (
              <p role="alert" className="mt-2 text-[14px] font-medium text-[#c13515]">
                {error}
              </p>
            )}
            <div className="mt-2 flex gap-2">
              <button type="button" onClick={() => setEditing(null)} disabled={isPending} className={SMALL_OUTLINE}>
                Annulla
              </button>
              <button
                type="button"
                onClick={save}
                disabled={isPending || !editing.trim()}
                aria-busy={isPending}
                className={`h-9 px-3.5 text-[13px] ${SOLID_BUTTON} ${editing.trim() ? "" : "bg-[#d4d4d4]"}`}
              >
                <Pending show={isPending}>Salva</Pending>
              </button>
            </div>
          </div>
        ) : (
          body && (
            <div className="mt-1 text-[15px] leading-[1.5] break-words whitespace-pre-line text-[#222222]">
              {isSystemRow(a) ? <ArrowText text={body} /> : <Linkify text={body} />}
            </div>
          )
        )}
        {a.meetLink && !cancelled && (
          <a
            href={a.meetLink}
            target="_blank"
            rel="noopener noreferrer"
            className={`mt-2 inline-flex ${SMALL_OUTLINE} hover:bg-[#f0f0f0]`}
          >
            <Icon paths={PATHS.video} size={16} className="text-[#6a6a6a]" />
            Partecipa al meeting
          </a>
        )}
      </div>
      {canEdit && editing === null && (
        <button
          type="button"
          onClick={() => setEditing(isTask ? a.title : (a.body ?? a.title))}
          aria-label="Modifica attività"
          title="Modifica"
          className={`absolute top-0 right-0 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white text-[#6a6a6a] transition-opacity duration-[120ms] hover:bg-[#f0f0f0] hover:text-[#111111] focus-visible:opacity-100 [@media(hover:hover)_and_(not_(any-pointer:coarse))]:opacity-0 [@media(hover:hover)_and_(not_(any-pointer:coarse))]:group-hover:opacity-100 ${FOCUS}`}
        >
          <Icon paths={["M4 20h4l10.5 -10.5a2.828 2.828 0 1 0 -4 -4l-10.5 10.5v4", "M13.5 6.5l4 4"]} size={16} />
        </button>
      )}
    </li>
  )
}

// ── Colonna destra ───────────────────────────────────────────────────
const CONTACT_FIELDS = [
  { key: "name", label: "Nome autoscuola", type: "text", placeholder: "" },
  { key: "owner", label: "Titolare", type: "text", placeholder: "Nome e cognome" },
  { key: "phone", label: "Telefono", type: "tel", placeholder: "" },
  { key: "email", label: "Email", type: "email", placeholder: "" },
  { key: "address", label: "Indirizzo", type: "text", placeholder: "" },
] as const

function ContactRow({
  paths,
  value,
  missing,
  href,
}: {
  paths: string[]
  value: string | null
  missing: string
  href?: string
}) {
  const className = "flex min-h-10 items-center gap-3 text-[15px]"
  const content = (
    <>
      <Icon paths={paths} size={18} className="text-[#6a6a6a]" />
      <span className="min-w-0 [overflow-wrap:anywhere]">{value || missing}</span>
    </>
  )
  if (!value) return <div className={`${className} text-[#8a8a8a]`}>{content}</div>
  if (!href) return <div className={`${className} text-[#222222]`}>{content}</div>
  return (
    <a href={href} className={`${className} rounded-[8px] text-[#222222] hover:underline ${FOCUS}`}>
      {content}
    </a>
  )
}

function Contacts({ autoscuola }: { autoscuola: Autoscuola }) {
  const saved = {
    name: autoscuola.name,
    owner: autoscuola.owner ?? "",
    phone: autoscuola.phone ?? "",
    email: autoscuola.email ?? "",
    address: autoscuola.address ?? "",
  }
  const [form, setForm] = useState<typeof saved | null>(null)
  const [error, setError] = useState("")
  const [isPending, startTransition] = useTransition()

  function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (!form || isPending) return
    if (!form.name.trim()) {
      setError("Scrivi il nome dell’autoscuola.")
      return
    }
    setError("")
    startTransition(async () => {
      try {
        await updateAutoscuola(autoscuola.id, {
          name: form.name.trim(),
          owner: form.owner.trim(),
          phone: form.phone.trim(),
          email: form.email.trim(),
          address: form.address.trim(),
        })
        setForm(null)
      } catch {
        setError("I contatti non sono stati salvati. Riprova.")
      }
    })
  }

  return (
    <section className="p-6">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className={SECTION_TITLE}>Contatti</h2>
        {!form && (
          <button
            type="button"
            onClick={() => {
              setError("")
              setForm(saved)
            }}
            className={SMALL_OUTLINE}
          >
            Modifica
          </button>
        )}
      </div>
      {form ? (
        <form noValidate onSubmit={handleSave} className="mt-1 flex flex-col gap-3">
          {CONTACT_FIELDS.map((f, i) => (
            <label key={f.key} className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-[#222222]">{f.label}</span>
              <input
                type={f.type}
                autoFocus={i === 0}
                value={form[f.key]}
                placeholder={f.placeholder}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                className={`${FIELD} !text-[14px]`}
              />
            </label>
          ))}
          {error && (
            <p role="alert" className="text-[14px] font-medium text-[#c13515]">
              {error}
            </p>
          )}
          <div className="mt-1 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setForm(null)}
              disabled={isPending}
              className={`h-11 px-[18px] text-[14px] ${OUTLINE_BUTTON}`}
            >
              Annulla
            </button>
            <button
              type="submit"
              disabled={isPending}
              aria-busy={isPending}
              className={`h-11 px-5 text-[14px] ${SOLID_BUTTON}`}
            >
              <Pending show={isPending}>Salva</Pending>
            </button>
          </div>
        </form>
      ) : (
        <>
          <ContactRow paths={PATHS.user} value={autoscuola.owner} missing="Titolare non indicato" />
          <ContactRow
            paths={PATHS.phone}
            value={autoscuola.phone}
            missing="Nessun numero"
            href={`tel:${(autoscuola.phone ?? "").replace(/[^\d+]/g, "")}`}
          />
          <ContactRow
            paths={PATHS.mail}
            value={autoscuola.email}
            missing="Nessuna email"
            href={`mailto:${autoscuola.email}`}
          />
          <ContactRow paths={PATHS.pin} value={autoscuola.address} missing="Indirizzo non indicato" />
        </>
      )}
    </section>
  )
}

/** «Assegnata a» (solo admin, Dettaglio.dc.html «own»): qualsiasi sales, anche fuori territorio. */
function AssignedTo({
  autoscuola,
  current,
  sellers,
  territory,
  handOver,
}: {
  autoscuola: { id: string; name: string }
  current: Person | null
  sellers: Person[]
  territory: { region: string; owner: { id: string; name: string } | null } | null
  /** Un sales passa la sua a un collega: si conferma, perché poi non può riprendersela da solo. */
  handOver: boolean
}) {
  const [asking, setAsking] = useState<Person | null>(null)
  const [value, setValue] = useState(current?.id ?? "")
  const [failed, setFailed] = useState(false)
  const [isPending, startTransition] = useTransition()
  const options = current && !sellers.some((p) => p.id === current.id) ? [current, ...sellers] : sellers
  const person = options.find((p) => p.id === value)
  const out = !handOver && !!territory && !!value && value !== territory.owner?.id

  function change(next: string) {
    if (!next || next === value) return
    const previous = value
    setFailed(false)
    setValue(next)
    startTransition(async () => {
      try {
        await assignAutoscuola(autoscuola.id, next)
      } catch {
        setValue(previous)
        setFailed(true)
      }
    })
  }

  const first = (name: string) => name.split(" ")[0]
  const hint = handOver
    ? "Puoi passarla a un collega"
    : !territory
    ? "Provincia senza regione: puoi assegnarla a chiunque"
    : out
      ? territory.owner
        ? `Fuori territorio: la ${territory.region} è di ${territory.owner.name}, solo questa autoscuola va a ${first(person?.name ?? "")}`
        : `Fuori territorio: la ${territory.region} non ha un sales, solo questa autoscuola va a ${first(person?.name ?? "")}`
      : territory.owner
        ? `Segue la ${territory.region}, come da territorio. Puoi assegnarla a chiunque, anche fuori territorio`
        : `La ${territory.region} non ha un sales. Puoi assegnarla a chiunque`

  return (
    <div className="flex flex-col gap-2.5">
      {asking && (
        <HandOverDialog
          name={autoscuola.name}
          to={asking.name}
          onClose={() => setAsking(null)}
          onConfirm={() => {
            setAsking(null)
            change(asking.id)
          }}
        />
      )}
      <div className="relative">
        <SelectMenu
          label="Assegnata a"
          value={value}
          onChange={(next) => {
            if (!handOver) change(next)
            else if (next !== value) setAsking(options.find((p) => p.id === next) ?? null)
          }}
          disabled={isPending}
          check
          options={[
            ...(value ? [] : [{ value: "", label: "Non assegnata", muted: true, leading: DASHED(24) }]),
            ...options.map((p) => ({ value: p.id, label: p.name, leading: <SalesAvatar person={p} size={24} /> })),
          ]}
          buttonLeading={person ? <SalesAvatar person={person} size={26} /> : DASHED(26)}
          buttonClass={`h-11 w-full gap-2 rounded-[14px] pr-3 pl-2 text-[14px] ${person ? "font-medium" : "font-normal"}`}
          panelClass="inset-x-0 gap-0"
          optionClass="px-2.5"
        />
      </div>
      {out ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex h-6 items-center rounded-full bg-[#fff1e6] px-2.5 text-[12px] font-semibold text-[#a34a0b]">
            Fuori territorio
          </span>
          <span className="text-[13px] text-[#6a6a6a]">{hint}</span>
        </div>
      ) : (
        <span className="text-[13px] text-[#8a8a8a]">{hint}</span>
      )}
      {failed && (
        <span role="alert" className="text-[13px] font-medium text-[#c13515]">
          Non salvato. Riprova.
        </span>
      )}
    </div>
  )
}

function RoleMenu({
  label,
  field,
  autoscuola,
  people,
  alignRight = false,
}: {
  label: string
  field: "setter" | "closer"
  autoscuola: Autoscuola
  people: Person[]
  alignRight?: boolean
}) {
  const [value, setValue] = useState(autoscuola[field] ?? "")
  const [failed, setFailed] = useState(false)
  const [isPending, startTransition] = useTransition()
  const person = people.find((p) => p.id === value)

  function change(next: string) {
    const previous = value
    setFailed(false)
    setValue(next)
    startTransition(async () => {
      try {
        await updateAutoscuola(autoscuola.id, { [field]: next || null })
      } catch {
        setValue(previous)
        setFailed(true)
      }
    })
  }

  return (
    <div className="relative flex min-w-0 flex-col gap-1.5">
      <span className="text-[13px] font-semibold text-[#222222]">{label}</span>
      <SelectMenu
        label={label}
        value={value}
        onChange={change}
        disabled={isPending}
        check
        anchored={false}
        options={[
          { value: "", label: "Non assegnato", muted: true, leading: DASHED(24) },
          ...people.map((p) => ({ value: p.id, label: p.name, leading: <SalesAvatar person={p} size={24} /> })),
        ]}
        buttonLeading={person ? <SalesAvatar person={person} size={26} /> : DASHED(26)}
        buttonClass={`h-11 w-full gap-2 rounded-[14px] pr-3 pl-2 text-[14px] ${person ? "font-medium" : "font-normal"}`}
        panelClass={`w-[240px] gap-0 ${alignRight ? "right-0" : "left-0"}`}
        optionClass="px-2.5"
      />
      {failed && (
        <span role="alert" className="text-[13px] font-medium text-[#c13515]">
          Non salvato. Riprova.
        </span>
      )}
    </div>
  )
}

function followUpDistance(wall: string) {
  const day = (value: string) => storedFromWall(`${value.slice(0, 10)}T00:00`).getTime() / 86_400_000
  const now = wallFromInstant(new Date())
  const days = day(wall) - day(now)
  const count = (n: number) => `${n} ${n === 1 ? "giorno" : "giorni"}`
  if (wall < now) return { late: true, text: days === 0 ? "Scaduto oggi" : `Scaduto da ${count(-days)}` }
  return { late: false, text: days === 0 ? "" : `Tra ${count(days)}` }
}

/** «Prossimo richiamo» (Dettaglio.dc.html, recS): sotto «Assegnata a», calendario largo quanto la colonna. */
function Callback({ autoscuola }: { autoscuola: Autoscuola }) {
  const wall = autoscuola.followUpAt ? wallFromStored(autoscuola.followUpAt) : null
  const [contact, setContact] = useState<CallbackContact>(
    isCallbackContact(autoscuola.callbackContact) ? autoscuola.callbackContact : "titolare"
  )
  const [picking, setPicking] = useState(false)
  const [failed, setFailed] = useState(false)
  const [isPending, startTransition] = useTransition()
  const distance = wall ? followUpDistance(wall) : null

  function save(value: string | null, who: CallbackContact = contact) {
    setFailed(false)
    startTransition(async () => {
      try {
        await setCallback(autoscuola.id, value, who, "scheda")
        setPicking(false)
      } catch {
        setFailed(true)
      }
    })
  }

  function changeContact(next: CallbackContact) {
    setContact(next)
    // Con un richiamo già fissato il cambio si salva subito; senza, vale per il prossimo
    if (wall && next !== contact) save(wall, next)
  }

  return (
    <section className="p-6">
      <h2 className={`mb-3 ${SECTION_TITLE}`}>Prossimo richiamo</h2>
      <div className="mb-2.5">
        <ContactSwitch value={contact} onChange={changeContact} size="sm" />
      </div>
      {wall ? (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPicking((v) => !v)}
            disabled={isPending}
            aria-expanded={picking}
            className={`h-11 flex-1 !justify-start px-[18px] text-[14px] ${OUTLINE_BUTTON}`}
          >
            <Icon paths={PATHS.calendar} size={18} className="text-[#6a6a6a]" />
            <Pending show={isPending && !picking}>{wallLabel(wall)}</Pending>
          </button>
          <button
            type="button"
            onClick={() => save(null)}
            disabled={isPending}
            aria-label="Togli richiamo"
            title="Togli richiamo"
            className={`h-11 w-11 ${ROUND_OUTLINE}`}
          >
            <Icon paths={PATHS.x} size={16} stroke={2} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setPicking((v) => !v)}
          disabled={isPending}
          aria-expanded={picking}
          className={`h-11 w-full px-[18px] text-[14px] ${OUTLINE_BUTTON}`}
        >
          <Icon paths={PATHS.plus} size={18} />
          Programma un richiamo
        </button>
      )}
      {picking && (
        <div className="mt-3 duration-200 animate-in fade-in slide-in-from-top-1">
          <CallbackCalendar initial={wall} isPending={isPending} onConfirm={(value) => save(value)} />
        </div>
      )}
      {distance?.text && !picking && (
        <p className={`mt-2 text-[13px] ${distance.late ? "font-medium text-[#c13515]" : "text-[#6a6a6a]"}`}>
          {distance.text}
        </p>
      )}
      {failed && (
        <p role="alert" className="mt-2 text-[14px] font-medium text-[#c13515]">
          Il richiamo non è stato salvato. Riprova.
        </p>
      )}
    </section>
  )
}
