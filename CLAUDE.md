# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

**OBBLIGATORIO prima di ogni lavoro di UI: leggere `docs/regole-ui.md`** (regole UI comuni a tutte le piattaforme Reglo).

## Commands

```bash
pnpm dev              # Start dev server
pnpm build            # Production build, Turbopack like Vercel: run it before every deploy (`next build --webpack` passes things Vercel rejects, e.g. a Tailwind arbitrary background-image class with a URL: put background images in `style`. Tailwind also scans this file, so never write class-like examples here)
pnpm lint             # ESLint
npx tsc --noEmit      # Type-check without emitting
pnpm test             # Unit tests (node:test via tsx, lib/*.test.ts)
# NEVER run lib/db/seed.ts (deletes users, autoscuole, activities… from the production DB)
# NEVER run lib/db/migrate.ts (see «Database migration workflow»)
npx tsx scripts/<script>.ts     # One-off data scripts: they write to PRODUCTION, never run them without explicit approval
```

The only automated test is the calculator one (`lib/calcolatore.test.ts`). Verification = `npx tsc --noEmit` + `pnpm lint` + `pnpm test` + manual testing. `pnpm lint` already fails on the hidden pages (e.g. `risorse-client.tsx`): lint the files you change.

### Database migration workflow

**NEVER run `lib/db/migrate.ts`.** It keeps no record of what was applied and re-executes every file in `drizzle/`, including old data migrations: on today's data `0005_update_pipeline_stages.sql` would move every «In attesa» autoscuola to «Nuove features» (not recoverable without a backup) and `0003_add_users_avatar.sql` would reset everyone's photo. **NEVER run `lib/db/seed.ts` either:** it starts by deleting users, autoscuole, activities, documents, commissions, news, resources and stages. Don't use `drizzle-kit push`.

**The database is the production one and is shared with the Reglo web app** (`../reglo`, Prisma; same Neon host and `public` schema, real customer data). `.env.local` points to it: there is no separate CRM database. Only touch the CRM tables listed in `lib/db/schema.ts` (lowercase snake_case); never the web app ones (PascalCase, `_prisma_migrations`).

1. Edit `lib/db/schema.ts`
2. Write **one new** additive, idempotent file in `drizzle/` with the next number (no drops, no rewrites of existing rows). The `drizzle/meta` snapshots stop at 0005, so `drizzle-kit generate` output can't be trusted: write the SQL by hand
3. Back up first, and rehearse on a local copy
4. Apply **only that file**, before deploying the code that needs it: `psql "<unpooled url>" -X --single-transaction -v ON_ERROR_STOP=1 -f drizzle/<new file>.sql`, then check the result

### Environment variables (`.env.local`)

`DATABASE_URL`, `RESEND_API_KEY` + `BOOKING_EMAIL_FROM` (booking emails, optional), `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`, `NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID` (optional — falls back to Google's `DEMO_MAP_ID` for AdvancedMarker support; set a real cloud-registered Map ID in production)

## Architecture

**Reglo CRM** — Sales CRM for the Reglo commercial team, domain-specific to Italian driving schools ("autoscuole"). All UI copy, routes, and business terminology are in Italian.

Note: `README.md` is stale create-next-app boilerplate — ignore it.

### Stack

- **Next.js 16** (App Router) + **React 19** + **TypeScript 5**
- **Drizzle ORM** on **Neon PostgreSQL** (serverless HTTP driver)
- **next-auth v5 beta** (JWT sessions, Google OAuth + Credentials)
- **Tailwind CSS v4** + **shadcn/ui v4** (style `base-nova`) + custom design tokens
- **pnpm** as package manager

### Path alias

`@/*` maps to the project root (e.g. `@/lib/db`, `@/components/ui`).

### Data flow pattern

Every route follows the same pattern:
1. `app/(dashboard)/<route>/page.tsx` — async Server Component, calls server actions to fetch data
2. `components/pages/<route>-client.tsx` — Client Component, receives all data as props

Naming deviations: root `/` (Home) → `home-client.tsx`, `/pipeline/mappa` → `map-client.tsx`, and all admin page clients live in the `components/pages/admin/` subfolder (e.g. `/admin/assegnazioni/[salesId]` → `admin/sales-detail-client.tsx`).

There is no client-side data fetching library (no SWR/React Query). Mutations use server actions called from client components via `useTransition`, followed by `router.refresh()` or `revalidatePath()`. Exception: `AppSidebar` fetches its badge counts (pipeline, unassigned, Google tasks) by calling server actions on mount.

### Key directories

| Path | Purpose |
|---|---|
| `lib/actions/` | All server actions (`"use server"` files): `autoscuole`, `calendar`, `availability`, `contracts`, `gallery`, `novita`, `data` (dashboard aggregates/counts), `documents`, `link-preview`, `users` |
| `lib/db/schema.ts` | All Drizzle table definitions |
| `lib/auth.ts` / `lib/auth.config.ts` | Full NextAuth config / edge-safe subset used by `proxy.ts` |
| `lib/google/client.ts` | Google Calendar/Tasks API clients with token auto-refresh |
| `lib/storage/r2.ts` | Cloudflare R2 (S3-compatible) file upload/download helpers |
| `lib/constants.ts` | Pipeline stages, roles, regions/provinces, resource/news categories, commission tiers, calendar event presets, per-sales colors |
| `components/pages/` | One client component per page (admin pages under `admin/`) |
| `components/ui/` | shadcn/ui primitives + custom components |
| `drizzle/` | SQL migration files |
| `scripts/` | One-off data migration scripts (run with `npx tsx`) |
| `plans/crm/` | Architecture decision documents |

### Navigation & removed sections (30/11/2026)

- Landing page is the **Home** `/` (sign-in, `proxy.ts` and the hidden pages' redirects in `next.config.ts` go there).
- **Home** (specs section 9, `Home.dc.html`; `components/pages/home-client.tsx`, data `lib/actions/home.ts` `getHomeData`, pure rules `lib/home.ts`, tested in `lib/home.test.ts`). Only the viewer's own autoscuole (`assigned_to`). Greeting + «N demo in calendario e N cose da fare»; card «Prendi appuntamenti» with the Focus queue counts (richiami a orario today, No show, Da richiamare, Non risponde, Da chiamare) and «Entra in Focus» (link to `/focus`); «Agenda di oggi» = today's timed Google events of the viewer without the auto follow-ups, colored bar by type (`crmKind`, or title «Demo …» / «Post demo …»), red now-line, «In corso» / «Tra N min»; «Da fare oggi» groups: Conferma le demo di domani (today's auto follow-ups, `crmAutoscuola`), Post demo (every autoscuola in `post_demo`, last hand-written note, since when), Prove in scadenza (`in_prova` within `TRIAL_SOON_DAYS` = 7 or expired). The «fatto» circles (#94a3b8 ring, #1e293b dot, text struck through) are per day and per user, in table `home_done` (`setHomeDone`, `drizzle/0022`). The old dashboard Home was replaced.
- **Focus** (`/focus`, specs section 10, `Focus.dc.html`): full screen, no sidebar (`app/(focus)/`), `components/pages/focus-client.tsx`, actions `lib/actions/focus.ts`, pure rules `lib/focus.ts` (tested in `lib/focus.test.ts`), sounds `lib/focus-sound.ts`. Queue = own autoscuole: late callbacks, timed callbacks (enter 15 min before), no_show, da_richiamare (titolare, then receptionist), non_risponde, da_chiamare; limited to the day's call target («Aggiungi altre» loads 10 more). Outcomes and points (`OUTCOMES`): Appuntamento +50 (only after a Demo is created via `MeetingDialog`), Da richiamare +10 (`CallbackDialog`), Non risponde 0, Non interessato −5 (Gabriele, 9/12/2026). `recordOutcome` writes an activity «Chiamata in Focus: …» (system row in the scheda) and a `focus_outcomes` row. Theme (dark default) and «Non disturbare» in `user_settings`; the theme class `fx-theme-dark`/`fx-theme-light` goes on `<html>` so portal dialogs follow it: shared components use `var(--c-<hex>)` colors defined in `app/globals.css`. Targets come from the Calcolatore goal/days saved in `user_settings` (`getCalcSettings`/`saveCalcSettings`, autosave 800 ms; default 580).
- **Classifica** (`/classifica`, `Classifica.dc.html`): `components/pages/classifica-client.tsx`, `getLeaderboard(monday?)`, ranked by points (Gabriele), week via `?settimana=YYYY-MM-DD`, podium, a day is «completed» when that day's appointments reach the Calcolatore daily target. Empty state «Inizia con Focus».
- Sidebar (specs section 12, `Sidebar.dc.html`): Home, Pipeline, Calendario, Attività, Classifica, Disponibilità, Calcolatore, Drive, Galleria (lime "NEW" tag only on Home and Classifica; tag colors are `NOTE_COLORS` in `app-sidebar.tsx`). Drive is an external link (`external: true`, new tab, small arrow) to the team shared Drive (`DRIVE_URL`). Metriche (disabled «SOON») was removed from the menu; Admin: Assegnazioni, Disponibilità team. Profilo is reachable only from the account menu (three dots, bottom of the sidebar; hidden while collapsed, when the avatar itself links to `/profilo`). Sizes are its design file's, 1:1. It collapses from 248px to a 72px icon rail (desktop only; the mobile drawer is always expanded); the state lives in the `crm_sidebar` cookie, read server-side in `app/(dashboard)/layout.tsx`.
- Removed from navigation but still in the code (routes redirect to the Home, tables and data untouched): Bacheca/Gestione news, Gestione sales, Contratti, Commissioni/Metriche page, Risorse, Gestione risorse, Gestione home. To restore one: drop its redirect in `next.config.ts` and re-add the sidebar item.
- The «Contratto» section of the autoscuola page is not shown: it is kept in `components/pages/contratto-tab.tsx` (its header explains how to restore it).
- Pipeline (`components/pages/pipeline-client.tsx`): design file 1:1 (`Main.dc.html`). Extra on purpose: drag between stages, Regione/Provincia/«Non assegnate» filters, trial days and group icon on cards. Sales only see (and the sidebar only counts) their own autoscuole. All rows are loaded once and filtered in the browser; filters go to the URL with `history.replaceState`, never `router.replace` (it would reload ~4,000 rows per keystroke). **`autoscuole.town` often holds the street, the real town is inside `address`**: search must use both. `createAutoscuola` rejects province codes not in `PROVINCE_NAMES`. The rule «In attesa → mandatory follow-up, card flagged after 7 days» is on hold until Tiziano decides.
- Scheda autoscuola (`components/pages/autoscuola-client.tsx`, dialogs in `autoscuola-dialogs.tsx`): design file 1:1 (`Dettaglio.dc.html`). Deleting is a trash button (admin-only, with confirmation). Next to it, the ⋯ menu has only «Periodo di prova» (stage `in_prova` or a trial date) and «Perché non ha chiuso» (stage `non_chiuso` with a reason), for every role; with neither, the button is hidden. The «Interessi» section (quiz, rinnovi) was removed (Gabriele, 9/12/2026; columns `interesse_quiz`/`interesse_rinnovo` untouched). Informazioni, Documenti and Note are no longer reachable: the dialogs are kept in `autoscuola-dialogs.tsx`, data untouched. On phones the stage label is truncated when the buttons don't fit. Not in the file but kept: activities can be edited; tasks have a due date. «Assegnata a», «Unisci sedi» (`saveGroup`) and «Elimina» are admin-only (on the server too). «Assegnata a» is a menu of active sales (`assignAutoscuola`, history row «Assegnazione cambiata»): any sales, also out of territory; only that autoscuola changes, and the hint under it says «Segue la …, come da territorio…» or «Fuori territorio: la … è di …, solo questa autoscuola va a …» (`getTerritoryOf`). History rows written by the CRM (stage, assignment, callback) can't be edited. «Nuovo meeting» has no Autoscuola field. Two views (draggable `SegmentedTabs`, next to the stage menu and as tall, 52px; own row on phones, Gabriele): **Script** (default) and **Storico** (composer + history). From 1100px wide the page is as tall as the screen: header and right column stay still, only the Script/Storico area scrolls, with a fade at its top (Gabriele, 9/12/2026).
- **Sedi unite** («Unisci sedi», `lib/groups.ts`, Gabriele 9/12/2026): a group is one customer. Stage, assignee, callback, trial, recontact month and lost reason are shared: every writer updates all ids from `groupIdsOf` (history row only on the sede it was done from); joining or changing the primary copies the primary's values to the others (`alignGroup`); after a region change the others follow the primary's assignee. Pipeline, map, Focus, Home and sidebar counts show only the primary (`visibleSede`), the card says «N sedi»; the scheda's history shows the activities of every sede.
- **Call script** (specs section 8, `Script.dc.html`): texts and rules in `lib/script.ts` (pure, tested in `lib/script.test.ts`: placeholders, «frase della segretaria» `toSecondPlural`, history lines), UI `components/call-script.tsx` (also for Focus), actions `lib/actions/script.ts`. State per autoscuola (struck-through steps, notes, chosen problem, default «Altro») in table `script_notes` (`drizzle/0021`), saved 700 ms after the last change. `saveScript` keeps **one** history row «Chiamata con lo script» (type `call`, not editable) with the notes, created at the first note and removed if they go back to empty; `deleteAutoscuola` deletes the script row too. Placeholders: [autoscuola] = name, [nome del venditore] = first name of who is looking, [città] = town from the address, [nome del titolare] = first word of `owner`; [giorno] and [ora] stay violet. Stage changes are stored as «Da chiamare → Email» (`stageChangeText`); older rows only had the target id, so the client derives the origin from the previous change and never invents it. **Never pass a whole `users` row to a client component: it contains the password hash** (pick `id`, `name`, `color`, `avatar`).
- Assegnazioni (`/admin/assegnazioni`, `components/pages/admin/assegnazioni-client.tsx`, map shapes in `lib/region-paths.ts`): design file 1:1 (`Assegnazioni.dc.html`) plus a confirmation step. **One sales per region** (unique index on `sales_territories.region`). `setRegionOwner(region, userId | null)` is the only way to change it: one SQL statement updates region, autoscuole and `region_assignment_log` together. Assigning moves the autoscuole of the previous sales and the unassigned ones (clients included); **out-of-territory ones stay with whoever follows them** (Gabriele, 9/12/2026); freeing it only unassigns the ones of its sales. «Fuori territorio» section at the bottom (`getOutOfTerritory`: assigned to someone other than the region's sales, derived, no extra table; «Riporta a …» / «Rimetti in regione» = `returnToTerritory`). New autoscuole get the sales of their region (`createAutoscuola`). Numbers are based on `autoscuole.assigned_to`. Cards: active `sales`, plus `both`/inactive users that already have regions or autoscuole. After changing counts without navigating, dispatch `COUNTS_EVENT` to refresh the sidebar. The old per-sales page redirects here (code kept).
- Undo a region change (admin decision, back up first; run both in one transaction, replace `:id` with the log row): `UPDATE autoscuole a SET assigned_to = e.value FROM region_assignment_log l, jsonb_each_text(l.previous) e WHERE l.id = :id AND a.id = e.key AND a.assigned_to IS NOT DISTINCT FROM l.to_user_id;` then put `from_user_id` back in `sales_territories` for that region (or delete the row if it was null). The last condition skips autoscuole reassigned since then.
- Disponibilità (`/disponibilita`, `components/pages/disponibilita-client.tsx`, shared grid in `components/week-grid.tsx`): design file 1:1 (`Disponibilita.dc.html`), everyone edits only their own; the week total is below the grid, never in the top bar. **All rules live in `lib/availability.ts`** (pure, also used by the server). Weeks are Italian Mondays (`YYYY-MM-DD`); a slot is `day * 24 + position` (0–119, 30 minutes from 8:00). `availability_recurring` = valid from `from_week` until the next one starts; `availability_weeks` = exception for one week, it wins. Changing the repetition from a week replaces the later ones but keeps the earlier ones and every other exception. **Past weeks are read-only and never change**: `saveMyAvailability` only replaces rows from the current week on, in one transaction (`db.batch`), and rejects anything else.
- **Prenotazione online** (Gabriele, 9/12/2026; regole pure in `lib/booking.ts`, tested in `lib/booking.test.ts`; server `lib/booking-server.ts`; actions `lib/actions/booking.ts`; UI `components/pages/prenota-client.tsx`). Public pages, no login (`proxy.ts` lets `/prenota` through): `/prenota/<nome>` = personal link (slug = first name, or name-surname with a namesake, `bookingSlug`), `/prenota` = team page: Aurora and Gabriele Torta (`TEAM_SLUGS`), their free times merged, the prospect doesn't choose who (the server picks whoever is free, preferring who already follows the autoscuola, else at random). Layout copied 1:1 from Gabriele's Cal.com screenshot (columns 280/480/280, logo and team photos overlapped, «Reglo Srl», title «Analisi Strategica Autoscuola», duration 30/45/60, 12h/24 ore). Three views like Cal.com, desktop only (phones always get Mese), in `?vista=`: Mese (card), `settimana` (hour grid 8–20, hatched where not bookable, hover shows the time), `colonne` (one column of times per day). The form step copies Cal.com's form too (phone with +39, «Aggiungi ospiti»: up to 5 emails invited to the demo), and «Reglo Srl®» sits under the card like «Cal.com». «Qualsiasi orario» shows every half hour Mon–Fri 8–20 (`anySlots`): a time outside the free ones becomes a **request** (no invite to the prospect; autoscuola to Da richiamare with the callback now, tentative event without guests on the sales calendar, email «Richiesta di demo»). Only users with Google connected can be booked. Free times = Disponibilità minus Google freebusy, Demo of 30/45/60 minutes (default 45) on 30-minute starts, at least 3 hours notice, current week plus 2. The time is checked again on confirm. Booking: finds the autoscuola by email or phone (else creates it in `appuntamento`, assigned to the chosen sales), Google event on the sales calendar with Meet, the prospect as guest and `sendUpdates: "all"` (Google invite), `crmKind: demo` + `crmBooking`, automatic follow up (`lib/google/follow-up-events.ts`, shared with `createCalendarEvent`), meeting activity whose body starts with `BOOKING_MARK`, stage to Appuntamento only from earlier stages (`MOVABLE`). Emails to the prospect (`lib/email.ts`, Resend, env `RESEND_API_KEY` and `BOOKING_EMAIL_FROM`; without the key nothing is sent): confirmation right away, reminder the day before from the daily cron `app/api/cron/promemoria-prenotazioni` (16:00 UTC). The personal link with «Copia link» is on the Disponibilità page. No reschedule/cancel page yet: the prospect replies to the email or the Google invite.
- Disponibilità team (`/admin/disponibilita-team`, `components/pages/admin/disponibilita-team-client.tsx`): design file 1:1, admin-only (server too), read-only view of the same data and rules. Active `sales`/`both` users except the viewer; no one selected = everyone. With more than two people name and time show in a drawn tooltip (mouse, touch, keyboard).
- The Office Gallery (`/galleria`, `components/pages/galleria-client.tsx`, actions in `lib/actions/gallery.ts`, upload and images in `app/api/gallery/`): design file 1:1 (`Galleria.dc.html`); the whole team can edit. Rows in `gallery_items`, photos on R2 under `gallery/`. **Nothing is ever deleted from R2**: replacing a photo uploads a new file, removing a polaroid only sets `removed_at` (an «Annulla» toast restores it). The browser shrinks photos to 1600px and re-encodes them as JPEG (drops EXIF/GPS); the server checks size and magic bytes. Images need a login (`/api/gallery/[id]`, private cache): never serve them from `/api/editor-image` (public) or `public/`, nor with `next/image` (shared cache). Reordering is pointer-based (long press on touch, Alt+arrows on keyboard). The first 11 polaroids have fixed ids (`g_iniziale_01`…).
- **Novità** (specs section 13, `NovitaPopup.dc.html` + the card in `Sidebar.dc.html`): card «Arriva la modalità Focus» at the bottom of the sidebar (hidden while collapsed), for every active user until they press its X (`markNovitaSeen` saves `NOVITA_ID` from `lib/novita.ts` in `users.novita_seen`; read in `app/(dashboard)/layout.tsx` with `shouldShowNovita`). For a new novelty change that id, no migration needed. Clicking the card opens `components/novita-dialog.tsx`: 11 steps (Home, Focus, Script, Classifica, Stati, Mappa, Richiami, Appuntamenti, Drive, Provvigioni e stipendi, Le vostre richieste), text left, preview right over `public/novita/sfondo-tramonto.jpg`. Previews use sample data, except the Mappa territories and the Classifica people (`getNovitaTeam`). Focus and Script previews are animated (`nv-*` classes in `app/globals.css`). «Vedi meglio» sits at the bottom center of the photo, level with the navigation buttons (design; Gabriele) and opens `timeline-provvigioni-full.png` inside the popup. The Classifica text mentions −5 and ranking by points (Gabriele), not the design wording. It no longer opens by itself over the Pipeline.
- Event types (`EVENT_PRESETS` in `lib/constants.ts`, used by the Calendar and by «Nuovo meeting»): Demo (45 min, «Demo con …»), Post demo (45, «Post demo con …»), Personalizzato (60, «Meeting con …»). The type is saved on the Google event (`extendedProperties.private.crmKind`). **Automatic follow-up** (`lib/follow-up.ts`, tested): for every Demo or Post demo `createCalendarEvent` also creates, on the same calendar, a 15-minute event 24 hours earlier («Follow up: conferma demo con …», Google color 2), linked both ways (`crmFollowUpId` on the appointment, `crmFollowUpOf` on the follow-up). None if the appointment starts less than 24 hours from now. `updateCalendarEvent` moves/renames it, `deleteCalendarEvent` deletes it, and moving the appointment within 24 hours deletes it. `getCalendarEvents` returns `autoFollowUp`; the Calendar shows them green (`tone: "auto"`). The old «Follow-up con …» rows are history only.
- **Prossimo richiamo** (specs section 5, rules in `lib/callback.ts`, tested; UI in `components/callback-picker.tsx`: `ContactSwitch`, `CallbackCalendar`, `CallbackDialog`): date and time in `autoscuole.follow_up_at` plus who to talk to in `callback_contact` («titolare», empty = titolare, or «receptionist»). `setCallback(id, wall | null, contact)` is the only writer: setting one moves the autoscuola to `da_richiamare` (history row), removing it leaves the stage alone; no Google event. Scheda: section under «Assegnata a» with the calendar opening inline. Pipeline: dropping on «Da richiamare» (and choosing it in the scheda's stage menu) opens the dialog first; cards show Titolare (black) / Receptionist (grey) and «Richiamare oggi alle 15:00» or «In ritardo di 2 h» (red); the column lists late ones first, then titolari, then receptionist. Focus will reuse the same pieces.
- **Follow-up times** (`lib/rome-time.ts`): `autoscuole.follow_up_at` and `activities.scheduled_at` of «Follow-up con …» rows hold the Italian wall-clock time written as if it were UTC (read with `wallFromStored`). Every other `scheduled_at` is a real instant (`wallFromInstant`). `setCallback` accepts both formats and normalises them. Never build these dates with `new Date(localString)` on the server: Vercel runs in UTC.
- **Mappa** (specs section 11): no separate page any more (`/pipeline/mappa` redirects to `/pipeline?vista=mappa`). It is the second view of the Pipeline: draggable **Colonne / Mappa** switch at the top left (`SegmentedTabs iconOnly`), choice saved in the `crm_pipe_view` cookie (read in `pipeline/page.tsx`). `PipelineMap` (`components/pages/map-client.tsx`, Google Map + AdvancedMarker + supercluster) gets the Pipeline's already-filtered autoscuole (same search, filters and hidden stages), shows search results top left, zoom top right, and the legend (stati + territori) top right, opened by the Pipeline's «Legenda» button. Territories come from Assegnazioni (`sales_territories`, color = `users.color`), always visible; a sales sees only his, the Venditore filter shows only that one's.
- **Pipeline return position** (section 11): clicking a card saves in `localStorage` `crm-return` horizontal scroll, each column's scroll (`data-col`), filters, search and «Mostra altre» (`limits`); back on the Pipeline within 4 hours (arrow or menu) everything comes back and the card flashes (`pl-seen`, ring in the stage color). Read once (`takeReturn`) because React runs effects twice in dev.
- **Card dates** (`lib/pipeline-badges.ts`, tested): Appuntamento shows «Demo Lun 14 dic · 15:00» and «Follow up …» / «Follow up: conferma in ritardo» (red) from the latest non-cancelled «Demo …» meeting activity (`getPipelineDates`); the follow-up only if the demo was set more than 24 h ahead, hidden once the demo started. No show shows «Entro 24 ore: …» or «In ritardo di …» from the last stage change; late ones first and red-bordered (also late Da richiamare). `updateCalendarEvent` keeps the activity's `scheduled_at` in sync when an event is moved. Header follows `Main.dc.html`: hidden h1, count in the search placeholder, violet «Focus» link.
- Calendario (`components/pages/calendario-client.tsx`, grids in `calendario-grid.tsx`): design file 1:1, custom week/month grids (no FullCalendar). Events come from Google Calendar (own + colleagues toggled in the «Calendari» column), never from the DB; own events are black with a Meet link, purple without; colleagues use `users.color`. All-day events: your own are never shown, colleagues' only in the Month view. Day range is 7–21 (events outside it only show in the Month view). Grids render only after mount (browser time zone).
- Attività (`components/pages/attivita-client.tsx`): data is **Google Tasks** (not the DB). Four draggable views (Da fare, Completate, Scadute, Tutte), groups Scadute / In programma / Completate, in-file due-date picker. The view tabs and the «new task» bar are two layers of one 56px capsule that morphs when + is pressed (`morphLayer`). Due dates are day-only: compare the `YYYY-MM-DD` part against today in Europe/Rome.
- Calcolatore (`/calcolatore`, `components/pages/calcolatore-client.tsx`): design file 1:1 (`Calcolatore.dc.html`, December 2026). Reverse funnel from the net income goal to the appointments and calls to make, per day (default) or per month. Goal and workdays are saved per user in `user_settings` (Focus targets use them); formulas and fixed values live in `lib/calcolatore.ts` (NOT `COMMISSION_TIERS`, which is the old flat scheme); **`lib/calcolatore.test.ts` (`pnpm test`) holds Gabriele's check example: keep it passing**. Breakpoints are container queries because of the sidebar. Chosen workdays are kept in `localStorage` (`reglo-rfm-giorni`).
- Accesso (`app/(auth)/sign-in/page.tsx`; `/login` redirects there) and Profilo (`components/pages/profilo-client.tsx`) use their design files' sizes 1:1, except Profilo's password section: new password and confirmation share a row (stacked under `sm`) and margins are slightly tighter, so «Salva password» is visible at 1440×900 without scrolling.
- Shared scale for Attività, Profilo and Accesso: page title 28px/700, section titles 17px, base text 15px, fields 44px. Attività and Profilo also share content max-width 720px and padding 28/28/48 (Accesso keeps its 380px form column). Never scale these pages down.

### Route groups

- `(auth)` — public (sign-in page)
- `(dashboard)` — protected, wrapped with sidebar layout

### Auth & roles

- Google OAuth restricted to `@reglo.it` domain (`hd` param + signIn callback check); sign-in also requires an existing active user row in the DB. Email/password via Credentials provider (bcrypt)
- Google OAuth scopes include Calendar events/readonly and Tasks; tokens upserted into `oauth_tokens` on sign-in
- Roles: `sales`, `admin`, `both`
- Admin checks: `role === "admin" || role === "both"`
- Auth protection lives in `proxy.ts` (not `middleware.ts`), using the edge-safe `lib/auth.config.ts`; it skips `/api` and static assets
- Session extends with: `id`, `role`, `territory`, `avatar`

### Pipeline stages

17 stages (December 2026 specs), in `STAGES` (`lib/constants.ts`), each with a `group` («attivi» or «uscita», the two Legenda sections): `da_chiamare`, `non_risponde`, `da_richiamare`, `appuntamento`, `no_show`, `post_demo`, `in_prova`, `contratto_inviato`, `contratto_firmato`, `fattura_inviata`, `cliente`, `da_risentire` («Da risentire più avanti»), `nuove_features`, `non_interessato`, `non_chiuso`, `ex_cliente`, `non_valido`. **`STAGES` is the only source for labels, colors and order** (`getStage(id)`, also used by the map markers): the `pipeline_stages` rows exist only for the FK on `autoscuole.stage_id`. Adding a stage means: edit `STAGES` and `STAGE_DESCRIPTIONS`, and add a `drizzle/` file that inserts the row (`ON CONFLICT DO NOTHING`), applied before the deploy.

Removed on 9/12/2026: `follow_up`, `email`, `in_attesa`, `abbandonato` (rows moved by `scripts/migra-stati-2026-12.ts`, backup in `../backup-crm/`). Their rows stay in `pipeline_stages` and their names in `OLD_STAGE_LABELS`, only to read the history (`stageLabel`, `stageIdFromLabel`): they can't be chosen any more.

Moving into a stage (pipeline drag or the scheda's stage menu) opens a dialog for some stages, rules in `lib/stage-rules.ts` (pure, tested in `lib/stage-rules.test.ts`), dialog `components/stage-move-dialog.tsx`; the stage changes only after Conferma and `updateAutoscuolaStage` checks the same rules on the server:
- `non_chiuso` / `non_valido`: mandatory reason from a fixed list (`NON_CHIUSO_REASONS`, `NON_VALIDO_REASONS`), plus an optional note for Non chiuso; stored in `lost_reason` as «Prezzo, note». Cleared when leaving those stages.
- `in_prova`: trial length, 31 days by default (1–120), in `trial_days`; the trial restarts (`trial_start_at` = now) at every entry. **Trials don't end by themselves any more**: when one expires the card says so and the sales picks «Contratto inviato» or «Non chiuso».
- `da_risentire`: mandatory month; `recontact_at` = first day of that month (Italian midnight written as UTC; the current or a past month means next year). A daily Vercel Cron (`vercel.json` → `app/api/cron/da-risentire/route.ts`, `CRON_SECRET`) moves them back to `da_richiamare` when the month comes.
- `da_richiamare`: «Prossimo richiamo» dialog (see above), saved with `setCallback`.
- `appuntamento`: «Fissa l'appuntamento» (`MeetingDialog`, type Demo preselected). The stage changes only if a **Demo** is created (`createCalendarEvent` calls `updateAutoscuolaStage`; Post demo and Personalizzato leave the stage alone, Gabriele 9/12/2026); closing the dialog leaves the card where it was.

### API routes

- `app/api/auth/[...nextauth]/route.ts` — NextAuth handler
- `app/api/upload/route.ts` + `app/api/upload/[id]/route.ts` — Document upload to R2 (tied to autoscuola)
- `app/api/upload-contract/route.ts` — Contract PDF upload
- `app/api/editor-image/[...key]/route.ts` — **Public** image proxy from R2 (`editor/` only: old editor images and profile photos; no login check)
- `app/api/gallery/route.ts` (upload) + `app/api/gallery/[id]/route.ts` (photo) — The Office Gallery, login required
- `proxy.ts` skips `/api`: every API route must check `auth()` itself

### Database conventions

- Schema in `lib/db/schema.ts`, migrations in `drizzle/`
- ID generation: `u_${Date.now()}` for users, `as_${Date.now()}` for autoscuole
- Cascade deletes are manual in server actions (not DB-level)
- Migrations are applied by hand, one new file at a time: never `lib/db/migrate.ts` nor `drizzle-kit push` (see «Database migration workflow»)

### Integrations

- **Google Calendar + Tasks** (`googleapis`): OAuth tokens stored in `oauth_tokens` table, auto-refreshed in `lib/google/client.ts`; on refresh failure the token row is deleted (user must re-auth)
- **Google Maps** (`@vis.gl/react-google-maps` + `supercluster`): Territory map with marker clustering and region polygons from `lib/region-boundaries.json`
- **Cloudflare R2**: Document uploads, editor images, contract PDFs via `lib/storage/r2.ts`
- **Tiptap v3**: Rich text editor in news/resources admin pages, with image upload to R2 and table support
- **FullCalendar v6**: no longer used (packages still in `package.json`); the calendar grids are custom, see Calendario above
- **@hello-pangea/dnd**: Kanban drag-and-drop in pipeline view

### Design tokens

**Every page reachable today is black and white** (design files by Gabriele), with the exact values in the component: titles `#111111`, text `#222222`, secondary `#6a6a6a` / `#8a8a8a`, borders `#dddddd`, lines and hovers `#efefef` / `#f0f0f0`, red `#c13515`, main buttons `#111111`, visible focus `2px solid #111111`. Buttons are 44px pills, the main «+» a 52px black circle (64px in the gallery), fields 14px radius with a 1px inset border, dialogs 28px radius on `rgba(17,17,17,0.35)` with a 10px backdrop blur (default of `Dialog`). No blue, no shadows on buttons or fields, no native selects, date pickers or dialogs. Stage colors come from `STAGES`, sales colors from `users.color`. Design files use `content-box`: padding and borders add to the sizes they declare.

The older tokens in `app/globals.css` (`@theme inline`: `brand` `#1a1a2e` navy, `ink-*`, `surface*`, `--shadow-*`, `--motion-*`) are still used by the hidden pages, shadcn primitives and parts of the map: don't use `brand` on new pages. Fonts: Geist Sans + Geist Mono (`--font-geist-sans/-mono`). `globals.css` forces Geist on every element.

### Notable custom components

- `components/sales-ui.tsx` — shared pieces of the new Sales CRM pages (black and white, design-file sizes): `Dialog`, `SelectMenu` (never native selects), `SegmentedTabs` (draggable), `SwitchTrack`, `ArrowText` (Geist has no «→»), `shortName`, `SalesAvatar`, `Dot`, `Icon`/`PATHS`, `Pending`, `FIELD`, `FOCUS`, `normalizeText`, `formatCount`. An `sr-only` element inside a scrolling list needs a `relative` parent, or it widens the page on phones
- `DateTimePicker` (`components/date-time-picker.tsx`) — Calendar grid + optional time picker (custom lists, no native selects), supports `dateOnly` mode; opens upwards when there is no room below
- `MeetingDialog` (`components/meeting-dialog.tsx`, `NuovoAppuntamento.dc.html`, specs section 7) — the one appointment dialog: «Nuovo meeting» (scheda button), «Fissa l'appuntamento» (moving to Appuntamento from scheda or Pipeline), «Nuovo evento» (Calendario «+»). Calendario di, Tipo di evento, Autoscuola (only when not already linked: search, optional), Titolo, Durata 30/45/60 (Gabriele), Inizio/Fine, Ospiti, Google Meet switch (violet `#3b3fb0`, on by default), Note. `onCreated(kind)`. In the Calendario a click or drag on the grid opens it too, with that start and end (the slot stays highlighted as «Nuovo evento» while it is open). `DateTimePopover` / `DateTimeField` (`components/date-time-popover.tsx`) — calendar with typed time, values are Italian wall-clock strings
- `StageChip` (`components/ui/stage-chip.tsx`) — Pipeline stage pill badge
- `AppSidebar` (`components/layout/app-sidebar.tsx`) — Collapsible sidebar with nav, admin section, count badges; drawer under `md`
