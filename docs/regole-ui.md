# Regole UI di Reglo

Valgono per ogni lavoro di UI in questo repo (pagine, componenti, dialog,
stili, animazioni). Leggile prima di iniziare.

> **Blocco condiviso.** Queste regole sono identiche nei design system di
> tutte le repo Reglo: `docs/design-system.md` della web app `reglo/` e
> dell'app `reglo-mobile/`, `docs/regole-ui.md` del CRM `reglo-crm/` e del
> sito `reglo-landing/`. Se ne cambi una, aggiornala in tutti e quattro i file
> nello stesso giro.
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
