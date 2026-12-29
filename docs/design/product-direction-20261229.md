# Product direction — next iterations after 0.4.0

Design feedback dated 29 December 2026. These are **requested improvements**; the status below
separates what has shipped from what remains. The historical 0.4.0 release and its Meridian
House verification remain evidence for that baseline only; walkthroughs should not present
pre-deployment checks as live verification of a newer build.

## Status after 0.7.0 (2026-12-29, source-described; deployment/live checks pending)

- **Implemented — tower/office:** Aster Tower is the default fictional synthetic high-rise (10
  floors, 60 rooms, 67 devices, 66 modeled cable links, 4 synthetic fixtures; no real facility
  plans or telemetry). Meridian House remains selectable. Desktop defaults to the tower overview
  and compact/coarse layouts to focused L0. A near-canvas elevator-like floor picker provides
  the current indicator, direct floor choice, previous/next and overview toggle; building
  search covers overview, floor, room and device. Evidence stays explicit fictional modeled
  topology, not live observation or causation, and imported logs remain separate.
- **Implemented — visual language:** the warm graphite/jade shell and flatter tool pages shipped
  in 0.6.1, with accessible loading/recovery states added in 0.7.0.
- **Remaining:** post-deployment verification of 0.7.0 version, controls, evidence labels,
  reduced motion and WebGL recovery at desktop, tablet, portrait and landscape widths; any
  follow-up art iteration from that review. The room editor is separate ongoing work and is
  not part of this release. No raw private screenshots belong in the repository.

## 1. Office visualization: vertical scale and orientation

- The current synthetic three-floor office overview can read like three oversized, horizontally spread slabs on a phone. A narrow view can crop geometry, and the currently selected floor can end up beneath the viewport. Repeated provenance copy takes space away from useful controls.
- Keep Meridian House and its existing evidence selection as a working alternative. Explore a separate **fictional high-rise office**; taller, narrower massing, more floors, a clear vertical relationship between floors, rooms and devices. Broad exterior architecture can inspire the silhouette, but do not reproduce a real building's plans, assets, security details or actual cable routes.
- Default to a focused floor on compact screens. Locate a persistent current-floor indicator and an elevator-like floor selector immediately beside the scene, with direct selection, previous/next controls and keyboard access. Provide an optional full tower / exploded overview and a clear return to focused floor or room. Make the selected floor and device unmistakable without excess labels.
- Preserve the exact synthetic event semantics: the displayed cable path is illustrative, not observed telemetry; imported logs remain local and do not establish physical incident movement. Never infer unsupported causation. Keep labels legible, reduced motion respected, and framing reliable on desktop and mobile.

## 2. Workspace: familiar interaction, distinctive visual language

- The oversized pale-blue primary action, heavily outlined selected navigation, repeated rounded cards and boxed icons make the UI feel interchangeable and more decorative than useful.
- Use calm, predominantly neutral surfaces, purposeful contrast, a strong typographic hierarchy and flat rows/dividers rather than repeated containers. Reserve color for meaningful severity, selections and focus. Keep the original brand and recognizable app navigation, improve spacing and icon consistency without introducing ornament or unnecessary text.
- Maintain readable contrast, touch target size, focus visibility, keyboard navigation and clear synthetic/local/live provenance. Remove redundant visual badges only when equivalent information remains accessible. Grain or gradient is optional and should serve a specific visual purpose, not become page-wide decoration.

## Acceptance before any release

Compare actual screenshots at desktop, tablet, portrait phone and landscape phone widths. Check floor and device selection, back navigation, independent synthetic evidence labels, reduced motion, accessible controls and no WebGL recovery. Test existing Room, Logs and AI routes, no local tool egress, synthetic-only fixtures, unit/typecheck/build and CI. Merge through the repository's protected pull request workflow, deploy only checked static assets with rollback, and verify the live version and new controls. No real logs, sensitive facilities, production credentials or private screenshots belong in the repository.
