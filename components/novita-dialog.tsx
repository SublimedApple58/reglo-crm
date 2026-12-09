"use client";

import { useEffect, useId, useRef, useState } from "react";
import { getNovitaTeam, type NovitaTeam } from "@/lib/actions/novita";
import { getStage } from "@/lib/constants";
import { REGION_PATHS, REGION_VIEWBOX } from "@/lib/region-paths";
import { Dialog, FOCUS, Icon, PATHS, SalesAvatar } from "@/components/sales-ui";

// Popup delle novità (specs CRM Sales sezione 13, NovitaPopup.dc.html): si apre dalla card in fondo al menu.
// A sinistra testo e navigazione, a destra l'anteprima sopra la foto di sfondo. I dati delle anteprime
// sono di esempio (sezione 14), tranne territori e persone, che sono quelli veri del team.
// Sotto i 1024px l'anteprima va sopra il testo, in scala: il file ha solo la versione larga.

type StepKey =
  | "home"
  | "focus"
  | "script"
  | "classifica"
  | "stati"
  | "mappa"
  | "richiami"
  | "appuntamenti"
  | "drive"
  | "pay"
  | "req";

const STEPS: { key: StepKey; tag: string; title: string; text: string }[] = [
  {
    key: "home",
    tag: "Home",
    title: "La tua giornata in una pagina",
    text: "È la prima pagina che vedi. C'è l'agenda di oggi con la linea dell'ora e le cose da fare: le demo di domani da confermare, i post demo e le prove in scadenza.",
  },
  {
    key: "focus",
    tag: "Modalità Focus",
    title: "Un nuovo modo di chiamare",
    text: "Ho sviluppato questa modalità per aiutarvi a concentrarvi durante le chiamate. Focus serve a prendere più appuntamenti: avete lo script sempre davanti e un timer con la tecnica del pomodoro, 25 minuti di lavoro e 5 di pausa.",
  },
  {
    key: "script",
    tag: "Script",
    title: "Nuovo script freddo",
    text: "Nuovo script freddo con i dati già inseriti: nome dell'autoscuola, città e il tuo. Clicca un punto e si barra, scrivi le risposte sulla riga sotto e finiscono da sole nello storico della scheda.",
  },
  {
    key: "classifica",
    tag: "Classifica",
    title: "Chi sarà il top player?",
    // Classifica per punti (Gabriele) e «Non interessato» −5 (Gabriele, 9/12/2026)
    text: "Ogni esito vale punti: +50 per un appuntamento, +10 per un richiamo fissato, −5 per un non interessato. Vince chi fa più punti nella settimana, e vedi anche gli appuntamenti e i giorni in cui raggiungi l'obiettivo del Calcolatore.",
  },
  {
    key: "stati",
    tag: "Pipeline",
    title: "Gli stati che mancavano",
    text: "Il follow up era inteso male: ora i follow up sono solo quelli per ricordare una demo o un post demo. Chi va richiamato sta in Da richiamare, e tutto quello che succede dopo la demo è Post demo. Contratto e Fattura sono divisi in Contratto inviato, Contratto firmato e Fattura inviata, e Cliente vuol dire fattura pagata.",
  },
  {
    key: "mappa",
    tag: "Mappa",
    title: "La mappa dentro la Pipeline",
    text: "Con il selettore in alto passi dalle colonne alla mappa. Ricerca, filtri e Legenda sono gli stessi: se filtri per venditore o per regione, la mappa ti mostra solo quelle autoscuole. I territori di ognuno sono sempre visibili.",
  },
  {
    key: "richiami",
    tag: "Richiami",
    title: "Richiami e follow up",
    text: "Quando qualcuno va richiamato segni con chi hai parlato e con chi riparlerai, titolare o receptionist, poi giorno e ora: i titolari vengono chiamati prima. Il follow up per ricordare la demo o il post demo invece si crea da solo, 24 ore prima.",
  },
  {
    key: "appuntamenti",
    tag: "Appuntamenti",
    title: "Appuntamenti in un attimo",
    text: "I tipi di evento ora sono tre: Demo, Post demo e Personalizzato. Calendario, ospiti e link Meet li scegli nello stesso posto. Trascini una card in Appuntamento e la finestra si apre da sola.",
  },
  {
    key: "drive",
    tag: "Drive",
    title: "Il Drive condiviso nel CRM",
    text: "Dal menu apri il Drive condiviso del team: script, obiezioni, presentazioni e materiali sono tutti lì, senza cercarli tra le email o chiederli in chat.",
  },
  {
    key: "pay",
    tag: "Provvigioni e stipendi",
    title: "Torniamo al mese solare",
    text: "Gli incassi contano dal 1 al 31 del mese. Dal 31 al 5 si calcolano le provvigioni, dal 5 al 10 si preparano buste paga e presenze, e il 15 del mese dopo arriva lo stipendio di quel mese solare.",
  },
  {
    key: "req",
    tag: "Le vostre richieste",
    title: "Fatto, come mi avevate chiesto",
    text: "Ho sistemato le cose che mi avete segnalato. Ora potete assegnare una singola autoscuola anche fuori dal suo territorio, dalla scheda in Assegnata a. E quando tornate dalla scheda alla Pipeline restate esattamente dove eravate. Continuate a scrivermi.",
  },
];

const PAY_ALT =
  "Incassi dal 1 al 31, calcolo provvigioni dal 31 al 5, buste paga e presenze dal 5 al 10, stipendio il 15 del mese dopo";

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
  const [zoom, setZoom] = useState(false);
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
    setZoom(false);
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
      // Con la foto grande aperta, Esc e il clic fuori chiudono prima la foto
      onClose={() => (zoom ? setZoom(false) : onClose())}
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
        {/* Se non c'è spazio (passaggio con «Vedi meglio») i pallini vanno interi sopra i pulsanti */}
        <div className="flex flex-wrap items-center gap-3 max-lg:pt-4">
          <div className="flex min-w-[170px] flex-1 gap-1.5">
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
          <div className="ml-auto flex items-center gap-3">
            {/* Specs: «Vedi meglio» sta allineato ai pulsanti di navigazione */}
            {current.key === "pay" && (
              <button
                type="button"
                onClick={() => setZoom(true)}
                aria-haspopup="dialog"
                className={`flex h-[52px] shrink-0 cursor-pointer items-center gap-2 rounded-full bg-[#f2f2f2] px-[18px] text-[14px] font-semibold text-[#111111] transition-colors duration-[120ms] hover:bg-[#e9e9e9] ${FOCUS}`}
              >
                <Icon
                  paths={["M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"]}
                  size={16}
                  stroke={2}
                />
                Vedi meglio
              </button>
            )}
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

      <div
        style={{ backgroundImage: "url(/novita/sfondo-tramonto.jpg)" }}
        className="relative flex shrink-0 items-center justify-center overflow-hidden bg-[#2b3346] bg-cover bg-center max-lg:h-[min(300px,38dvh)]"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Chiudi"
          className={`absolute top-5 right-5 z-[5] flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-[rgba(255,255,255,0.85)] text-[#111111] transition-colors duration-[120ms] hover:bg-white max-lg:top-3 max-lg:right-3 ${FOCUS}`}
        >
          <Icon paths={PATHS.x} size={20} stroke={2} />
        </button>
        {current.key === "pay" ? (
          <div
            className={`absolute inset-0 flex items-center bg-[#0b0b0b] ${ART}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- immagine statica, nessuna ottimizzazione serve */}
            <img
              src="/novita/timeline-provvigioni.png"
              alt={PAY_ALT}
              className="block h-auto w-full"
            />
          </div>
        ) : (
          <div
            key={current.key}
            aria-hidden="true"
            className="origin-center max-lg:scale-[0.58]"
          >
            <Art step={current.key} team={team} />
          </div>
        )}
      </div>

      {zoom && (
        <div
          role="dialog"
          aria-label="Provvigioni e stipendi, foto grande"
          className="absolute inset-0 z-10 flex items-center justify-center bg-[#0b0b0b] p-10 duration-200 animate-in fade-in"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- immagine statica */}
          <img
            src="/novita/timeline-provvigioni-full.png"
            alt={PAY_ALT}
            className="block max-h-full max-w-full"
          />
          <button
            type="button"
            onClick={() => setZoom(false)}
            aria-label="Chiudi la foto"
            autoFocus
            className={`absolute top-5 right-5 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-[rgba(255,255,255,0.9)] text-[#111111] transition-colors duration-[120ms] hover:bg-white ${FOCUS}`}
          >
            <Icon paths={PATHS.x} size={20} stroke={2} />
          </button>
        </div>
      )}
    </Dialog>
  );
}

// ── Anteprime ────────────────────────────────────────────────────────
function Art({ step, team }: { step: StepKey; team: NovitaTeam | null }) {
  switch (step) {
    case "home":
      return <HomeArt />;
    case "focus":
      return <FocusArt />;
    case "script":
      return <ScriptArt />;
    case "classifica":
      return <ClassificaArt people={team?.people ?? []} />;
    case "stati":
      return <StatiArt />;
    case "mappa":
      return <MappaArt territories={team?.territories ?? []} />;
    case "richiami":
      return <RichiamiArt />;
    case "appuntamenti":
      return <AppuntamentiArt />;
    case "drive":
      return <DriveArt />;
    case "req":
      return <ReqArt />;
    default:
      return null;
  }
}

const DONE_CIRCLE = (
  <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full shadow-[inset_0_0_0_1.5px_#94a3b8]">
    <span className="h-2 w-2 rounded-full bg-[#1e293b]" />
  </span>
);
const EMPTY_CIRCLE = (
  <span className="h-[18px] w-[18px] shrink-0 rounded-full shadow-[inset_0_0_0_1.5px_#cfcfcf]" />
);

function HomeArt() {
  const agenda = [
    { time: "10:00", color: "#22A55B", text: "Demo con Autoscuola Lago" },
    { time: "11:30", color: "#3B82F6", text: "Post demo con Autoscuola Sole" },
    { time: "16:00", color: "#22A55B", text: "Demo con Autoscuola Riviera" },
  ];
  return (
    <div className="flex flex-col gap-3.5">
      <div className={`w-[360px] ${CARD}`}>
        <span className={CARD_TITLE}>Agenda di oggi</span>
        <div className="mt-2">
          {agenda.map((row, i) => (
            <div key={row.time}>
              <div className="flex items-center gap-3 py-2.5">
                <span className="w-11 text-[13px] font-semibold text-[#6a6a6a]">
                  {row.time}
                </span>
                <span
                  style={{ backgroundColor: row.color }}
                  className="w-[3px] self-stretch rounded-full"
                />
                <span className="text-[14px] text-[#222222]">{row.text}</span>
              </div>
              {i === 0 && (
                <div className="relative my-0.5 h-0">
                  <span className="absolute inset-x-0 -top-px h-0.5 bg-[#e0301e]" />
                  <span className="absolute -top-[5px] -left-1 h-2.5 w-2.5 rounded-full bg-[#e0301e]" />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
      <div className={`w-[360px] ${CARD}`}>
        <span className={CARD_TITLE}>Da fare oggi</span>
        <div className="mt-1.5 text-[14px] text-[#222222]">
          <div className="flex items-center gap-2.5 py-[7px]">
            {DONE_CIRCLE}
            <span className="text-[#8a8a8a] line-through">
              Conferma la demo di domani
            </span>
          </div>
          <div className="flex items-center gap-2.5 py-[7px]">
            {EMPTY_CIRCLE}
            Post demo con Autoscuola Sole
          </div>
          <div className="flex items-center gap-2.5 py-[7px]">
            {EMPTY_CIRCLE}
            Prova in scadenza: Autoscuola Mare
          </div>
        </div>
      </div>
    </div>
  );
}

const CONFETTI = [
  ["8px", "10px", "#3b3fb0"],
  ["6px", "10px", "#9ea2ff"],
  ["6px", "10px", "#ffd66b"],
  ["8px", "4px", "#22A55B"],
  ["8px", "4px", "#F08C3A"],
  ["8px", "4px", "#e0301e"],
  ["6px", "4px", "#ffffff"],
  ["6px", "10px", "#3b3fb0"],
  ["8px", "4px", "#9ea2ff"],
  ["8px", "10px", "#ffd66b"],
  ["8px", "10px", "#22A55B"],
  ["8px", "10px", "#F08C3A"],
  ["8px", "10px", "#e0301e"],
  ["6px", "10px", "#ffffff"],
  ["8px", "10px", "#3b3fb0"],
  ["8px", "4px", "#9ea2ff"],
];

function FocusArt() {
  return (
    <div
      className={`w-[380px] rounded-[28px] bg-[#1c1c1f] p-6 shadow-[inset_0_0_0_2px_#3b3fb0,0_30px_60px_-24px_rgba(0,0,0,0.7)] ${ART}`}
    >
      <span className="block text-[13px] font-medium text-[#a1a1a6]">
        Appuntamenti oggi
      </span>
      <div className="mt-1.5 flex items-baseline gap-2">
        <span className="relative inline-block h-11 w-[26px] text-[44px] leading-none font-bold tracking-[-1.5px] text-[#f4f4f6]">
          {[0, 1, 2, 3].map((n) => (
            <span key={n} className={`nv-ap-n nv-ap-n${n}`}>
              {n}
            </span>
          ))}
        </span>
        <span className="text-[22px] font-semibold text-[#5f5f64]">/ 3</span>
      </div>
      <div className="relative mt-[18px] pr-[30px]">
        <div className="relative h-[76px]">
          <div className="absolute inset-x-0 top-10 h-2 overflow-hidden rounded-full bg-[#2a2a2e]">
            <div className="nv-ap-bar h-full rounded-full bg-[#3b3fb0]" />
          </div>
          {["33%", "66%"].map((left, i) => (
            <span key={left}>
              <span
                style={{ left: `calc(${left} - 5px)` }}
                className="absolute top-[39px] h-2.5 w-2.5 rounded-full bg-[#1c1c1f] shadow-[inset_0_0_0_2px_#5f5f64]"
              />
              <span
                style={{ left: `calc(${left} - 4px)` }}
                className="absolute top-14 text-[11px] font-semibold text-[#8f8f94]"
              >
                {i + 1}
              </span>
            </span>
          ))}
          <div className="nv-ap-car absolute top-[17px] -left-1.5">
            <svg width="44" height="25" viewBox="0 0 52 30" className="block">
              <path
                d="M6 20 L6 15 Q6 12 9 11.5 L16 10.5 L22 4.5 Q24 3 27 3 L35 3 Q38 3 40 5 L45 11 Q49 12 49.5 15 L50 20 Q50 22 48 22 L8 22 Q6 22 6 20 Z"
                fill="#3b3fb0"
              />
              <path
                d="M24.5 6 Q25.5 5.2 27 5.2 L32 5.2 L32 11 L19.5 11 Z"
                fill="#c9cbf5"
              />
              <path
                d="M34.5 5.2 L35.5 5.2 Q37.5 5.2 38.7 6.6 L42.6 11 L34.5 11 Z"
                fill="#c9cbf5"
              />
              <rect
                x="46.5"
                y="13"
                width="3"
                height="2.4"
                rx="1.2"
                fill="#ffd66b"
              />
              <circle cx="15" cy="22" r="5.5" fill="#111111" />
              <circle cx="15" cy="22" r="2.2" fill="#d9d9d9" />
              <circle cx="40" cy="22" r="5.5" fill="#111111" />
              <circle cx="40" cy="22" r="2.2" fill="#d9d9d9" />
            </svg>
          </div>
        </div>
        <svg
          className="nv-ap-flag absolute top-3.5 right-1"
          width="24"
          height="34"
          viewBox="0 0 24 34"
        >
          <rect x="2" y="2" width="2" height="32" rx="1" fill="#dcdcdf" />
          <rect x="4" y="2" width="18" height="12" fill="#f4f4f6" />
          <rect x="4" y="2" width="6" height="4" fill="#111113" />
          <rect x="16" y="2" width="6" height="4" fill="#111113" />
          <rect x="10" y="6" width="6" height="4" fill="#111113" />
          <rect x="4" y="10" width="6" height="4" fill="#111113" />
          <rect x="16" y="10" width="6" height="4" fill="#111113" />
        </svg>
        {CONFETTI.map(([w, h, color], i) => (
          <span
            key={i}
            style={{ width: w, height: h, backgroundColor: color }}
            className={`nv-cf${i} absolute top-[22px] right-3 rounded-[2px] opacity-0`}
          />
        ))}
      </div>
    </div>
  );
}

function ScriptArt() {
  return (
    <div className={`relative w-[380px] ${CARD}`}>
      <svg className="nv-sc-cursor" width="22" height="22" viewBox="0 0 24 24">
        <path
          d="M4 2l15 10l-7 1.5l-3.5 6.5z"
          fill="#111111"
          stroke="#ffffff"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
      <div className="border-b border-[#efefef] pb-3">
        <span className="nv-sc-fade relative inline-block text-[11px] font-semibold tracking-[0.4px]">
          1. BENVENUTO
          <span className="nv-sc-strike" />
        </span>
        <span className="nv-sc-fade relative mt-1 block text-[14px] leading-[1.45]">
          “Buongiorno, <b>Autoscuola Lago</b>? Sono <b>Gabriele</b> di Reglo…”
        </span>
      </div>
      <div className="pt-3">
        <span className="block text-[11px] font-semibold tracking-[0.4px] text-[#6a6a6a]">
          2. UNCINO
        </span>
        <span className="mt-1 block text-[14px] leading-[1.45] text-[#222222]">
          “Vi chiamo perché stiamo scegliendo alcune autoscuole a <b>Lecco</b>…
          qual è l’attività che vi porta via più tempo?”
        </span>
        <span className="mt-3 block min-h-5 border-b-[1.5px] border-[#dddddd] pb-1.5 text-[14px] text-[#222222]">
          <span className="nv-sc-type">Le disdette dell’ultimo minuto</span>
          <span className="nv-sc-caret" />
        </span>
        <span className="mt-3 flex flex-wrap gap-1.5">
          {["Telefonate e segreteria", "Disdette", "Agenda"].map((t) => (
            <span
              key={t}
              className="rounded-full bg-[#f2f2f2] px-2.5 py-1.5 text-[12px] font-semibold text-[#4a4a4a]"
            >
              {t}
            </span>
          ))}
        </span>
      </div>
    </div>
  );
}

/** Punti di esempio (sezione 14): le persone sono quelle vere del team. */
const SAMPLE_POINTS = [700, 550, 450, 300];

function ClassificaArt({ people }: { people: NovitaTeam["people"] }) {
  return (
    <div className={`w-[370px] ${CARD}`}>
      <div className="flex items-baseline justify-between">
        <span className={CARD_TITLE}>Questa settimana</span>
        <span className="text-[12px] text-[#8a8a8a]">Punti</span>
      </div>
      <div className="mt-2.5 flex min-h-[216px] flex-col gap-0.5">
        {people.map((p, i) => (
          <div
            key={p.id}
            className={`flex items-center gap-3 rounded-[14px] px-3 py-2.5 ${i === 0 ? "bg-[#fff7e0]" : ""}`}
          >
            <span
              className={`w-[18px] text-[14px] font-bold ${i === 0 ? "text-[#b8901a]" : "text-[#8a8a8a]"}`}
            >
              {i + 1}
            </span>
            <SalesAvatar person={p} size={34} />
            <span className="flex-1 truncate text-[14px] font-semibold text-[#222222]">
              {p.name}
            </span>
            <span className="text-[14px] font-bold text-[#111111]">
              {SAMPLE_POINTS[i].toLocaleString("it-IT")}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// Gli stati del design, senza No show (c'era già)
const STATI = [
  "da_chiamare",
  "non_risponde",
  "da_richiamare",
  "appuntamento",
  "post_demo",
  "in_prova",
  "contratto_inviato",
  "contratto_firmato",
  "fattura_inviata",
  "cliente",
];
const NEW_STAGES = new Set([
  "post_demo",
  "contratto_inviato",
  "contratto_firmato",
  "fattura_inviata",
  "cliente",
]);

function StatiArt() {
  return (
    <div className={`w-[330px] ${CARD}`}>
      <span className={CARD_TITLE}>Stati della pipeline</span>
      <div className="mt-2">
        {STATI.map((id) => getStage(id)).map((s) => (
          <div
            key={s.id}
            className="flex items-center gap-2.5 py-1.5 text-[14px] text-[#222222]"
          >
            <span
              style={{ backgroundColor: s.color }}
              className="h-[9px] w-[9px] rounded-full"
            />
            <span className="flex-1">{s.label}</span>
            {NEW_STAGES.has(s.id) && <span className={NEW_TAG}>NEW</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

function MappaArt({ territories }: { territories: NovitaTeam["territories"] }) {
  const byRegion = new Map(territories.map((t) => [t.region, t]));
  const owners = [
    ...new Map(territories.map((t) => [t.name, t.color])).entries(),
  ];
  return (
    <div
      className={`relative h-[480px] w-[400px] rounded-[22px] bg-white p-4 shadow-[0_24px_50px_-24px_rgba(0,0,0,0.4)] ${ART}`}
    >
      <svg viewBox={REGION_VIEWBOX} width="368" height="434">
        {Object.entries(REGION_PATHS).map(([region, d]) => {
          const t = byRegion.get(region);
          return (
            <path
              key={region}
              d={d}
              strokeLinejoin="round"
              fill={t ? `${t.color}1f` : "#ffffff"}
              stroke={t ? t.color : "#d6d2c8"}
              strokeWidth={t ? 2.5 : 1.5}
            />
          );
        })}
      </svg>
      {owners.length > 0 && (
        <div className="absolute right-4 bottom-4 rounded-[14px] bg-white px-3 py-2.5 shadow-[inset_0_0_0_1px_#eeeeee]">
          {owners.map(([name, color]) => (
            <span
              key={name}
              className="flex items-center gap-2 py-[3px] text-[12px] text-[#222222]"
            >
              <span
                style={{ boxShadow: `inset 0 0 0 1.5px ${color}` }}
                className="h-[9px] w-3 rounded-[3px]"
              />
              {name}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function RichiamiArt() {
  // Calendario di esempio: il mese parte di martedì, l'11 è il giorno scelto, le domeniche in rosso
  const days = Array.from({ length: 21 }, (_, i) => i);
  return (
    <div className="flex flex-col items-center gap-3.5">
      <div className={`w-[340px] ${CARD}`}>
        <span className={CARD_TITLE}>Prossimo richiamo</span>
        <div className="mt-3 grid grid-cols-2 gap-2 text-[13px] font-semibold">
          <span className="flex h-[38px] items-center justify-center rounded-full bg-[#111111] text-white">
            Titolare
          </span>
          <span className="flex h-[38px] items-center justify-center rounded-full text-[#222222] shadow-[inset_0_0_0_1px_#dddddd]">
            Receptionist
          </span>
        </div>
        <div className="mt-3 grid grid-cols-7 gap-0.5 text-center">
          {["L", "M", "M", "G", "V", "S", "D"].map((d, i) => (
            <span
              key={i}
              className={`py-1 text-[10px] font-semibold ${i === 6 ? "text-[#e0301e]" : "text-[#8a8a8a]"}`}
            >
              {d}
            </span>
          ))}
          {days.map((i) => (
            <span
              key={i}
              className={`mx-auto flex h-7 w-7 items-center justify-center rounded-full text-[12px] ${
                i === 11
                  ? "bg-[#111111] font-bold text-white"
                  : i % 7 === 6
                    ? "text-[#e0301e]"
                    : "text-[#222222]"
              }`}
            >
              {i === 0 ? "" : i}
            </span>
          ))}
        </div>
        <span className="mt-3 flex h-10 items-center justify-center rounded-full bg-[#111111] text-[13px] font-semibold text-white">
          Conferma
        </span>
      </div>
      <span
        className={`flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-[13px] font-semibold text-[#1f7a45] shadow-[0_12px_24px_-18px_rgba(0,0,0,0.3)] ${ART}`}
      >
        <span className="h-2 w-2 rounded-full bg-[#22A55B]" />
        Follow up creato in automatico, 24h prima
      </span>
    </div>
  );
}

function AppuntamentiArt() {
  return (
    <div className={`w-[380px] ${CARD}`}>
      <span className="block text-[18px] font-bold text-[#111111]">
        Fissa l’appuntamento
      </span>
      <span className="mt-3.5 block text-[12px] font-semibold text-[#222222]">
        Tipo di evento
      </span>
      <div className="mt-2 flex gap-1.5 text-[13px] font-semibold">
        <span className="rounded-full bg-[#111111] px-3.5 py-2 text-white">
          Demo
        </span>
        <span className="rounded-full px-3.5 py-2 text-[#222222] shadow-[inset_0_0_0_1px_#dddddd]">
          Post demo
        </span>
        <span className="rounded-full px-3.5 py-2 text-[#222222] shadow-[inset_0_0_0_1px_#dddddd]">
          Personalizzato
        </span>
      </div>
      <div className="mt-3.5 grid grid-cols-2 gap-2 text-[13px] text-[#222222]">
        <span className="rounded-[12px] px-3 py-2.5 shadow-[inset_0_0_0_1px_#dddddd]">
          Gio 10 dic · 15:00
        </span>
        <span className="rounded-[12px] px-3 py-2.5 shadow-[inset_0_0_0_1px_#dddddd]">
          Gio 10 dic · 16:00
        </span>
      </div>
      <div className="mt-3.5 flex items-center gap-2.5 text-[13px] text-[#222222]">
        <span className="flex h-6 w-10 justify-end rounded-full bg-[#3b3fb0] p-[3px]">
          <span className="h-[18px] w-[18px] rounded-full bg-white" />
        </span>
        Crea link Google Meet
      </div>
      <div className="mt-4 flex justify-end">
        <span className="rounded-full bg-[#111111] px-4 py-2.5 text-[13px] font-semibold text-white">
          Crea evento
        </span>
      </div>
    </div>
  );
}

const FOLDER = [
  "M5 4h4l3 3h7a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-11a2 2 0 0 1 2 -2",
];

function DriveArt() {
  const folders = [
    ["Risorse sales", "Condivisa con tutto il team"],
    ["Script e obiezioni", "Aggiornata oggi"],
    ["Presentazioni", "Aggiornata questa settimana"],
  ];
  return (
    <div className={`w-[370px] ${CARD}`}>
      <div className="flex items-center justify-between">
        <span className={CARD_TITLE}>Drive condiviso</span>
        <span className="rounded-full bg-[#ecedfb] px-2.5 py-1 text-[11px] font-semibold text-[#3b3fb0]">
          Team sales
        </span>
      </div>
      <div className="mt-1.5">
        {folders.map(([name, sub]) => (
          <div
            key={name}
            className="flex items-center gap-3 border-b border-[#f2f2f2] py-2.5"
          >
            <span className="flex h-[34px] w-[34px] items-center justify-center rounded-[10px] bg-[#f2f2f2] text-[#6a6a6a]">
              <Icon paths={FOLDER} size={18} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-semibold text-[#222222]">
                {name}
              </span>
              <span className="block text-[12px] text-[#8a8a8a]">{sub}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ReqArt() {
  const done = [
    ["Autoscuola fuori territorio", "Dalla scheda, in Assegnata a"],
    ["Tornare alla Pipeline dove eri", "Dopo aver aperto una scheda"],
  ];
  return (
    <div className={`w-[390px] ${CARD}`}>
      <span className={CARD_TITLE}>Le vostre richieste</span>
      <div className="mt-1">
        {done.map(([title, sub]) => (
          <div
            key={title}
            className="flex items-start gap-3 border-b border-[#f2f2f2] py-3"
          >
            <span className="mt-px">{DONE_CIRCLE}</span>
            <span className="flex-1">
              <span className="block text-[14px] font-semibold text-[#222222]">
                {title}
              </span>
              <span className="mt-0.5 block text-[12.5px] text-[#8a8a8a]">
                {sub}
              </span>
            </span>
            <span className={NEW_TAG}>Fatto</span>
          </div>
        ))}
      </div>
    </div>
  );
}
