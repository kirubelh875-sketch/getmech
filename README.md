# GetMech

A web app that connects drivers in Addis Ababa with nearby mechanics. Drivers pick a problem, compare mechanics by distance and price, and follow the one they choose on a live map.

**Live app:** https://getmech.vercel.app

![GetMech](docs/screenshots/cover.png)

## Features

**Drivers**
- Pick a car problem, or send an SOS to all nearby mechanics
- Compare mechanics by distance, price, rating and verified status
- Follow the mechanic on a live map with a road route and arrival estimate
- Rate the job, save favorite mechanics and report a problem

**Mechanics**
- Set a base area, services and prices, and mark prices as negotiable
- Accept or decline requests, and update the job from accepted to arrived
- Go online or offline
- Upload a trade license to request the Verified badge

**Admin**
- Review mechanic IDs and licenses
- Verify, suspend or remove accounts
- Review disputes and platform activity

**Everywhere**
- English and Amharic
- Light and dark mode
- Installable on a phone as a PWA

![Driver flow](docs/screenshots/driver-flow.png)
![Mechanic side](docs/screenshots/mechanic-side.png)
![Amharic and dark mode](docs/screenshots/amharic-dark-mode.png)

*Screenshots use sample data.*

## Tech stack

| Part | Tools |
| --- | --- |
| Front end | React 18, Vite, Tailwind CSS 4 |
| Maps | Leaflet, React Leaflet, OpenStreetMap, OSRM routing |
| Backend | Supabase: Postgres, Auth, Realtime |
| Hosting | Vercel |

## Technical notes

- **Smooth tracking.** Map markers glide between GPS updates instead of jumping. If road routing fails, the map falls back to a straight line.
- **Private by default.** Visitors who are not signed in cannot read any table. A driver's name, phone and exact location are shared only with the mechanic who accepts the job.
- **Row Level Security.** Users can only edit their own profile. ID numbers and ID photos are kept in private tables that only the owner and admins can read.
- **Checked database functions.** Requests, job updates and reviews go through Postgres functions that check who is calling. A mechanic can be rated once per job, and only after arriving.
- **Protected fields.** Mechanics cannot change their own rating, job count, verified badge or suspension.
- **Security headers.** `vercel.json` sets a strict Content Security Policy with no inline scripts.
- **Demo mode.** Without Supabase keys, the app runs on local storage, so you can try it with no setup.

## Run locally

You need a recent version of Node.js.

```bash
git clone https://github.com/kirubelh875-sketch/getmech.git
cd getmech
npm install
npm run dev
```

Open http://localhost:5173. The app starts in demo mode, with data saved in your browser only.

### Connect Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. Run `supabase/schema.sql` in the SQL Editor.
3. Copy `.env.example` to `.env` and add your project URL and publishable (anon) key. Never use the `service_role` key here.
4. Restart `npm run dev`.

`schema.sql` is safe to run again on an existing project. Run the latest version whenever you update the app, since the two must match.

To add an admin, create a user under Authentication, then run:

```sql
insert into admins (user_id) values ('the-user-uuid');
```

### Build

```bash
npm run build
```

Vite reads the Supabase values at build time, so set them as environment variables on your host.

## Project structure

```
src/
  App.jsx            Screens and app state
  components.jsx     Shared UI components
  MapView.jsx        Map, markers and live route
  store.js           Database reads, writes and realtime
  supabase.js        Supabase client
  data.js            Constants, validation and helpers
  ErrorBoundary.jsx  Fallback screen for crashes
supabase/
  schema.sql         Tables, security policies and functions
vercel.json          Security headers
```

## Author

Kirubel Hailu, Computer Science and Engineering student in Addis Ababa.
[GitHub](https://github.com/kirubelh875-sketch) · [LinkedIn](https://www.linkedin.com/in/kirubel-hailu-2066203a1)
