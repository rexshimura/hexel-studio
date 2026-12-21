# Portfolio Critique: Senior Web Dev & HR Review

A blunt, recurring audit of this repository from two lenses: a **Senior Web Developer** reviewing engineering and craft, and an **HR / Technical Recruiter** reviewing clarity and hireability.

---

## Current Snapshot Audit (Foundation Phase)

### Senior Web Dev Critique

**What is working:**
- Clean TypeScript + React + Vite + Tailwind CSS v4 + shadcn/ui baseline with `@/*` path aliases and a passing production build.
- Clear engineering and anti-slop constraints documented up front in [DESIGN_PRINCIPLES.md](./DESIGN_PRINCIPLES.md).
- Basic SEO & link-sharing scaffolding (`robots.txt`, `sitemap.xml`, Open Graph, Twitter cards, JSON-LD `Person` schema) is already wired into `index.html`.

**What needs fixing / is still missing:**
- **Dead Vite template bloat:** `src/App.css`, `src/assets/hero.png`, `src/assets/react.svg`, `src/assets/vite.svg`, and `public/icons.svg` are still sitting in the repo unused. Remove them before building real sections.
- **Font preference not wired yet:** `PREFERENCES.md` specifies **Plus Jakarta Sans**, but `src/index.css` still uses shadcn's default `Geist` font import/tokens. Load and bind Plus Jakarta Sans properly (and preload/subset it for fast LCP).
- **Theme tokens not customized yet:** Dark & light mode tokens are still default shadcn neutrals without an explicit, centralized theme-switching mechanism or customized palette variables.
- **Placeholder SEO targets:** `index.html`, `public/robots.txt`, and `public/sitemap.xml` still point to `https://example.com/`, and `public/og-image.png` does not exist yet.
- **Oxlint warning:** `src/components/ui/button.tsx` currently triggers a `react(only-export-components)` warning because `buttonVariants` is exported alongside `Button`.
- **Vite config warning:** `vite.config.ts` uses `__dirname`, which Vite 8 flags for future `import.meta.dirname` compatibility.

---

### HR / Recruiter Critique

**What is working:**
- Identity is clear in metadata: **John Paul P. Mahilom** (Rexshimura / Yi Zaha).
- Anti-cliché rules will prevent the generic "passionate full-stack wizard" copy that recruiters immediately tune out.

**What needs fixing / is still missing:**
- **Zero signal on the actual page:** `src/App.tsx` is currently just a placeholder heading and button. A recruiter opening the site right now has no idea what role you target, what you've built, or how to contact you.
- **No 5-second value proposition:** Above the fold needs to immediately answer: *Who are you, what do you build/solve, and where is the proof?*
- **No proof of work yet:** Projects need concrete outcomes, technical decisions, live links, and source links—not just screenshots or tech-stack tag clouds.
- **No direct contact / resume path:** Email (with one-click copy + tactile feedback), GitHub/LinkedIn, and a clean CV/resume link must be effortless to find without hunting.

---

## Ongoing Review Rubric (Use After Every Milestone)

### Senior Web Dev Checklist
- [ ] **Zero dead code:** No unused template assets, orphaned CSS, or unreferenced components.
- [ ] **Bundle & Speed:** Fast initial load, optimized images (`avif`/`webp` with explicit `width`/`height`), no heavy runtime dependencies for simple UI.
- [ ] **Accessibility & Semantics:** Proper landmark tags (`header`, `main`, `nav`, `footer`), single `<h1>`, keyboard navigation, visible focus states, and `>= 44×44px` touch targets.
- [ ] **Motion Discipline:** Respects `prefers-reduced-motion`; interactions feel snappy (`<= 400ms`), purposeful, and never sluggish.
- [ ] **Visual Rigor:** Concentric corner radii, `tabular-nums` on numbers/dates, `45ch–75ch` prose width, optical alignment, zero gradients, and zero decorative icons beside labels.
- [ ] **SEO & Metadata:** Real domain in `canonical`, `og:url`, `robots.txt`, and `sitemap.xml`; valid `1200×630` `public/og-image.png`.

### HR / Recruiter Checklist
- [ ] **5-Second Clarity:** Role, specialty, and strongest work are obvious without scrolling.
- [ ] **Credibility Over Hype:** Specific problems solved, measurable impact, and real links replace generic adjectives.
- [ ] **Scannability:** Clear hierarchy and tight copy so a busy reviewer can skim the entire page in under 45 seconds.
- [ ] **Low-Friction Next Step:** Reaching out or downloading a resume takes one click.
- [ ] **Consistency:** Name, aliases, links, and project dates match across the hero, footer, metadata, and external profiles.
