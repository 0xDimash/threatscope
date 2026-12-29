# ThreatScope app localization foundation — handoff

Branch: `feat/midnight-localization-20261229` (commit: one foundation commit on top of `main`).
Owned files in this change: **new files under `frontend/src/i18n/` and tests**, plus the
standalone `frontend/src/ui/languageSwitcher.ts` / `.css` and its test. No existing rendered
page, `main.ts`, `menu.ts`, `shellRoutes.ts`, building/logs/AI/guides/city source, or contract
file was edited. **No page is wired to i18n yet** — the app still renders its existing English
strings until the coordinator assigns module-specific integration after the next wave merges.

## Files

| File | Purpose |
|---|---|
| `frontend/src/i18n/types.ts` | `Locale` (`en`/`ru`/`kk`), `Message`, plural-form and storage/DOM minimal types |
| `frontend/src/i18n/en.ts` | English master dictionary (285 keys, scoped) and `MessageKey` type |
| `frontend/src/i18n/ru.ts` | Russian dictionary, key-typed against EN |
| `frontend/src/i18n/kk.ts` | Kazakh dictionary, key-typed against EN |
| `frontend/src/i18n/index.ts` | `t()` / `translate()` / `createTranslator()`, Intl plurals & numbers, guarded `localStorage`, explicit `initI18n()`, subscriptions, `escapeHtml()` |
| `frontend/src/ui/languageSwitcher.ts` | Standalone `mountLanguageSwitcher(host, { id? })` native `<select>` component |
| `frontend/src/ui/languageSwitcher.css` | Selector styling, focus ring, 44 px compact touch target |
| `frontend/src/i18n/messages.test.ts` | Key/placeholder parity, plurals, Intl, fallback, no-HTML/escaping, no egress/sinks |
| `frontend/src/i18n/state.test.ts` | Explicit init, `document.lang`, storage persistence, subscriptions/cleanup |
| `frontend/src/i18n/storageDisabled.test.ts` | Blocked/disabled `localStorage`: default English, no throw, in-memory switch |
| `frontend/src/ui/languageSwitcher.test.ts` | Accessible switch behavior, autonyms, persistence, cleanup, CSS guards |
| `frontend/src/i18n/STRING_INVENTORY.md` | Current app string inventory by route + prioritized integration checklist |

## Public API (`frontend/src/i18n/index.ts`)

```ts
import {
  initI18n,       // explicit startup: read saved UI locale (default English), set document.documentElement.lang
  t,              // typed t(key: MessageKey, params?): string — active locale, plain text
  translate,      // translate(locale, key, params?, dictionary?) — pure
  createTranslator, // createTranslator(locale, partialDictionary?) for tests/injected dictionaries
  getLocale,      // current locale ('en' | 'ru' | 'kk')
  setLocale,      // switch + persist (guarded) + document.lang + notify subscribers
  subscribeLocale, // (listener) => unsubscribe cleanup function
  formatNumber,   // formatNumber(value, locale?) via Intl.NumberFormat
  escapeHtml,     // escape & < > " ' for legacy innerHTML call sites only
  readStoredLocale, writeStoredLocale, // guarded storage helpers
  LOCALES, DEFAULT_LOCALE, LOCALE_STORAGE_KEY, DICTIONARIES, isLocale,
  type Locale, type MessageKey, type MessageParams, type DocumentLike, type StorageLike,
} from './i18n';
```

### Wiring example (for the future integration PR — not done here)

```ts
// frontend/src/main.ts, once (explicit init)
import { initI18n } from './i18n';
initI18n(); // sets <html lang="en|ru|kk">, reads ts.ui.locale if allowed

// where the shell/header/settings wants the selector
import './ui/languageSwitcher.css'; // CSS is imported by the host so Node tests can import the TS
import { mountLanguageSwitcher } from './ui/languageSwitcher';
const switcher = mountLanguageSwitcher(hostElement);
// on route/shell teardown:
switcher.dispose(); // unsubscribes locale listener, removes change listener and DOM
```

`languageSwitcher.css` is intentionally not imported inside `languageSwitcher.ts` because the
frontend test runner bundles tests with esbuild and no CSS output path; import the CSS from the
host entry (or preview page). The component is otherwise standalone.

### Locale and storage behavior

- Supported locales: `en`, `ru`, `kk`; autonyms are always `English`, `Русский`, `Қазақша`
  (each option also carries `lang="en|ru|kk"`).
- Default is **English**. There is no `navigator.language` auto-detection.
- Only the UI preference is stored, under `ts.ui.locale`; reads and writes are wrapped in
  `try/catch` (blocked/private/full storage falls back to English or keeps the in-memory
  selection without throwing). Corrupt/unsupported values fall back to English.
- `initI18n()` is explicit and idempotent for the active locale: it sets
  `document.documentElement.lang` and applies a saved preference. `setLocale()` updates the same
  `lang` attribute when a document is bound. Importing `i18n/index.ts` has no DOM/storage side
  effects.
- `subscribeLocale(listener)` returns an unsubscribe function; a throwing subscriber cannot
  break other subscribers. `dispose()` on the switcher cleans up both its DOM and listener.
- No network, `fetch`, WebSocket, beacon, translation service or external font/script is used.

### Messages, placeholders, plurals and escaping

- Keys are flat dotted strings grouped by scope (`nav.*`, `workspace.*`, `settings.*`,
  `building.*`, `logs.*`, `ai.*`, `status.*`, `severity.*`, `button.*`, `provenance.*`,
  `route.*`, `context.*`, `locale.*`). All three dictionaries must have the exact same keys;
  `ru`/`kk` are typed as `Record<MessageKey, Message>` and `messages.test.ts` locks parity.
- Placeholders use `{name}`. Values are substituted as plain text; missing placeholders remain
  visible (`Edit {name}`) to expose bugs rather than crash. Numeric values are formatted with
  `Intl.NumberFormat` for the active locale.
- Plural keys are objects keyed by `Intl.PluralRules` categories with a required `other` form.
  Russian carries `one`/`few`/`many`/`other`; English and Kazakh carry their needed forms.
  Caller passes `{ count }`; the count is formatted with `Intl.NumberFormat` and the form is
  picked with `Intl.PluralRules`. Current plural keys: `workspace.spaceCount`,
  `building.floorsCount`, `building.roomsCount`, `building.devicesCount`,
  `logs.recordsCount`.
- `t()` and `translate()` return **plain text, never HTML**. Render with `textContent` (the
  switcher does). Dictionaries contain no HTML tags or angle brackets. If a legacy page builds
  an `innerHTML` template and must insert a translated string, pass it through
  `escapeHtml(t(key, params))`; never insert raw untrusted values.
- Missing-key fallback order: active dictionary → English → the key string itself. A missing
  plural category falls back to `other`.

### What must never be passed through `t()`

Localization is for **UI copy written in source**, not user or record data. Leave unchanged:
imported log records and raw fields, asset/device names from inventory, room/saved space titles,
user input, raw event type/severity values from records, file names, slugs/IDs/IPs, code
snippets/commands/paths, and `CHANGELOG.md` release-note content. Those values stay exactly as
loaded and are rendered as text; only fixed UI labels around them are translated (for example
the word “Device” or a known allowlisted event-type label later).

## Dictionary coverage (scoped master dictionary — not full app coverage)

285 keys total: `nav` 17, `route` 6, `context` 12, `provenance` 14, `workspace` 17,
`settings` 16, `building` 69, `logs` 50, `ai` 24, `status` 32, `severity` 5, `button` 18,
`locale` 3, `app` 2.

Covered now as translated message keys: navigation/header labels and route titles, Workspace
home shell labels/empty/loading/plural spaces/delete confirm, Settings rows (bloom/labels/easy,
language, figures/figure mode, footer, What's new heading), Building shell chrome/finders/floor
nav/fallback titles/notice titles/graphics interruption/export/plural floors/rooms/devices,
Logs shell headings/buttons/table headers/filters/empty/export/error/status/plural records,
AI shell title/intro/status/privacy/tabs/copy/safety labels/preview labels/failure titles,
connection statuses/empty event states/room load & WebGL failures/module missing/load errors,
not-found title/address sentence, severity labels, generic buttons, provenance strings.

**Not yet covered / not wired:** see `STRING_INVENTORY.md`. Long-form copy (AI skills/tools/
prompts/setup, product guide, changelog/release notes, format guides, figure export notices,
most dialog field labels and scene/aria announcements) still needs keys and review. Do not claim
full app localization until those pages are wired and tested.

## Verification run

- `cd frontend && npm run typecheck` — passed.
- `cd frontend && npm test` — 55 of 55 test files passed (includes 4 new i18n/switcher tests).
- `cd frontend && npm run build` — passed (`tsc --noEmit && vite build`).
- Standalone preview harness (temporary, not committed; removed after check) served on
  `127.0.0.1:19161`, Chrome CDP on `127.0.0.1:19162`: rendered the actual switcher + sample
  copy at 320, 390 and 1280 px in EN, and switched to RU/KK through the real `<select>`
  change event. Confirmed `innerWidth === scrollWidth` at 320/390/1280, no horizontal overflow,
  `document.lang` and `localStorage['ts.ui.locale']` update, and label/aria-label localize.
  Chrome reported visually clean layout in screenshots at 320 (EN/KK), 390 (RU) and 1280 (EN).
- No paid fallbacks, no new dependencies, no push/deploy, no temp artifacts committed.

## Remaining risks / coordinator notes

- Integration must happen after each concurrent visual writer finishes; touching the same
  files now would create merge conflicts. The dictionaries are additive and stable, so
  integration PRs can add keys as needed while keeping parity tests green.
- Translations were written carefully for Russian and Kazakh using the landing's established
  terminology, but a native-speaker review is still recommended for new long-form strings.
- `Intl` locale data for `kk` depends on the runtime's ICU data (Node 22/modern browsers have
  it; older stripped ICU builds may fall back). Tests assert against the runtime `Intl` output.
