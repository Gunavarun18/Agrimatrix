# AgriMatrix

**AgriMatrix** is a static, client-side agricultural field mapping and Linear Algebra Essentials (LAE) computational workbench built with React, TypeScript, Vite, and Tailwind CSS. All linear algebra, geometric analytics, and browser persistence execute strictly on the client with zero backend dependencies, API secrets, or fabricated calculations.

## Architecture & Core Modules

- **Field Mapper** (`/`): Interactive SVG coordinate survey grid with draggable vertices (with pointer capture), non-passive wheel zoom/pan, grid snap, keyboard arrow nudging, `Add Vertex Mode`, scale-invariant Shoelace area & self-intersection validation, sample parcels, and CSV export.
- **Transformation Studio** (`/transform`): Homogeneous 3×3 affine transformation pipeline (rotation, scaling, reflection, shear, translation, custom 3×3), non-commutative composition ordering, before/after overlays, basis vector tracking (`M î`, `M ĵ`), inverse restoration preview (`M⁻¹`), projective `w ≈ 0` warnings, and CSV export.
- **Land Analytics** (`/analytics`): Exact `BigInt` rational & IEEE-754 floating-point Shoelace determinant breakdown, perimeter & bearings, interior angles verification, area-weighted centroid vs vertex mean, determinant-based area scaling check (`Area(T(P)) = |det(T)|·Area(P)`), and unit conversions (`m²`, `ha`, `ac`, `km²`, `ft²`).
- **Matrix Laboratory** (`/matrix`): Binary & unary operations (`A±B`, `AB`, `BA`, `cA`, `Aᵀ`, `tr(A)`, `det(A)`, `A⁻¹`, REF/RREF step logs), exact rational arithmetic (`p/q`), ill-conditioning warnings, and subspace analysis (`Col(A)`, `Row(A)`, `Null(A)`, Rank–Nullity, span test).
- **Linear Equation Solver** (`/solver`): Partial-pivoted Gaussian elimination and Gauss-Jordan RREF, scale-aware solution classification (unique, parametric infinite, inconsistent), SVD pseudoinverse least squares (`x̂ = V Σ⁺ Uᵀ b`), and residual checks.
- **Orthogonality & Least Squares** (`/orthogonality`): Dot products, two-pass Modified Gram-Schmidt (`A = QR`), orthogonal subspace projections, and polynomial least-squares regression with SVD condition checks and CSV export.
- **LAE 10-Module Guide & Educational Solver** (`/curriculum`, `/poly-solver`): Maps all 10 LAE modules to worked interactive launches and live-computed examples alongside a dedicated **Polynomial & Reciprocal Equations Solver** (Rational Root Theorem with LCM integer clearance, Vieta quadratics, scaled Durand–Kerner, `t = x ± 1/x`, and domain-filtered rational equations).
- **Project Overview** (`/about`): Concise academic methodology, numerical guarantees, scope boundaries, and technology stack overview.
- **Project Workspace** (`/workspace`): `localStorage` auto-persistence with quota warnings, create/rename/duplicate/delete/factory reset behind confirmation dialogs, deep-validated JSON export/import with automatic repair of corrupted sub-blocks, and clean engineering print sheets.

## Resiliency, Routing & Persistence

- **Direct Path & History Routing**: Supports direct URLs (`/`, `/matrix`, `/solver`, `/orthogonality`, `/transform`, `/analytics`, `/curriculum`, `/poly-solver`, `/about`, `/workspace`), `?module=` queries, `#/` hashes, browser reload preservation, Back/Forward navigation (`popstate`), and non-destructive unknown-route recovery banners.
- **React Error Boundaries**: Top-level [ErrorBoundary](src/components/ui/ErrorBoundary.tsx) in `src/main.tsx` (with emergency storage reset) plus per-module boundary isolation in `src/App.tsx`.
- **Storage Recovery**: Corrupted `localStorage` workspace payloads or imported JSON files sanitize malformed optional sections automatically and display recovery notices without crashing UI views.

## Local Setup & Verification

```bash
npm install
npm run dev        # Start local Vite dev server (http://localhost:5173)
npm run typecheck  # Strict TypeScript check (tsc -p tsconfig.app.json --noEmit)
npm run lint       # ESLint flat config verification
npm run test       # Run Vitest unit + React Testing Library integration tests
npm run test:e2e   # Run Playwright headless Chrome interaction & smoke suite
npm run build      # Type-check and compile production static assets to dist/
npm run preview    # Serve dist/ locally on Node/Vite preview
```

## Production Deployment

AgriMatrix builds to pure static HTML, CSS, JS, and bundled `@fontsource` fonts inside `dist/`. No environment variables or API secrets are required. Because clean module paths (`/matrix`, `/solver`, etc.) use client-side History API routing, your static host must rewrite unknown asset paths to `/index.html`.

### Option 1: Vercel (`vercel.json` preconfigured)

[vercel.json](vercel.json) configures Vite builds, SPA fallback rewrites, immutable `/assets/*` caching, and security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`):

```bash
npm install -g vercel
npm run build
vercel --prod
```

Or connect the repository in the Vercel dashboard with framework preset **Vite**, build command `npm run build`, and output directory `dist`.

### Option 2: Netlify (`netlify.toml` preconfigured)

[netlify.toml](netlify.toml) configures the build command, SPA `200` redirect (`/* -> /index.html`), and matching security/cache headers:

```bash
npm install -g netlify-cli
npm run build
netlify deploy --prod --dir=dist
```

Or import the Git repository in Netlify; settings are read automatically from `netlify.toml`.

### Option 3: Cloudflare Pages

Connect the repository in Cloudflare Pages or upload `dist/`:
- **Build command**: `npm run build`
- **Build output directory**: `dist`
- Cloudflare Pages serves `/index.html` automatically for unmatched SPA routes when no custom `404.html` exists at root.


---

## University LAE Presentation & Demonstration Modules

- **10-Module Curriculum Map & Live Worked Examples (`/curriculum`)**: Combines an interactive syllabus browser, a 10-row **Course-Module-to-Application Cross-Reference** table, and a **Verified Worked Examples** gallery computing all ten LAE modules plus Polynomial/Reciprocal algebra live via `src/engine/*`.
- **Project Overview & Methodology (`/about`)**: Documents academic objectives, dual `BigInt` rational + IEEE-754 numerical methodology, explicit scope boundaries, and verified technology stack.
