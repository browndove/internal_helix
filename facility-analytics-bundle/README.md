# Facility analytics bundle (3-tab Usage Summary)

Self-contained export of **Usage Summary** / **Response Performance** / **Staffing & Coverage** (`FacilityAnalytics` + UGMC dashboard components, shared UI primitives, and styles).

## Quick install (Next.js App Router)

1. **Copy** everything under this bundle’s `src/` into your app’s `src/` (merge folders). That includes `components/`, `lib/`, and `styles/facility-analytics-globals.css`.

2. **Path alias** — in `tsconfig.json`:

   ```json
   "compilerOptions": {
     "paths": { "@/*": ["./src/*"] }
   }
   ```

3. **Styles** — in `src/app/layout.tsx` (or a parent layout), after your main global CSS / Tailwind entry:

   ```tsx
   import '@/styles/facility-analytics-globals.css';
   ```

   This bundle’s stylesheet includes CSS variables, `@theme inline` (Tailwind v4), and UGMC layout/animation classes.

4. **Theme provider** — many charts use `useTheme` from `next-themes`. Wrap the app (or the analytics section) in `ThemeProvider` from `next-themes` if you have not already.

5. **Dependencies** — install peer packages (see `package.json` in this folder for the list). Minimum:

   - `clsx`, `framer-motion`, `lucide-react`, `react-icons`, `recharts`, `apexcharts`, `react-apexcharts`, `next-themes`, `next`, `react`, `react-dom`

6. **Data** — `FacilityAnalytics` fetches:

   ```http
   GET /api/proxy/analytics?facility_id=<optional>&from=<>&to=<>
   ```

   Implement a route that returns JSON matching `AnalyticsData` in `src/components/analytics/FacilityAnalytics.tsx`, or change the `fetch` URL inside that file to your API. See `examples/proxy-analytics-route.example.ts`.

7. **Render** — on any page:

   ```tsx
   import FacilityAnalytics from '@/components/analytics/FacilityAnalytics';

   export default function UsagePage() {
     return <FacilityAnalytics />; // or <FacilityAnalytics facilityId="..." />
   }
   ```

## Contents

| Path | Purpose |
|------|--------|
| `src/components/analytics/FacilityAnalytics.tsx` | 3-tab shell + data loading |
| `src/components/ugmc-dashboard/**` | Charts, KPIs, patient/billing tabs, modals |
| `src/components/CalendarRangePicker.tsx` | Date range |
| `src/components/text.tsx`, `dropdown.tsx`, `info-tooltip.tsx`, `fullscreen-overlay.tsx` | Shared UI |
| `src/lib/theme-colors.ts`, `src/lib/usage-metrics-range.ts` | Tokens + query helpers |
| `src/styles/facility-analytics-globals.css` (also under top-level `styles/`) | Tokens, `@theme`, usage grid, animations |

## Tailwind

Components rely on **Tailwind utility classes** (`grid`, `flex`, `text-text-primary`, etc.). Your app should use **Tailwind v4** with `@import "tailwindcss"` so `@theme inline` in the included CSS is valid. If you use Tailwind v3, map `text-text-primary` / `bg-accent-primary` in your `tailwind.config` to the same CSS variables, or remove the `@theme inline { }` block and define colors manually.

## Fonts

The original app used Montserrat (`@fontsource/montserrat`). Add the same packages or switch fonts in your global layout.

## License

Same as the parent Helix / internal_helix project; verify before redistributing.
