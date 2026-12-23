# Swapa

Members swap the use of their own cars for set dates. Every car is inspected, insured and serviced before it can be swapped, changes hands with at least 75% fuel, and is checked in the app at pick-up and return.

Run by RealEVR Technologies Ltd, National ICT Innovation Hub, Nakawa, Kampala.

## What it does

**Anyone**
- Welcome page, daily rates, draft terms, the partner-garage deal.
- Join the early sign-up list (members and garages).
- Browse the cars that are ready to swap (owners' names hidden until you sign in).

**Members** (sign in with email and password, as on REAL EVR Artworks; Google too if it's switched on)
- Add their details and accept the Swapa rules.
- Add cars with a photo. Each car waits for the team to inspect it.
- Find a car for chosen dates and request it, offering one of their own ready cars in return.
- On signing in, see their car beside the swap requests received for it that day.
- Answer requests in three steps: pick one of the cars offered, the member who asked pays their fee to the Swapa team, then approve. Only the requester pays; the owner pays nothing for that swap. Approve stays locked until the car is picked and the fee is in; approving declines the other requests for those dates. The pick can be changed until the fee is paid.
- Decline requests, withdraw or cancel before the swap starts.
- Chat inside each swap. Phone numbers and email addresses are blocked, so every swap stays on Swapa.
- Pick-up and return checks with fuel, odometer, a checklist and photos. Low fuel, fuel shortfalls, late returns and odometer errors are flagged.
- See what they pay when they ask for a swap: the daily rate of the car they receive × days.

**The Swapa team** (members with `is_team` set)
- Mark permits checked, activate or lapse yearly memberships.
- Approve or reject cars, mark insurance checked, move cars to Premium.
- Record service checks (a car passes only when every item is ticked).
- Record each requester's swap fee as it arrives (Team HQ → Swaps → Mark paid).
- See every swap, its checks and photos, and the sign-up list.

Payments happen outside the app: members pay the Swapa team, and the team records memberships and swap fees in Team HQ.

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

The app uses the Supabase project `swapa` (`mlyajsahzfyvgwvlsxtc`, in REALEVR's Org, region eu-central-1), set in `src/config.js`. Its database is already set up: every file in `supabase/migrations/` has been applied. To use a different project, see *Use a different Supabase project* below.

1. **Create the database** (done for `swapa`). In the Supabase dashboard, open *SQL Editor* and run each file in `supabase/migrations/` in order, whole. On a project that already has a `swapa_signups` table, the first keeps the table and its rows.
2. **Email and password sign-in.** This works straight away. Under *Authentication → Sign In / Providers → Email*, decide on **Confirm email**. When it's on, new members must click an emailed link before they can sign in. Supabase's built-in mailer only sends to your own team's addresses, a few an hour. So either turn **Confirm email** off (members sign in as soon as they sign up, as on Artworks) or set up your own SMTP under *Authentication → Emails*. Password resets also send email, so they need SMTP for members too. The `swapa` project uses its own SMTP with Confirm email on: new members click the emailed link, then sign in.
3. **Allowed addresses.** Under *Authentication → URL Configuration* set the Site URL to `https://realevr.github.io/swapa/`, and add `https://realevr.github.io/swapa/**` and `http://localhost:5173/**` to Redirect URLs. Confirmation and reset links use these.
4. **Google sign-in (optional).** Follow [docs/google-sign-in.md](docs/google-sign-in.md). The Google button appears by itself once the provider is on. Set the `GOOGLE_CLIENT_ID` repository variable so it opens over the page, as on REAL EVR Estates.
5. **Make yourself team.** Sign in to the app once, then in the SQL Editor:
   ```sql
   update profiles set is_team = true
   where id = (select id from auth.users where email = 'you@example.com');
   ```
   Team HQ then shows in the menu.

### Use a different Supabase project

The app needs two values from the project, both shown in its **Connect** dialog in the Supabase dashboard: the **Project URL** (`https://<project-ref>.supabase.co`) and the **publishable key** (`sb_publishable_...`; every key is also listed under *Settings → API Keys*, where you can create a publishable key if the project has none). The publishable key is meant to be public; never use the secret or `service_role` key in the app.

- **For the live site:** in the GitHub repository, add them under *Settings → Secrets and variables → Actions → Variables* as `SUPABASE_URL` and `SUPABASE_KEY`. The next deploy uses them. Or change the defaults in `src/config.js`.
- **For local work:** copy `.env.example` to `.env` and fill them in.

Then run steps 1 to 4 above on that project. Rows in the old project's `swapa_signups` table don't move by themselves: export them from the old project's *Table Editor* as CSV and import them into the new one.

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
