# Training log

The app is quiet (owner, 29-12-2026: the earlier look was “too loud”, with many things competing for attention). A plain page, one sans serif, no artwork and no coloured panels. The program and day pages are the exception to plain rows: their days and exercises are numbered grey cards, because plain text there read as bland and not as something to tap (owner, 29-12-2026). Emphasis is spent on one thing per screen: the name at the top and the single green action. Before adding a colour, weight, border or box, remove one.

## 1. Color and appearance

Use these hex values in the theme palette. At the root, convert each to space-separated RGB channels with `vars()`. Tailwind utilities read `rgb(var(--token) / <alpha-value>)`. Give native navigation, symbols, fields and status bars the corresponding palette directly.

| Token | Light | Dark |
|---|---|---|
| `background` | `#FFFFFF` | `#2B2E32` |
| `surface` | `#EEF1F2` | `#383C41` |
| `tint` | `#E1E5E8` | `#464B50` |
| `rule` | `#D5DADD` | `#50565C` |
| `outline` | `#646B71` | `#A9B0B6` |
| `text` | `#1D2023` | `#F6F7F8` |
| `muted` | `#545B61` | `#C7CCD1` |
| `accent` | `#23704A` | `#9BDDB0` |
| `on-accent` | `#FFFFFF` | `#12291B` |
| `danger` | `#B3363A` | `#FFB0AB` |

- **Background** is every page, sheet and dialog. **Surface** is the soft grey of day and exercise cards, input fields, secondary buttons, the add circle and the history panel. **Tint** marks a pressed or dragged row.
- **Rule** is used around and inside history, under name suggestions, between Home's exercises and for the unselected day dots. **Text** is ink, **muted** is secondary text and icons, **outline** is placeholder ink.
- **Accent** is only for the main action (filled Start, Resume and Save; the word Finish), the marks Up next and In progress, a focused field and the chosen theme. Use **on-accent** on it. **Danger** accompanies destructive actions, missing sets and error messages.
- Text and muted text meet 4.5:1 on background and surface. Fields are filled without an outline, so their edge is below 3:1; labels, headings and placeholders identify them.

**Theme** in the menu on Home opens a sheet with **Light**, **Dark** and **System** (owner, 28-12-2026). System is the default and follows the phone. The choice applies at once and is kept in `expo-sqlite/kv-store`.

## 2. Type and layout

Everything uses the system sans serif, in scalable native Text. Use tabular numerals for set values.

| Role | NativeWind | Size / line height |
|---|---|---|
| Program, day or page title | `text-display font-semibold text-text` | 30 / 38 |
| Exercise, empty-state or sheet title | `text-heading font-semibold text-text` | 26 / 34 |
| Row, body, input, action | `text-body text-text`, `font-semibold` on buttons, `font-bold` on a history date, body weight and note | 17 / 24 |
| Status, field label, hint | `text-meta text-muted` | 14 / 20 |

The spacing scale uses 4, 8, 12, 16, 20, 24, 32, 40, 48, 56 and 64 logical pixels. The corresponding Tailwind keys are 1, 2, 3, 4, 5, 6, 8, 10, 12, 14 and 16. Use 20-point page gutters and 32 points between major sections. Center the column up to 640 points wide. Keep fixed heights for artwork only. Rows, labels, inputs and action bars grow with text.

Use a safe-area root `flex-1 bg-background` and scrolling content `w-full max-w-[640px] self-center px-5 pb-6`. Home handles all four safe edges. On stacked screens the native header handles the top edge. Use an opaque paper-colored header, ink-colored back control, minimal back title and no shadow. Put full, wrapping titles in the scrolling content. Name forms use native modal presentation and an explicit close control. Use the platform's normal stack motion.

## 3. Components

| Component | Construction and behavior |
|---|---|
| Primary action | `min-h-12 max-w-full flex-row items-center justify-center gap-2 rounded-control bg-accent px-4 py-3`. Label `shrink text-center text-body font-semibold text-on-accent`. An optional 18-point symbol reinforces the verb. Pressed state `active:opacity-80`. |
| Secondary / destructive | Same target. Secondary is `bg-surface` with ink text and no border. The `text` and `textAccent` variants are words without a fill, for Skip and Finish. A program is deleted by a trash icon (SF `trash`, Material `delete`) at the right of its row on Programs: 26 points in `danger` red, in a target of at least 48 points, labelled with the item, and it opens a confirmation. Days and exercises are deleted by a swipe (see List card). A day can also be deleted from the three-dot menu at the top right, where **Delete day** is red. Headers have no trash. Disabled draws it in muted ink with native disabled state. |
| List card | `NumberedRow` in a `surface` card, 14-point corners, 16-point side padding and 8 points between cards: the number, the name in semibold, its detail in muted meta below, and an optional accent mark at the right. Tap opens it and a hold lifts it in `tint`. A swipe to the left uncovers a round red minus (#CF3A3A with white, in both themes) at the far right, and tapping that deletes (owner, 29-12-2026). Opening one closes the other, and tapping an open card closes it. Screen readers get the delete as an action. Home shows the same rows without cards, divided by rules, as they can't be tapped. |
| Calculator | A calculator icon at the top right of Home and every stacked screen opens a bottom sheet: the sum, its live and selectable result, and a keypad. It uses the opposite theme, so it stands out from the screen behind it; operators are accent, digits `bg-rule`. Form screens show Close there instead. |
| Add | A plus with no text: a 48-point `rounded-full bg-surface` circle with muted ink, labelled for screen readers (“Add exercise”, “Add day”, “Create program”). It sits `pt-2` directly below the last row, aligned with the list's left edge, and scrolls with the list; lists never pin it to the bottom of the screen. Disabled icons are faded. |
| Status | “Active” in `text-meta text-muted`, without a pill or icon. |
| Footer | A safe bottom inset and `w-full max-w-[640px] self-center bg-background px-5 py-3`. Workouts have the words Skip at the left and Finish, in accent, at the right. Home and day screens have one full-width **Start** or **Resume**. |
| Field | Persistent `text-meta text-muted` label above `min-h-14 rounded-control border-2 border-surface bg-surface px-4 py-3 text-body text-text focus:border-accent`. Show an example as placeholder. Invalid state uses a danger outline and specific `text-meta text-danger` error below. Announce validation errors. A compact field can show its unit, such as “kg”, to its right in `text-body text-muted`; its screen-reader label spells the unit out. |
| Empty state | An empty list shows one short `text-body text-muted` line (“No exercises yet.”) with the add plus below it, where the first row would be. A missing program or day uses `EmptyState`: one wrapping heading, an optional muted line and one action, with no panel. Home uses the same. Render empty content after loading resolves. |
| Editable title | The full title is the only rename control; there is no separate Rename button. It is one target labelled “Rename” and the current name (“Rename Day A”), with `active:bg-tint`. Tap to replace the title with a labelled, focused name field, Save changes and Cancel. Cancel restores the original title. |
| Confirmation | The app's own dialog (`showDialog`), never a system alert: a centred `rounded-cover bg-background p-6` card on a dimmed screen with a title, a muted message and full-width stacked buttons. It names the item, states what happens to its data and offers Cancel and an explicit action, in filled `danger` when it destroys something. Errors use the same dialog with OK. |
| Icon and press state | Use SF Symbols on iOS and corresponding Material Symbols on Android. Label every icon-only control, give controls a button role and expose expanded, disabled or selected state as appropriate. Use `active:bg-tint` for pressable list surfaces. |

Sheet corners are 20 points and control corners 14. Use 48-point controls wherever the app draws them. Allow full names to wrap. At large type, move actions onto their own line before they squeeze a name or an input. Keep form actions reachable with the keyboard open.

## 4. Home and program management

### Home · `/`

The top right has the calculator and one three-dot menu with **Programs**, **Theme**, **Backup**, **Skip day** and **Delete day**. Below it are the program's name as the page title, which opens program detail, then the next day's name one size smaller (`text-row font-semibold`; owner, 29-12-2026: the program leads the day) and its exercises (owner, 28-11-2026: only the next workout).

| State | Content |
|---|---|
| First launch | “Build your first program.”, “Group your training days in one place.” and **Create program**. |
| Programs exist, none active | “Choose a program to train.”, “Set a program as active to see your next workout.” and **Choose program**. Open Programs to select one. |
| Active program, no days | The program name, “Add your first training day.” and **Add day**. |
| Active program with days | The program name, then one page per day, side by side: the day's name, and its exercises as read-only numbered rows with the prescription and program note below (“4 × 10 · @90%”). The first page is marked **Up next** and dots show the page. The footer holds **Start**. A day without exercises shows “No exercises yet.” and **Add exercises**, which opens the day editor, and no footer. |
| Session in progress | The running workout's program and day show, with a muted “In progress” right of the day's name, and **Resume** takes Start's. Support one running session across programs. |

The day following the most recent completed or skipped workout is **Up next**, wrapping to the first day. Swiping sideways shows the days after it, in order (owner, 29-12-2026). Starting or skipping one of them, here or from its own screen, records the days before it as skipped, without a body weight, and the rotation continues from it. Start workout and Skip day name those days (“Also skips Day B.”). Nothing is recorded until the workout starts. During a workout only its day shows.

Other screens' three-dot menu for a day has only the last two actions. It opens a bottom sheet titled with the day's name, with **Skip day**, **Delete day** in red, and Cancel. Skip day opens the body-weight check below, then records the day as skipped so Up next moves on. A running workout already has its weight, so there Skip day asks “Skip Day A?” with the session's own message and offers Cancel and **Skip day**. Delete day asks before deleting: the native alert says that the day leaves the program and its past workouts stay in history, and offers Cancel and **Delete day**. The sheet marks Delete day unavailable while that day is running, and Skip day while another day is.

### Start workout and Skip day · `/start-session`

The modal shows the day's name under its title and opens with a focused, empty **Today's body weight** field and a decimal pad. The label, a field sized for about five characters and “kg” share one line, and the action button stays at the bottom, above the keyboard; and screen readers hear “Today's body weight in kilograms” (owner, 28-11-2026). **Start workout** accepts a positive weight with a comma or point and opens the first exercise. From Skip day, the title and button read **Skip day**, and the same check records the skipped workout and returns to Home. Invalid input stays in the field with an error below it. The header's Close button cancels and records nothing. Back from the workout returns to Home.

Below the field, the history panel lists that day's last three body weights, with the same bold date and scale icon as an exercise's history, and “Day skipped” where it was (owner, 29-12-2026). A day without any shows no panel.

### Programs · `/programs`

Show a large “Programs” title above the list. Tap anywhere on a program row to open it. The current program has the word “Active”. **Set active** lives on the selected program’s details. Creation activates the first program when none is active. A red trash icon at the right of each row (“Delete Strength”) asks before deleting: the native alert says that deletion removes the program’s days, exercises and workout history, and offers Cancel and **Delete program**. A workout in progress in that program blocks deletion and the alert explains how to proceed.

The plus (“Create program” to screen readers) sits directly below the last program row and scrolls with the list. An empty list shows “No programs yet.” above it.

### Program · `/program/[programId]`

Show “3 days · Active” below the editable program title, and **Set active** when it isn't. The header has only native Back and the calculator; the program itself is deleted from its row on Programs. Each day is a card with its exercises' names below its own, marked **Up next** or **In progress**. Tap a card to open the day. One line above the cards says “Hold to reorder, swipe left to delete.” Deleting a day asks first.

Hold a row for 160 ms to lift it. Allow 8 points of finger movement during the hold so a quick swipe scrolls. Use a slight lift and a tinted background while dragging. Rows make room as the finger moves and the list scrolls near its edges. Rows appear immediately when the screen opens. Save a changed order once on drop. On failure, show an alert and restore the stored order. Each row exposes Open and the available **Move up** and **Move down** screen-reader actions. Announce the new position after a screen-reader move.

The plus (“Add day”) sits directly below the last day row, or below “No training days yet.” when empty. New days append at the end. A missing program offers **View programs**.

### Name forms · `/edit-program` and `/edit-day`

Creation opens a short sheet with “New program” or “New day”, a focused name field and one **Create program** or **Create day** action. Tapping the title on program or day details renames it inline with the same field and validation. The keyboard’s Done action and the visible button submit once, even when tapped together. A failed save keeps the draft, announces the error under the field and allows a retry.

## 5. Day editor · `/day/[dayId]`

Use the editable day title with “3 exercises · 10 sets” below it, and the same cards, tap, hold-to-reorder, swipe and screen-reader actions as program detail. Tap a card to edit the exercise. The plus (“Add exercise”) sits directly below the last card, or below “No exercises yet.” when empty.

Adding, editing, reordering and removing exercises change only a draft. **Save changes** takes the footer's place and stores everything at once; leaving asks “Discard your changes?” (owner, 29-12-2026). The minus therefore needs no confirmation here. An exercise of the running workout can't be removed or renamed, and a dialog says so. While there is a draft, the three-dot menu is disabled. Renaming the day saves by itself.

The three-dot menu at the top right skips or deletes this day. The footer is Home's: **Start**, or **Resume** while this day is running. While another day is running, Start is hidden. Renaming hides the footer, and deleting the day returns to program detail.

The form order is Name with its matching suggestions, then one line `[Sets] × [Reps]` with **Note** to its right, then Save. Sets and reps are suggestions only internally. “Suggested” never appears in the UI, here or on the session screen: the fields are “Sets” and “Reps”. Sets is 56 points wide, Reps 88 and Note at least 112, and all three scale with the text size. When the line can't hold them at a large size, the note wraps below and fills the width. The placeholders read as one example prescription: “3”, “8-12” and “@90%”. A sets or reps error outlines its field and shows below the line. Use field and modal classes above. Suggestions are `min-h-12 border-b border-rule py-3` pressable rows that appear only once a name is being typed: never on an empty field, and never just for the name an existing exercise opens with (owner, 22-11-2026). Offer up to five known names that match the typed text, without those already on this day. A new name joins the library. Sets take a positive integer and reps accept text such as `10` or `8-12`.

Only the name identifies an exercise, ignoring case, spaces and hyphens (owner, 27-12-2026). It shares its history across days and programs, while sets, reps and the note belong to each day. A day holds an exercise once. Changing the name points the day to another exercise and keeps the old history; a line below the name says so. Bodyweight exercises are like any other. The edit form ends with Save; removal lives on the day's cards. Its button puts the exercise in the draft.

## 6. Session · `/session/[sessionId]`

Every exercise is a page, and swiping sideways moves between them; there are no Previous and Next buttons (owner, 28-12-2026). The header holds Back, “2 of 5”, the calculator and the day's three-dot menu. Screen readers change exercise by adjusting “2 of 5”. A page has the exercise name with its prescription and program note, **Today's note** to the right of the name, the sets, then history. The note is plain text without a box, only as big as its text, up to about half the width, and Enter leaves it (owner, 28-12-2026). Large text moves it below the name.

**Sets.** One line per set under the headings kg and reps: its number, a kg field, ×, a reps field. Whatever is typed counts: a set saves as soon as it has both kg and reps, with no check or save button, and stays editable until the workout is finished. Plus adds a set and minus removes the last one, asking first only if it holds values.

- Open with the set count of the day. Last time's values are pale hints in the empty fields and never count by themselves. Typing reps accepts the hinted kg, so repeating a weight needs only the reps. A set without a last time hints at the weight above it.
- Accept nonnegative decimal kg (dot or comma) and positive whole reps, and show an error below a row whose reps have no valid weight. A bodyweight set without extra weight is 0 kg.
- Half-filled sets live in memory. Leaving names them. Today's note saves as it is typed.

**Rest.** In the heading, use `rounded-full bg-tint px-3 py-1` and `text-meta font-semibold tabular-nums text-text`. Show “Rest —” before the first save. Saving a new set resets the timer to **Rest 0:00**. Count up using elapsed time from the last save timestamp, including time spent in the background or on another exercise. Editing or deleting a saved row leaves that timestamp intact. Read the elapsed value on focus and keep per-second updates silent to screen readers. No target or alarm.

**History.** A full-width `bg-surface` panel with a rule on top fills the rest of the page, so it reads as separate from today (owner, 29-12-2026: clearer separation, with the day, body weight and note bolder). Each of the latest three sessions, divided by a rule, has the date at the left and the body weight with a scale icon at the right, both bold; one regular line per set (“50 × 8”; owner, 29-12-2026: easier to read than all on one line); then the note in bold. A skipped one says **Skipped** or **Day skipped**. **Show older** shows the rest. When empty, show “Your first session with this exercise.”

**Skip and finish.** **Skip** sits in the footer beside Finish (owner, 28-11-2026). Confirm it by name, keep already saved sets and notes, record the skip, then advance; the last exercise shows its skipped page instead. Revisiting a skipped exercise shows **Exercise skipped**, **Undo skip** and history, and later history shows **Skipped** for that session. Skip day is in a session-level More menu. Give it a labelled 48-point target and a dismissible, scrolling sheet with the full action names and Cancel. Confirm Skip day by name, retain saved work, mark the session skipped and advance the rotation. **Finish** has no confirmation dialog, because it went unread (owner, 28-12-2026). While a set is neither entered nor skipped, Finish goes to the first such exercise, colours the missing fields red and shows “Enter these or skip them.” with **Skip these sets**, or **Skip exercise** when it has no sets. Skipping moves on to the next exercise with something missing. With nothing missing, Finish ends the workout at once. Back returns to Home with the session available to resume.

## 7. Backup · `/backup`

Opened with **Backup** in Home's three-dot menu. The title, one line on why to export, **Export data** as the main action, a line that importing replaces everything, and **Import data** as the secondary one.

Export writes one JSON file with `schemaVersion` and every table, including the exercise library, straight to the Downloads folder on Android and says “Saved to Downloads” with the file's name (owner, 29-12-2026: no choosing where). iPhones, and phones that refuse, get the share sheet. An empty app can be exported. The theme belongs to the device and stays out.

Import opens the phone's file picker, with every file selectable, then asks **Replace all data?** with the programs and workouts in the backup and in the app now, Cancel and **Replace data**. Everything is replaced in one transaction. A file that is not a backup, comes from another version or holds damaged data shows why and changes nothing. Afterwards Home shows “Backup restored”.
