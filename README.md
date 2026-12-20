# Swapa

A clickable preview of Swapa, a members' app for swapping serviced, fuelled and insured cars.

It covers the welcome page, home, finding a car, requesting a swap, pick-up and return checks, the garage, membership plans, partner garages, terms, a sign-up list and the team's admin view. Data is sample data.

## Run it

It is a single static page. Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
```

Then visit http://localhost:8000.

## Layout

- `index.html` — the whole app (HTML, CSS and JS)
- `cars/` — car photos

The sign-up form posts to a Supabase table (`swapa_signups`) using a publishable (client-safe) key.
