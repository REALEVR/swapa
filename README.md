# Swapa

Members swap the use of their own cars for set dates. Every car is inspected, insured and serviced before it can be swapped, changes hands with at least 75% fuel, and is checked in the app at pick-up and return.

Run by RealEVR Technologies Ltd, National ICT Innovation Hub, Nakawa, Kampala.

## What it does

**Anyone**
- Welcome page, daily rates, draft terms, the partner-garage deal.
- Join the early sign-up list (members and garages).
- Browse the cars that are ready to swap (owners' names hidden until you sign in).

**Members** (sign in with Google or an emailed link)
- Add their details and accept the Swapa rules.
- Add cars with a photo. Each car waits for the team to inspect it.
- Find a car for chosen dates and request it, offering one of their own ready cars in return.
- Accept or decline requests, withdraw or cancel before the swap starts.
- Chat inside each swap. Phone numbers and email addresses are blocked, so every swap stays on Swapa.
- Pick-up and return checks with fuel, odometer, a checklist and photos. Low fuel, fuel shortfalls, late returns and odometer errors are flagged.
- See what they pay for each swap: the daily rate of the car they receive × days.

**The Swapa team** (members with `is_team` set)
- Mark permits checked, activate or lapse yearly memberships.
- Approve or reject cars, mark insurance checked, move cars to Premium.
- Record service checks (a car passes only when every item is ticked).
- See every swap, its checks and photos, and the sign-up list.

Payments happen outside the app: members pay the Swapa team, and the team records memberships in Team HQ.

## How it's built

- A static web app (plain JavaScript, built with [Vite](https://vite.dev)), keeping the preview's design.
- [Supabase](https://supabase.com) for sign-in, the Postgres database, photo storage and live chat.
- The rules live in the database (`supabase/migrations/`): row-level security decides who sees what, and requesting, answering, handover checks and team actions go through database functions that check the rules. The browser can't get round them.

```
index.html               page shell
src/main.js              routing, loading data, buttons and forms
src/api.js               every call to Supabase
src/views/               screens (public, member, admin)
src/dialogs.js           request, handover check, car, service-check forms
src/config.js            Supabase project, rates, rules, checklists
public/cars, public/hero stock car photos (Wikimedia Commons, credits in the app)
supabase/migrations/     database tables, rules and functions
supabase/tests/          rule checks that run on plain Postgres
```

## Set up the Supabase project (once)

The app uses the project already used for the sign-up list (`ybrfuimnmekjtyagstkm`).

1. **Create the database.** In the Supabase dashboard, open *SQL Editor*, paste the whole of `supabase/migrations/20261220000000_swapa_app.sql` and run it. It keeps the existing `swapa_signups` table and its rows.
2. **Turn on Google sign-in.** *Authentication → Sign In / Providers → Google*: enable it and paste a client ID and secret from Google Cloud Console (an OAuth client of type *Web application*, with `https://ybrfuimnmekjtyagstkm.supabase.co/auth/v1/callback` as its redirect URI).
3. **Allow the app's address.** *Authentication → URL Configuration*: set *Site URL* to the address the app is served from (for GitHub Pages, `https://realevr.github.io/swapa/`), and add it, plus `http://localhost:5173/` for local work, under *Redirect URLs*.
4. **Email links.** Email sign-in works straight away, but Supabase's built-in mailer only sends a few emails an hour. Before launch, set up your own SMTP under *Authentication → Emails*.
5. **Make yourself team.** Sign in to the app once, then in the SQL Editor:
   ```sql
   update profiles set is_team = true
   where id = (select id from auth.users where email = 'you@example.com');
   ```
   Team HQ then shows in the menu.

## Run it locally

```bash
npm install
```

```bash
npm run dev
```

Then open http://localhost:5173. To use a different Supabase project, copy `.env.example` to `.env` and fill it in.

## Deploy

Every push to `main` builds the app and publishes it to GitHub Pages (`.github/workflows/deploy.yml`). Turn this on once in the repository: *Settings → Pages → Build and deployment → Source: GitHub Actions*. The site is then at `https://realevr.github.io/swapa/`.

Any other static host works too: `npm run build` and serve the `dist` folder.

## Test the database rules

The rule checks run the migration on a plain Postgres server, with small stand-ins for Supabase's `auth` and `storage` schemas, and walk through sign-up, listing, requesting, answering, chat, handover checks, team actions, the sign-up list and photo storage permissions.

```bash
PGHOST=localhost PGUSER=postgres npm run test:db
```

## Before launch

- Have a lawyer review the terms in `src/terms.js` (marked draft).
- Replace the stock photos on the welcome page with your own when you have them. Members' cars show their own photos once uploaded.
