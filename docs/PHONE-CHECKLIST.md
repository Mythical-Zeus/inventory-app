# 5-minute check on the S24

Things that can only be tested on the real phone. Note anything that fails and send it back.

**Before you start:** open the app from the home-screen icon, then close it fully and reopen once so it has the newest version (More → Settings → bottom shows the version; should be 0.7.0 or later).

## Install and offline
1. [ ] App opens full screen from the home-screen icon (no browser address bar).
2. [ ] More → Settings → "Protected from clearing" says **Yes**.
3. [ ] Turn on **Airplane mode**, close the app fully, reopen it. Parts list still loads.
4. [ ] Still in Airplane mode: tap the scan button (right of the search box). Camera opens and "Read" works. *(The reader downloads itself the first time you open the app with signal, so do step 1 on Wi-Fi first.)*
5. [ ] Airplane mode off.

## Camera and photos
6. [ ] Add a part → **Add photo** → rear camera opens → photo shows in the form and on the part after saving.
7. [ ] Scan button → allow camera → point at a real nameplate or box label with the part number inside the white box → tap the round button. It reads the number (or offers words to tap).
8. [ ] Flashlight button (⚡, top right in the scanner) turns the light on and off.

## Labels
9. [ ] Labels → pick 1–2 parts → **Make labels** → **Share / Print…** → your printer or "Save as PDF" appears.
10. [ ] More → Settings → **Print alignment test sheet** on plain paper at **100% / Actual size**. Hold it against an Avery 5160 sheet up to the light: the boxes should sit on the labels. If not, note which way and roughly how far.
11. [ ] Point the phone's normal camera app at a printed label's QR code → tap the link → that part opens.

## Files
12. [ ] More → Import & export → **Export CSV** → share sheet appears → save to Drive works.
13. [ ] **Make backup** → save to Drive works.

## Feel
14. [ ] Count a real shelf with gloves on. If buttons are too small, turn on More → Settings → **Glove mode** and try again.
15. [ ] Anything slow, confusing, or that you'd change: write it down.

## Added in 0.9.0
16. [ ] **Shortcuts:** long-press the home-screen icon. Scan, Add part and Due should appear and open the right screen. (If they don't, remove the icon and add the app to the home screen again; Chrome reads shortcuts when it's installed.)
17. [ ] **Photo walk:** More → Clean-up → No photo → Start photo walk. "Take photo" should open the camera directly, and after you take the photo it should move to the next part.
18. [ ] **Share:** open a part and tap the share icon. The Android share sheet should offer Messages, Gmail and Teams, with the photo attached.
19. [ ] **Spec sheet:** a part with a spec link opens it in Chrome; the back gesture returns to the app.

## Added in 0.10.0
20. [ ] **Fill from photo:** Parts → + → **Fill from photo**, then photograph a motor nameplate, a bearing box and a box with a barcode. Note which fields came out right and which needed fixing. Barcode reading only works on the phone (Chrome on Android), not on a PC.
21. [ ] **Scan → new part:** scan a label that isn't in the app yet, then tap **Add as new part from this photo**.

## Added in 0.11.0
22. [ ] **Equipment tab:** add one real machine, attach 3 of its spare parts, and set "Uses" on one of them. Then open one of those parts and check the machine shows under its description.
23. [ ] **Machine label:** on the machine, tap **Label** and print it. Scan it with the phone camera; it should open that machine's parts list.
24. [ ] **Labels moved:** the Labels screen is now under **More → Labels** (the tab is now Equipment).

## Added in 0.12.0
25. [ ] **Supplier buttons:** open a part with a maker's part # and tap each button (Grainger, McMaster-Carr, Motion, MSC, Zoro, Google). Each should open a search for that number. I couldn't test these sites from my side; if one goes to the wrong page, fix its link in More → Settings → Supplier search buttons, or tell me.
26. [ ] **Scan a QR label in the app:** Parts → scan icon, point at a part, shelf or machine label. It should open with no button press.
27. [ ] **Move parts here:** scan a shelf label, tap **Move parts here**, pick two parts. They should now list on that shelf. Then tap Undo.

## Added in 0.13.0
28. [ ] **More photos:** on a part, tap **+** under the photo to add a second and third photo. Tap one and choose **Make main**; the list should now show that photo. Delete one, then tap Undo.
29. [ ] **NFC tag:** buy a few NTAG215 stickers (cheap, any brand). Open a part, tap **NFC tag**, and hold the sticker to the back of the phone. Then lock the phone, unlock it and tap the sticker; it should open that part. Do the same on a shelf and a machine. NFC must be on (Settings → Connections → NFC).
30. [ ] **Count by voice:** start a count, open a shelf, tap the mic at the top. Say a number for the highlighted part, "same" if it matches, "skip", "undo", "next" for the next shelf, "stop" to finish. Try it in the noisy part of the plant. If it stops right away with no signal in the cage, tell me: some phones need a connection for speech.
31. [ ] **Fingerprint lock:** More → Settings → **Fingerprint lock** on. Leave the app for longer than the time you picked, come back; it should ask for your fingerprint. It keeps people out of the app; it does not encrypt the data. Back up first, just in case.
32. [ ] **Barcode scanner (optional):** pair a Bluetooth scanner in keyboard mode. On any screen, scan a QR label: it opens it. Scan a part # barcode: it searches Parts and opens the part if there's exactly one match.

## Added in 0.14.0
33. [ ] **History:** open a part you've counted or edited and scroll to **History**. Counts, + / − changes, moves and edits should be listed with dates. Changes made before 0.14.0 aren't there; only the date the part was added is.
34. [ ] **Recount prompt:** on by default at 10%. Count a part well off its expected quantity: the first number isn't saved and the row asks you to count again; the second number is saved. Change or turn it off in More → Settings → Counting.
35. [ ] **Blind count:** turn on in More → Settings → Counting. The count screen no longer shows expected quantities, and ✓ needs a number. Try a shelf both ways and see which you trust more.
36. [ ] **Pin:** on a part you use a lot, tap the pin at the top. It appears in a row at the top of Parts. Tap the pin again to remove it.
37. [ ] **Converter:** More → Converter. Type 3/8 in inches (fractions work), try mm to inches, psi to bar, ft·lb to N·m.

## Added in 0.15.0
38. [ ] **Size lookup:** More → Size lookup. Type a few numbers you know by heart (a bearing, a belt, an O-ring dash number) and check the sizes against your catalog or chart. Tell me any that are wrong. The O-ring sizes come from the AS568 table; please check two or three against your supplier's chart.
39. [ ] **Same size in stock:** open a bearing or belt part. A card under the details shows its size and how many of your parts are the same size (any brand). Tap it to see them.
40. [ ] **Sort into categories:** More → Clean-up → **Sort into categories**. Check the guesses, untick wrong ones or pick another category, then Apply. Undo is on the message at the bottom. Then try the **Type** filter on the Parts list.
41. [ ] **Standard descriptions:** More → Clean-up → **Standard descriptions**. Read 20 or so suggestions before applying. If the style isn't what Maintenance Connection or your team wants, tell me what to change before you apply them all. The old descriptions stay in each part's history.
42. [ ] **CSV:** the export now has a **Category** column at the end. Older files without it still import.

## Added in 0.16.0
43. [ ] **Find by photo, first run:** on Wi-Fi, open Scan → **No label? Find by photo** (or More → Find by photo). The first time it downloads about 19 MB once, then looks through your part photos. After that it works offline.
44. [ ] **Find by photo, real parts:** take a photo of a part that already has a photo in the app. It should be in the top 3. Matching goes by how the part looks, not its label, so same-looking parts (two bearings of different sizes) can swap places: check the size before you trust it. Try a few from each cage and tell me how often it's right.
45. [ ] **Not here:** if nothing matches, tap **add as a new part with this photo**. The new-part form opens with the photo and anything it could read from it.
46. [ ] **Machine files:** open a machine. Add a photo, a PDF manual (**Add file**) and a link to a supplier or manual page (**Add link**). Open each one. Files are kept on the phone and go in backups, so big manuals make backups bigger.
47. [ ] **Nameplate fill:** add a new machine, tap **Fill from nameplate photo** and photograph a motor or pump nameplate. It fills make, model and serial only where they're empty, and saves the photo with the machine. Check the numbers: worn plates can misread.

## Added in 0.17.0
48. [ ] **Count by weight:** on a shelf of screws or washers, tap the scale at the top of the count screen. Tap **Weigh** on a part, pick g / oz / lb, weigh 10–20 pieces, then weigh them all (and the bin, if they're in one). Compare the result with a hand count once. Next time that part offers **Last time: … each**, so you only weigh the lot.
49. [ ] **Found on the wrong shelf:** while counting, tap **Found an unlisted part** and search for it. **It lives here now** moves it to this shelf so you can count it. **Put it back later** adds a to-do saying where it is and where it belongs. **Not in the app** adds a new part as before.
50. [ ] **Labels to reprint:** move a labelled part or change its part # or description. Its page shows **Label out of date: reprint**, and More → Clean-up lists it. **Reprint these labels** opens Labels with them already picked. Labels you printed before 0.17.0 are checked against each part's history.

## Added in 0.18.0
51. [ ] **Same seals, any brand:** More → Size lookup, type a bearing you stock with seals (6205-2RS). The list splits into **Exact match** (same seals and clearance under any brand's letters: 2RSH, LLU, DDU…) and **Same size, different seals or clearance**. Check the brand-suffix line against your supplier.
52. [ ] **By size:** Size lookup → **By size**. Pick Shaft / bore, type a shaft you know (1-1/8 in, or 25 mm). You get bearings, inserts and seals that fit, plus the standard key size. Try a belt length and an O-ring ID too. Only parts whose number or description decodes to a size show up.
53. [ ] **Thread ID:** measure a hydraulic fitting or a bolt with calipers, count threads per inch, and enter both. Tap the answer for tap drill, wrench size and which fittings use that thread. NPT and BSP can look the same: use a thread gauge if both are listed.
54. [ ] **Fittings chart:** Size lookup → **Fittings**. Check a few dash sizes you know against a fitting in your hand (thread and seat).
55. [ ] **Chain, sprockets, seals, motors:** type 40-2, 40B18, 25x47x7 TC, 184TC. Then open a machine whose model or notes include its frame (“Frame 184TC”): a frame line shows the shaft and key, and tapping it lists bearings and seals that fit. Nameplate fill now adds the frame to the notes when it can read it.
56. [ ] **Tables to check:** please compare a few rows of the thread, fitting, chain and NEMA frame tables with your catalogs or charts and tell me anything that's off.

## Added in 0.19.0
57. [ ] **Count plan:** Count tab → **Plan a full count**. Pick a finish date, the cages and the days you count. The plan lists today's shelves (whole shelves, about the same number of parts each day) and says if you're on track or behind. Counts from any screen count toward it. Change the date or start over with the pencil.
58. [ ] **Look-alike photos:** More → Clean-up → Possible duplicates → **Compare photos**. It finds parts whose photos are nearly the same (often one part entered twice). It can't tell sizes apart: check the labels before merging. **Show weaker matches** finds more, with false alarms. Tell me if it misses real doubles or flags too many.
59. [ ] **Photo check:** More → Clean-up → **Photo check** → Check photos. Blurry, too dark and washed-out photos are listed. **Retake these** walks you through them shelf by shelf and replaces each photo. **Looks fine** hides one you're happy with.

## Added in 0.20.0
60. [ ] **Parts on no machine:** More → Clean-up → **Not linked to any machine**. Parts are grouped by category. Tick some (or **All** in a group) and tap **Link to machine** to pick or add the machine. Bolts, fittings and other general stock: tick them and tap **Shop stock** so they stop showing. Shop stock can be switched off again in the part's edit form.
61. [ ] **Shelf photos:** open a shelf (scan its label, or tap a location) and tap **Take a shelf photo**. When you count that shelf, the photo is at the top. Tap it to see it full size, **Retake** or **Delete**. While counting a shelf with no photo, **Add a shelf photo** takes one there. Shelf photos go in full backups.

## Added in 0.21.0
62. [ ] **V-belt ID:** More → **Shop tables** → V-belt ID. Measure a belt you know (top width, thickness, tape around the back) and check it names the right section and number. Belts you stock in that size show underneath.
63. [ ] **Belt length:** Shop tables → Belt length. Enter two pulleys and the centre distance on a real drive and compare with the belt that's on it. If you measured the sheave OD, pick the belt section so it uses pitch diameter. **Centre distance** works the other way, for a belt you have.
64. [ ] **Hose:** Shop tables → Hose. Enter a hose ID and check the dash size, JIC end and pressures against the layline. Hose in stock whose description mentions that size is listed.
65. [ ] **Tables to check:** compare the belt sections, OD-to-pitch-diameter amounts and hose pressures with your supplier's charts and tell me anything that's off.

## Added in 0.22.0
66. [ ] **Use-by dates:** edit an O-ring, seal or adhesive part and set **Use by**, or tap **Work it out from a cure or made date** and enter the date on the bag (2Q24, 05/2024) and the shelf life in years. The part page shows how long is left.
67. [ ] **Shelf life list:** More → **Shelf life** lists dated parts: expired, within 30 days, within 90 days, later. The More row shows how many are expired or close.
68. [ ] **Motor amps:** Shop tables → Motor amps. Pick 3-phase and your voltage, check a motor you know. These are the code-table amps for wire and breaker sizing; overloads go by the nameplate.
69. [ ] **Fuse ID:** Shop tables → Fuse ID. Measure a fuse (cap diameter and length) and check it names the right class. Midget and Class CC are the same size: CC has a button on one end.
70. [ ] **Bolt torque:** Shop tables → Bolt torque. Pick inch or metric, the grade (head marks) and dry / oiled. Compare a few with the chart you use. The maker's torque spec always wins.

## Added in 0.23.0
71. [ ] **Lube points:** open a machine, under **Lubrication** tap **Add point**. Enter where (gearbox), the oil or grease (pick your stocked one from the list to link it), amount and how often. Tap a point to change or delete it.
72. [ ] **Lube chart:** More → **Lube chart** lists each oil and grease with every machine and point that takes it, and how much you have. Search by lubricant, machine or point.
73. [ ] **Voice search:** on the Parts tab, tap the microphone next to the camera and say a part # or what it is: “six two oh five”, “half inch NPT elbow”, “five sixteenths washer”. Check what it typed; tap the mic again to stop. Chrome may need a connection for speech on some phones.

## Added in 0.23.2
74. [ ] **Excel check on import:** export the CSV, open it in Excel, save, and import it back. If Excel changed any part numbers (1-8 became 8-Jan, 0042 became 42), the preview lists them before you tap Import.

## Added in 0.24.0
75. [ ] **Import the MC template:** save the MC import template to the phone. More → Import & export → **Import MC Inventory tab…**, pick the file, choose the cage the 69 items go in, tap Import. They arrive with quantity 0 and no shelf: Clean-up → **No location** lists them to place and count.
76. [ ] **Stockroom IDs:** Settings → **Maintenance Connection**: type the StockRoomID MC uses for each cage (leave blank to use the cage name).
77. [ ] **Export for MC:** Import & export → **Export MC file (.xlsx)**. Open it in Excel: Inventory has one row per Part #, InventoryStockrooms one row per Part # per cage with bins, on-hand and last counted date. Parts with no Part # and obsolete parts are left out (the message says how many).

## Added in 0.25.0
78. [ ] **Put away:** More → **Put away**. Pick the cage, type the shelf (or pick one from the list), then tap each part that sits there. Undo on the message. **All in cage** lets you move parts that already have a shelf.
79. [ ] **Ready for MC?:** Import & export → **Ready for MC?** (also in Clean-up) lists parts with no Part #, and Part #s with two descriptions or two units. Tap one to fix it.
80. [ ] **MC names:** edit a part → **Maintenance Connection (optional)**. The grey text is what the export will use; type to override Item name, Classification or MC category.
81. [ ] **Only changes:** after one MC export, Import & export shows **Only changes (N items)** for items added, edited or counted since.
82. [ ] **Photos for MC:** Import & export → **Photos for MC (.zip)**. Each photo is named like the Photo column in the MC file.
83. [ ] **Shelf names:** Clean-up → **Shelf names** lists shelves typed more than one way (A-1, A-01, a1). Pick the spelling to keep, tap Move. Undo on the message.
84. [ ] **Compare with MC on-hand:** once MC has stock, export its InventoryStockrooms tab, then Import & export → **Compare with MC on-hand…**. Lists items where MC and the phone disagree. Nothing is changed.

## Added in 0.26.0
85. [ ] **Retire in MC:** after an MC export (or MC import), delete or mark obsolete a part, or move it to another cage. Import & export shows **Retire in MC (N)**. Open it, **Copy list** to work from, set those items inactive in MC, then tap **Done — retired in MC**.
86. [ ] **Use MC's values:** import an MC Inventory tab with parts already on the phone. Under **Parts already on this phone**, pick **Use MC’s** to take MC's description, model and manufacturer (quantity, shelf, photos and notes stay). **Keep mine** only fills empty fields. Undo on the message.
87. [ ] **Two shelves in one stockroom:** Ready for MC? lists a Part # kept on two shelves in the same stockroom. MC has one Bin per item per stockroom.
88. [ ] **Put away shortcut:** long-press the app icon: **Put away** is under Scan, Add part and Due. (Android may need the app reopened once after the update to show it.)
89. [ ] **Storage:** Settings → Storage → **What’s using space?** shows part photos, shelf photos and machine files, and a bar for how full Chrome's space is.

## Added in 0.27.0
90. [ ] **MC shelves & on-hand:** once MC's InventoryStockrooms tab has rows, Import & export → **Import MC shelves & on-hand…**. **Keep mine** only fills parts with no shelf, and on-hand only for never-counted parts at 0. **Use MC’s** takes MC's Bin and OnHand everywhere. Undo on the message.
91. [ ] **Delete warning:** edit a part that's been in an MC file → Delete part. It says MC has it, and suggests Obsolete instead.
92. [ ] **Paper count sheet:** Count tab → under a cage, **Paper count sheet**. Print the PDF and check it lists each shelf with a line to write the count. With blind count on, the On hand column is left off.
93. [ ] **Shorthand:** search **brg** and see bearings (and the other way round). Settings → **Search shorthand** to add your own, like `PB = pillow block`.
94. [ ] **Did you mean:** search a misspelling (beraing) or a Part # with O for 0. It offers the fix and close Part #s. In one cage with no match, it offers to show the hits in all cages.
95. [ ] **What's new:** after this update, the Parts tab shows a short list of what changed. **Got it** hides it until the next update.
96. [ ] **Shelf stepping:** open a part on a shelf with others. **‹ ›** under the location (or swipe the info card left/right) goes to the next part on that shelf.
97. [ ] **Text size:** Settings → **Text size** Large / Larger. Works with glove mode.
98. [ ] **Copy Part #:** on a part's page, tap the Part # at the top. Paste it somewhere to check.
99. [ ] **Connect Drive:** Import & export → **Connect Google Drive**, pick your Google account, allow. It says **In sync**, and Drive has a folder **Inventory App** with **parts_master.csv**.
100. [ ] **Phone → Drive:** change a part's quantity on the phone. Within about 20 seconds (or tap **Sync now**), the CSV in Drive has the new number.
101. [ ] **PC → phone:** on the PC, download the CSV, change a description, then in Drive use **Manage versions → Upload new version**. Open the app (or **Sync now**): the phone has the change.
102. [ ] **Both changed:** change the same part on the phone and in the PC's CSV before syncing. The app asks you to pick, side by side. Pick one and **Apply and sync**.
103. [ ] **Deleted on PC:** delete a row in the PC's CSV and upload it. The phone removes that part and shows **Undo**.
104. [ ] **Reconnect:** after an hour or more, make a change. The Parts tab shows **Drive sync paused** with **Reconnect**; tapping it signs you back in and syncs.
105. [ ] **Excel-safe CSV:** give a part a description starting with `=` (like `=2 x 4`). Export the CSV and open it in Excel: it shows as text, not a formula. Import it back: the description is unchanged.
106. [ ] **Sync dot:** with Drive connected, the **More** tab has a green dot. Change a part: it turns amber, then green again after the sync.
107. [ ] **From the PC:** after a PC edit syncs, Import & export → **What came from the PC** lists the part and what changed. Tap it to open the part.
108. [ ] **MC copy in Drive:** export the MC file. The message ends "Copy in Drive", and Drive has **Inventory App › MC exports** with the file.
109. [ ] **Backup to Drive:** tap **Back up to Drive now** on Wi-Fi. Drive gets **Inventory App › Backups** with a .zip (this checks large uploads work on the real Google). Then switch on **Weekly backup to Drive**.
110. [ ] **Check before MC:** count a part well off its on-hand, then export the MC file. It shows the part first; **They're right: export** carries on.
111. [ ] **Your own column:** on the PC, add a column (like **Bin Notes**) to the Drive CSV, fill a few cells, upload as a new version. After a sync, a part's page shows it. Change a part on the phone, sync, and the column is still in the Drive file.
112. [ ] **Emptied CSV:** (test copy only) upload a version with just the header row. The app asks before removing anything; **All: this phone** puts everything back in Drive.
113. [ ] **No ID column:** rename the **ID** header on the PC and upload. Sync stops with a message and nothing changes; put the header back and it syncs.
114. [ ] **Description first:** the Parts list shows each part's description in bold on one line (long ones end in "…") and the Part # under it.
115. [ ] **Calmer list:** Parts shows shelf headings (Cage · shelf), one line per part, the Part # in grey under it, and photos only for parts that have one. A part at 0 shows a red **Out**.
116. [ ] **One menu:** tap **All parts ▾**, pick a cage: the headings drop the cage name and the part count appears. **Show all parts** clears it.
117. [ ] **Swipe:** swipe a part left with a gloved thumb. **Count** saves a number (with Undo), **Move** opens the move sheet, **Label** opens Labels with that part. A normal tap still opens the part.
118. [ ] **Recent first:** open a part, go back, search a word it shares with others: it's at the top.
119. [ ] **Shelf view:** tap a shelf heading. Parts used on machines show the machine names; **Photo walk (n)** walks only that shelf.
120. [ ] **Rest looks right:** count one part on a shelf, then tap **Rest looks right**: the others count as on record, with Undo.
121. [ ] **Auto theme:** Settings → Appearance → **Auto**. Light between 7 am and 7 pm, dark otherwise; it switches by itself.
122. [ ] **Home:** close the app fully and open it from the icon. It opens on **Home**: search, four shortcuts, **Needs you**, pinned and recent parts. Each shortcut opens the right screen.
123. [ ] **Search from Home:** type part of a description with gloves on. Matches show under the box; with one match, the keyboard's search key opens it. **See all in Parts** carries the words over.
124. [ ] **Scanner on Home:** with the Bluetooth scanner, scan a part label while on Home. It opens that part.
125. [ ] **Five tabs:** Home, Parts, Count, Equipment, More all fit and are easy to hit with a gloved thumb.
126. [ ] **Part page:** the description, big quantity and **Cage · shelf** are at the top. Tap the shelf to open it; **Move** still moves. **Details** and **History** open and close. **Look up** shows the supplier links.
127. [ ] **Pin:** pin a part from its page; it shows under **Pinned** on Home.
128. [ ] **More:** three groups (Everyday, Reference, App), no boxes.
129. [ ] **+ button:** scroll down Parts: the + slides away; scroll up a little and it comes back. The last part's quantity is never hidden.
130. [ ] **Swipe hint:** Parts shows "Swipe a part left" once; after **Got it** or a first swipe it stays gone.
131. [ ] **Colours:** a critical part shows an amber **Critical** outline; only parts at 0 (and expired shelf life) are red. Shortcut icons and the shelf link are grey; the open tab is blue.
132. [ ] **Normal case:** Settings → **Normal case** on. Parts, Home, shelves and the part page read "Bearing, ball 6205-2RS". Export an MC file: it is still ALL CAPS.
133. [ ] **Beep and buzz:** count a part that matches: one short beep and buzz. Count one that's different: a low double buzz. Scan a QR label: a beep. Turn it off in Settings: silent. Check the volume works with the phone on vibrate too.
134. [ ] **Undo on − / +:** tap + three times on a part: one toast "Quantity n (+3)". **Undo** puts it back where it started.
135. [ ] **Counted ago:** under the quantity it says "Counted today", "Counted 12d ago" or "Never counted".
136. [ ] **+ Photo:** a part with no photo shows a small **Photo** chip by the machines; take a photo and it appears big at the top.
137. [ ] **Continue count:** start a count, go Home: **Continue count · Cage n** with a progress bar opens it.
138. [ ] **All caught up:** with nothing due, Home's Needs you shows only "All caught up".
139. [ ] **Offline:** turn on airplane mode: Home and Parts show **Offline**; turn it off and the tag goes.
140. [ ] **Button colour:** Settings → **Button colour** → Teal: buttons, links and the open tab turn teal in dark and light; Critical stays amber, Out stays red. Back to Blue.
141. [ ] **Sunlight mode:** tap the sun on Home outside in daylight: white page, black text, heavier lines, a little bigger. Easy to read in the sun? Tap again to go back.
142. [ ] **Search tolerance:** search a real part # with O for 0 (62O5) or a fraction for a decimal (3/8 for .375): the part is found.
143. [ ] **Recent searches:** search for something and open a part. Tap the empty search box on Home or Parts: it's there; tap it to search again. **Clear** empties the list.
144. [ ] **Compare:** part page → **Compare** → pick a second part: two columns with the differences marked; **Only differences** and **Swap** work.
145. [ ] **Mark up:** a part photo → **Mark up**: draw an arrow and a circle with your finger, pick yellow, **Save**. The photo shows the marks; **Undo** in the toast puts the plain photo back.
146. [ ] **Nameplate:** Equipment → a machine → Edit → **Fill from nameplate photo** on a real motor: HP, RPM, volts, amps, Hz and phase fill in (check them), and show on the machine page.
147. [ ] **Scan streak:** Scan → **Streak**: point at QR labels along a shelf, one after another: each beeps once and lands in the list (holding one in view doesn't add it twice). **Done** shows what on that shelf wasn't scanned.
148. [ ] **Trash:** delete a test part: the toast says it's in Trash. More → **Trash** → **Restore**: it's back with its photo and history. A deleted photo can be restored too.
149. [ ] **Start-up:** close the app fully and open it: Home shows at once. With airplane mode on, open Settings, Shop tables and Trash: all open (they're kept offline).
150. [ ] **Box barcode:** a part → Details → **Scan box barcode**, point at the maker's barcode on its box: it links and goes back. Scan → that box again: the part opens. Scan a box nobody has linked: **Find the part** offers to link it.
151. [ ] **Seen on shelf:** scan a part's QR label, open the part: "Seen on shelf today" shows by the count line.
152. [ ] **Look-alike:** **+** new part, type a Part # you already have with a dash or space changed: "You may have this already" lists it; tap it to open.
153. [ ] **Shelf swipe:** open a part on a shelf with several parts, swipe left or right on the page (not on photos): the next / previous part slides in. The one-time tip goes away.
154. [ ] **Search at the bottom:** Settings → **Search at the bottom** on: Home's search box sits above the tabs, easy to reach one-handed. Turn it off if you don't like it.
155. [ ] **Label printer:** Labels → pick parts → **Print on** → your roll size → Make: one label per page, sized to the roll; print one on the label printer and check it scans.
156. [ ] **Dictate:** part page → Details → **Dictate**, say a short note, tap again: the note is saved ("Note added"). Also under Notes when editing.
157. [ ] **Photo inbox:** take 3–4 label photos with the camera app, then More → **Photo inbox** → Choose photos: each is read and matched; fix any wrong match with **Other part…**, then **Attach**. The photos are on the parts.
158. [ ] **Check a backup:** Import & export → **Check a backup…** → your latest backup .zip: "This backup is good" with its date and counts next to the phone's.

## Added in 0.35.1
159. [ ] **Offline reading after the update:** open the app once on Wi-Fi and wait a minute. Close it, turn on Airplane mode, wait 15 minutes, open it, and use **Fill from photo** on a label: it still reads. (Before 0.35.1 this could fail once the phone's browser cache expired.)
160. [ ] **Gloves + big text:** Settings → Glove mode on and Text size Larger, then count a shelf: each part shows its full Part # and name, with the count box under it.

## Added in 0.36.0
161. [ ] **Two-line descriptions:** Parts tab with long bearing descriptions: each row shows two lines, enough to see 2RS vs ZZ.
162. [ ] **Shelf progress:** count a shelf, enter one count: the bar under the shelf name fills a bit, and the header reads e.g. "Cage 2 · 1/4".
163. [ ] **Chip fade:** More → Size lookup: the tab chips fade at the right; slide them to the end and the fade moves to the left.
164. [ ] **Glove photo buttons:** Glove mode on, Text size Larger, edit a part: **Add photo** and **Fill from photo** sit fully on screen (under the photo).
165. [ ] **Undo bar:** Search at the bottom on. Open a part, tap **+**, go back Home: the "Quantity…" bar sits above the search box, not on it. Same with Glove mode on.
166. [ ] **Empty screens:** open an old link to a deleted part: **Open Trash** takes you to the Trash. An empty shelf says to tap **Move parts here**.

## Added in 0.37.0
167. [ ] **Replaced by:** open an old part → Details → **Replaced by…** → pick the new part → Save. The old part shows a "Replaced by" card that opens the new one; searching the old number lists both; scanning the old label shows the card.
168. [ ] **Count by the box:** count a shelf, tap the box button on a row: 3 boxes × 12 + 4 loose = 40, **Use 40**. Next time that part's box size is filled in.
169. [ ] **Count from a photo:** in the box panel tap **Count loose from a photo**, photograph 10–20 loose parts spread on white paper from above. Check the dots (tap to add or remove), **Use**.
170. [ ] **Not moved:** Parts → filter → Not moved → No change in 6 months: the list shows how long each has sat. (Fills in over time: it counts from when a part was added to the app.)
171. [ ] **Wire amps:** More → Shop tables → Wire amps, type 21: 10 AWG at 60 °C, 12 AWG at 75 °C.
172. [ ] **Flanges:** Shop tables → Flanges, bolt circle 7.5, 8 bolts: 4″ Class 150 with its gasket size. Measure a real flange in the plant and check.
173. [ ] **Phone copies:** Import & export → Copies on this phone → Show copies: a copy from today (made a little after opening the app). Restore one only if needed: photos stay.
174. [ ] **TalkBack (optional):** turn on TalkBack, count a shelf: each ✓ button says its part number.

## Added in 0.38.0
175. [ ] **Reel:** count a shelf with wire stocked in FT, tap the box at the top, then **Boxes** on the wire → **Reel**. Measure across the wound wire, the core and the inside width, tap the wire size: the feet show. Compare with a reel whose length you know. Next time only "across the wire" is empty.
176. [ ] **Spares sheet:** open a machine → **Spares sheet**: a PDF with each part, where on the machine, the shelf and on hand. Print it and scan its QR code.
177. [ ] **From a manual:** open a machine → **From a manual…** → pick a machine manual PDF from Downloads or Drive. Parts you stock are ticked; **Add**. Tap "Show … numbers you don't stock" to see the rest. A scanned manual says it has no text.
178. [ ] **This week's changes:** More → This week's changes: today's counts and edits. Undo one edit: the field goes back; the entry then says "changed again since".
179. [ ] **Bluetooth scale (if you have one):** count by weight → **Read from Bluetooth scale**, pick the scale: weights fill the box you last tapped. Scales with their own app may not show up.
180. [ ] **Smaller photos:** add a photo to a part: it shows as before. Import & export → MC photos still opens on the PC.
181. [ ] **Count rows:** count a shelf: rows without a box size have no box button and a wider count box. Box mode at the top gives a **Boxes** button on every row.
182. [ ] **Large text panels:** Text size Larger and Glove mode on, open Count by the box: the panel scrolls and Cancel/Use are reachable.

## Added in 0.39.0
183. [ ] **Can use instead:** open a part → Details → **Add a part that can be used instead…** → pick another → **Link**. Set the first part to 0: its page shows "None left · use instead" with the other part's shelf. Search its number: the stand-in is listed under it with a "Use instead" tag.
184. [ ] **Stand-ins on machines:** a machine with that part shows "Use instead: …" under it; its **Spares sheet** prints "Use … (qty)" under the shelf.
185. [ ] **Datasheet:** part page → **Add a datasheet (PDF)** → pick a maker's PDF. It says "searchable". Search a word that is only in the PDF: the part comes up. Turn on airplane mode and open the PDF.
186. [ ] **Read a filled sheet:** print a Paper count sheet, write counts on a few rows (clear, separate digits), then Cycle count → **Read a filled sheet** → photograph it flat in good light. Fix any wrong numbers, untick rows you don't want, **Save**. The counts show in that cage's count.
187. [ ] **Measure:** More → **Measure from a photo**, lay a bank card next to a bearing, photo from straight above. Tap the card's two short ends, pick **OD**, tap across the bearing. Compare with calipers. **Look up** opens Sizes.
188. [ ] **Locked backup:** Import & export → **Set a password**, make a backup: the file ends in .locked. Restore it: it opens on this phone without asking. On another phone (or after Turn off) it asks for the password; a wrong one says so. **Write the password down**: without it the backup can't be opened.
189. [ ] **Screen stays on:** count a shelf and wait past the screen timeout: the screen stays on. Leave the count: it times out as usual again.

## Added in 0.40.0

190. [ ] **New paper sheet:** Cycle count → Paper count sheet. Each row has five light grey boxes, and the top right says "SHEET XXXX PAGE 1 OF n". Write one digit per box, from the left; leave a part's boxes empty if you didn't count it.
191. [ ] **Read it back:** Cycle count → **Read a filled sheet** → photograph the page. Every row on the page is listed, even one whose Part # is smudged. A digit it can't read shows **?** with the row unticked: type it in. With several pages it says which pages are still to photograph.
192. [ ] **None left:** open a part with 0 on hand and nothing linked as "can use instead": a card asks "Can another part be used instead?" with same-size parts. **Link** one (Undo works). On another 0 part tap **Not now**: it doesn't ask again for that part.
193. [ ] **Find parts that might fit:** part page → Details → Can use instead → **Find parts that might fit** lists same-size parts and parts listed under the same number, or says there are none.
194. [ ] **Scanned datasheet:** add a scanned PDF (or a photo of a datasheet) to a part. It says "Reading scanned … page 1 of n", then "searchable (read by OCR)". Search a word from it: the part comes up.
195. [ ] **Glove mode taps:** turn on glove mode. On Edit part, the × on a machine chip is easy to hit with a glove; so are the tick boxes in Clean-up and on Read a filled sheet.
196. [ ] **Measure, snapping:** Measure from a photo. Tap a little off an edge: the dot jumps onto it (turn **Snap dots to edges** off and it stays where tapped). For a thick bearing lying flat, open "Part sticks up above the card?", enter its width in mm and about how high the phone was: the reading gets a little smaller.
197. [ ] **More: find a tool:** More → type "torque" in **Find a tool**: Shop tables comes up. Open a tool three times: it moves to **Most used** at the top.
198. [ ] **Share into the app:** reinstall or update the app from Chrome first. In Gmail, Files or Photos, Share a PDF or photo → pick **Parts**. It opens "Shared to the app": choose Datasheet or Photo, **Add to a part…**, pick the part. It opens the part with the file on it.
199. [ ] **Has the shelf changed?** On a count shelf with a shelf photo, tap **Has it changed? Take a photo**. Same shelf: "Looks the same as on …". Move or take some parts: "Some changes" or "Looks different". Nothing is counted for you.
200. [ ] **Backup check-up:** six months after the first backup, Home shows **Backup check-up**. Start: type the backup password from memory (it says right or wrong), check the newest backup opens, then **Done**. × or Next week brings it back in a week.
201. [ ] **Spoken prompts:** count a shelf by voice (mic button). The phone reads out each part (what it is, then the Part #); say the count after it finishes. The speaker button turns reading off. If your count is a number in the Part # (say "2" for 6205-2RS) and nothing happens, say it again.

## Added in 0.41.0

202. [ ] **Count cards:** Labels → Shelves → tick **QR starts a voice count** → print a shelf label. Scan it with the phone's camera: the app opens straight into counting that shelf with the mic on (if it doesn't speak, tap the speaker once). A label printed without the option still opens the shelf's list.
203. [ ] **Short Part #s spoken:** count a shelf by voice with a long Part # (over 8 letters and digits): the phone says "ending" and its last 4.
204. [ ] **Where the shelf changed:** on a count shelf with a photo, take a new one after moving a few parts. Tap **Show where it changed**: the last photo and the new one side by side, the changed areas in red.
205. [ ] **Handwriting beside each count:** Read a filled sheet: each row shows a small picture of its boxes next to the number read. Check them against each other.
206. [ ] **Recovery page:** Import & export → **Print a recovery page**. It says where the backups are, the last backup date, and the steps for a new phone. With a backup password set, it says one is needed but never shows it.
207. [ ] **Ghost parts walk:** Cycle count → **Ghost parts walk**: parts with no count and no quantity change in a year, in shelf order. Count one: it leaves the list.
208. [ ] **Voice note:** part page → **Record a voice note**, say something, tap to stop. A "Voice note" strip shows at the top of the part; tap to play. It's in the datasheet list too (share, remove). Make a backup and restore it: the note comes back.
209. [ ] **Share a link:** in Chrome on a maker's page, Share → **Parts** → **Save as a part's spec link…** → pick the part. Its spec link opens that page.
210. [ ] **Ideas without a size code:** a filter (or fuse, belt) with 0 on hand: "Might fit" lists parts of the same kind with the same numbers in the description (10 micron, 20 in), not a different micron.
211. [ ] **Machine parts by photo:** machine page → **By photo…** → photograph a part from the machine's kit. Tap **Add** on the right match: it's added and the camera opens for the next one. **Undo** in the bar takes it off.

## Added in 0.42.0

212. [ ] **Count card Start:** scan a shelf label printed with **QR starts a voice count**. The count opens with a big **Start counting** button; tap it and the phone reads the first part out.
213. [ ] **Rename a voice note or datasheet:** part page → the pencil beside a file → type a name → Save. The ending (.pdf, .webm) stays. **Undo** puts the old name back.
214. [ ] **Gone on the ghost walk:** Cycle count → Ghost parts walk → **Gone** on a part that isn't there. It's counted as 0 and marked obsolete. **Undo** brings it back.
215. [ ] **Lend:** part page → **Lend** → who has it and how many. The quantity drops and a card shows who has it. **Back** puts them on the shelf again; **Used** leaves them used. After a week, Home shows **Lent out over a week**; More → **Lent out** lists them all.
216. [ ] **Heads-up:** a part with an open to-do, a loan over a week, a last count that was off, or no movement in a year shows a short heads-up near the top. The to-do line opens the to-dos.
217. [ ] **Walking order:** after two or three counts of a cage, Due for a count lists its shelves in the order you walked them ("in the order you usually walk them").
218. [ ] **Ask the datasheets:** part page with a datasheet → type a question (e.g. "max pressure") → the best matching lines show, with the file and page. Files **not read yet** (added before 0.42, or with no signal) offer **read them now** first.
219. [ ] **Year-end count pack:** Cycle count → Year-end → **Count pack** → PDF: a page per cage with every count that was off (Part #, location, expected, counted, difference, date) and lines for Counted by / Reviewed by.
220. [ ] **Tag parts on a shelf photo:** open a shelf photo → **Tag parts** → tap where a part sits → pick it. Later, a new photo that changed there says **Check these:** with that Part #. Tags stay when the photo is retaken.
221. [ ] **Handwriting learned:** read a filled sheet and fix a few misread numbers, then save. After about 20 digits, a box OCR can't read may be filled from your handwriting, marked **suggested** and left unticked: check it, then tick. Read a filled sheet shows how many digits were learned, with **Forget them**.
222. [ ] **Lend, quick taps:** lend a part and tap **Lend** twice fast → lent once. Tap **Back** twice fast → comes back once. For a part in feet, lend 0.5. Tap **+** three times fast on a part → goes up by 3.
223. [ ] **PC delete goes to Trash:** delete a row in the CSV on the PC, then sync → the phone says it removed the part, and More → **Trash** has it for 30 days, with its photo and counts.
