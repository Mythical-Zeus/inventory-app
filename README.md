# Parts & Inventory

A personal, offline-first parts and inventory app for an Android phone (installed from Chrome as a web app).
No paid services. All data lives on the phone; the master CSV syncs with Google Drive.

## V1 scope (agreed)

| Feature | Status |
|---|---|
| Parts: add / edit / delete, up to 8 photos per part (one main) | ✅ Stage 1 |
| Instant search across all fields, filter by cage (3 cages, renamable) | ✅ Stage 1 |
| Dark / light theme, large tap targets | ✅ Stage 1 |
| Cycle count by cage → location, expected qty shown, dated count log | ✅ Stage 2 |
| QR labels on Avery 5160 (QR, part #, short description, location) | ✅ Stage 3 |
| CSV import / export (`ID` first), full backup with photos (.zip) and restore | ✅ Stage 4 |
| Two-way auto sync of the CSV with Google Drive (Inventory App folder); a part changed in both places is shown side by side to pick; mass deletes and Excel-mangled cells are asked about first; Reconnect banner when sign-in runs out | ✅ |
| Camera OCR: read a part # off a nameplate/tag and search for it (on-device, offline after first load) | ✅ |
| Save & add another, shelf view + sort, recently viewed, backup reminder, undo delete | ✅ |
| Shelf (bin) QR labels + shelf screen, label print nudge + alignment sheet, variance CSV export, glove mode | ✅ |
| More tab: to-do list (optionally linked to a part), vendors (call/email, parts per vendor), where-used per part | ✅ |
| Cross-reference numbers (search + camera match them), critical flag, spec-sheet link, share a part | ✅ |
| Clean-up checklist, duplicate finder with merge (undo), multi-select bulk edit / labels / delete | ✅ |
| Due for count (30/60/90/180 days or never), critical-part reminder on the Count tab, photo walk, home-screen shortcuts | ✅ |
| Equipment tab: machines/lines with their spare parts (qty per machine, notes), attach from either side, machine QR labels, share a machine's parts list | ✅ |
| Supplier search buttons (editable list), move a part / move parts onto a shelf, in-app QR scanning of labels, label text kept for search, obsolete flag | ✅ |
| Fill from photo: reads a nameplate / box label (text + barcodes, on the phone) and suggests part #, maker, description and specs for review | ✅ |
| NFC tags for parts, shelves and machines (write in-app, tap to open); count by voice; fingerprint lock (screen gate, not encryption); Bluetooth/USB barcode scanner input | ✅ |
| Part history (counts, quantity changes, moves, edits, imports, merges), blind count, recount prompt when a count is off, pinned parts, unit converter | ✅ |
| Size lookup (bearings, V / timing / ribbed belts, AS568 + metric O-rings) with same-size parts in stock, categories with auto-sort, noun-first standard descriptions | ✅ |
| Find a part by photo (on-phone image matching, no internet after a one-time 19 MB download), machine photos, manuals, files and links, fill machine make/model/serial from a nameplate photo | ✅ |
| Count by weight (any scale; piece weight kept per part), found-on-the-wrong-shelf (move here or log a put-back to-do), labels to reprint after a move or rename | ✅ |
| Size lookup tabs: threads (UNC/UNF, metric, NPT, BSP) with tap drills and wrench sizes, thread ID from calipers, hydraulic fitting chart (JIC, ORB, SAE 45°, ORFS, DIN 24°), bolt grades; roller chain, sprockets, oil seals, NEMA motor frames (also on machine pages); brand seal-suffix equivalents; search stock by shaft, bore, width, O-ring, belt length, chain pitch | ✅ |
| Count plan (finish date, count days, today's shelves, on track / behind), look-alike photo duplicates, photo check (blurry / dark / washed out, retake walk) | ✅ |
| Parts not linked to any machine (by category: link to a machine or mark shop stock), shelf photos (one reference photo per shelf, shown while counting) | ✅ |
| Shop tables: V-belt ID from calipers and tape (section and number, stock matches), belt length / centre distance with speed and wrap, hydraulic hose dash size with JIC end and pressure | ✅ |
| Use-by dates (typed, or from a cure date like 2Q24 plus shelf life) with a Shelf life list; motor full-load amps (NEC tables), fuse ID by size, bolt torque by size, grade and lube | ✅ |
| Lube points per machine (where, oil or grease, amount, how often, linked to the stocked lubricant) and a lube chart by lubricant; voice search on the Parts list (“half inch NPT elbow”) | ✅ |
| Maintenance Connection: export the import template's Inventory and InventoryStockrooms tabs as .xlsx (ItemID = Part #, one stockroom row per cage, StockRoomIDs set per cage), and import an MC Inventory tab into the app | ✅ |
| Put-away mode (pick a shelf, tap parts); shelf-name tidy (A-1 / A-01 / a1); MC readiness check, MC names on each part, changes-only MC export, photos named for MC, and an MC on-hand comparison | ✅ |
| Retire in MC (items MC has that the phone no longer does), MC import that can take MC's values over the phone's, two-shelves-in-one-stockroom check, Put away shortcut on the app icon, and a storage breakdown in Settings | ✅ |
| Bug-fix release: edits made during a Drive download are never overwritten, PC and import deletions go to Trash, double-tap-safe lending, fractional loans, exact − / + taps, walking order for new shelves, datasheet reading retried after no signal, shelf tags follow merges, an error page instead of a blank screen | ✅ |
| Lent-out tag and list, heads-up on the part page, walking order learned from counts, ask the datasheets, year-end count pack PDF, parts tagged on shelf photos ("Check these"), handwriting learned from corrections, count card Start button, rename voice notes and datasheets, one-tap Gone on the ghost walk | ✅ |
| Shelf count cards (QR starts a voice count), where a shelf changed (before/now, marked), handwriting beside each read count, printable recovery page, ghost parts walk, voice notes on parts, shared links as spec links, stand-in ideas by description, machine parts by photo, long Part #s spoken by their end | ✅ |
| Camera-friendly count sheet (digit boxes, sheet code, every row placed, unsure digits marked ?), stand-in prompt and suggestions, scanned datasheets read by OCR, share to the app from other apps, shelf photo compare, backup check-up, spoken prompts while counting by voice, measure edge snap and height fix, More search and most used, bigger glove taps | ✅ |
| Can use instead (stand-ins on part, search, machine page and spares sheet), datasheets on parts (searchable, offline), read a filled paper count sheet back in, measure from a photo, password-locked backups, screen kept on while counting, nightly full tests | ✅ |
| Count a reel by its size, machine spares sheet (PDF), parts from a manual PDF, this week's changes with undo, Bluetooth scale, WebP photos, count-screen box mode, tests before every deploy | ✅ |
| "Replaced by" links (old number leads to the new part), count by the box and loose parts from a photo, "Not moved" filter, Wire amps and Flanges tables, daily copies kept on the phone, faster search with big lists, TalkBack names | ✅ |
| Two-line descriptions in lists, shelf count progress bar, fading edges on sideways chip rows, glove-mode photo buttons that wrap, Undo bar placed above the bottom search and tabs, empty screens that say what to do next | ✅ |
| Box barcodes linked to parts (scan a box to open its part), seen-on-shelf line, look-alike warning when adding a part, swipe through a shelf from anywhere on the part page, search box at the bottom, label-printer rolls (one label per page), dictated notes, photo inbox (many label photos matched and attached at once), backup check | ✅ |
| Button colour choice and sunlight mode, search tolerance (look-alike characters, fractions / decimals, inch marks, leading zeros), recent searches, side-by-side Compare, photo mark-up, nameplate ratings (HP, RPM, volts, amps, Hz, phase, SF), scan streak with shelf check, 30-day Trash, screens loaded on demand | ✅ |
| One job per colour (red out/expired, amber critical, quieter blue), optional normal-case descriptions, beep and buzz on scans and counts, Undo after − / +, last-counted line, + Photo chip, Continue count on Home, Needs you without zero rows, Offline tag | ✅ |
| Home tab (search, Scan / Count / Put away / Labels shortcuts, what needs you, pinned and recent parts), Parts as its own tab, calmer part page with folded Details and History, grouped More menu, calm rows on Count / Equipment / shelves / Due, + button that hides while scrolling | ✅ |
| Calmer Parts list grouped by shelf with one filter menu, swipe to Count / Move / Label, recent parts first in search, machines and a photo walk on the shelf view, "Rest looks right" when counting a shelf, auto light/dark theme | ✅ |
| Parts list shows the description first and the Part # under it; Drive sync reads back parts with no name instead of stalling | ✅ |
| Drive sync keeps your own extra CSV columns (shown on the part page), always asks when the CSV is emptied, refuses a CSV with no ID column, and keeps Undo and new PC rows safe across a failed upload | ✅ |
| Drive status dot on the More tab, "What came from the PC" list, MC exports copied to Drive, weekly backup with photos to Drive (newest 4 kept), big count differences shown before an MC file | ✅ |
| MC shelves & on-hand import (InventoryStockrooms tab), warning before deleting a part MC has, paper count sheet (PDF per cage), search shorthand (BRG = bearing, plus your own) and "did you mean", what's-new card after updates, step through a shelf on the part page, text size, tap a Part # to copy | ✅ |

Out of scope: check-in/out, low-stock alerts, reorder lists, POs, receiving, cost, reports, work orders, multiple users.

CSV columns 11–19 (Where Used, Vendor, Vendor Part Number, Lead Time, Alt Part Numbers, Critical, Spec Link, Obsolete, Category) were added after the original ten; files with only the first ten still import and leave those fields alone. `Critical` is `Yes` or blank; alternate numbers are separated with `;`. `Where Used` lists the part's machines separated with `;` — editing it in the CSV attaches the part to those machines (new names become new machines).

Real-phone test list: [docs/PHONE-CHECKLIST.md](docs/PHONE-CHECKLIST.md).

### Data rules
- Each part has an app-generated `ID` that never changes. It is the first CSV column; don't edit it on the PC.
  Rows added on the PC with a blank `ID` are treated as new parts.
- The same part number may exist in several cages/locations — each is its own row.
- A cell starting with `=` or `@` is written as `'=…` so Excel shows it as text instead of running it as a formula; the app removes the `'` again when it reads the file.

## Development

```bash
npm install
npm run dev      # local dev server
npm run build    # production build into dist/
npm test         # unit snapshots + browser suites (needs Playwright with Chromium); see tests/run.mjs
npm test -- unit # just the fast unit tests
```

`CLAUDE.md` describes the project for Claude Code (scope, data model, release steps), and `.claude/agents/` holds three helpers: MC schema mapper, reliability tester and bug fixer.

Pushing to `main` deploys to GitHub Pages via `.github/workflows/deploy.yml`.
