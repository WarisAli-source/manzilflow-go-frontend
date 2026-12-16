# ManzilFlow Go frontend

Customer and driver app for ManzilFlow Go (on-demand in-town delivery). It talks to the same backend as the main ManzilFlow app (`manzilflow` repo), so customers and drivers use their existing accounts.

- `/` customer: sign in or sign up, pick pickup and drop on the map, get a price, book, follow the driver live, delivery OTP, cancel, rate.
- `/driver` driver: sign in with phone OTP or email, see assigned Go jobs, navigate, mark picked up, finish with the receiver's code, share live location.
- The super admin assigns drivers and edits fares in the main app (Super admin console, "Go orders").

## Run locally
```
npm install
VITE_API_BASE_URL=http://localhost:8080 npm run dev
```

## Deploy (Vercel)
1. Import this repo in Vercel (framework: Vite).
2. Environment variable `VITE_API_BASE_URL` = `https://manzilflow.onrender.com`.
3. Add the Vercel URL to the backend variable `CORS_ALLOWED_ORIGINS` (comma separated, no trailing slash) and redeploy the backend.
4. Optional: set `GO_FRONTEND_URL` on the backend so Go emails link to this app.

Design and API notes: `docs/manzilflow-go.md` in the backend repo.
