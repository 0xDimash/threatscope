# Interface quality: acceptance criteria for ThreatScope

Design direction recorded 30 December 2026. Apply these as constraints to meaningful improvements, not as a reason to redesign a working screen without evidence.

## Visual and interaction rules

1. Remove decorative colored left borders. Preserve warning meaning with explicit labels, contrast and existing semantic icons.
2. Delete repetitive or explanatory text that does not help complete the immediate task. Keep detailed help optional.
3. Never nest modals. Preserve focus, Escape and accessible return paths.
4. Write plain, direct copy.
5. Critique the result and remove additional clutter before shipping.
6. Use badges only for important states or exceptions; clearly distinguish synthetic fixtures, local imported data, real references and genuine connection state.
7. Avoid layout shift, including when content, state or language changes.
8. Make a meaningful row clickable as a whole where appropriate; preserve accessible separate controls and keyboard actions.
9. Use familiar conventions from well-designed real applications; do not copy their brand, assets or data.
10. Maintain one consistent shell and skeleton, adapted to available space.
11. No decorative glows, gradients or faux shadows. Keep necessary visual data encodings and actual 3D lighting.
12. Use coherent existing icons, not emoji as interface icons.
13. No fake live indicators: label actual connected, offline or mock conditions truthfully.
14. Remove decorative eyebrow labels.
15. Avoid hidden scrolling; make overflowing data reachable, commands readable and scroll direction apparent.
16. Label buttons with their actual action.
17. Use few deliberate typography sizes and clear weight contrast.
18. Avoid decorative symbols; preserve locale scripts, accessibility names and genuine technical notation.
19. Never invent counts, metrics or correlations. Calculate from the actual fixture or dataset and label synthetic values; do not imply real incidents or causation.
20. Reuse existing design tokens, components and interaction patterns before adding a new one.

Prefer purposeful 20–24 px gutters and spacing where practical, a limited type scale, content-sized actions, modest consistent shape and restrained color. Use the actual synthetic tower, topology, device and event visualizations as the product's visual anchor. Keep touch targets at least 44 px. A floating or bottom navigation is appropriate only when it improves the actual mobile task without obscuring the canvas or existing dock, including safe areas; do not force it into desktop or into a small viewport.

## Release gate

Capture actual before/after screenshots at 1440, 390, 320 and 667 short landscape, including EN/RU/KK expansion and keyboard/reduced-motion states. Verify navigable controls, no clipping or unexpected horizontal overflow, no layout shift and all core synthetic demo journeys. Keep 2D/no-WebGL fallback, privacy/local-only log behavior and read-only guidance. Run typecheck, tests, build, protected-main CI and independently check staged and actual deployed bundles; only publish clearly beneficial verified work. Never put private screenshots, records or real facility topology in the repository.
