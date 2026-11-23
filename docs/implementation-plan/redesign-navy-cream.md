# 15B — Navy and cream redesign

## Goal

Replace the current screens with the navy and cream designs Anthony approved on
2026-11-23. Navy is the default look, and a Light / Dark row in Settings switches
to cream. This phase ships before [Phase 16 billing](phase-16-billing.md).

## Sources

- Design canvas: <https://claude.ai/artifact/GEL9hhsF7eKFTS7VBZUrTw>. The final
  screens are the top two rows, navy on top and cream below. Read it with the
  Artifact tool (`action: "read"`, then `path` for each `project/JG-*.dc.html`
  board). A local copy of the boards sits in the main checkout at
  `.local/redesign/boards/` (not tracked).
- Animated success and streak: <https://claude.ai/artifact/YLeZhDVRFmYoobWVEzg8wS>.
- Design system: <https://claude.ai/artifact/FaAd8Aaup39qMzdjm14jqb>.

| Board           | Screen                       | Code owner (`apps/mobile/src/`)                                                         |
| --------------- | ---------------------------- | --------------------------------------------------------------------------------------- |
| A5 (navy), A6   | Challenge deck               | `features/challenges/ChallengeScreen.tsx`, `deck/`                                      |
| AC1, AC1 cream  | Active challenge             | `features/challenges/active/ActiveChallenge.tsx`                                        |
| R1, R3          | Reflection                   | `features/reflections/ReflectionView.tsx`, `FeelingFace.tsx`                            |
| P1, P1 cream    | Progress                     | `features/progress/calendar/ProgressCalendar.tsx`                                       |
| D2, D2E         | Day sheet and its edit state | `features/progress/day-details/`                                                        |
| S1, S1C         | Settings                     | `features/settings/`, `components/settings/`                                            |
| U1, U1D         | Account and its delete modal | `app-support/identity/account/`, `deletion/`, `components/modals/ConfirmationModal.tsx` |
| V1              | Your data                    | `features/settings/data/SettingsDataScreen.tsx`                                         |
| Motion artifact | Success and streak           | `features/challenges/success/`                                                          |

## Decisions (Anthony, 2026-11-23)

- Restyle the existing components. Build new pieces only where a board shows
  something the app does not have.
- The theme is saved per phone, beside Motion and Haptics, in the root layout
  above `AppProvider`. It offers Light (cream) and Dark (navy) only, with no
  "match my phone" option. `userInterfaceStyle` stays `light`, so no new native
  build is needed. The status bar and keyboard follow the theme.
- Cream stays the default until step 10 adds the Settings row, then navy becomes
  the default.
- Remove the Bodoni 72 `editorial` font. Keep Baskerville for display (iOS ships
  it, web falls back to Georgia). Add Inter 700 and 800.
- FeelingFace `a_lot_better` becomes center `#7ACB9F`, edge `#5DBB89`.
- Copy: "DAY STREAK" on the boards reads "Current streak". "No feeling yet",
  "Follow JustGO" and "YOUR DATA" stay as drawn. The Account footer uses the new
  board copy.
- The animated Success screen replaces today's. It has one button, "Continue".
- The streak screen shows once a day, after the first completed challenge of
  that day, starting on day 1. Day 1 reads "Day 1 of your streak". The flow is
  Success → Continue → streak screen (first completion of the day only) →
  Continue → Reflection. Later completions that day go Success → Reflection.
- Swiping on the deck stays, beside the new Skip and I'll do it buttons.
- Success drops the board's three stat cards (#634, Anthony 2026-11-23). The
  badge and its copy move down into the freed space, and the streak screen
  still shows the streak.
- Welcome stays navy in both themes for now, to be redesigned later (#632,
  Anthony 2026-11-23).

## Steps

Each step is one small PR from `main`, under the [Git and autonomy](../../AGENTS.md#git-and-autonomy)
rules. Steps 1 and 2 land first, one at a time. Steps 3 to 9 then run in
parallel, since each owns its own screen files. Step 10 lands last.

1. **Theme groundwork.** Navy and cream palettes with role names (background,
   surface, card, text, muted text, accent, border, danger and so on), an
   appearance provider and hook saved per phone, Inter 700 and 800, Bodoni
   removed, the new `a_lot_better` colors. Cream stays the default, so nothing
   changes on screen. The provider-nesting checks in
   `scripts/quality/routes.test.mjs` and `eslint.config.mjs` cover the new
   provider.
2. **Shared pieces.** `Screen`, headers, the tab bar, buttons, settings rows and
   grouped cards, and `ConfirmationModal`, read their colors from the theme. The
   modal becomes a white card with left-aligned text, Cancel on the left, a red
   Delete on the right and no trash icon. This covers most of S1, U1, U1D and V1.
3. **Challenge deck (A5, A6).** Streak chip, settings gear, week row, one-color
   cards, and Skip / I'll do it buttons.
4. **Active challenge (AC1).** The timer inside a glowing ring and the line
   "Finish it to make your streak N days."
5. **Reflection (R1, R3).** A ring around the chosen face, the other faces faded.
6. **Progress (P1).** A big centered current streak, active days drawn as rings.
7. **Day sheet (D2, D2E).** A timeline, a colored feeling chip, and an edit state
   with Cancel and Save reflection.
8. **Animated Success screen** with one Continue button, replacing today's.
9. **Streak screen**, shown as the decisions above say.
10. **Switch.** The Light / Dark row in Settings, navy as the default, and the
    screens with no board (Welcome, Acceptance, Sign-in, the iCloud sheet,
    fallbacks, toasts) take the theme colors with no new layout.

## Proof

Each screen step is driven with `verify-justgo` in both themes (web and the iOS
Simulator), with a screenshot of each theme in the PR. Existing role and label
queries keep passing, and reduced motion turns off the new animations. Steps 1 to 9
picked a theme by writing the saved appearance key before launch. From step 10
a drive can pick it with the Light / Dark row in Settings.

## Status

| Step | PR   | State  |
| ---- | ---- | ------ |
| 1    | #618 | Merged |
| 2    | #619 | Merged |
| 3    | #623 | Merged |
| 4    | #622 | Merged |
| 5    | #620 | Merged |
| 6    | #621 | Merged |
| 7    | #625 | Merged |
| 8    | #624 | Merged |
| 9    | #626 | Merged |
| 10   | #627 | Merged |
