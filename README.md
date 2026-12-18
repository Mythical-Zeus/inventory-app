# Parts & Inventory

A personal, offline-first parts and inventory app for an Android phone (installed from Chrome as a web app).
No paid services. All data lives on the phone; the master CSV syncs with Google Drive.

## V1 scope (agreed)

| Feature | Status |
|---|---|
| Parts: add / edit / delete, one photo per part | ✅ Stage 1 |
| Instant search across all fields, filter by cage (3 cages, renamable) | ✅ Stage 1 |
| Dark / light theme, large tap targets | ✅ Stage 1 |
| Cycle count by cage → location, expected qty shown, dated count log | ✅ Stage 2 |
| QR labels on Avery 5160 (QR, part #, short description, location) | ✅ Stage 3 |
| CSV import / export (`ID` first), full backup with photos (.zip) and restore | ✅ Stage 4 |
| Two-way auto sync of the CSV with Google Drive; conflicts shown side by side to pick | Stage 5 |
| Camera OCR: read a part # off a nameplate/tag and search for it (on-device, offline after first load) | ✅ |
| Save & add another, shelf view + sort, recently viewed, backup reminder, undo delete | ✅ |
| Shelf (bin) QR labels + shelf screen, label print nudge + alignment sheet, variance CSV export, glove mode | ✅ |

Out of scope: check-in/out, low-stock alerts, reorder lists, POs, receiving, cost, reports, work orders, multiple users.
Later: vendors, personal notes.

### Data rules
- Each part has an app-generated `ID` that never changes. It is the first CSV column; don't edit it on the PC.
  Rows added on the PC with a blank `ID` are treated as new parts.
- The same part number may exist in several cages/locations — each is its own row.

## Development

```bash
npm install
npm run dev      # local dev server
npm run build    # production build into dist/
```

Pushing to `main` deploys to GitHub Pages via `.github/workflows/deploy.yml`.
