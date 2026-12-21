# Set up "Start with Google"

Swapa's Google sign-in works like REAL EVR Estates': Google's own button opens the account chooser over the page, so members never leave Swapa. If that can't load, the button sends them through Google and back instead.

**Already have Estates' Google client?** You can reuse it. In Google Cloud, open that OAuth client and add `https://realevr.github.io` to *Authorized JavaScript origins* and the Supabase callback below to *Authorized redirect URIs*. Then skip to step 3.

About 15 minutes. You need a Google account that can create a Google Cloud project, and access to the Supabase project `swapa` in REALEVR's Org.

The addresses used below:

| What | Value |
| --- | --- |
| The app | `https://realevr.github.io/swapa/` |
| Local development | `http://localhost:5173` |
| Supabase callback | `https://mlyajsahzfyvgwvlsxtc.supabase.co/auth/v1/callback` |

## 1. Create a Google Cloud project

1. Go to [console.cloud.google.com](https://console.cloud.google.com) and sign in.
2. In the project picker at the top, choose **New project**. Name it `Swapa`, pick your organisation if you have one, and create it.
3. Make sure `Swapa` is selected in the project picker for the rest of these steps.

## 2. Set up the Google Auth Platform

Open the [Google Auth Platform](https://console.cloud.google.com/auth/overview). If it says it isn't configured yet, click **Get started** and fill in:

- **App name:** Swapa
- **User support email:** an address members can write to
- **Audience:** External (anyone with a Google account can sign in)
- **Contact information:** your email

Then work through these sections in the left-hand menu.

### Branding

[Branding](https://console.cloud.google.com/auth/branding) is what members see on Google's "Choose an account" screen.

- **App logo:** upload `public/favicon.svg` exported as a 120 × 120 px PNG (optional, but needs brand verification to show).
- **Application home page:** `https://realevr.github.io/swapa/`
- **Application terms of service link:** `https://realevr.github.io/swapa/#terms`
- **Application privacy policy link:** Google expects one. The member terms have a "Your data" section, but a separate privacy page is better before launch.
- **Authorized domains:** add the domain your home page is on.

### Data Access (scopes)

In [Data Access](https://console.cloud.google.com/auth/scopes), click **Add or remove scopes** and make sure these three are added:

- `openid` (add it by hand)
- `.../auth/userinfo.email`
- `.../auth/userinfo.profile`

Don't add any others. These three are non-sensitive, so Google doesn't need to review the app before anyone can use it.

### Audience

A new app starts in **Testing**: only the people listed under **Test users** (up to 100) can sign in. Add your own email and your team's while you try it out.

When you're ready for real members, open [Audience](https://console.cloud.google.com/auth/audience) and click **Publish app**, so its status becomes **In production**.

### Clients: get the Client ID and secret

1. Open [Clients](https://console.cloud.google.com/auth/clients) and click **Create client**.
2. **Application type:** Web application. **Name:** Swapa web.
3. **Authorized JavaScript origins:** add
   - `https://realevr.github.io`
   - `http://localhost:5173` (for local work, remove it before launch)
4. **Authorized redirect URIs:** add `https://mlyajsahzfyvgwvlsxtc.supabase.co/auth/v1/callback`
5. Click **Create**. Copy the **Client ID** and the **Client secret** (the secret is only shown in full now; you can download it as JSON).

Keep the secret private: it goes into Supabase only, never into the app's code or the repository.

## 3. Turn on Google in Supabase

1. In the [Supabase dashboard](https://supabase.com/dashboard), open the project, then **Authentication → Sign In / Providers → Google**.
2. Switch Google sign-in on.
3. Paste the **Client ID** into *Client IDs* and the **Client secret** into the client secret field.
4. Check that the **Callback URL** shown there matches the one you gave Google in step 2. If it doesn't, use the one Supabase shows, in both places.
5. Click **Save**.

Then give the app the **Client ID** (it's public, unlike the secret), so it can show Google's in-page button. For the `swapa` project it's already set in `src/config.js`. For a different client:

- On GitHub, open **REALEVR/swapa → Settings → Secrets and variables → Actions → Variables** and add a repository variable `GOOGLE_CLIENT_ID` with the Client ID. Re-run the latest **Deploy** workflow, or push any change.
- For local development, put `VITE_GOOGLE_CLIENT_ID=...` in a `.env` file.

Without it, Google sign-in still works, but by redirecting to Google and back.

Then, in **Authentication → URL Configuration**:

- **Site URL:** `https://realevr.github.io/swapa/`
- **Redirect URLs:** add `https://realevr.github.io/swapa/**` and `http://localhost:5173/**`

The app sends members back to these addresses after they sign in. Without them, Supabase falls back to the Site URL or refuses the sign-in.

## 4. Try it

1. Open `https://realevr.github.io/swapa/` (or `npm run dev` locally) and click **Start with Google**.
2. Pick an account that's on the test-user list.
3. You should land on "Welcome to Swapa" with your name filled in from Google.

If something goes wrong:

| What you see | What to fix |
| --- | --- |
| Google: `Error 400: redirect_uri_mismatch` | The Authorized redirect URI in Google must be exactly the Supabase callback URL, with no extra slash. |
| Google: "Access blocked: Swapa has not completed the Google verification process" | The app is in Testing and that account isn't a test user. Add it, or publish the app. |
| Back on Swapa but not signed in, or sent to the wrong page | Add the app's address under Supabase's Redirect URLs. |
| Supabase: "Unsupported provider: provider is not enabled" | Google isn't switched on in Supabase, or wasn't saved. |
| Google's button doesn't appear (Swapa's own button shows instead) | `GOOGLE_CLIENT_ID` isn't set, or `https://realevr.github.io` isn't an Authorized JavaScript origin. |
| In-page sign-in fails with "audience" or "Unacceptable audience" | The Client ID in the app must also be listed in Supabase's Google *Client IDs*. |

## What members see

Google's account screen says members are continuing to `mlyajsahzfyvgwvlsxtc.supabase.co`, which looks less trustworthy than a Swapa address. Two optional fixes, both later:

- **Brand verification** (in Branding): shows the Swapa name and logo. Google reviews it, which can take a few business days.
- **A custom domain for Supabase** (a paid Supabase add-on, for example `auth.swapa.ug`): replaces the `supabase.co` address on that screen. Change the redirect URI in Google to the new callback when you switch.
