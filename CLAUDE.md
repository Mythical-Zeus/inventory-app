# Inventory App

A personal, offline-first Android PWA (Samsung S24, Chrome) for one person: the parts and inventory manager in a plant's engineering/maintenance department. It helps count stock, identify parts and keep a clean parts list that will be loaded into Accruent Maintenance Connection (MC). Live at https://mythical-zeus.github.io/inventory-app/ (GitHub Pages, deployed by `.github/workflows/deploy.yml` on every push to `main`).

## Ground rules

- **One user, one phone.** No accounts, no server, no team workflow (no approvals, no `counted_by`).
- **No paid APIs or services.** Everything runs on the phone (OCR, image matching, PDF, QR). The only network services are Google Drive (sync) and Google sign-in.
- **No bloat.** Add only what the user asked for. Out of scope (declined): check-in/out, low-stock alerts, reorder lists, POs, receiving, cost, reports, work orders, cage map, PM kits, multiple users.
- **This repo is public.** Never commit company data: no real MC exports or templates, part lists, photos from the plant, names or hosts. Test fixtures are made up (`tests/fixtures/`).
- Plain, short wording in the UI; large tap targets; works in gloves (glove mode, text size).

## Stack

Vite 8, React 19, TypeScript, vite-plugin-pwa, Dexie 4 (IndexedDB, schema in `src/lib/db.ts`), a small hash router (`src/lib/router.ts`), settings in localStorage (`src/lib/settings.ts`, key `inv.settings`). jsPDF for labels and count sheets. fflate for .xlsx/.zip.

## Data model (do not rename: the CSV, Drive sync, MC files and backups depend on these)

`Part` in `src/lib/db.ts`: `id` (short upper-case code, the CSV `ID` column), `partNumber`, `description`, `manufacturer`, `mfrPartNumber`, `cage` ('1' | '2' | '3', renamable in Settings), `location` (shelf/bin), `quantity` (on hand), `uom`, `notes`, `whereUsed`, `vendor`, `vendorPn`, `leadTime`, `altNumbers`, `critical`, `specUrl`, `obsolete`, `category`, plus app-only fields (photos, label info, `mc` extra MC columns, timestamps).

- **CSV** (`src/lib/transfer.ts`, writer in `src/lib/csv.ts`): `ID` first, then the columns in `COLUMNS`; header aliases are accepted on import. Column order and names are a contract with the user's PC and Drive.
- **Google Drive sync** (`src/lib/drive.ts`, `src/lib/sync.ts`, screen `src/screens/Sync.tsx`): two-way sync of `Inventory App/parts_master.csv`, matched by `ID`, three-way against the last synced copy (`db.kv` `syncBase`). Changes in both places, mass deletions, an emptied file and Excel-mangled values become conflicts the user picks; a file with no `ID` column is refused. The user's own extra columns are kept (`Part.extra`, `settings.extraColumns`): the PC owns them, Drive's values always win, and they are written after the app's columns. Scope `drive.file` only.
- **Maintenance Connection** (`src/lib/mc.ts`): Inventory tab `ItemID` = Part #, `ManufacturerID` = Vendor (else Manufacturer); InventoryStockrooms: one row per cage, `StockRoomID` from `settings.mcStockrooms`, `Bin` = location, `OnHand` = quantity. Import, refresh, stockroom import, retire list and readiness checks live here. A future MC REST API would be a new adapter beside these, not a change to screens.

## Counting

`recordCount()` in `src/lib/db.ts` logs a `CountEntry` (`expected` = on-hand before the first count of that part in the run, `counted`, `at`) and sets the part's `quantity` to what was counted: the phone is the on-hand record. Variance = `counted - expected`, per entry. A part not counted in a run has no entry (0 counted is different from not counted). Large differences get a recount prompt; blind count hides the expected number.

## Code layout

- `src/lib/` holds logic, file formats and storage; `src/screens/` holds UI. Keep parsing/export/sync out of screens.
- Every user-visible change to parts goes through Dexie with `withReason(why, fn)` so Part history records it.
- Edits set `updatedAt`; Dexie hooks mark local changes for Drive sync.
- Deletes the user makes (parts, part photos, machines, machine files, the original of a marked-up photo) go to `db.trash` through `putInTrash` (`src/lib/trash.ts`) and are purged after 30 days at start-up. Deletes from a Drive sync don't: that screen has its own Undo. Backups leave the trash out.
- `src/App.tsx` loads Home, Parts and the part page with the app; every other screen goes through `later(() => import(...))` (React.lazy) and is fetched once the app is idle. A new screen should be added the same way.
- `Part.barcodes` (box barcodes, `src/lib/barcodes.ts`) is app-only: not a CSV column, but kept in backups. `linkBarcode` moves a code off any other part and does not bump `updatedAt`. `db.seen` (last time a label was scanned) is not backed up.
- The OCR worker must start with `workerBlobURL: false` and warm up only once the service worker controls the page (`src/lib/ocr.ts`): a blob worker's files skip the service worker and are lost when the HTTP cache expires, so reading labels offline fails. The by suite checks this with the browser cache cleared.
- The Undo bar (`ToastHost`) places itself above whatever fixed or sticky strip is at the bottom (tabs, bottom search, docks); elements taller than 40% of the screen (sheet backdrops) are skipped. A new bottom bar needs no change there, but must be `position: fixed` or `sticky`. The bz suite checks it.
- Count sheets (`countSheet.ts`) keep their layout in `db.kv` as `sheet:<code>` (row y per part per page, box x), pruned after 183 days; the code is printed top right ("SHEET K7HA PAGE 1 OF 3", letters from `CODE_CHARS` only). `readSheet` uses the record to place every row from the rows it did find, so a smudged Part # still gets its boxes. The box colour must stay light grey: `inkOnly` drops it before digits are read.
- `readDigits` reads one box at a time (PSM single char, digits only). Ink that reads as nothing becomes "?", never dropped, and a row with "?" is not ticked: a count must never be guessed. Keep that rule.
- Share target: `public/share-target.js` is pulled into the generated service worker by `workbox.importScripts`; it keeps shared files in the `share-inbox` cache and redirects to `#/share`. The manifest's `share_target` only takes effect once the app is reinstalled or updated by Chrome. ShareIn deletes each file from the inbox as it is added.
- `settings.drillAt`: last backup check-up (set to now on the first backup); Home shows the check-up 182 days later.
- Spoken prompts (`speak` in voice.ts): what is heard while the phone speaks is ignored, and for 2.5 s after it a number the phone just said is ignored once (said again, it counts: "6205-2RS" then "2").
- Stand-in ideas (`suggestStandIns`) come from the size decoders and shared numbers; they are only suggestions and are never linked without a tap. "Not now" is kept per part in localStorage `inv.standinAsked`.
- Scanned datasheets: a PDF with no text, or an image, is read by OCR (first 8 pages, one page in memory at a time via `eachPdfPage`) and the doc gets `ocr: true`.
- Count cards: a shelf label made with "QR starts a voice count" links to `#/shelf/<cage>/<loc>?count=voice`; Shelf then starts (or joins) the cage's open count with `sessionStorage inv.voice = '1'` and replaces the history entry. Chrome may not speak until the first tap (no user activation after opening from the camera).
- Voice notes are `partDocs` with an `audio/*` type (`VoiceNote.tsx`), so every path that carries datasheets carries them; they have no `words`. Keep any new kind of part attachment in `partDocs` for the same reason.
- `changedBlocks` (shelfCompare.ts) compares brightness ranks, not raw values, after `align`: a lighting change must mark nothing, and emptying half a shelf must not mark the other half (unit adbatch).
- Ghost parts = no count in 365 days and no quantity movement (`lastMoved`) in 365 days. `updatedAt` is deliberately ignored: a Drive sync or CSV import touches every part.
- `recoveryPdf` must never print `backupPass`; the ce suite checks it.
- `Part.borrowed` (borrow.ts) is app-only: never a CSV column. Lending takes the quantity off; Back puts it back, Used doesn't. `mergeParts` concatenates it.
- A count card (`?count=voice`) sets sessionStorage `inv.voiceCard`; CountLocation waits for the **Start counting** tap before speaking (Chrome only speaks after a user gesture).
- `PartDoc.text` holds page text (lines `\n`, pages `\f`, capped 300k, `''` = read, nothing found) for "Ask the datasheets" (askDocs.ts, word overlap, no AI). Files from before 0.42 have no `text` until **read them now**.
- Walking order (walkorder.ts) is learned from the order shelves were first counted in each run (last 12 runs per cage, runs of 3+ shelves); Due sorts by it (`walkSort`, one place per shelf, cached), unlearned shelves sit by their nearest alphabetical neighbour, no location last.
- `ShelfPhoto.tags` (0–1 x/y per part) are carried over when the photo is retaken and kept in backups; `checkThese` names tagged parts in changed blocks, whatever the overall verdict.
- Handwriting samples (handwriting.ts) live in `db.kv` 'digitSamples' (30 per digit, phone only, not in backups). Learned only from saved rows with one digit per box; suggestions need 20+ samples and a 1.5x margin, and are never ticked.
- Writing parts back: sync and CSV import write only the changed CSV fields (`changedOnly` + `bulkUpdate`), never a whole part read earlier; sync reads the phone's parts after the Drive download. Quantity steps (− / +, lend, settle) read the stored number inside a transaction. Sums and differences go through `tidyNum`.
- Parts deleted by sync or import go through `trashPart` (trash.ts).
- Datasheet `text`: undefined = not read yet (offered again), '' = read, nothing found. A reader that isn't available (offline) must leave it undefined.
- `components/Oops.tsx` is the error boundary around every screen (failed lazy load or a render error).
- Main bundle budget (bw suite: under 600 KB): whatsnew.ts loads lazily from Notices; the MC sent list lives in mcSent.ts so backup.ts doesn't pull mc.ts into the first download; on-demand sheets (LendSheet, MoveSheet, MachinePicker, BulkEdit, SheetRead) and PartDocs/PartHistory are `lazy()`.
- `standIns` and `docWords` are app-only Part fields like `barcodes` (never in the CSV). Stand-in links are kept on both parts (`linkStandIns`/`unlinkStandIn`); `mergeParts` repoints them. `withStandIns` puts in-stock stand-ins right after an out-of-stock hit in search.
- Datasheets live in the `partDocs` table (Dexie v16). Every path that deletes, merges, restores or backs up a part must carry its docs: `deletePart`/`restorePart`, `snapshot`/`restoreSnapshot`, `mergeParts`, CSV import delete, full backups (`docs/<id>` in the zip) and phone copies (docs stay on the phone). `docWords` is rebuilt from the docs' `words` (capped at 12,000 characters).
- Locked backups (`crypt.ts`): "PARTSLK1", salt, IV, then 4 MiB AES-GCM pieces with a last-piece flag. `backupPass` is in settings but never written into a backup or taken from one. A lost password can't be recovered.
- Reading a filled count sheet (`readBoxes` → `readSheet`) switches Tesseract to PSM 4 and back to sparse text: sparse mode drops lone digits.
- `useWakeLock()` keeps the screen on in CountRun, CountLocation and Due.
- `.github/workflows/nightly.yml` runs `npm test -- --long` every night; GitHub turns schedules off after 60 days with no commits (re-enable on the Actions tab).
- `Part.reel` (app only, like `packSize`, `replacedBy`, `barcodes`): last reel sizes for Count a reel. App-only fields never go in the CSV.
- Photos are WebP from v0.38 (`encode` in image.ts falls back to JPEG). Backup zips keep `.jpg` names whatever the content; restore sniffs the real type (`asImage`). Anything leaving the app that must be JPEG (MC photos zip, share) goes through `toJpeg`.
- `body { zoom }` multiplies viewport units: write heights as `calc(88dvh / var(--zoom, 1))`, never a bare `vh`/`dvh`, or tall sheets run off the screen in large text / glove mode.
- pdf.js (From a manual…) is loaded on demand and kept out of the precache (`globIgnores` + a CacheFirst `pdf` runtime cache), like OCR and photo matching.
- CI: the deploy workflow runs tsc, lint, unit tests and a quick set of browser suites first; a failure stops the deploy. The full `npm test -- --long` is still run before each release.
- `replacedBy` and `packSize` are app-only Part fields (not in the CSV), like `barcodes`: imports and sync merge onto the existing part, so they survive. `setReplacedBy` refuses loops; merges repoint links to the kept part.
- Search keeps each part's haystack in a WeakMap keyed by the part object: never mutate a Part in place and expect search to see it; save it and let the live query hand back a new object.
- Phone copies (`lib/phoneCopy.ts`) live in their own IndexedDB database `inventory-copies` and are backups made with `{ photos: false }`; restoring one (`manifest.noPhotos`) keeps the phone's photos. Every restore saves a copy first.

## Tests

`npm test` (see the header of `tests/run.mjs`): unit snapshot tests for `src/lib` (`tests/unit/`) and browser suites that drive the built app in Chromium (`tests/e2e/`, fake Google in `gdrive-mock.cjs`). Needs Playwright with Chromium. Run the relevant suites before every release; run everything before a big one. Add a suite for each new feature. `docs/PHONE-CHECKLIST.md` lists what can only be checked on the real phone.

## Releasing

The user has approved pushing each finished, tested stage straight to `main`.
1. Bump `version` in `package.json`, then `npm install --package-lock-only`.
2. Add a what's-new entry in `src/lib/whatsnew.ts` for user-facing features, a README row and numbered items in `docs/PHONE-CHECKLIST.md`.
3. `npm test`, then commit and push to `main`.
4. Check the Pages deploy succeeded and the live JS has the new version. If `deploy-pages` fails, re-run the workflow a minute later.
