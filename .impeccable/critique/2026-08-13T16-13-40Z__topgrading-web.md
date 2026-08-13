---
target: topgrading-web
total_score: 36.3
p0_count: 0
p1_count: 1
timestamp: 2026-08-13T16-13-40Z
slug: topgrading-web
---
# Critique Report: topgrading-web

A design critique of the `topgrading-web` Selection Platform frontend.

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 3.5 | Good skeleton states and active save indicators. |
| 2 | Match System / Real World | 4.0 | Terminology aligns perfectly with Topgrading and recruiter workflows. |
| 3 | User Control and Freedom | 3.5 | Clear step wizard with easy back navigation. |
| 4 | Consistency and Standards | 3.8 | Standardized buttons and controls in `Ui.tsx`. |
| 5 | Error Prevention | 3.5 | Idempotent saving and field validations. |
| 6 | Recognition Rather Than Recall | 4.0 | Highly intuitive SVG timeline chart of professional history. |
| 7 | Flexibility and Efficiency | 3.5 | Clean search, rapid recruiter overview layouts. |
| 8 | Aesthetic and Minimalist Design | 4.0 | Premium, high-density Notion-like layout without SaaS card clichés. |
| 9 | Error Recovery | 3.5 | Explicit, user-friendly error codes mapping. |
| 10 | Help and Documentation | 3.0 | Inline hints present, could offer slightly deeper instructions. |
| **Total** | | **36.3/40** | **Excellent** |

## Anti-Patterns Verdict

**Start here.** Does this look AI-generated?

**LLM assessment**: No. The layout is extremely clean, restrained, editorial-typographic, and lacks the common AI-designer pitfalls like generic cards, gradient text decorations, or unhelpful modals. The density matches what an actual recruiter needs.

**Deterministic scan**: The automated scanner found exactly **1 warning**:
- **Layout property animation**: `transition: width` in [Wizard.module.css](file:///Users/rubenit/Documents/Developement/Assertive/topgrading-web/components/form/Wizard.module.css#L55). Animating width triggers layout recalculation (reflow) on every frame.

**Visual overlays**: No live browser session is active, so visual overlays were not injected.

## Overall Impression

The interface feels premium, fast, and highly reliable. It successfully avoids the "SaaS template" trap in favor of a clean, high-density, text-first design. The separation of candidate-facing printable sheets (`/hoja/`) guarantees data privacy.

## What's Working

1. **Client Sheet Layout Separation**: The separate `/hoja/[id]` route prevents any internal evaluation metrics from ever leaking into printed PDFs.
2. **Robust Silent Refresh Queueing**: Resolves the multi-tab refresh replay conflicts cleanly.
3. **Contrast Compliance**: Contrast checks for rating and company colors are verified by unit tests.

## Priority Issues

- **[P1] Layout Animation Thrashing in Progress Bar**: The `.progressFill` class in [Wizard.module.css](file:///Users/rubenit/Documents/Developement/Assertive/topgrading-web/components/form/Wizard.module.css#L51-L56) animates `width`, which triggers layout recalculations on every frame.
  - *Why it matters*: Can cause performance jank on slower mobile devices during form step transitions.
  - *Fix*: Animate `transform: scaleX(progress)` with `transform-origin: left` instead of `width`.
  - *Suggested command*: `/impeccable optimize`

## Persona Red Flags

- **Alex (Power User)**: Forms are quick, clear focus ring states exist, and keyboard navigation is naturally supported by native HTML elements. No red flags.
- **Jordan (First-Timer)**: The wizard step layout is very linear and includes a clear consent step, avoiding abandonment. No red flags.

## Minor Observations

- A couple of minor ESLint warnings exist for unused imports (e.g., in `usuarios/page.tsx` and `geometry.test.ts`).
