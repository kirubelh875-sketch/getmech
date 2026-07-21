# GetMech — a mechanic, on the way 🔧📍

Two-sided marketplace connecting drivers with nearby mechanics in Addis Ababa.

## Run locally
```bash
npm install
npm run dev      # → http://localhost:5173
```

Works immediately with **no setup** — it runs in local demo mode (data stored
in your browser only) until you connect the shared database below.

---

## Connect the shared database (Supabase) — do this before a real pilot

Right now, without this step, two different phones can't see each other's
data — a driver's request only appears on their own device. Supabase is a
free, managed backend: no server to run or maintain, just a website account.

**1. Create the project (2 minutes)**
1. Go to https://supabase.com → sign up (free) → "New project"
2. Pick any name (e.g. "getmech") and a database password (save it somewhere)
3. Choose a region close to Ethiopia (e.g. Europe) → Create

**2. Create the tables**
1. In your new project, open the **SQL Editor** (left sidebar)
2. Open `supabase/schema.sql` from this project, copy all of it, paste into the SQL editor
3. Click **Run**. This creates the `mechanics`, `requests`, and `jobs` tables
   and turns on realtime sync (so a new request appears on a mechanic's
   phone instantly, without refreshing).

**3. Get your keys**
1. In Supabase: **Project Settings → API**
2. Copy the **Project URL** and the **anon public** key (NOT the `service_role` one)

**4. Connect the app**
1. In this project's root folder, copy `.env.example` to a new file named `.env`
2. Paste your two values in:
   ```
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...your-long-key...
   ```
3. Restart `npm run dev` (or rebuild for deployment — see below)

That's it — mechanics, requests, prices, and completed jobs now sync live
across every device. No `.env` file → the app quietly falls back to local
demo mode, so nothing breaks if you skip this step for now.

⚠️ **Security note for a public launch:** the SQL schema opens the tables so
the app works immediately for a pilot. Before advertising the site widely,
add Supabase Auth (email/OTP login) and tighten the policies in
`supabase/schema.sql` so people can only edit their own rows — ask me and
I'll wire that up too.

---

## Deploy to the web (free, ~2 minutes)

**Option A — Netlify Drop (easiest):**
1. `npm run build` (creates a `dist/` folder — remember to set your `.env`
   values first, or as Netlify environment variables, see below)
2. Go to https://app.netlify.com/drop → drag the `dist` folder in
3. You get a live URL instantly

**Option B — Vercel (best for ongoing updates):**
1. Push this folder to a GitHub repo
2. Go to https://vercel.com → New Project → import the repo
3. In "Environment Variables", add `VITE_SUPABASE_URL` and
   `VITE_SUPABASE_ANON_KEY` with your values
4. Deploy → live at getmech.vercel.app, auto-redeploys on every `git push`

**Important:** the Supabase keys must be set as environment variables at
**build time** (Vite bakes them into the app when you run `npm run build`).
If you build locally with a `.env` file, they're already included in `dist/`
— just don't publish your `.env` file itself (it's already git-ignored).

---

## What's in this version
- **Typing bug fixed** — inputs no longer lose focus after each letter
- **Real interactive map** — Leaflet + OpenStreetMap: real Addis Ababa
  streets, real GPS, tap-to-set location, live tracking. No API key needed.
- **ID in registration** — ID type (National/Fayda, Kebele, Driver's
  License, Passport), ID number, and ID photo for both drivers and mechanics
- **Email option** — phone and email are both supported; provide at least
  one, for people without an Ethio Telecom SIM
- **No fake data** — the platform starts empty; mechanics and requests only
  appear once real people register
- **Shared database (Supabase)** — once connected, every device sees the
  same live mechanics, requests, and job history, with realtime updates
- **Offline-safe fallback** — with no `.env`, the app still works as a local
  demo (localStorage), so nothing breaks if the database is unreachable
- Production build verified (`npm run build`)

## Structure
```
src/
├── main.jsx        # bootstrap
├── index.css       # Tailwind
├── data.js         # constants, real Addis coordinates, persistence, image compression
├── supabase.js     # Supabase client (safe no-op without env keys)
├── store.js        # shared-database read/write/realtime layer
├── components.jsx  # shared UI (module-scoped — the focus fix)
├── MapView.jsx     # Leaflet/OpenStreetMap map
└── App.jsx         # all views + state
supabase/
└── schema.sql      # paste into Supabase SQL Editor to create tables
.env.example         # copy to .env and fill in your Supabase keys
```

