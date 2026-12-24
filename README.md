# Farm Tracker – Frontend

React + TypeScript (Vite) app for tracking farm workers' attendance, daily wages, payments and farm expenses across five farms (Mango, Citrus, Palm oil, Paddy, Poultry). Built for phones first.

Live: https://farm-tracker-wheat.vercel.app

Users log in with Supabase Auth: admins with their email, managers and employees with a generated username. What each role sees: admins get every tab plus **Accounts**; managers get Today, Workers and Expenses for their own farms; employees get a single **My work** screen.

Backend: [farm-tracker-backend](https://github.com/Harihyd123/farm-tracker-backend)

## Tabs

- **Today** – mark each worker Present / Half day / Absent, with farm, work done, wage and Paid.
- **Workers** – add workers, set daily wages, see what is due and mark a date range as paid.
- **Expenses** – fertilizer, pesticide, material, machines, diesel and other costs, with a saved item list per category.
- **Report** – monthly and yearly totals by worker, farm, work type, expense type and item.
- **Accounts** (admin) – create admin/manager accounts and employee logins, edit, disable, allow password resets.

## Structure

```
src/App.tsx          Session handling, header, role-based tabs
src/tabs/*.tsx       Today, Workers, Expenses, Report, Accounts, MyWork
src/api.ts           Typed API client (sends the Supabase access token as a Bearer token)
src/supabase.ts      Supabase client (auth only; needs VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY)
src/components/      Modal, Toast, Login, ChangePassword, Credentials
src/types.ts         Row types shared by the tabs
```

The app calls `/api/*` on its own origin. In development Vite proxies that to `http://localhost:3001` (see [vite.config.ts](vite.config.ts)). On Vercel, [vercel.json](vercel.json) rewrites it to the backend.

## Development

Start the backend first (`npm run dev` in farm-tracker-backend), then:

```bash
npm install
npm run dev     # http://localhost:5173
npm run build   # type-checks and builds to dist/
```

Deploy with `vercel deploy --prod`.
