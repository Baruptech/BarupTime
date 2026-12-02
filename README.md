# BarupTime

A minimalist countdown clock, event calendar and alarm PWA.

## Requirements
- Node.js 20.9 or newer
- npm

## Run locally
```bash
npm install
npm run dev
```
Open http://localhost:3000.

## Build
```bash
npm run build
```

## Deployment
Import this project into Vercel and use the default Next.js build settings.

## Data and alarms
The planned app stores events and preferences on the user's device (local storage/IndexedDB); no database is required. Browser background alarm delivery varies by platform and cannot be guaranteed when the app is closed. We will implement in-app audio and supported notifications with those limitations clearly handled.
