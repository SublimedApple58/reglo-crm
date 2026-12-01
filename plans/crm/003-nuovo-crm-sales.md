# Nuovo CRM Sales (mockup di Gabriele)

> Approvato l'1/12/2026 con le decisioni D1–D8 come consigliato. Completato l'1/12/2026.

## Cosa è stato fatto

| Fase | Pagina | Commit | Migrazione |
|---|---|---|---|
| 0 | Regole sulle migrazioni, colori e foto dei sales | `bf0ad9c` | nessuna (4 righe di `users` aggiornate) |
| 1 | Pipeline | `ef0851d` | `0014_add_da_richiamare_stage.sql` |
| 2 | Scheda autoscuola | `24d3cae` | nessuna |
| 3 | Assegnazioni | `dac6041` | `0015_region_assignments.sql` |
| 4 | Disponibilità | `2c2e3d4` | `0016_availability.sql` |
| 5 | Disponibilità team | `298881a` | nessuna |
| 6 | The Office Gallery | vedi git log | `0017_gallery.sql` |

Le regole di ogni pagina sono in `CLAUDE.md`.

## Cambiamenti rispetto al piano

- Il DB del CRM è quello di **produzione, condiviso con la web app Reglo**. Anche `lib/db/seed.ts` è vietato: cancella i dati.
- Backup con `pg_dump` completo (nessun accesso alle API Neon), fuori da git. Contiene anche i dati dei clienti. Prove su un Postgres locale con le sole tabelle del CRM, senza i token Google.
- Follow-up: corretti l'orario nello storico e gli eventi che Google rifiutava (la fine veniva prima dell'inizio). Nessun dato modificato: vedi `lib/rome-time.ts`.
- La scheda mandava al browser anche la password cifrata del sales assegnato: corretto.
- Le caselle di Assegnazioni seguono la data di creazione degli utenti, così non cambiano posto.
- `gallery_items` usa `ON DELETE SET NULL`, quindi l'eliminazione di un utente non richiede altro codice.
- In Galleria, dopo aver tolto una polaroid si può annullare.

## Ancora da decidere

- Regola «In attesa → follow-up obbligatorio, card segnata dopo 7 giorni»: non fatta, in attesa di Tiziano.

---

# Piano originale

Ho letto `ISTRUZIONI.md`, i 7 mockup e il codice del CRM: ecco il piano. **Non ho scritto codice e non mi sono collegato né al DB né a R2** (lo spazio dove il CRM salva già i file).

## ⚠️ Non lanciare `migrate.ts`

`CLAUDE.md` dice di usarlo, ma **riesegue ogni volta tutte le vecchie migrazioni**. Stando al codice (non l'ho eseguito), su un DB con i dati attuali:

- sposterebbe **tutte le autoscuole «In attesa» in «Nuove features»**, senza un modo per distinguerle dopo;
- rimetterebbe **a tutti la foto della papera**.

Applicherei quindi **solo il nuovo file SQL di ogni fase**. Nella Fase 0 correggo anche `CLAUDE.md`.

---

# Piano a fasi

## Fase 0: preparazione (nessuna pagina nuova)

- **Controllo del DB in sola lettura:** stati, regioni con più sales, province non riconosciute, ruoli, colori e foto.
- **Accesso:** `.env.local` contiene già le credenziali di DB e R2. Non le ho usate e non so se puntano alla produzione: **mi serve il tuo ok (D1)**.
- **Backup e prove:** prima della prima scrittura serve un backup Neon. Per provare salvataggi e migrazioni consiglio una **copia del DB (branch Neon)**: la crei tu e metti l'URL in un file env locale. Senza copia posso solo simulare le risposte. La copia non comprende R2: anche per provare le foto serve uno spazio separato.
- **Colori e foto dei sales:** aggiornerei `users.color` per i 4 sales, dopo aver salvato i valori attuali. Cambiano anche i colori dei colleghi nel Calendario. Userei le foto del pacchetto **solo per chi non ha una foto o ha la papera**. Sono modifiche a dati esistenti, non aggiunte: **serve il tuo ok (D2)**.

## Fase 1: Pipeline

- **C'è già:** colonne, trascinamento tra stati, ricerca, filtri, legenda, nuova opportunità, motivo obbligatorio per «Non chiuso», caricamento graduale e 12 stati.
- **Cambia:**
  - grafica 1:1, foto dei sales, ricerca anche per telefono e menu non nativi;
  - i sales continuano a vedere solo le proprie autoscuole. Anche il contatore nella sidebar conterà solo quelle: oggi mostra il totale a tutti.
- **Stato nuovo:** **«Da richiamare» non esiste nel CRM.**
- **DB:** un solo `INSERT` in `pipeline_stages`, **prima del deploy**. Nomi, colori e ordine verranno dal codice, senza modificare le righe esistenti.
- **Effetto sulla Mappa:** la mappa Google resta la stessa, ma **i marker prendono i nuovi colori degli stati**. Altrimenti non corrisponderebbero alla legenda.
- **Esclusa:** la regola «In attesa», quindi niente follow-up obbligatorio né card segnata dopo 7 giorni.

## Fase 2: Scheda autoscuola

- **C'è già:** stati, attività, contatti, setter e closer, follow-up, interessi, sedi collegate, meeting su Google Calendar ed eliminazione.
- **Cambia:**
  - grafica 1:1, selettore trascinabile, invio da tastiera e animazione dello storico;
  - contatti modificabili nella colonna destra;
  - menu, date e orari non nativi.
- **Storico:** oggi salva solo lo stato di arrivo. I nuovi cambi saranno «Da chiamare → Email», compresi quelli automatici. Per i vecchi ricavo la partenza dal cambio precedente solo se i dati sono coerenti; altrimenti mostro solo l'arrivo.
- **Regole che restano:**
  - il follow-up crea l'evento su Google (se collegato) e sposta l'autoscuola in «Follow up»;
  - «Non chiuso» richiede il motivo;
  - Task mantiene la scadenza, che nel mockup manca;
  - «Assegnata a», «Unisci sedi» ed «Elimina» restano solo per gli admin. Per «Elimina» aggiungo il controllo sul server, che oggi manca.
- **Da verificare:** il salvataggio dell'orario del follow-up, perché il server potrebbe interpretarlo in UTC. «Nessuno dei sales» sembra incompatibile con i vincoli del DB; nel mockup non c'è e lo tolgo.
- **DB:** nessuna migrazione.

## Fase 3: Assegnazioni (admin)

- **C'è già:** la tabella regione → sales, **`sales_territories`**, e l'assegnazione automatica delle nuove autoscuole. **Non serve una tabella nuova.**
- **Cambia:**
  - caselle, finestra delle regioni, mappa SVG, elenco e dettaglio con ricerca;
  - oggi assegnare una regione sposta **solo le autoscuole libere**. Con la nuova regola passano **tutte** al nuovo sales, comprese quelle clienti o assegnate a mano;
  - con la × la regione diventa libera e, come oggi, tornano «Da assegnare» solo le autoscuole di quel sales;
  - i numeri si basano sul **sales realmente assegnato a ogni autoscuola**, come il contatore nella sidebar;
  - regione e autoscuole si aggiornano insieme: o tutto o niente. Aggiungo i controlli admin sul server, che oggi mancano.
- **DB:**
  - indice unico su `sales_territories(region)`, per avere un solo sales per regione. **Se ci sono doppioni mi fermo: decidete voi chi tenere**;
  - tabella **`region_assignment_log`**: regione, sales precedente e nuovo, assegnazione precedente di ogni autoscuola, autore e data. Serve per poter ripristinare un passaggio sbagliato.
- **Non c'è più nel mockup:** la riassegnazione singola, in blocco o per provincia e la pagina del singolo sales (D5). Il codice resta recuperabile.

## Fase 4: Disponibilità

- **C'è già:** niente, è tutta nuova. Aggiungo la voce dopo Calendario.
- **DB:** due tabelle. Le settimane sono indicate dal lunedì (ora di Roma), le 120 fasce da un numero da 0 a 119.

| Tabella | Colonne | Chiave |
|---|---|---|
| **`availability_recurring`** | `user_id`, `from_week`, `slots integer[]`, date di creazione e modifica | utente + settimana di inizio |
| **`availability_weeks`** (eccezioni) | `user_id`, `week`, `slots integer[]`, date di creazione e modifica | utente + settimana |

- **Quale vale:** l'eccezione di quella settimana, se c'è; altrimenti l'ultima ripetizione già iniziata.
- **Modifiche:** una nuova ripetizione sostituisce solo quelle future. **Le settimane passate non cambiano** e le eccezioni delle altre settimane restano. Passando a «Ogni settimana» si toglie solo l'eccezione della settimana aperta.
- **Permessi:** ognuno modifica solo le proprie disponibilità, con controllo sul server.

## Fase 5: Disponibilità team (admin)

- **C'è già:** niente. Usa le tabelle della Fase 4 in sola lettura e **non richiede migrazioni**.
- **Chi compare:** gli utenti attivi con ruolo `sales` o `both`, tranne l'admin collegato. In caso di omonimi aggiungo l'iniziale del cognome.
- **Accesso:** voce in ADMIN e controllo admin anche sul server.

## Fase 6: The Office Gallery

- **C'è già:** solo il collegamento a R2. Pagina e tabella sono nuove; la voce va dopo Calcolatore.
- **DB:** tabella **`gallery_items`** con `id`, `image_key` (vuota se manca la foto), `caption`, `position`, `created_by`, `created_at`, `updated_at`, `removed_at` e `removed_by`.
- **Foto:** **su R2, nella cartella `gallery/`**, tramite una route nuova **accessibile solo dopo il login**. Non uso quella attuale delle immagini né `public/`, perché si aprono anche senza login.
- **Caricamento:** riduco la foto nel browser (lato lungo massimo 1600px), perché Vercel accetta richieste fino a 4,5 MB. Tipo e dimensione vengono controllati anche sul server. Se il browser non legge una foto HEIC, compare un errore chiaro.
- **Togliere o sostituire:** la × nasconde la polaroid e la sostituzione usa un nuovo file. **Non cancello nessuna foto da R2.**
- **Uso:** tutto il team può modificare la galleria. Si riordina anche da touch e le didascalie si salvano all'uscita dal campo.
- **Foto iniziali:** il mockup ha 11 polaroid: **9 con foto e didascalia e 2 vuote**. `03.jpg` e `04.jpg` non sono usate (D7). Le 9 foto usate le carico una sola volta, con uno script che non crea doppioni.

**Per le Fasi 4 e 6** aggiorno anche l'eliminazione utenti, così i nuovi collegamenti non la bloccano.

---

## Rilascio: una pagina alla volta

**Ordine:** 0 → Pipeline → Scheda → Assegnazioni → Disponibilità → Disponibilità team → Gallery. «Da richiamare» serve già nella Pipeline; la pagina Team dipende da Disponibilità.

Per ogni pagina:

1. Faccio il branch da `origin/master`, poi typecheck, lint e confronto delle misure 1:1. Le parti dinamiche le provo sulla copia del DB, se c'è.
2. Se serve, applico **solo il nuovo SQL** e lo verifico **prima** del deploy.
3. Faccio merge e push, poi verifico che il deploy sia READY e servito da `sales.reglo.it`.
4. Ti mando HIRO_SHOT affiancati, report e riga LIVE, poi passo alla pagina successiva. **Se una verifica fallisce, mi fermo.**

**Sidebar:** resta quella attuale, con lo stato nel cookie. Ogni voce nuova compare **insieme alla sua pagina**. L'ordine finale è: Pipeline, Mappa territorio, Metriche, Calendario, **Disponibilità**, Attività, Calcolatore, **The Office Gallery**. In ADMIN: Assegnazioni, **Disponibilità team**.

**Telefono:** i mockup sono solo desktop, quindi adatto la disposizione senza rimpicciolire la pagina.

**Se qualcosa va storto:** torno al deploy precedente e lascio tabelle e dati nuovi. Dopo la Fase 1 c'è un limite: il vecchio codice non mostra la colonna «Da richiamare», quindi prima di tornare indietro decidiamo come gestire le autoscuole in quello stato. Il deploy precedente non annulla nemmeno i passaggi di regione: per quelli serve il log.

---

## Decisioni da confermare

| | Domanda | Cosa consiglio |
|---|---|---|
| **D1** | Posso usare le credenziali in `.env.local`? | **Sì, per la sola lettura** in Fase 0, dopo aver verificato a quale DB puntano. Con backup e obiettivo confermato, **autorizza anche** le migrazioni additive e il caricamento iniziale su R2 e DB. In alternativa li esegui tu. |
| **D2** | Aggiorno colori e foto dei sales? | **Sì**, con i limiti della Fase 0. |
| **D3** | Nella Pipeline tengo ciò che il mockup non mostra? | **Sì:** trascinamento, filtri Regione, Provincia e «Non assegnate», giorni di prova e simbolo del gruppo, nello stesso stile. |
| **D4** | Nella scheda il mockup non mostra **Informazioni** (15 campi), **Documenti**, **Note**, data di inizio prova, motivo di «Non chiuso» e modifica delle attività. Li tengo? | **Sì:** le sezioni e i dati mancanti nel menu ⋯, la modifica direttamente sull'attività. Altrimenti quei dati non sarebbero più raggiungibili dalla scheda. |
| **D5** | Assegnazioni solo per regione? E chi ha una casella? | **Sì, come nel mockup.** Casella per tutti i `sales` attivi; per i `both` attivi solo se hanno già regioni o autoscuole. |
| **D6** | Chiedo conferma quando cambia il sales di una regione o la si libera? | **Sì**, indicando quante autoscuole cambiano: un clic può spostarne centinaia. **Nel mockup non c'è.** |
| **D7** | Cosa faccio con `03.jpg` e `04.jpg`? | **Non le pubblico** e lascio le 2 polaroid vuote, come nel mockup. |
| **D8** | Le settimane passate di Disponibilità sono modificabili? | **No, sola lettura**: così lo storico non cambia. Il mockup invece le lascia modificare. |

Le scelte su cui sentire Gabriele sono soprattutto **D3–D8**.

**Per partire:** se i consigli vanno bene, rispondi **«ok al piano, D1–D8 come consigliato»**; altrimenti indicami solo cosa cambiare. Dimmi anche **chi fa il backup Neon** e **se prepari la copia del DB e lo spazio R2 di prova**. Con l'ok parto dalla Fase 0. Se il controllo trova doppioni o province non riconosciute, te lo segnalo prima di qualsiasi scrittura.

## Documentazione

- `CLAUDE.md` e schema mi hanno aiutato a trovare pagine, tabelle e azioni. `CLAUDE.md` però **presenta `migrate.ts` come sicuro**: è la correzione più urgente.
- Mancano la regola attuale di assegnazione delle regioni e il fatto che le immagini dell'editor si aprono senza login.
- Aggiornerò `CLAUDE.md` a ogni fase, comprese le parti ancora aperte (colori navy e giorni interi del Calendario). A lavoro finito salverò il piano in `plans/crm/`.

## Aggiornamento dell'1/12/2026 (secondo pacchetto di Gabriele)

Fatto, un gruppo per volta, sempre su `master`:

1. **Scheda, tipi di evento, sidebar, Disponibilità:** cestino (solo admin, con conferma) al posto del menu ⋯; tipi Demo, Onboarding, Personalizzato, Follow up (il tipo non è salvato nel DB, quindi gli eventi esistenti non cambiano); NEW grigio anche su Disponibilità e Galleria («The Office Gallery» non entra: 116px su 113); totale ore sotto il calendario. Informazioni, Documenti, Note, prova e motivo di «Non chiuso» non si aprono più dalla scheda: codice e dati restano.
2. **Calcolatore** nuovo, con il test dell'esempio di controllo (`pnpm test`).
3. **Popup Novità** con `0018_novita_seen.sql` (una colonna facoltativa su `users`), applicata dopo un backup.

### Correzioni di Gabriele dopo il secondo aggiornamento (1/12/2026)

- Scheda: accanto al cestino torna il menu ⋯, solo con «Periodo di prova» e «Perché non ha chiuso», con stile, condizioni e permessi di prima (tutti i ruoli). Se nessuna delle due voci si applica, il pulsante non c'è. Informazioni, Documenti e Note restano fuori.
- Sidebar: NEW torna lime (`#d9f99d` / `#3f6212`); SOON resta blu.
