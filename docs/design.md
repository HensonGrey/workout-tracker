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
| Secondary / destructive | Same target. Secondary uses `border border-rule bg-surface` and ink text. Every delete is a trash icon (SF `trash`, Material `delete`) with no text: 26 points in `danger` red, larger than the 20-point icons elsewhere, centred in a target of at least 48 points. It is labelled with the item and opens a native confirmation. Each list row ends with one, deleting that item from the list it appears in: programs on Programs (“Delete Strength”), days on Home (“Delete Day A”), exercises on the day editor (“Remove Squat from Day A”). Headers have none, so a page never shows two kinds of trash. Disabled draws it in muted ink with native disabled state. |
| Ruled list | Section title with `border-b border-rule pb-3`. Day row `min-h-16 flex-row items-center gap-3 border-b border-rule py-3`. Number `min-w-[32px] text-meta font-semibold tabular-nums text-muted`, name `flex-1 text-row font-semibold text-text`. Make the row body a single target. The row's trash icon is a second target at its right edge, inside the same rule. Names and metadata wrap within the width left of it. |
| Add | A plus with no text: a 48-point `rounded-full bg-accent` circle with on-accent ink, labelled for screen readers (“Add exercise”, “Add day”, “Create program”). It sits `pt-3` directly below the last row, aligned with the list's left edge, and scrolls with the list; lists never pin it to the bottom of the screen. Disabled uses surface, a rule border and muted ink. |
| Status | Active marker `self-start flex-row items-center gap-1 rounded-full bg-tint px-3 py-1`, check and “Active” in accent. A printed “Active program” label serves the same purpose on the cover. Use a check and “Saved” beside recorded sets. |
| Footer | Sessions only: a safe bottom inset and `w-full max-w-[640px] self-center bg-background px-5 py-3` with Previous and Next. Allow session actions to wrap or stack. |
| Field | Persistent `text-meta font-semibold text-text` label above `min-h-14 rounded-control border-2 border-outline bg-surface px-4 py-3 text-body text-text focus:border-accent`. Show an example as placeholder. Invalid state uses a danger outline and specific `text-meta text-danger` error below. Announce validation errors. |
| Empty state | An empty list shows one short `text-body text-muted` line (“No exercises yet.”) with the add plus below it, where the first row would be. A missing program or day uses `items-start rounded-cover bg-tint p-5` with one wrapping heading and one action after `mt-6`. Use the illustrated cover on Home. Render empty content after loading resolves. |
| Editable title | The full title is the only rename control; there is no separate Rename button. It is one target labelled “Rename” and the current name (“Rename Day A”), with `active:bg-tint`. Tap to replace the title with a labelled, focused name field, Save changes and Cancel. Cancel restores the original title. |
| Confirmation | A native alert names the saved item, states what happens to its data and offers Cancel and an explicit Delete or Remove action. |
| Icon and press state | Use SF Symbols on iOS and corresponding Material Symbols on Android. Label every icon-only control, give controls a button role and expose expanded, disabled or selected state as appropriate. Use `active:bg-tint` for pressable list surfaces. |

Cover corners are 20 points and control corners 14. Use 48-point controls wherever the app draws them. Allow full names to wrap. At large type, move actions onto their own line before they squeeze a name or an input. Keep form actions reachable with the keyboard open.

## 4. Home and program management

### Home · `/`

The masthead pairs the three-plate mark and “Training log” with **Programs**. Add **Settings** when its route exists. The active program cover opens program detail. The main panel changes with the actual state.

| State | Cover and next action |
|---|---|
| First launch | Large plate drawing, “Build your first program.”, “Group your training days in one place.” and **Create program**. |
| Programs exist, none active | “Choose a program to train.” and **Choose program**. Open Programs to select one. |
| Active program, no days | Small drawing, “Active program”, full program name, and “Add your first training day.” Tap the cover for program detail, where the plus adds a day. |
| Active program with days | Program cover with real day count. Below, “Training days” and ordered, two-digit day rows. Tap anywhere on a day to open its editor. A red trash icon at the right of each day (“Delete Day A”) asks before deleting: the native alert says that the day leaves the program and its past workouts stay in history, and offers Cancel and **Delete day**. A workout in progress on that day blocks deletion and the alert explains how to proceed. |
| Session in progress (session step) | Give the in-progress day name, “In progress” and **Resume** priority above the day list. Support one running session across programs. |

When sessions ship, show **Up next** in text on the day following the latest completed or skipped session in the rotation, wrapping to the beginning. Initially suggest the first day. Any day with exercises can **Start** while there is no running session. Start first asks for today's body weight, then opens its first exercise. For an empty day, show **Add exercises**. Resume opens the existing session. Keep the day name as a direct link to its details when adding the separate Start or Resume action.

### Programs · `/programs`

Show a large “Programs” title above the ruled list. Tap anywhere on a program row to open it. The current program has a check and the word “Active”. **Set active** lives on the selected program’s details. Creation activates the first program when none is active. A red trash icon at the right of each row (“Delete Strength”) asks before deleting: the native alert says that deletion removes the program’s days, exercises and workout history, and offers Cancel and **Delete program**. A workout in progress in that program blocks deletion and the alert explains how to proceed.

The plus (“Create program” to screen readers) sits directly below the last program row and scrolls with the list. An empty list shows “No programs yet.” above it.

### Program · `/program/[programId]`

Show the active marker or **Set active** above the editable program title. The header has only native Back; the program itself is deleted from its row on Programs. Under “Training days”, a tap anywhere on a numbered row opens that day. With two or more days, show “Hold and drag to reorder.” once beneath the section heading.

Hold a row for 160 ms to lift it. Allow 8 points of finger movement during the hold so a quick swipe scrolls. Use a slight lift and a tinted background while dragging. Rows make room as the finger moves and the list scrolls near its edges. Rows appear immediately when the screen opens. Save a changed order once on drop. On failure, show an alert and restore the stored order. Each row exposes Open and the available **Move up** and **Move down** screen-reader actions. Announce the new position after a screen-reader move.

The plus (“Add day”) sits directly below the last day row, or below “No training days yet.” when empty. New days append at the end. Days are deleted from their rows on Home, so day rows here have no trash icon. A missing program offers **View programs**.

### Name forms · `/edit-program` and `/edit-day`

Creation opens a short sheet with “New program” or “New day”, a focused name field and one **Create program** or **Create day** action. Tapping the title on program or day details renames it inline with the same field and validation. The keyboard’s Done action and the visible button submit once, even when tapped together. A failed save keeps the draft, announces the error under the field and allows a retry.

## 5. Day editor · `/day/[dayId]`

Use the editable day title and the same row tap, hold-to-reorder and screen-reader actions as program detail. Each ruled placement has an ordinal, a wrapping exercise name, its prescription (for example, “4 × 10”) and its program note in muted metadata. Tap the row to edit the exercise. A red trash icon at the right of each placement (“Remove Squat from Day A”) asks before removing it from the day. The native alert says “Remove Squat?” and “This removes it from Day A. Its past workouts stay in history.”, and offers Cancel and **Remove exercise**. The list then reloads. The row body is the drag handle, so tapping or holding the trash never opens or lifts the row. The plus (“Add exercise”) sits directly below the last placement, or below “No exercises yet.” when empty. The header has no trash icon; the day is deleted from its row on Home.

The form order is Name with its matching suggestions, then one line `[Sets] × [Reps]` with **Note** to its right, then Save. Sets and reps are suggestions only internally. “Suggested” never appears in the UI, here or on the session screen: the fields are “Sets” and “Reps”. Sets is 56 points wide, Reps 88 and Note at least 112, and all three scale with the text size. When the line can't hold them at a large size, the note wraps below and fills the width. The placeholders read as one example prescription: “3”, “8-12” and “@90%”. A sets or reps error outlines its field and shows below the line. Use field and modal classes above. Suggestions are `min-h-12 border-b border-rule py-3` pressable rows that appear only once a name is being typed: never on an empty field, and never just for the name an existing exercise opens with (owner, 22-11-2026). Offer seeded library names and existing exercises in this program that match the typed text. Show existing prescriptions as “Squat · 5 × 5”. Exclude prescriptions already on this day. Other prescriptions for the same lift remain eligible. A new name joins the library. Sets take a positive integer and reps accept text such as `10` or `8-12`.

**Include body weight** (owner, 28-11-2026; design by GPT-6.2 Astra). Put an **Include body weight** switch on its own line below the sets × reps line, before Save. The whole labelled row is one switch target, and it exposes its on or off state to VoiceOver and TalkBack. When the switch is on, one muted line beneath it reads “Enter only the weight you add during a workout.”
- A new prescription starts with the switch on when its name matches Dips, Pull-Up, Chin-Up, Push-Up, Muscle-Up or Inverted Row, whether typed or picked, using the same case and spacing rules as names. Other names start with it off.
- A manual choice sticks while the form is open.
- When the name, sets and reps match an existing prescription in this program, show that prescription's setting.
- The setting belongs to the exercise, so it applies on every day that uses it. It is not part of the exercise's identity.
- Once the exercise has saved sets, its history depends on the setting. Replace the switch with plain text, “Includes body weight” or “Uses entered weight only”, and show “To log weight differently, use a new exercise name.” beneath it.

Exercise identity uses the program, case-insensitive name, sets and reps. An identical prescription on another day of this program shares its history. Reject a duplicate placement on the same day. A changed identity re-points the placement and preserves its former history. Explain the consequence just below the sets × reps line. Program notes belong to placements and can differ across days. The edit form ends with Save; removal lives on the day's rows.

## 6. Session · `/session/[sessionId]`

Show one exercise on each page of a single session route. The scroll order is day and progress (“Exercise 2 of 5”), full exercise name, suggested prescription, program note, today's sets, today's note, then history. Use the display style for the lift and muted metadata for its prescription and note. Keep Previous and Next in the safe-area footer. Previous is disabled on the first exercise and **Finish** replaces Next on the last.

**Today's sets.** Align the section heading with the timer using `flex-row flex-wrap items-center justify-between gap-2`. Use a ruled group with column headings Set, kg and Reps. Each row has its number, a decimal weight field, integer rep field, **Save** and **Remove**. Set values use `text-row font-medium tabular-nums`. Keep fields at least 56 points high and actions at least 48. At 360 points, reserve 20-point page gutters and put row actions below the inputs whenever they cannot fit at full size. Large type can stack the fields with individual labels. Each input and icon action has a label including its set number.

- Open with exactly the suggested set count. Prefill matching positions from the most recent non-skipped session with saved sets for this identity. Leave unmatched positions blank. Extras from that session stay in history.
- Accept nonnegative decimal kg (dot or comma) and positive whole reps. Offer a keyboard-dismiss action. Show validation below the affected row. Prefilled suggestions count only after Save.
- Save changes the row to a check and **Saved**, a readable weight × reps result, and **Edit**. Allow correction or confirmed removal of a saved set. Remove an unsaved row immediately. Renumber rows in order.
- **Add set** appends an unsaved row, copying the preceding values when available. With no rows, show “No sets logged.” and Add set. The number actually saved is the record.
- Edited, unsaved rows live in memory. Before leaving them, offer **Keep editing** and **Discard unsaved changes**. Untouched prefill can be left silently. The separate multiline **Today's note** saves for this exercise and session.

**Bodyweight exercises.** For an exercise that includes body weight, show “Body weight 82.5 kg” once under the Today's sets heading and name the weight column **Added kg**.
- **Added kg** is the external weight for the set. Blank or `0` means body weight alone, and saving a blank field records 0. Ordinary kg fields still need a value. Assisted lifts with negative weight are out of scope: for a negative value, hide the total, keep the draft and show “Enter added kg of 0 or more.”
- Beneath each row's inputs, a total updates while typing. At a body weight of 82.5 kg, a blank field reads “Total 82.5 kg”, and typing `10` changes it to “Total 92.5 kg”.
- A saved row reads “92.5 kg total × 8” with “10 kg added” beneath it in muted text, or “Body weight only” for zero. Ordinary saved sets keep “20 kg × 10”.
- At 360 points, the set number and the two inputs share the first line, the total takes the next line, and Save and Remove the line below. At large sizes, follow the stacking rule above.
- Prefill copies the added kg and reps, and the totals use today's body weight.
- **Screen-reader labels:**
  - The field is “Set 1, added weight in kilograms”, with the hint “Leave blank for body weight only.”
  - The total reads “Set 1, total 92.5 kilograms”, announced once when the lifter leaves a changed weight field.
  - A saved row is one summary: “Set 1, saved. 92.5 kilograms total, 8 reps, 10 kilograms added.” For zero added, it ends with “Body weight only.”

**Rest.** In the heading, use `rounded-full bg-tint px-3 py-1` and `text-meta font-semibold tabular-nums text-text`. Show “Rest —” before the first save. Saving a new set resets the timer to **Rest 0:00**. Count up using elapsed time from the last save timestamp, including time spent in the background or on another exercise. Editing or deleting a saved row leaves that timestamp intact. Read the elapsed value on focus and keep per-second updates silent to screen readers. No target or alarm.

**History.** After `mt-8 border-t border-rule pt-6`, show “History · This program”. List the latest three prior sessions for this identity, newest first. Use date and recorded day name, the body weight entered at its start (“Body weight 82.5 kg”), actual saved sets such as “20 kg × 10”, the session note if present, and the explicit **Skipped** state when applicable. Exclude the current session. **Show older** expands the list. For an empty history use “Your first session with this exercise.” For an exercise that includes body weight, each entry uses its own session's body weight, and its sets read like today's saved rows. For example, “Body weight 81 kg”, then “Set 1 · 91 kg total × 8” with “10 kg added” (or “Body weight only”) beneath it. A screen reader reads that set as “Set 1, 91 kilograms total, 8 reps, 10 kilograms added.”

**Skip and finish.** Group Skip exercise, Skip day and Finish workout in a session-level More menu. Give it a labelled 48-point target and a dismissible, scrolling sheet with the full action names and Cancel. Confirm Skip exercise by name, keep already saved sets and notes, record the skip, then advance. Revisiting a skipped exercise shows **Exercise skipped**, **Undo skip** and history. Confirm Skip day by name, retain saved work, mark the session skipped and advance the rotation. Finish confirms the saved-set count and the exercises with no saved sets. Mark unperformed exercises skipped and discard unsaved suggestions. Back returns to Home with the session available to resume.

## 7. Settings · `/settings`

Use a wrapping “Settings” title and two ruled sections. **Appearance** lists System, Light, Dark, Sage, Sand, Plum and Custom. Options use `min-h-14 flex-row items-center gap-3 border-b border-rule py-3` with a palette sample, full name and a check on the selected row. Expose selected state and apply changes immediately. Persist the choice in `expo-sqlite/kv-store`.

Custom reveals Light and Dark base controls, ten named swatches and a sample action. Default to Light + Forest. Swatches use 48-point targets in a wrapping grid, five across when space allows. Add a visible check with contrasting ink and announce each name and selected state.

**Data** has separate **Export data** and **Import data** rows. Export shares one JSON file with `schemaVersion` and every database table, including the exercise library. An empty database can be exported. Theme preferences belong to the device and stay out of the backup.

For import, choose a file, validate its schema and references, then show program and session counts. Explain replacement of all local workout data and offer the chance to export first. Ask **Replace all data?** with Cancel and **Replace data**. Replace in one transaction. An invalid file shows a readable error and leaves existing records intact.
