"use client";

import { useId, useRef, useState } from "react";
import { Dialog, FOCUS, Icon, PATHS } from "@/components/sales-ui";

// Popup delle novità (specs CRM Sales sezione 13, NovitaPopup.dc.html): si apre dalla card in fondo al menu.
// A sinistra testo e navigazione, a destra lo screenshot vero della funzione su grigio chiaro, con la
// mascotte di Timly che sbuca dall'angolo in basso a sinistra (Gabriele, 10/12/2026).
// Sotto i 1024px lo screenshot va sopra il testo, più piccolo e senza mascotte.

// Novità del 10/12/2026 (Gabriele): Timly, Campanella, Storico. Ogni passaggio ha lo screenshot vero
// (`shot`); la campanella non ha ancora richieste vere, quindi mostra l'esempio disegnato (`shot` vuoto).
const STEPS: { key: string; tag: string; title: string; text: string; shot: string; shotAlt: string }[] = [
  {
    key: "timly",
    tag: "Timly",
    title: "Le demo si prenotano da sole",
    text: "Ognuno di voi ha il suo link di prenotazione: lo trovate in Disponibilità. Mandatelo alle autoscuole, scelgono un orario libero e ricevono l'invito con il Meet. La demo finisce nel vostro calendario e l'autoscuola passa da sola in Appuntamento.",
    shot: "/novita/timly-prenotazione.jpg",
    shotAlt: "La pagina di prenotazione: Analisi Strategica Autoscuola, il calendario di dicembre e gli orari liberi",
  },
  {
    key: "richieste",
    tag: "Campanella",
    title: "Fuori orario? Arriva una richiesta",
    text: "Se un cliente sceglie un orario in cui non siete liberi, non parte nessun invito: vi arriva una richiesta nella campanella accanto a Focus e la card in Pipeline ha la cornice gialla. Confermate l'orario con un clic oppure ne proponete un altro.",
    shot: "",
    shotAlt: "",
  },
  {
    key: "storico",
    tag: "Storico",
    title: "Chi ha spostato cosa",
    text: "Nella Pipeline c'è una terza vista, Storico: tutti gli spostamenti del team giorno per giorno, con chi li ha fatti, a che ora e da dove, dalla Pipeline, dalla scheda, da Focus o da una prenotazione. Da Filtri scegliete una persona.",
    shot: "/novita/storico.jpg",
    shotAlt: "Lo Storico della Pipeline: chi ha spostato quale autoscuola, in che stato e a che ora",
  },
];

const ROUND = `flex h-[52px] w-[52px] shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors duration-[120ms] ${FOCUS}`;
const ART =
  "shrink-0 duration-[520ms] ease-[cubic-bezier(0.22,1,0.36,1)] animate-in fade-in zoom-in-97";

export function NovitaDialog({ onClose }: { onClose: () => void }) {
  const titleId = useId();
  const [step, setStep] = useState(0);
  const nextRef = useRef<HTMLButtonElement>(null);
  const current = STEPS[step];
  const last = step === STEPS.length - 1;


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
            {/* Con una sola novità i pallini non servono */}
            {STEPS.length > 1 && STEPS.map((s, i) => (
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

      <div className="relative shrink-0 overflow-hidden bg-[#f7f7f7] max-lg:h-[min(300px,38dvh)]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Chiudi"
          className={`absolute top-5 right-5 z-[5] flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-[rgba(255,255,255,0.85)] text-[#111111] shadow-[0_1px_4px_rgba(0,0,0,0.12)] transition-colors duration-[120ms] hover:bg-white max-lg:top-3 max-lg:right-3 ${FOCUS}`}
        >
          <Icon paths={PATHS.x} size={20} stroke={2} />
        </button>
        {current.shot ? (
          <>
            {/* Screenshot vero, più largo del riquadro: esce dal bordo destro */}
            {/* eslint-disable-next-line @next/next/no-img-element -- immagine statica */}
            <img
              key={current.key}
              src={current.shot}
              alt={current.shotAlt}
              draggable={false}
              className={`absolute top-[88px] left-10 h-[380px] w-auto max-w-none rounded-[18px] shadow-[0_0_0_1px_#e6e6e6,0_24px_48px_-28px_rgba(0,0,0,0.35)] select-none max-lg:top-6 max-lg:left-6 max-lg:h-[230px] ${ART}`}
            />
          </>
        ) : (
          <div
            key={current.key}
            aria-hidden="true"
            className="absolute top-[88px] left-10 origin-top-left max-lg:top-6 max-lg:left-6 max-lg:scale-[0.7]"
          >
            <RichiesteArt />
          </div>
        )}
        {/* Timly specchiato che sbuca dall'angolo in basso a sinistra; «multiply» toglie il fondo bianco */}
        {/* eslint-disable-next-line @next/next/no-img-element -- immagine statica */}
        <img
          src="/timly/mascotte-angolo-sx.jpg"
          alt=""
          aria-hidden
          draggable={false}
          className="pointer-events-none absolute bottom-0 left-0 h-[190px] w-auto mix-blend-multiply select-none max-lg:hidden"
        />
      </div>
    </Dialog>
  );
}

const CARD = `rounded-[22px] bg-white p-5 shadow-[0_0_0_1px_#e6e6e6,0_24px_48px_-28px_rgba(0,0,0,0.35)] ${ART}`;

/** La campanella aperta con una richiesta fuori orario (esempio: oggi non ce ne sono di vere). */
function RichiesteArt() {
  return (
    <div className="flex w-[400px] flex-col items-end gap-3">
      <span className="relative flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#222222] shadow-[0_0_0_1px_#e6e6e6] duration-[520ms] animate-in fade-in">
        <Icon
          paths={["M10 5a2 2 0 1 1 4 0a7 7 0 0 1 4 6v3a4 4 0 0 0 2 3h-16a4 4 0 0 0 2 -3v-3a7 7 0 0 1 4 -6", "M9 17v1a3 3 0 0 0 6 0v-1"]}
          size={20}
        />
        <span className="absolute -top-0.5 -right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#111111] px-1 text-[11px] font-semibold text-white shadow-[0_0_0_2px_#ffffff]">
          1
        </span>
      </span>
      <div className={`w-full ${CARD}`}>
        <span className="block text-[15px] font-bold text-[#111111]">Notifiche</span>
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
