# Reglo CRM — Design System

> Fonte di verità per ogni lavoro di UI nel CRM. **Leggilo prima** di scrivere
> codice UI. I valori qui sotto vengono dal codice di oggi
> (`app/globals.css`, `components/sales-ui.tsx`, `components/skeletons.tsx`,
> `lib/constants.ts`). Se cambi un token nel codice, aggiorna questo file.

---

## 0. Regole comuni a tutte le piattaforme Reglo

> **Blocco condiviso.** Queste regole sono identiche nei design system di
> tutte le repo Reglo (web app `reglo/`, app `reglo-mobile/`, CRM
> `reglo-crm/`, sito `reglo-landing/`, sempre in `docs/design-system.md`).
> Se ne cambi una, aggiornala in tutti e quattro i file nello stesso giro.
> Dove una regola più vecchia di questo documento dice altro, vince questo
> blocco.

1. **Premium, mai «AI slop».** La qualità premium viene prima dell'aderenza
   rigida al design system: se un componente esistente produce un risultato
   mediocre, si migliora il componente, non si accetta il risultato.
2. **Bianco e nero.** Sfondo bianco puro (al massimo un bianco appena caldo),
   mai grigi o crema come fondo pagina. Testi e CTA neri. Il colore arriva solo
   da icone 3D colorate e foto.
3. **Niente blu né navy.** I blu scuri diventano nero, gli azzurri grigi
   neutri. Restano solo le tinte già approvate dove portano un dato (es.
   verde/rosa/giallo delle categorie in agenda, stati verde/rosso/ambra).
4. **Niente pillole, tag, badge, eyebrow decorativi**, niente pallini colorati
   con scritte maiuscole, niente chip messi a caso. L'informazione secondaria
   va in righe discrete o nella gerarchia tipografica.
5. **Niente scritte superflue**: niente sottotitoli, didascalie o righe di
   servizio sopra o sotto gli elementi se non sono indispensabili.
6. **Gerarchia a 3 livelli.** Livello 1: UNA sola cosa protagonista per
   schermata, in una card grande, scelta con una scala di priorità. Livello 2:
   al massimo 1–2 card piccole. Livello 3: solo righe, sezioni e tipografia.
   Mai muri di card.
7. **La «vita» si dosa per importanza.** Nessuna pagina asettica, ma più cura,
   3D e vivacità alle schermate chiave, meno alle secondarie. Micro-copy
   caldo, stati vuoti illustrati, piccoli momenti di gioia; mai pacchiano.
8. **Animazioni: niente compare o sparisce di botto.** Ogni cambio di stato,
   card, foglio, banner e lista è animato. Veloci e fluide: **200–300 ms**,
   easing morbido, spring molto smorzate, **nessun overshoot o rimbalzo
   visibile**. Mai animazioni lente.
9. **«Riduci movimento» non spegne niente.** `prefers-reduced-motion` non deve
   spegnere né ridurre animazioni e transizioni. Niente `useReducedMotion` per
   decidere se animare, niente `MotionConfig reducedMotion="user"`, niente
   media query `prefers-reduced-motion` che azzerano o accorciano le
   animazioni.
10. **Caricamenti**: skeleton sobri nello stile del prodotto ovunque ci siano
    dati o immagini. Contenuti e foto entrano con una dissolvenza veloce.
    Immagini in cache, con placeholder.
11. **Raggio coerente di bottoni e CTA** in tutto il prodotto: nel dubbio, la
    CTA più tonda che abbiamo (capsula).
12. **Liste e selezioni pensate per numeri reali** (decine di allievi, tante
    auto, migliaia di autoscuole): ricerca, suggeriti, sezioni. Mai chip o
    segmenti che non scalano.
13. **Mockup di dispositivi** nei materiali: realistici al 100% oppure niente
    cornice. Mai mockup approssimativi.
14. **Una correzione di UI è un principio**: si applica a tutto il prodotto
    (pagine, flussi, dialog, drawer simili), non solo all'esempio segnalato.
15. **L'anteprima di design approvata è la fonte di verità**: l'implementazione
    è identica 1:1 (impaginazione, forme, ombre, spazi, proporzioni,
    animazioni), tranne gli elementi finti del mockup (dati, status bar, testi
    segnaposto).

### 0.1 Regole web (web app, CRM, sito)

- **Responsive e curato anche da telefono**: ogni pagina si controlla a
  **390 px** oltre che da desktop. Sotto `md` la sidebar diventa un drawer;
  niente scroll orizzontale della pagina, target touch ≥ 44 px.

### 0.2 Regole del CRM

- **I file di design approvati sono la fonte di verità** (file `*.dc.html`
  citati nel `CLAUDE.md`: `Main`, `Dettaglio`, `Assegnazioni`,
  `Disponibilita`, `Galleria`, `Novita`, `Calcolatore`…): misure 1:1, mai
  scalate in giù. I file usano `content-box`: padding e bordi si sommano alle
  misure dichiarate.
- Le pagine nascoste (Home, Bacheca, Contratti, Risorse…) usano ancora i token
  vecchi (§1.3): non sono un modello per il lavoro nuovo.

---

## 1. Colori

### 1.1 Palette delle pagine di oggi (bianco e nero)

Valori scritti nei componenti (non ci sono token per questi: si usano gli hex
qui sotto, gli stessi dei file di design).

| Ruolo | Valore |
|---|---|
| Fondo pagina e superfici | `#FFFFFF` |
| Titoli, CTA primaria, focus | `#111111` (hover CTA `#2b2b2b`, premuta `#444444`) |
| Testo | `#222222` |
| Testo secondario | `#6a6a6a` · `#8a8a8a` · placeholder `#9a9a9a` |
| Bordi (sempre come ombra interna da 1px) | `#dddddd` |
| Linee e hover di riga/bottone | `#efefef` · `#f0f0f0` · `#f7f7f7` |
| Binario dei segmentati | `#f5f5f5` |
| Interruttore spento | `#d4d4d4` |
| Rosso (errori, azioni distruttive) | `#c13515` |
| Velo dei dialog | `rgba(17,17,17,0.35)` |

### 1.2 Colori che sono dati

- **Stati della pipeline**: `STAGES` in `lib/constants.ts` è l'unica fonte di
  nomi, colori e ordine (mai le righe `pipeline_stages` del DB). Sono colori
  categorici: qui il colore *è* il dato.
- **Colore del sales**: `users.color` (avatar, calendario, mappa).
- **Calendario**: eventi propri neri con link Meet, viola senza; colleghi nel
  loro `users.color`.

### 1.3 Token vecchi (`app/globals.css`, `@theme inline` e `:root`)

`--primary` e `brand` = `#1a1a2e` (navy), scala `ink-*`, `surface*`,
`--shadow-*` (con ombre in tinta navy), colori `blue`/`violet`/`orange`, link
`.reglo-links` blu. Li usano ancora le pagine nascoste, le primitive shadcn
(`components/ui/`) e parti della mappa. **Non usarli nel lavoro nuovo**
(regola comune 3: niente blu né navy).

---

## 2. Tipografia

- Font: **Geist Sans** + Geist Mono (`--font-geist-sans/-mono`); `globals.css`
  forza Geist su ogni elemento. Geist non ha la «→»: usare `ArrowText`.
- Scala condivisa (Attività, Profilo, Accesso): titolo pagina 28px/700, titoli
  di sezione 17px, testo base 15px.
- Pesi: 600 per bottoni ed etichette forti, 400–500 per il testo. Il 700 resta
  solo dove lo chiede il file di design (titoli pagina).

---

## 3. Forme e misure

| Elemento | Misura |
|---|---|
| Bottoni | capsula alta 44px (`SOLID_BUTTON` nero, `OUTLINE_BUTTON` bianco con bordo interno `#dddddd`) |
| «+» principale | cerchio nero 52px (64px nella Galleria) |
| Bottone tondo con bordo | `ROUND_OUTLINE`; la X dei dialog è `CloseButton` (36px) |
| Campi | `FIELD`: alti 44px (`h-11`), raggio 14px, bordo interno 1px `#dddddd`, a fuoco 1.5px `#111111` |
| Popover e menu | `POPOVER`: bordo interno + ombra `0 16px 40px -16px rgba(0,0,0,.25)` |
| Dialog | raggio 28px, padding 20/28px, sul velo `rgba(17,17,17,.35)` |
| Segmentato | `SegmentedTabs`: binario capsula `#f5f5f5`, cursore bianco con ombra `0 1px 3px rgba(0,0,0,.08)`, voci alte 36px |
| Interruttore | `SwitchTrack`: 44×26, acceso `#111111` |
| Focus visibile | `FOCUS`: contorno 2px `#111111`, offset 2px |
| Larghezza contenuti (Attività, Profilo) | max 720px, padding 28/28/48 |

**Niente ombre su bottoni e campi** (il bordo è un'ombra interna da 1px).
Le ombre esterne stanno solo su popover, menu e dialog.

---

## 4. Componenti

Prima di scrivere un controllo a mano, cerca qui.

| Componente | File | Note |
|---|---|---|
| `Dialog`, `CloseButton` | `components/sales-ui.tsx` | focus trap, Esc, clic fuori; entra in dissolvenza 150ms |
| `SelectMenu` | `components/sales-ui.tsx` | **mai select nativi** |
| `SegmentedTabs` | `components/sales-ui.tsx` | trascinabile |
| `SwitchTrack` | `components/sales-ui.tsx` | interruttore |
| `SalesAvatar`, `shortName` | `components/sales-ui.tsx` | foto o iniziali nel colore del sales |
| `Pending` | `components/sales-ui.tsx` | tre puntini al posto dell'etichetta, che resta e tiene la larghezza |
| `Icon` / `PATHS` | `components/sales-ui.tsx` | icone Tabler, tratto 1,9, monocromatiche |
| `Dot` | `components/sales-ui.tsx` | pallino di colore che è un dato (stato, sales); mai decorativo |
| `DateTimePicker`, `DateTimePopover` | `components/date-time-*.tsx` | **mai date picker nativi** |
| `WeekGridFrame`, `WeekArrows` | `components/week-grid.tsx` | griglia della Disponibilità (anche admin) |
| Skeleton delle pagine | `components/skeletons.tsx` | uno per route, ricalcano il layout vero |
| Primitive shadcn | `components/ui/` | stile vecchio (§1.3): usarle solo dove servono davvero |

---

## 5. Animazioni

- Durate in uso: 120–150ms per hover e colori, 200ms per interruttore e
  cambi di testo, 240ms per la sidebar che si chiude, 350ms per il cursore
  del segmentato, curva `cubic-bezier(0.22, 1, 0.36, 1)` (decelera senza
  rimbalzo).
- Il lavoro nuovo sta in **200–300 ms** (regola comune 8). Già oltre la
  fascia, da accorciare quando si tocca il componente: cursore di
  `SegmentedTabs` (350ms), `.feed-in` dello storico (520ms), velo delle
  Metriche (520ms).
- Si animano `transform` e `opacity` (più colori e ombre interne dei campi).
- **Niente `prefers-reduced-motion`** né `motion-reduce:` (regola comune 9):
  oggi il CRM non ne usa, e deve restare così.

---

## 6. Caricamenti

- Ogni route ha il suo skeleton in `components/skeletons.tsx` (`Skeleton` =
  `animate-pulse` su `bg-muted`), con le forme vere della pagina per non far
  saltare il layout.
- Bottoni che aspettano: `Pending` (puntini), mai un cambio di etichetta.
- Foto della Galleria: dal server con login (`/api/gallery/[id]`), mai da
  `next/image` o da `public/`.

---

## 7. In contrasto con le regole comuni (da allineare quando si tocca)

- **Tag «SOON» (azzurro) e «NEW» (lime) nella sidebar** (`NOTE_COLORS` in
  `components/layout/app-sidebar.tsx`): sono pillole decorative, e il SOON è
  blu (regole comuni 3 e 4).
- **`StageChip`** (`components/ui/stage-chip.tsx`): stato della pipeline a
  pillola (regola comune 4). Nelle pagine nuove lo stato si dice con un
  `Dot` + testo o con la gerarchia tipografica.
- **Link `.reglo-links`** navy e blu, `--primary` navy (§1.3).
- **Animazioni oltre i 300 ms** elencate in §5.
