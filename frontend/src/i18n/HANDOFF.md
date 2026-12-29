# ThreatScope app localization — shell handoff

Branch: `feat/midnight-localization-20261229`. Foundation commit `7b68c33` plus this shell commit.
Owned files in this wave: `frontend/src/main.ts`, `ui/shellRoutes.ts`, `ui/shellHeader.ts`,
`ui/settings.ts`, `ui/modulePages.ts`, `ui/routeRecovery.ts`, related tests, `i18n/*` dictionaries
and the standalone `ui/languageSwitcher.ts` / `.css`. No menu, Building, Logs/AI, City/guides,
Room CSS/scene or other active workers' files were touched. `index.html` was not edited.

**Now live in EN/RU/KK:** shell navigation and header chrome, route titles, page context and
provenance/status chips, Settings dialog (all rows, language selector, figure/export section,
What's new heading), route loading/recovery views and the not-found page. Active Room, Logs,
Building, AI, open guide and unsaved-editor state are never reset or reloaded by a locale switch.

**Not yet localized (expected; owned by other/next waves):** `menu.ts` static copy (`Workspace`,
`Spaces`, `Tools`, `New space`, provenance notes), product guide copy, release-note/CHANGELOG
content and `whatsNew.ts` internals, Building/Logs/AI module page content, Room HUD/dialogs/scene
copy. Their shell headers/nav/status update immediately; the open module content stays untouched
until its integration PR lands. No City route was added.

## Files

| File | Role |
|---|---|
| `frontend/src/i18n/types.ts` | `Locale` (`en`/`ru`/`kk`), `Message`, plural-form and storage/DOM types |
| `frontend/src/i18n/en.ts`, `ru.ts`, `kk.ts` | 351-key scoped master dictionary, exact key parity, typed against EN |
| `frontend/src/i18n/index.ts` | `t()` / `translate()` / `createTranslator()`, Intl plurals/numbers, guarded `localStorage` (`ts.ui.locale`, default English), explicit `initI18n()`, subscriptions/cleanup, `escapeHtml()` |
| `frontend/src/ui/languageSwitcher.ts` / `.css` | Standalone accessible native `<select>` (autonyms + `lang`, keyboard-native, 44 px compact, `hideLabel` for Settings row, `dispose()`) |
| `frontend/src/ui/shellRoutes.ts` | Localized getter-based `NAV_ITEMS`, `routeTitle()`, `pageContext()` |
| `frontend/src/ui/shellHeader.ts` | Header chrome/nav/context/status with in-place locale repaint and cleanup |
| `frontend/src/ui/settings.ts` | Localized Settings modal, language row, in-place locale update, guarded settings storage, figure/export copy, cleanup |
| `frontend/src/ui/routeRecovery.ts` | Localized room/module loading/recovery copy via `t()` |
| `frontend/src/ui/modulePages.ts` | Loading/recovery/not-found views subscribe and repaint in place; mounted Logs/AI modules are not remounted |
| `frontend/src/main.ts` | Explicit `initI18n()`, boot status, localized titles/header contexts, safe workspace re-render, Settings close focus |
| `frontend/src/i18n/*.test.ts`, `ui/languageSwitcher.test.ts`, `ui/shellLocalization.test.ts` | Foundation, state/storage, switcher, shell/recovery/source guards |
| `frontend/src/i18n/STRING_INVENTORY.md` | Route string inventory + prioritized remaining checklist |

## Public API (`frontend/src/i18n/index.ts`)

```ts
initI18n({ document?, storage?, locale? }): Locale   // explicit startup; sets documentElement.lang
t(key: MessageKey, params?): string                  // active locale, plain text
translate(locale, key, params?, dictionary?): string // pure
createTranslator(locale, partialDictionary?)         // fallback tests/injection
getLocale(), setLocale(locale)                       // persist guarded + lang + notify
subscribeLocale(listener): () => void                // returns cleanup unsubscribe
formatNumber(value, locale?), escapeHtml(value)
LOCALES, DEFAULT_LOCALE, LOCALE_STORAGE_KEY, DICTIONARIES, isLocale
```

`languageSwitcher.css` is imported from `main.ts` (not inside the TS module) so the Node test
runner can import `languageSwitcher.ts` without a CSS output path. Settings imports
`mountLanguageSwitcher` directly and disposes it on close. Rendering rule: `t()` returns plain
text, use `textContent`; only legacy `innerHTML` call sites should use `escapeHtml(t(...))`.

## Shell wiring behavior

- `main.ts` calls `initI18n()` once before creating the shell/header. It reads the guarded
  `ts.ui.locale` preference (default English), sets `document.documentElement.lang`, and updates
  the static boot status. Reload keeps the saved locale.
- Settings contains a native `<select>` language row (`English`, `Русский`, `Қазақша`, each
  option carrying its `lang`). Auto-save language only writes the UI preference key; it never
  calls the appearance `onChange()` callback, so an open Room/Building is not rebuilt.
- On locale change:
  - `shellHeader` repaints static labels, nav links, current route context and provenance/status
    chip in place; `main.ts` refreshes the localized route title and header context.
  - `modulePages` loading/recovery/not-found views repaint copy and action/destination labels in
    place via `subscribeLocale`.
  - Workspace re-renders the menu through existing `showMenu()` (no network) only when no unsaved
    dialog/editor is open and the investigation guide is not open. `NAV_ITEMS`/tool card labels
    update immediately; the old settings opener is replaced and Settings close hands focus to the
    new settings control.
  - Active Room (scene, HUD, replay), Building selection/model, Logs local preview, AI tab state,
    open guide and unsaved editor are **not** remounted, reloaded or disposed. Their already-open
    content stays as-is; the Settings row shows a concise honest note about this.
  - Sheet copy/status stays truthful: synthetic/local/connection provenance and recovery text
    keep their original meaning in all three locales.
- At 320 px localized topbar titles ellipsize inside the existing mobile header; verified no
  horizontal overflow and no pushed-out actions at 320 px.
- Placeholders and plural/count formatting use `Intl.PluralRules`/`Intl.NumberFormat`; missing
  keys fall back locale → English → key. Imported records, asset/device names, room titles,
  filenames, IDs/IPs, commands/snippets and CHANGELOG prose remain raw (never passed through
  `t()`). No network/egress/translation service.

## Dictionary scope (351 keys)

`nav` 21, `route` 6, `context` 12, `provenance` 14, `workspace` 17, `settings` 34, `building` 69,
`logs` 50, `ai` 24, `status` 75, `severity` 5, `button` 18, `locale` 3, `app` 2, `boot` 1.
Keys cover shell chrome + settings + status/recovery fully; remaining building/logs/ai keys are
prepared for later module integration (see `STRING_INVENTORY.md`).

## Verification run (this shell wave)

- `cd frontend && npm run typecheck` — passed.
- `cd frontend && npm test` — **56 of 56 test files passed** (foundation/state/disabled-storage,
  language switcher, updated `shellRoutes`/`routeRecovery` locale tests, new
  `shellLocalization` boundary test).
- `cd frontend && npm run build` — passed.
- Synthetic browser checks against the real Vite app on unique ports **19161–19163**
  (`vite` 19163, main Chrome CDP 19162, SwiftShader Chrome CDP 19161; backend API blocked at
  8000; temporary scripts/screenshots removed after):
  - EN → RU → KK switch in Settings, native select/autonyms/labels/aria, `document.lang`,
    guarded `ts.ui.locale` persistence, reload persistence, back/forward navigation.
  - Workspace re-render updates nav/tool labels + title and restores focus; open guide preserved
    (menu re-render deferred, labels update on next render).
  - Building model selection and DOM preserved; Logs synthetic preview rows preserved; AI tab
    selection preserved; active Room scene + HUD preserved (SwiftShader run) — all without
    remount/reload and with **0 backend writes** (313 requests tracked in main run, all GET;
    SwiftShader room run also 0 writes/no uncaught exceptions).
  - Not-found and Room recovery views update in place; 320 px topbar and Settings modal layout
    verified with screenshots (no overflow, 44 px select target).
- No new dependencies, no paid fallbacks, no push/deploy, no temp/screenshot artifacts committed.

## Remaining risks / coordinator notes

- Module-specific content localization (menu static copy, Building/Logs/AI page content, Room
  HUD/dialogs/scene, guide, release notes) still needs module-owner integration; the Settings
  note honestly tells users open module content is kept as-is. Do not claim full page coverage
  until those PRs land.
- Figure notices in `settings.ts` are now dictionary keys duplicating the English constants in
  `figureExportState.ts` (unowned); if those notices change, update all three dictionaries in the
  same change.
- Translations were written carefully using the landing glossary; a native RU/KK proofread of
  new long-form settings/recovery copy is still recommended.
- Kazakh `Intl` formatting depends on runtime ICU data (Node 22/modern browsers have it).
