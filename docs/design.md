# Training log

Home reads like the cover of a training notebook. A drawing of three weight plates sits above the program name. Inside, generous margins, strong names and lightly ruled rows make it easy to find a day or review a lift between sets. The single filled action is the next thing the lifter can do.

## 1. Color and appearance

Use these hex values in the theme palette. At the root, convert each to space-separated RGB channels with `vars()`. Tailwind utilities read `rgb(var(--token) / <alpha-value>)`. Give native navigation, symbols, fields and status bars the corresponding palette directly.

| Token | Light | Dark | Sage | Sand | Plum |
|---|---|---|---|---|---|
| `background` | `#F7F6F0` | `#171B17` | `#EFF3ED` | `#F7F1E5` | `#221C23` |
| `surface` | `#FFFFFF` | `#222821` | `#FBFDF9` | `#FFFCF6` | `#2D252E` |
| `tint` | `#E4ECD9` | `#303C2B` | `#D7E7D8` | `#F0DFC2` | `#433345` |
| `rule` | `#D2D6C9` | `#414B3E` | `#C9D5C8` | `#DAD0BF` | `#504451` |
| `outline` | `#788171` | `#83917D` | `#708271` | `#88755E` | `#9C899F` |
| `text` | `#20251F` | `#F4F5EA` | `#1C3025` | `#33291E` | `#FAEFF8` |
| `muted` | `#555F54` | `#B6BDB0` | `#4E6355` | `#675B4C` | `#CAB9CA` |
| `accent` | `#28573E` | `#C6E39A` | `#285E48` | `#834622` | `#E6BCE1` |
| `on-accent` | `#FFFFFF` | `#1A271A` | `#FFFFFF` | `#FFFFFF` | `#312032` |
| `danger` | `#A43135` | `#FFA5A0` | `#A43135` | `#A43135` | `#FFA5A0` |

- **Background** is the paper across navigation, pages and footers. **Surface** fills inputs and secondary buttons. **Tint** fills the program panel, active marker and pressed row.
- **Rule** divides related rows. **Outline** defines editable fields. **Text** is ink, **muted** is readable secondary text. Use the same muted ink for placeholders.
- **Accent** draws the plate illustration, signifies focus, and fills the primary action. Use **on-accent** for its text and symbols. **Danger** accompanies explicit destructive wording or an error message.
- Text, muted text and accent ink on the three reading surfaces meet 4.5:1 across all five palettes. Input outlines against the page and field meet 3:1. Use active, saved, skipped and selected labels with each state.

**Custom.** Choose a Light or Dark base and one named accent. Use the corresponding swatch below and the base's on-accent ink. For the tint, mix 12% accent with 88% base background in sRGB, rounding each channel to the nearest integer. Keep the base's remaining tokens. The example button and plate drawing should reflect the selection immediately.

| Swatch | Light base | Dark base |
|---|---|---|
| Forest | `#28573E` | `#C6E39A` |
| Teal | `#166459` | `#91DCC5` |
| Blue | `#275982` | `#A4D1F4` |
| Indigo | `#414F87` | `#BDC9FF` |
| Violet | `#5A4484` | `#D8BDF4` |
| Plum | `#704368` | `#E6BCE1` |
| Rose | `#8C405F` | `#FAB6CF` |
| Brick | `#884337` | `#F5B6A2` |
| Ochre | `#73531F` | `#E8CA88` |
| Slate | `#485863` | `#BED3E0` |

System is the default and follows the phone. Explicit Light, Dark, Sage, Sand and Plum each have a fixed appearance. For native controls, Plum uses dark appearance and Sage and Sand use light appearance.

## 2. Type and layout

Use the system sans serif in scalable native Text. Tight tracking belongs on the large titles. Use tabular numerals for day order, set values and the timer.

| Role | NativeWind | Size / line height |
|---|---|---|
| Program name or page title | `text-display font-bold tracking-tight text-text` | 38 / 44 |
| Empty-state or sheet title | `text-heading font-semibold tracking-tight text-text` | 26 / 32 |
| Day, exercise or section | `text-row font-semibold text-text` | 20 / 26 |
| Body, input, action | `text-body text-text`, `font-semibold` on actions | 17 / 24 |
| Status, field label, date, note | `text-meta text-muted`, `font-semibold` on labels | 14 / 20 |

The spacing scale uses 4, 8, 12, 16, 20, 24, 32, 40, 48, 56 and 64 logical pixels. The corresponding Tailwind keys are 1, 2, 3, 4, 5, 6, 8, 10, 12, 14 and 16. Use 20-point page gutters and 32 points between major sections. Center the column up to 640 points wide. Keep fixed heights for artwork only. Rows, labels, inputs and action bars grow with text.

Use a safe-area root `flex-1 bg-background` and scrolling content `w-full max-w-[640px] self-center px-5 pb-6`. Home handles all four safe edges. On stacked screens the native header handles the top edge. Use an opaque paper-colored header, ink-colored back control, minimal back title and no shadow. Put full, wrapping titles in the scrolling content. Name forms use native modal presentation and an explicit close control. Use the platform's normal stack motion.

## 3. Components

| Component | Construction and behavior |
|---|---|
| Program cover | `overflow-hidden rounded-cover bg-tint`. Put the tilted barbell sleeve at the upper right, in accent and cover ink. Give it its own band above the title. Use the smaller drawing beside “Active program” on populated Home. Text area `items-start px-5 pb-6 pt-2`. Hide artwork from accessibility. |
| Primary action | `min-h-12 max-w-full flex-row items-center justify-center gap-2 rounded-control bg-accent px-4 py-3`. Label `shrink text-center text-body font-semibold text-on-accent`. An optional 18-point symbol reinforces the verb. Pressed state `active:opacity-80`. |
| Secondary / destructive | Same target. Secondary uses `border border-rule bg-surface` and ink text. Delete uses `bg-transparent text-danger`, separated from Save by space and a rule. Disabled uses surface and muted ink with native disabled state. |
| Ruled list | Section title with `border-b border-rule pb-3`. Day row `min-h-16 flex-row items-center gap-3 border-b border-rule py-3`. Number `min-w-[32px] text-meta font-semibold tabular-nums text-muted`, name `flex-1 text-row font-semibold text-text`. Attach a trailing control only when it does something. |
| Status | Active marker `self-start flex-row items-center gap-1 rounded-full bg-tint px-3 py-1`, check and “Active” in accent. A printed “Active program” label serves the same purpose on the cover. Use a check and “Saved” beside recorded sets. |
| Footer | Use a safe bottom inset and `w-full max-w-[640px] self-center bg-background px-5 py-3`. One full-width action on lists, Previous and Next on sessions. Allow session actions to wrap or stack. |
| Field | Persistent `text-meta font-semibold text-text` label above `min-h-14 rounded-control border-2 border-outline bg-surface px-4 py-3 text-body text-text focus:border-accent`. Show an example as placeholder. Invalid state uses a danger outline and specific `text-meta text-danger` error below. Announce validation errors. |
| Empty state | `items-start rounded-cover bg-tint p-5`. One wrapping heading, one sentence when it explains the next step, one action after `mt-6`. Use the illustrated cover on Home. Render empty content after loading resolves. |
| More and confirmations | Ellipsis in a 48 × 48 target labelled with the item's name. Open a bottom-aligned, scrollable `rounded-cover bg-background p-5` sheet over `bg-black/50`. Show the full item name, `min-h-14 border-t border-rule py-3` action rows, then Cancel. Boundary moves read “Unavailable”. Use a native alert with the affected name, consequence, Cancel and a named destructive action. |
| Icon and press state | Use SF Symbols on iOS and corresponding Material Symbols on Android. Label every icon-only control, give controls a button role and expose expanded, disabled or selected state as appropriate. Use `active:bg-tint` for pressable list surfaces. |

Cover corners are 20 points and control corners 14. Use 48-point controls wherever the app draws them. Allow full names to wrap. At large type, move actions onto their own line before they squeeze a name or an input. Keep form actions reachable with the keyboard open.

## 4. Home and program management

### Home · `/`

The masthead pairs the three-plate mark and “Training log” with **Programs**. Add **Settings** when its route exists. The main panel changes with the actual state.

| State | Cover and next action |
|---|---|
| First launch | Large plate drawing, “Build your first program.”, “Group your training days in one place.” and **Create program**. |
| Programs exist, none active | “Choose a program to train.” and **Choose program**. Open Programs to select one. |
| Active program, no days | Small drawing, “Active program”, full program name, “Add your first training day.” and **Edit program**. Open program detail. |
| Active program with days | Program cover with real day count. Below, “Training days” and the ordered, two-digit day rows. |
| Session in progress (session step) | Give the in-progress day name, “In progress” and **Resume** priority above the day list. Support one running session across programs. |

When sessions ship, show **Up next** in text on the day following the latest completed or skipped session in the rotation, wrapping to the beginning. Initially suggest the first day. Any day with exercises can **Start** while there is no running session. Start opens its first exercise. For an empty day, show **Add exercises**. Resume opens the existing session. Until those routes and data exist, day names on Home are read-only.

### Programs · `/programs`

Large “Programs” title, then a ruled list. The full-width name target and chevron open the program. Below the name, show the checked Active marker or a separate **Set active** action. Exactly one program can be active at a time. Creation activates the first program when none is active. Let long names use the full row width.

Use the fixed **Create program** footer on populated lists. An empty list presents “No programs yet.” with the action in the panel.

### Program · `/program/[programId]`

Keep **Edit** in the native header. Start content with the active marker when applicable, then the complete program name. “Training days” introduces the ordered rows. Each ellipsis offers Rename and Delete. Reorder by dragging the muted grip at the end of a row, after More, in its own 48-point target; show it when there are two or more days. A short hold lifts the row onto tint, the rows make room as it moves, and the new order saves once, on drop. If saving fails, an alert says why and the row moves back. Screen readers can't drag, so the day name carries Move up and Move down actions, with no visible buttons and no move past either end. Confirm that deleting a day preserves past workouts. New days append at the end.

**Add day** lives in the footer, or in “Add your first training day.” when empty. A missing program offers **View programs**. Once the day editor exists, make the name open it and give it a chevron. Keep More a separate target.

### Name forms · `/edit-program` and `/edit-day`

Use the same short sheet for creation and renaming. Full title (“New program”, “Edit program”, “New day” or “Rename day”), labelled name field, then **Create program**, **Create day** or **Save changes**. Autofocus new names. The keyboard's Done action submits. Preserve the typed value and show the error under the field if saving fails.

On Edit program, put **Delete program** below a rule. Confirm loss of that program's days, exercises and workout history. Keep the existing block on deleting a program with a workout in progress.

## 5. Day editor · `/day/[dayId]`

Use the program detail layout with the day name as title. Each ruled placement has an ordinal, a wrapping exercise name, the suggestion (for example, “4 × 10”), and the placement's program note in muted metadata. **Add exercise** is the footer action. When empty, put it below “No exercises in this day.” Tap a name to edit. More offers Remove. Reorder placements by the grip, as on the program page, with the same Move up and Move down actions for screen readers. Confirm removal from this day and preservation of history.

The form order is Name, matching suggestions, Suggested sets, Suggested reps, Program note, Save. Use field and modal classes above. Suggestions are `min-h-12 border-b border-rule py-3` pressable rows. Offer seeded library names and existing exercises in this program. Show existing prescriptions as “Squat · 5 × 5”. A new name joins the library. Sets take a positive integer and reps accept text such as `10` or `8-12`.

Exercise identity uses the program, case-insensitive name, suggested sets and reps. An identical prescription on another day of this program shares its history. Reject a duplicate placement on the same day. A changed identity re-points the placement and preserves its former history. Explain the consequence next to the changed prescription. Program notes belong to placements and can differ across days.

## 6. Session · `/session/[sessionId]`

Show one exercise on each page of a single session route. The scroll order is day and progress (“Exercise 2 of 5”), full exercise name, suggested prescription, program note, today's sets, today's note, then history. Use the display style for the lift and muted metadata for its prescription and note. Keep Previous and Next in the safe-area footer. Previous is disabled on the first exercise and **Finish** replaces Next on the last.

**Today's sets.** Align the section heading with the timer using `flex-row flex-wrap items-center justify-between gap-2`. Use a ruled group with column headings Set, kg and Reps. Each row has its number, a decimal weight field, integer rep field, **Save** and **Remove**. Set values use `text-row font-medium tabular-nums`. Keep fields at least 56 points high and actions at least 48. At 360 points, reserve 20-point page gutters and put row actions below the inputs whenever they cannot fit at full size. Large type can stack the fields with individual labels. Each input and icon action has a label including its set number.

- Open with exactly the suggested set count. Prefill matching positions from the most recent non-skipped session with saved sets for this identity. Leave unmatched positions blank. Extras from that session stay in history.
- Accept nonnegative decimal kg (dot or comma) and positive whole reps. Offer a keyboard-dismiss action. Show validation below the affected row. Prefilled suggestions count only after Save.
- Save changes the row to a check and **Saved**, a readable weight × reps result, and **Edit**. Allow correction or confirmed removal of a saved set. Remove an unsaved row immediately. Renumber rows in order.
- **Add set** appends an unsaved row, copying the preceding values when available. With no rows, show “No sets logged.” and Add set. The number actually saved is the record.
- Edited, unsaved rows live in memory. Before leaving them, offer **Keep editing** and **Discard unsaved changes**. Untouched prefill can be left silently. The separate multiline **Today's note** saves for this exercise and session.

**Rest.** In the heading, use `rounded-full bg-tint px-3 py-1` and `text-meta font-semibold tabular-nums text-text`. Show “Rest —” before the first save. Saving a new set resets the timer to **Rest 0:00**. Count up using elapsed time from the last save timestamp, including time spent in the background or on another exercise. Editing or deleting a saved row leaves that timestamp intact. Read the elapsed value on focus and keep per-second updates silent to screen readers. No target or alarm.

**History.** After `mt-8 border-t border-rule pt-6`, show “History · This program”. List the latest three prior sessions for this identity, newest first. Use date and recorded day name, actual saved sets such as “20 kg × 10”, the session note if present, and the explicit **Skipped** state when applicable. Exclude the current session. **Show older** expands the list. For an empty history use “Your first session with this exercise.”

**Skip and finish.** Put Skip exercise, Skip day and Finish workout in More. Confirm Skip exercise by name, keep already saved sets and notes, record the skip, then advance. Revisiting a skipped exercise shows **Exercise skipped**, **Undo skip** and history. Confirm Skip day by name, retain saved work, mark the session skipped and advance the rotation. Finish confirms the saved-set count and the exercises with no saved sets. Mark unperformed exercises skipped and discard unsaved suggestions. Back returns to Home with the session available to resume.

## 7. Settings · `/settings`

Use a wrapping “Settings” title and two ruled sections. **Appearance** lists System, Light, Dark, Sage, Sand, Plum and Custom. Options use `min-h-14 flex-row items-center gap-3 border-b border-rule py-3` with a palette sample, full name and a check on the selected row. Expose selected state and apply changes immediately. Persist the choice in `expo-sqlite/kv-store`.

Custom reveals Light and Dark base controls, ten named swatches and a sample action. Default to Light + Forest. Swatches use 48-point targets in a wrapping grid, five across when space allows. Add a visible check with contrasting ink and announce each name and selected state.

**Data** has separate **Export data** and **Import data** rows. Export shares one JSON file with `schemaVersion` and every database table, including the exercise library. An empty database can be exported. Theme preferences belong to the device and stay out of the backup.

For import, choose a file, validate its schema and references, then show program and session counts. Explain replacement of all local workout data and offer the chance to export first. Ask **Replace all data?** with Cancel and **Replace data**. Replace in one transaction. An invalid file shows a readable error and leaves existing records intact.
