# NexPlate — Theme system and UI changes

This pass introduces a real theme layer, removes the animated login background,
and applies the requested form / table / portal changes. Every item below was
implemented against the existing design tokens, not bolted on with a new stack.

## 1. Themes

| Theme | Attribute | Look |
| --- | --- | --- |
| Graphite (default) | `data-theme="dark"` | Graphite surfaces, crisp light type, restrained sage-lime accents |
| Warm light | `data-theme="light"` | Warm neutral surfaces, deep-olive primary actions, clear status colors |

- **Files:** `frontend/src/theme.js` (controller), `frontend/src/styles.theme.css`
  (theme layer, loaded after `styles.css`), `frontend/src/main.jsx` (`ThemeToggle`).
- The choice is stored in `localStorage["nexplate-theme"]` and applied to
  `<html data-theme>` before React paints, so there is no flash and no wrong
  first frame.
- A single `ThemeToggle` control is rendered in three places: the login screen
  (top right), the admin top bar, and the customer portal header. Every instance
  subscribes to the same `nexplate-theme` window event, so they never disagree.
- Switching is ~240 ms on colour, border and shadow only — no layout reflow, no
  re-mount, no animation replay. It therefore feels instant page to page while
  still being smooth, the way mature products do it.
- Light mode is answered with `!important` overrides where the legacy
  "Luxury Obsidian" block in `styles.css` painted surfaces with `!important`
  itself. That block was left untouched so dark mode is unchanged.

## 2. Login

- `CyberBackground.jsx` was deleted (520 lines of canvas, cars, LiDAR rings and
  a mouse reticle). No canvas is mounted anywhere now.
- The decorative circles behind the login card are removed.
- The footer line `256-BIT ENCRYPTED • LOCAL-FIRST AI INFERENCE` is gone.
- The page is now: brand, role tabs (Customer / Security Admin), two fields,
  submit, theme toggle. Nothing else.

## 3. Forms

- Vehicle type and purpose dropdowns no longer offer `Unknown`; `Other` stays.
- Selecting `Other` reveals an **Optional type** text box directly under the
  select. If it is filled, the typed text is saved as the value; when it is left
  empty the value stays `Other`. This applies to vehicle registration, access
  permissions, invitations (admin and customer).
- Registration and permissions now capture **one** validity date (`Valid from`).
  `Valid until` is no longer shown; it is persisted as `null`, which the access
  window logic already treats as "no expiry". The database column and its index
  stay in place.

## 4. Customer portal

- The vehicle switcher now has an **All vehicles** entry and defaults to it.
  Selecting a plate narrows the whole portal to that vehicle.
- In the All-vehicles view the dashboard lists one compact row per vehicle:
  plate, type, make/model, purpose, live visitor category, authorizer,
  last seen, average stay, event/visit counts and pass state, plus a VIP badge
  when the purpose or pass marks the visitor as VIP.
- The mode banner reports `viewing all vehicles` instead of a single plate.

## 5. Layout and data display

- The camera panel and the realtime telemetry panel are now equal height
  (`display: flex` + stretching stage), verified at 663 px each on desktop.
- Reports tables use a compact type scale (11 px cells, 9.5 px headers, tighter
  padding).
- Analytics was rebuilt in the Power BI mould: KPI tiles, a 7/14/30-day
  access-trend line chart with an area fill, a decision-mix donut, and a ranked
  vehicle-type bar list. It is hand-drawn SVG on the design tokens, so it themes
  instantly and adds no charting dependency.

## 6. Verification performed

- `npm run build` (frontend) — exit 0.
- `npm test` (backend) — 7/7 passing.
- Real logins in the preview: admin → `/dashboard`, customer `DEMO0001` →
  `/customer/dashboard` with "All vehicles".
- Theme toggle exercised on login, dashboard, analytics and customer portal.
- Registration page checked for: no `Valid until`, no `Unknown` option, and the
  Optional type input appearing under the select when `Other` is chosen.
- Report cell computed style confirmed at 11 px.

## 7. Still pending

- The live Supabase project is not connected in this environment
  (`backend/.env` absent), so database-backed writes and the account seed were
  not exercised; the preview runs on the demo data layer.
- Real provisioning of the admin / security operator / customer accounts is
  ready in `backend/scripts/seed-accounts.mjs` and documented in
  `docs/ACCOUNTS.md`; it needs the Supabase keys first.
