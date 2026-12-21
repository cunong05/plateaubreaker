# PlateauBreaker

Find the lift that stopped moving. Hevy Labs entry, Best Insight category.
Connects to Hevy via OAuth (read-only), detects stalled lifts from load/rep
trends, ranks the three most likely causes with evidence, and gives one next
experiment plus a shareable result card.

## Run locally

```bash
npm test          # unit tests for the plateau engine
npm start         # http://localhost:3000, demo mode works with no env vars
```

## Environment variables (host settings, never commit values)

| Var | Purpose |
|---|---|
| `HEVY_CLIENT_ID` | OAuth app client ID from developers.hevy.com |
| `HEVY_CLIENT_SECRET` | OAuth app secret, server-side only |
| `APP_URL` | Public base URL, e.g. `https://plateaubreaker.example.com` |
| `SESSION_SECRET` | Long random string for signing session cookies |
| `PORT` | Set by most hosts automatically |

## Hevy Developer Portal setup (manual, by account owner)

1. developers.hevy.com → Create an app (one app per developer account).
2. Name: PlateauBreaker.
3. Redirect URI: `<APP_URL>/oauth/callback` exactly, e.g.
   `https://plateaubreaker.example.com/oauth/callback`.
   For local testing also add `http://localhost:3000/oauth/callback` if allowed.
4. Scopes (read-only, minimum needed): `read-workout`, `read-exercise`,
   `read-body-measurement`.
5. Copy client ID + secret into the host env vars above. Never paste the
   secret into chat, code, or screenshots.
6. App works for up to 10 connected accounts immediately; apply for
   integration review in the portal before opening to everyone.

OAuth flow implemented per https://developers.hevy.com/authentication
(verified 21 Dec 2026): authorize at `hevy.com/oauth/authorize` with random
`state`, code exchange server-side at `hevy.com/api/token`, bearer token
(1 hour) against `api.hevyapp.com/v1`.

## Deploy (free tier)

Plain Node ≥18, zero dependencies. Any free Node host works (Render, Fly.io,
Railway): build command none, start command `npm start`, set env vars above.
Demo mode (`See sample report`) works before OAuth is configured, with sample
data clearly labelled, so judges can see the full flow without an account.

## Model notes

Plateau = e1RM trend between -0.10% and +0.10% per week over ≥6 sessions and
≥6 weeks, best-e1RM gain under 1% between halves. Causes come from a closed
list with numeric evidence; suggestions change one variable at a time.
Body measurements are context only and never appear on share cards.
