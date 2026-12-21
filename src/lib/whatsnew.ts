/** Shown once on the Home tab after an update. Newest first; keep each line short and plain. */
export const NOTES: { v: string; items: string[] }[] = [
  {
    v: '0.42.1',
    items: [
      'Fixed: a count or edit made while Drive sync was downloading could be overwritten by the PC’s version',
      'Parts deleted by Drive sync or a CSV import now go to Trash for 30 days',
      'Lend: a double tap no longer lends or returns twice; parts of a foot or pound can be lent',
      'Quick taps on − and + all count; differences no longer show long decimals',
      'Due for a count: new shelves sit next to their neighbours, and long lists open faster',
      'Ask the datasheets: finds plurals, and a file that couldn’t be read offline can be read later',
      'Merging duplicates keeps their tags on shelf photos',
      'A screen that can’t load now says so, with Try again, instead of going blank',
    ],
  },
  {
    v: '0.42.0',
    items: [
      'Lend: note who took a part without a work order; Home reminds you after a week (More → Lent out)',
      'Part pages show a short heads-up: an open to-do, a loan, a count that was off, a part nobody has touched in a year',
      'Due for a count lists shelves in the order you actually walk them, learned from your counts',
      'Ask the datasheets: type a question on a part (“max pressure”) and see the matching lines, with the page',
      'Cycle count → Year-end count pack: a PDF per cage of every difference, with lines to sign',
      'Tag parts on a shelf photo: a later photo that changed there says “Check these” with the Part #',
      'Read a filled sheet learns your handwriting from your fixes and suggests digits it couldn’t read (never ticked for you)',
      'Count cards wait for one tap on Start counting, then speak; rename voice notes and datasheets; one-tap Gone on the ghost walk',
    ],
  },
  {
    v: '0.41.0',
    items: [
      'Count cards: shelf labels whose QR starts counting that shelf by voice (Labels → Shelves → QR starts a voice count)',
      'Has the shelf changed? now shows where: the last photo and the new one side by side, changes in red',
      'Read a filled sheet shows each row’s handwriting beside the number read',
      'Import & export: print a recovery page, for the day this phone is lost',
      'Cycle count → Ghost parts walk: parts untouched for a year, in shelf order',
      'Voice notes on parts: record a few words (“the blue seal, not the black”); they play from the top of the part',
      'Share a maker’s web page to the app to save it as a part’s spec link',
      'None left: ideas for filters, fuses and belts too (same kind, same numbers)',
      'Machine page → By photo…: photograph the parts of a kit one by one and add each match',
      'Counting by voice: long Part #s are read by their end',
    ],
  },
  {
    v: '0.40.0',
    items: [
      'Paper count sheets have a box for each digit and a sheet code: reading one back finds every row, even smudged ones, and marks any digit it can’t read with ?',
      'A part with none left asks if another part can be used instead, and suggests same-size parts',
      'Scanned datasheets and photos of datasheets are read too, so search finds their words',
      'Share a PDF or photo from Gmail, Files or Photos straight to a part (Share → Parts; reinstall the app once first)',
      'Counting a shelf: “Has it changed? Take a photo” compares it with the last shelf photo',
      'Counting by voice reads each part out, so your eyes can stay on the shelf',
      'Measure: dots snap to edges, and a part sticking up above the card is allowed for',
      'More: Find a tool, and the tools you use most at the top',
      'A backup check-up twice a year: is the password remembered, does the newest backup open',
      'Glove mode: bigger × and tick boxes',
    ],
  },
  {
    v: '0.39.0',
    items: [
      'Can use instead: on a part, Details → add parts that can stand in for it. When it runs out, its page, search, the machine page and the spares sheet point to one that has stock',
      'Datasheets: add a PDF to a part (part page → Add a datasheet). It opens offline, and search finds words inside it',
      'Cycle count → Read a filled sheet: photograph a filled-in paper count sheet; check the numbers it read, then save them into the count',
      'More → Measure from a photo: lay a bank card beside a part, tap the card’s ends, then the part’s edges',
      'Backups can be locked with a password (Import & export → Full backup)',
      'The screen stays on while counting',
    ],
  },
  {
    v: '0.38.0',
    items: [
      'Count a reel by its size: core, width, across the wire and the wire size give the feet left (about ±10%)',
      'Machines: Spares sheet makes a one-page PDF of the machine’s parts and where they are, with a QR code',
      'Machines: From a manual… reads a parts list PDF and adds the parts you stock to the machine',
      'More → This week’s changes: every count and edit from the last 7 days, each with its own Undo',
      'Count by weight can read a Bluetooth scale (scales using the standard weight-scale profile)',
      'New photos take about a third less space',
      'Counting rows have more room: tap the box at the top for box mode',
      'Large text and glove mode: tall panels now scroll instead of running off the screen',
    ],
  },
  {
    v: '0.37.0',
    items: [
      'Replaced by: on an old part, Details → Replaced by… points it to the new one. Opening, scanning or searching the old number shows the new part',
      'Count by the box: tap the box button when counting (boxes × how many in a box + loose). The box size is remembered',
      'Count loose parts from a photo: spread them on plain paper, take a photo, check the dots, use the number',
      'Parts list → filter → Not moved: parts with no quantity change in 6 months, 1 year or 2 years',
      'Shop tables: Wire amps (copper wire size for a load) and Flanges (find a flange by its bolt circle, with gasket sizes)',
      'A copy of the parts list is kept on the phone each day (Import & export → Copies on this phone)',
      'Faster with big part lists, and clearer for TalkBack',
    ],
  },
  {
    v: '0.36.0',
    items: [
      'Long descriptions show two lines, so you can tell 6205-2RS from 6205-ZZ without opening them',
      'Counting a shelf shows a progress bar under the shelf name',
      'Chip rows that scroll sideways fade at the edge where there is more',
      'Glove mode: the photo buttons on the edit page no longer run off the screen',
      'The Undo bar now sits just above the bottom search box and tabs, never on top of them',
      'Empty screens now tell you what to do next (for example Open Trash for a deleted part)',
    ],
  },
  {
    v: '0.35.1',
    items: [
      'Reading labels with no signal now keeps working: open the app once on Wi-Fi after this update so it can store the reader',
      'Glove mode and larger text: on count screens the count box and ✓ now sit under the part, so the name and Part # stay readable',
      'Small buttons (remove ×, checkboxes, shelf headings) are easier to hit with gloves',
      'Size lookup: TS motor frames show the right key for their shaft (286TS: 3/8″)',
      'Hose pressures are labelled 1SN / 2SN; older R1AT / R2AT hose is rated lower',
    ],
  },
  {
    v: '0.35.0',
    items: [
      'Box barcodes: link a box’s own barcode to a part (part page → Details, or scan an unknown box). Scanning that box later opens the part',
      'Scanning a part’s label marks it “Seen on shelf” on the part page',
      'Adding a part warns if you may have it already: the same number on another shelf, or the same size',
      'Swipe anywhere on a part page for the next part on that shelf',
      'Settings → Search at the bottom puts Home’s search box in thumb reach',
      'Labels → Print on: one label per page for a label printer (2×1, 2¼×1¼ or 3×2 in)',
      'Dictate a note: the mic under Notes types what you say',
      'More → Photo inbox: pick many label photos at once, check the matches, attach them all',
      'Import & export → Check a backup: reads every file in a backup without restoring it',
    ],
  },
  {
    v: '0.34.0',
    items: [
      'Settings → Button colour: blue, teal, forest, purple or slate. Sunlight mode for bright docks (also the sun on Home)',
      'Search finds the same number written another way: 62O5 = 6205, 3/8 = .375, 1/2" = 1/2 in, 06205 = 6205',
      'Recent searches: tap the empty search box for your last 10',
      'Part page → Compare puts two parts side by side with the differences marked',
      'Mark up a photo: arrows, circles and drawing in red, yellow or white',
      'Machine nameplate photo now reads HP, RPM, volts, amps, Hz, phase and service factor too',
      'Scan → Streak: scan label after label, then see what on that shelf wasn’t scanned',
      'Deleted parts, photos and machines wait 30 days in More → Trash',
      'Faster start: screens you rarely use load the first time you open them',
    ],
  },
  {
    v: '0.33.0',
    items: [
      'One job per colour: red only for out of stock and expired, amber for critical, blue for the main thing to tap',
      'Settings → Normal case shows ALL-CAPS descriptions as “Bearing, ball 6205-2RS” (MC files stay as they are)',
      'Beep and buzz when a scan finds a part or a count saves; a double buzz means the count was different (Settings to turn off)',
      'Part page: Undo after − or +, “Counted 12 days ago” under the quantity, and a small “+ Photo” in place of the big photo box',
      'Home: “Continue count” while a count is open; rows at 0 are hidden, and “All caught up” when nothing needs you',
      'An Offline tag shows when there is no signal; Count hides cages with no parts',
    ],
  },
  {
    v: '0.32.0',
    items: [
      'New Home tab: the app opens on search, four big shortcuts, what needs you today and your recent parts',
      'Parts is its own tab now; pinned parts sit on Home',
      'A calmer part page: description, big quantity, shelf and machines up top; Details and History fold away',
      'One “Look up” button opens your supplier links',
      'More is grouped into Everyday, Reference and App',
      'Count, Equipment, shelves and Due use the same calm rows as Parts',
      'The + button slides out of the way while you scroll down',
    ],
  },
  {
    v: '0.31.0',
    items: [
      'A calmer Parts list: one line per description, Part # under it, grouped by shelf. Tap a shelf heading to open that shelf',
      'One “All parts ▾” menu holds cage, type, order and obsolete',
      'Swipe a part left to Count, Move or print a Label',
      'Photos show only for parts that have one; a red “Out” marks parts at 0',
      'Parts you opened lately come first when you search',
      'Shelf view: the machines each part is used on, and a photo walk for just that shelf',
      'Counting a shelf: “Rest looks right” counts the rest as on record in one tap',
      'Settings → Appearance → Auto: light by day, dark at night',
    ],
  },
  {
    v: '0.30.1',
    items: [
      'The parts list shows the description on top and the Part # under it',
      'Drive sync no longer stalls on a part with no Part # or description',
    ],
  },
  {
    v: '0.30.0',
    items: [
      'Columns you add to the CSV on the PC are kept by Drive sync, and shown on each part’s page',
      'If the CSV on Drive is emptied, the app always asks before removing anything',
      'Drive sync is safer: a CSV missing its ID column is refused, and a failed upload can no longer double new parts or lose the Undo',
    ],
  },
  {
    v: '0.29.0',
    items: [
      'A dot on the More tab shows Drive sync: green in sync, amber waiting, red needs you',
      'Import & export → What came from the PC: the parts each sync changed, added or removed',
      'Every MC file you export is also copied to Drive (Inventory App › MC exports)',
      'Weekly backup to Drive, with photos, on Wi-Fi: switch it on under Google Drive sync',
      'Before an MC file, big count differences since the last one are shown for a check',
    ],
  },
  {
    v: '0.28.0',
    items: [
      'Google Drive sync: Import & export → Connect Google Drive. The CSV in Drive and this phone now keep each other up to date',
      'A part changed on both the phone and the PC? You pick which to keep, side by side',
      'Sign-in to Google lasts an hour: tap Reconnect when the banner asks',
    ],
  },
  {
    v: '0.27.0',
    items: [
      'Import & export → Import MC shelves & on-hand: fills shelves and quantities from MC’s InventoryStockrooms tab',
      'Deleting a part MC has now warns you first',
      'Count tab → Paper count sheet: a printable PDF per cage, shelf by shelf',
      'Search finds BRG for bearing, SS for stainless and more; add your own in Settings → Search shorthand',
      'No search match? It suggests the spelling or Part # you probably meant',
      'Part page: ‹ › (or swipe) steps through the parts on the same shelf',
      'Settings → Text size, on top of glove mode',
      'Tap a Part # on a part’s page to copy it',
    ],
  },
  {
    v: '0.26.0',
    items: [
      'Import & export → Retire in MC: items MC has that this phone no longer does',
      'MC import can take MC’s values over yours (Use MC’s)',
      'Ready for MC? warns when one Part # is on two shelves in a stockroom',
      'Long-press the app icon → Put away',
      'Settings → Storage → What’s using space?',
    ],
  },
]

const KEY = 'inv.seenVersion'
const parse = (v: string) => v.split('.').map((n) => Number(n) || 0)
export const newer = (a: string, b: string) => {
  const [x, y] = [parse(a), parse(b)]
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0)
  return false
}

/** Notes for versions after the one last seen. First run on a phone with no parts: nothing (it's all new). */
export function unseenNotes(current: string, hasParts: boolean): { v: string; items: string[] }[] {
  const seen = localStorage.getItem(KEY)
  if (!seen) return hasParts ? NOTES.filter((n) => !newer(n.v, current)).slice(0, 1) : []
  return NOTES.filter((n) => newer(n.v, seen) && !newer(n.v, current))
}

export function markSeen(current: string): void {
  localStorage.setItem(KEY, current)
}
