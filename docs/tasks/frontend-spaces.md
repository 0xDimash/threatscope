# Agent prompt — Sprint 3, task 2: spaces on the backend (frontend)

You are working on ThreatScope 3D in the **Design lane**. Read `AGENTS.md` and `docs/backlog.md`
(Sprint 3, task 2) first. Rules: never push to `main`, work on branch `feat/ui-spaces-api`, stay in
`frontend/src/ui`, `frontend/src/scene`, and `frontend/src/data` (client calls only), handle no
credentials, and add no AI attribution lines to commits or PR text.

## Goal
Custom spaces live on the backend. A space created in one browser opens in another, and its bound
devices show real risk.

## Contract (already merged, do not change it)
`docs/api-contract.md`, section "Space" and the endpoints table:
`GET/POST /api/spaces`, `GET/PUT/DELETE /api/spaces/{id}`, `GET /api/spaces/{id}/risk`.
Missing values are `null`. Unbound components return `null` risk, never zero. The built-in `room`
space is seeded server-side with the 8 devices.

## Work
1. `frontend/src/data/api.ts`: typed client wrappers for the six endpoints. Fall back to the mock
   (`data/mock.ts`, `contract-fixtures.ts`) when the API is unreachable, same pattern as the rest.
2. `frontend/src/ui/spaces.ts`: create / edit / delete go through `/api/spaces`.
   `localStorage` stays only as an offline cache; the backend wins on conflict. localStorage layouts
   are not migrated by the backend, so on first load push any local-only spaces with `POST` once.
3. Builder: every placed device gets a stable `id` and an optional `asset_id` binding (a select
   fed by `/api/assets`). Coordinates stay in room metres within -6..6 (x) and -5..5 (z).
4. `frontend/src/scene/roomMap.ts`: replace the hard-coded device/asset pairs with the seeded
   `room` space loaded from the API.
5. Detail card: an unbound device says "Not bound to an asset" instead of "no risk data". Bound
   devices show risk from `/api/spaces/{id}/risk`.
6. Handle 404, 409 and 422 from the API with a visible, non-blocking message. Never fail silently.

## Constraints
- Monochrome arcs and the print/figure look must keep working (`setColor`).
- Build UI text with `textContent`, not `innerHTML`.
- No new dependencies. No changes under `backend/`; if the contract is wrong, stop and report it.

## Done when
- `make typecheck` and `make test` are green.
- Create a space in browser A, open it in browser B (or a private window): same layout.
- Delete it in B, then A no longer lists it after reload.
- Stopping the backend still lets the app open from the cache.
- Add before/after screenshots under `docs/images/ui/` and tick the four task-2 boxes in
  `docs/backlog.md`.

Open a PR titled `feat(ui): persist spaces through the backend API`. Describe what was verified
and what was not.
