"use client";

import { useEffect, useId, useRef, useState } from "react";
import { getNovitaTeam, type NovitaTeam } from "@/lib/actions/novita";
import { getStage } from "@/lib/constants";
import { Dialog, FOCUS, Icon, PATHS, SalesAvatar } from "@/components/sales-ui";

// Popup delle novità (specs CRM Sales sezione 13, NovitaPopup.dc.html): si apre dalla card in fondo al menu.
// A sinistra testo e navigazione, a destra l'anteprima sopra la foto di sfondo. I dati delle anteprime
// sono di esempio (sezione 14), tranne territori e persone, che sono quelli veri del team.
// Sotto i 1024px l'anteprima va sopra il testo, in scala: il file ha solo la versione larga.

type StepKey = "timly" | "richieste" | "storico";

// Novità del 10/12/2026 (Gabriele): Timly, richieste fuori orario, Storico
const STEPS: { key: StepKey; tag: string; title: string; text: string }[] = [
  {
    key: "timly",
    tag: "Timly",
    title: "Le demo si prenotano da sole",
    text: "Ognuno di voi ha il suo link di prenotazione: lo trovate in Disponibilità. Mandatelo alle autoscuole, scelgono un orario libero e ricevono l'invito con il Meet. La demo finisce nel vostro calendario e l'autoscuola passa da sola in Appuntamento.",
  },
  {
    key: "richieste",
    tag: "Campanella",
    title: "Fuori orario? Arriva una richiesta",
    text: "Se un cliente sceglie un orario in cui non siete liberi, non parte nessun invito: vi arriva una richiesta nella campanella accanto a Focus e la card in Pipeline ha la cornice gialla. Confermate l'orario con un clic oppure ne proponete un altro.",
  },
  {
    key: "storico",
    tag: "Storico",
    title: "Chi ha spostato cosa",
    text: "Nella Pipeline c'è una terza vista, Storico: tutti gli spostamenti del team giorno per giorno, con chi li ha fatti, a che ora e da dove, dalla Pipeline, dalla scheda, da Focus o da una prenotazione. Da Filtri scegliete una persona.",
  },
];

const ROUND = `flex h-[52px] w-[52px] shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors duration-[120ms] ${FOCUS}`;
const ART =
  "shrink-0 duration-[520ms] ease-[cubic-bezier(0.22,1,0.36,1)] animate-in fade-in zoom-in-97";
const CARD = `rounded-[22px] bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_20px_40px_-24px_rgba(0,0,0,0.25)] ${ART}`;
const CARD_TITLE = "block text-[15px] font-bold text-[#111111]";
const NEW_TAG =
  "rounded-full bg-[#d9f99d] px-2 py-[3px] text-[11px] font-semibold tracking-[0.2px] text-[#3f6212]";

export function NovitaDialog({ onClose }: { onClose: () => void }) {
  const titleId = useId();
  const [step, setStep] = useState(0);
  const [team, setTeam] = useState<NovitaTeam | null>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const current = STEPS[step];
  const last = step === STEPS.length - 1;

  useEffect(() => {
    getNovitaTeam()
      .then(setTeam)
      .catch(() => setTeam({ territories: [], people: [] }));
  }, []);

  function go(i: number) {
    setStep(Math.max(0, Math.min(STEPS.length - 1, i)));
  }

  function back() {
    // Al primo passaggio la freccia sparisce: il focus resta nella finestra
    if (step === 1) nextRef.current?.focus({ preventScroll: true });
    go(step - 1);
  }

  return (
    <Dialog
      labelledBy={titleId}
      onClose={onClose}
      backdrop="bg-[rgba(17,17,17,0.45)] backdrop-blur-[10px] p-4 sm:p-8"
      className="relative flex h-[720px] w-[560px] flex-col-reverse !overflow-hidden !p-0 lg:grid lg:h-[640px] lg:w-[1000px] lg:grid-cols-2"
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col px-6 pt-6 pb-6 lg:px-[52px] lg:pt-14 lg:pb-11">
        <div aria-live="polite" className="min-h-0 flex-1 overflow-y-auto">
          <div
            key={step}
            className="flex flex-col duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] animate-in fade-in slide-in-from-bottom-[10px]"
          >
            <span className="self-start rounded-[12px] bg-[#ececec] px-3.5 py-2 text-[15px] font-bold text-[#111111]">
              {current.tag}
            </span>
            <h2
              id={titleId}
              className="mt-4 text-[34px] leading-[1.02] font-bold tracking-[-1.2px] text-[#111111] lg:mt-6 lg:text-[44px]"
            >
              {current.title}
            </h2>
            <p className="mt-4 text-[18px] leading-[1.55] text-[#4a4a4a] max-lg:text-[16px] lg:mt-[22px]">
              {current.text}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 max-lg:pt-4">
          <div className="flex min-w-0 flex-1 gap-1.5">
            {STEPS.map((s, i) => (
              <button
                key={s.key}
                type="button"
                onClick={() => go(i)}
                aria-label={`Passaggio ${i + 1}: ${s.tag}`}
                aria-current={i === step ? "step" : undefined}
                className={`relative h-2 cursor-pointer rounded-full transition-[width,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] after:absolute after:-inset-x-[3px] after:-inset-y-4 ${FOCUS} ${
                  i === step ? "w-[22px] bg-[#111111]" : "w-2 bg-[#dddddd]"
                }`}
              />
            ))}
          </div>
          <div className="flex items-center gap-3">
            {step > 0 && (
              <button
                type="button"
                onClick={back}
                aria-label="Indietro"
                className={`${ROUND} bg-[#f2f2f2] text-[#111111] hover:bg-[#e9e9e9]`}
              >
                <Icon
                  paths={["M5 12l14 0", "M5 12l6 6", "M5 12l6 -6"]}
                  size={22}
                  stroke={2}
                />
              </button>
            )}
            <button
              ref={nextRef}
              type="button"
              onClick={() => (last ? onClose() : go(step + 1))}
              aria-label={last ? "Iniziamo" : "Avanti"}
              className={`${ROUND} bg-[#111111] text-white hover:bg-[#2b2b2b]`}
            >
              <Icon
                paths={
                  last
                    ? PATHS.check
                    : ["M5 12l14 0", "M13 18l6 -6", "M13 6l6 6"]
                }
                size={22}
                stroke={2}
              />
            </button>
          </div>
        </div>
      </div>

      {/* Niente foto di sfondo (Gabriele, 10/12/2026): grigio chiaro e Timly in piedi sotto l'anteprima */}
      <div className="relative flex shrink-0 flex-col items-center justify-center overflow-hidden bg-[#f7f7f7] max-lg:h-[min(300px,38dvh)]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Chiudi"
          className={`absolute top-5 right-5 z-[5] flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-[rgba(255,255,255,0.85)] text-[#111111] transition-colors duration-[120ms] hover:bg-white max-lg:top-3 max-lg:right-3 ${FOCUS}`}
        >
          <Icon paths={PATHS.x} size={20} stroke={2} />
        </button>
        <div
            key={current.key}
            aria-hidden="true"
            className="origin-center max-lg:scale-[0.58]"
          >
            <Art step={current.key} team={team} />
          </div>
        {/* eslint-disable-next-line @next/next/no-img-element -- immagine statica */}
        <img
          src="/timly/mascotte-dritta.jpg"
          alt=""
          aria-hidden
          draggable={false}
          className="mt-8 h-[120px] w-auto mix-blend-multiply select-none max-lg:hidden"
        />
      </div>

    </Dialog>
  );
}

// ── Anteprime ────────────────────────────────────────────────────────
function Art({ step, team }: { step: StepKey; team: NovitaTeam | null }) {
  switch (step) {
    case "timly":
      return <TimlyArt />;
    case "richieste":
      return <RichiesteArt />;
    case "storico":
      return <StoricoArt people={team?.people ?? []} />;
    default:
      return null;
  }
}

/** La pagina di prenotazione vista dal cliente: giorno, orari liberi, uno scelto. */
function TimlyArt() {
  const days = [
    ["Lun", "14"],
    ["Mar", "15"],
    ["Mer", "16"],
    ["Gio", "17"],
    ["Ven", "18"],
  ];
  const times = ["9:30", "11:00", "14:30", "16:00"];
  return (
    <div className={`w-[390px] ${CARD}`}>
      <span className="flex items-center gap-2">
        <span className={CARD_TITLE}>Analisi Strategica Autoscuola</span>
        <span className={NEW_TAG}>NEW</span>
      </span>
      <span className="mt-1 block text-[12.5px] text-[#8a8a8a]">45 minuti · Google Meet</span>
      <div className="mt-4 grid grid-cols-5 gap-1.5">
        {days.map(([d, n], i) => (
          <span
            key={d}
            className={`flex flex-col items-center rounded-[12px] py-2 ${
              i === 3 ? "bg-[#111111] text-white" : "text-[#222222] shadow-[inset_0_0_0_1px_#ececec]"
            }`}
          >
            <span className={`text-[11px] ${i === 3 ? "text-[#bdbdbd]" : "text-[#8a8a8a]"}`}>{d}</span>
            <span className="text-[15px] font-semibold">{n}</span>
          </span>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-1.5">
        {times.map((t, i) => (
          <span
            key={t}
            className={`flex h-10 items-center justify-center rounded-full text-[14px] font-semibold tabular-nums ${
              i === 2 ? "bg-[#111111] text-white" : "text-[#222222] shadow-[inset_0_0_0_1px_#dddddd]"
            }`}
          >
            {t}
          </span>
        ))}
      </div>
      <div className="mt-4 flex items-center gap-2.5 border-t border-[#f2f2f2] pt-3.5 text-[13px] text-[#6a6a6a]">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#111111] text-white">
          <Icon paths={PATHS.check} size={13} stroke={2.6} />
        </span>
        Gio 17 dic, 14:30 nel tuo calendario
      </div>
    </div>
  );
}

/** La campanella aperta con una richiesta fuori orario. */
function RichiesteArt() {
  return (
    <div className="flex flex-col items-end gap-3">
      <span className="relative flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#222222] shadow-[0_1px_2px_rgba(0,0,0,0.04),0_10px_24px_-16px_rgba(0,0,0,0.3)] duration-[520ms] animate-in fade-in">
        <Icon
          paths={["M10 5a2 2 0 1 1 4 0a7 7 0 0 1 4 6v3a4 4 0 0 0 2 3h-16a4 4 0 0 0 2 -3v-3a7 7 0 0 1 4 -6", "M9 17v1a3 3 0 0 0 6 0v-1"]}
          size={20}
        />
        <span className="absolute -top-0.5 -right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#111111] px-1 text-[11px] font-semibold text-white shadow-[0_0_0_2px_#ffffff]">
          1
        </span>
      </span>
      <div className={`w-[390px] ${CARD}`}>
        <span className={CARD_TITLE}>Notifiche</span>
        <div className="mt-3 flex items-start gap-3">
          <span className="mt-[6px] h-2 w-2 shrink-0 rounded-full bg-[#f5c518]" />
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-semibold text-[#222222]">Richiesta di demo fuori orario</span>
            <span className="mt-0.5 block text-[12.5px] text-[#8a8a8a]">Autoscuola Lago · gio 17 dic · 19:00</span>
            <span className="mt-3 flex gap-2">
              <span className="flex h-9 items-center rounded-full bg-[#111111] px-3.5 text-[13px] font-semibold text-white">
                Conferma orario
              </span>
              <span className="flex h-9 items-center rounded-full px-3.5 text-[13px] font-semibold text-[#222222] shadow-[inset_0_0_0_1px_#dddddd]">
                Proponi un altro orario
              </span>
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}

/** Lo Storico: spostamenti di oggi, con chi e da dove. Le persone sono quelle vere, i fatti di esempio. */
function StoricoArt({ people }: { people: NovitaTeam["people"] }) {
  const moves: { from: string; to: string; school: string; time: string; via: string }[] = [
    { from: "da_chiamare", to: "appuntamento", school: "Autoscuola Lago", time: "12:07", via: "dalla Pipeline" },
    { from: "non_risponde", to: "da_richiamare", school: "Autoscuola Sole", time: "11:46", via: "da Focus" },
    { from: "da_chiamare", to: "appuntamento", school: "Autoscuola Centro", time: "11:20", via: "da una prenotazione" },
  ];
  return (
    <div className={`w-[400px] ${CARD}`}>
      <span className="text-[12.5px] font-semibold text-[#8a8a8a]">Oggi</span>
      <div className="mt-1">
        {moves.map((m, i) => {
          const person = people[i % Math.max(people.length, 1)];
          return (
            <div key={m.school} className="flex items-start gap-3 border-b border-[#f2f2f2] py-3 last:border-0">
              {person ? (
                <SalesAvatar person={person} size={26} />
              ) : (
                <span className="h-[26px] w-[26px] shrink-0 rounded-full bg-[#ececec]" />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13.5px] text-[#222222]">
                  <b className="font-semibold">{person?.name.split(" ")[0] ?? "Aurora"}</b> ha spostato{" "}
                  <b className="font-semibold">{m.school}</b>
                </span>
                <span className="mt-1 flex items-center gap-1.5 text-[12px] text-[#6a6a6a]">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: getStage(m.from).color }} />
                  {getStage(m.from).label} →
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: getStage(m.to).color }} />
                  <span className="font-medium text-[#111111]">{getStage(m.to).label}</span>
                  <span className="text-[#9a9a9a]">· {m.via}</span>
                </span>
              </span>
              <span className="text-[12px] text-[#8a8a8a] tabular-nums">{m.time}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
