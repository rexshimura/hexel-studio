# Portfolio Design & Engineering Principles (No AI Slop)

A strict reference for every layout, interaction, typography, and motion decision in this portfolio.

---

## 1. Layout, Geometry & Typography

- **Mobile-first responsiveness**  
  Build for narrow viewports (`320px–390px`) first, then scale up with `min-width` breakpoints (`sm:`, `md:`, `lg:`). Never shrink a desktop layout onto mobile.
- **Clear Visual Hierarchy**  
  Differentiate primary, secondary, and tertiary information through scale, weight, contrast, and spacing—not decorative boxes or borders around everything.
- **Concentric Corners**  
  Nested rounded containers must share the same center of curvature:  
  `innerRadius = max(0, outerRadius - padding)`.  
  Example: an outer card with `rounded-2xl` (`16px`) and `p-2` (`8px`) houses an inner element with `rounded-lg` (`8px`).
- **Optical Alignment**  
  Trust the eye over raw bounding-box math. Nudge play icons, arrows, or caps-heavy headings by `1px–2px` when geometric centering looks off-balance.
- **Line Length**  
  Constrain body copy to `45ch–75ch` (`max-w-prose` / `max-w-[65ch]`) so reading stays effortless across all screen widths.
- **Tabular Numbers**  
  Apply `tabular-nums` (`font-variant-numeric: tabular-nums`) to all metrics, dates, timestamps, counters, and prices so digits never jitter horizontally.
- **Logo Balance**  
  Normalize partner, tool, or client logos by visual weight (surface area and contrast), not equal pixel height or width.

---

## 2. Usability & Cognitive Ergonomics

- **Effortless Navigation**  
  Keep navigation flat, predictable, and scannable. Users should always know where they are and how to return or jump to key sections in one action.
- **Frequency of Use**  
  Place high-frequency actions (contact, resume/CV, primary project links) in the most reachable zones; tuck rare or secondary controls out of the way.
- **Fitts's Law**  
  Make primary interactive targets generous (`>= 44×44px` touch target on mobile) and place related actions close to the user's cursor or thumb zone.
- **Hick's Law**  
  Minimize choices per view. Limit navigation items, filter pills, and CTAs so decisions feel immediate rather than overwhelming.
- **Doherty Threshold (`<= 400ms`)**  
  Every interaction should feel instantaneous. Respond within `100ms–400ms` with immediate visual feedback or optimistic state changes.
- **Peak-End Rule**  
  Make the strongest impression at the peak interaction (e.g., inspecting a flagship project) and at the end of the page (a memorable, clean closing/contact section).

---

## 3. Motion & Micro-Interactions

- **Pulse to Confirm**  
  Give tactile, subtle confirmation on discrete actions (copying email, toggling theme, submitting a form) via a brief scale/pulse rather than noisy modals or toast spam.
- **Expand the Same Element**  
  When revealing details (project previews, accordions, drawers), morph or expand the triggering container in place instead of teleporting the user to an unrelated modal.
- **Crossfade Icons with Blur**  
  Transition between icon states (e.g., Copy → Check, Menu → Close, Sun → Moon) using a fast opacity + slight blur + scale crossfade (`~150ms–200ms`) instead of hard swaps.
- **Rubber Band Past the Edge Scroll**  
  Preserve natural overscroll elasticity (`overscroll-behavior` / spring physics where appropriate) so scroll boundaries feel physical rather than abruptly dead.
- **Reveal the Masks**  
  Use `clip-path` or overflow mask reveals for text and media entrances rather than generic float-up-from-nowhere fades.
- **Stage the Focus**  
  Dim or de-emphasize surrounding elements when a user focuses or hovers on a specific item, guiding attention without harsh overlays.
- **Rolling Numbers**  
  Animate changing numeric values with vertical digit rolls (`tabular-nums` + masked `translateY`) instead of instant text replacement.
- **Staggering**  
  Sequence related list or grid entrances with tight, disciplined stagger delays (`30ms–60ms` per item, capped total duration) so motion feels cohesive, never sluggish.

---

## 4. Performance & Loading

- **Fast Loading**  
  Keep bundle size lean, lazy-load non-critical routes/media, optimize images (`avif`/`webp` with explicit dimensions), and avoid heavy runtime dependencies.
- **Skeleton Screen Loadings**  
  Match the exact geometry of incoming content with calm skeleton placeholders when async data loads—never show generic centered spinners for layout blocks.

---

## 5. Anti-Slop Guardrails (Hard Bans)

- **Avoid Gradients**  
  No rainbow/purple-blue "AI glow" gradients, gradient text on headings, or mesh blobs. Rely on solid surfaces, crisp contrast, subtle hairlines, and clean typography.
- **Avoid Using AI Slop Icons Beside Labels**  
  Do not prefix every heading, badge, card title, or bullet with a decorative Sparkles/Rocket/Zap/Brain icon. Only use an icon when it communicates functional state or affordance faster than text alone.
- **Kill Stock & Extra Text Clichés**  
  No filler copy ("Passionate developer crafting seamless digital experiences...", "Let's build the future together", "Unlock your potential"). Write direct, specific, human-sounding copy. Every word must earn its space.
- **Avoid Redundancy & Repeated Copy**  
  Never repeat the same name, tagline, label, or motto across adjacent sections or tabs. Say it once in its highest-impact location.

---

## 6. SEO, Metadata & Public Assets

- **Search & Link-Sharing Metadata**  
  Maintain a clear `<title>`, concise `<meta name="description">`, `canonical` link, `robots` directive, light/dark `theme-color`, Open Graph (`og:*`), Twitter/X cards (`twitter:*`), and JSON-LD `Person` structured data in `index.html`.
- **Good `/public` Directory Organization**  
  Keep only standard root-discovered files at `/public` root (`robots.txt`, `sitemap.xml`, `favicon.svg`, `og-image.png`, `site.webmanifest`). Group static media and downloads into clear subdirectories (e.g., `public/images/`, `public/projects/`, `public/docs/`), and import component-level assets from `src/assets/` so Vite can bundle and hash them.
