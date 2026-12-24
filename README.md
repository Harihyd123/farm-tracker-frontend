# Farm Tracker – Frontend

React + TypeScript (Vite) app for tracking farm workers' attendance, daily wages, payments and farm expenses across five farms (Mango, Citrus, Palm oil, Paddy, Poultry). Built for phones first.

Live: https://farm-tracker-wheat.vercel.app (demo PIN `1234`)

Backend: [farm-tracker-backend](https://github.com/Harihyd123/farm-tracker-backend)

## Tabs

- **Today** – mark each worker Present / Half day / Absent, with farm, work done, wage and Paid.
- **Workers** – add workers, set daily wages, see what is due and mark a date range as paid.
- **Expenses** – fertilizer, pesticide, material, machines, diesel and other costs, with a saved item list per category.
- **Report** – monthly and yearly totals by worker, farm, work type, expense type and item.

## Structure

```
src/App.tsx          Header, tabs, PIN prompt
src/tabs/*.tsx       Today, Workers, Expenses, Report
src/api.ts           Typed API client (sends the PIN in x-app-pin)
src/components/      Modal, Toast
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
