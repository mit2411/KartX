# Kartx — Shop Smart. Live Better.

Production-grade full-stack e-commerce storefront with real-time live reviews, automated Email/SMS/WhatsApp workflows, live OpenStreetMap courier tracking, a Help Center with automatic voice-call recording, and a 16-tab Developer/Admin Portal.

## Live Architecture

- **Frontend**: React 19 (Vite) + Tailwind CSS + Framer Motion + Recharts + Leaflet/OSRM + jsPDF
- **Backend**: Node.js + Express (`server.ts`) with Server-Sent Events (SSE) for real-time reviews, tracking, notifications, and admin alerts
- **Database**: PostgreSQL (20 tables via Drizzle ORM on Cloud SQL in live preview; standalone `supabase/schema.sql` with RLS + Realtime included for Supabase)
- **Authentication**: Firebase Auth (`sigma-territory-hn2tx`) — Google Sign-In, Apple Sign-In, Email/Password
- **Payments**: Razorpay INR checkout with HMAC-SHA256 verification
- **Netlify Deliverables**: `netlify.toml` + `netlify/functions/{create-razorpay-order,verify-razorpay-payment,admin-data,notify-order,review-alert}.mjs`

## Setup & Environment Variables

Copy `.env.example` to `.env` and populate your credentials (never commit real secrets):

- `DATABASE_URL` — PostgreSQL connection string
- `VITE_FIREBASE_*` — Firebase Console Web App config ([Open Firebase Console](https://console.firebase.google.com/project/sigma-territory-hn2tx/settings/general))
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `VITE_RAZORPAY_KEY_ID` — Razorpay test/live keys
- `ADMIN_PASSWORD` — Password for unlocking `/admin` via the subtle footer **Developer Access** menu icon
- `ADMIN_EMAIL`, `ADMIN_PHONE`, `ADMIN_WHATSAPP` — Admin recipients copied on automated alerts
- `RESEND_API_KEY`, `RESEND_FROM_EMAIL` — Transactional emails via Resend
- `FAST2SMS_API_KEY` or `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN` / `TWILIO_PHONE_NUMBER` — SMS alerts
- `WHATSAPP_CLOUD_TOKEN` / `WHATSAPP_PHONE_NUMBER_ID` or `CALLMEBOT_API_KEY` — WhatsApp alerts

## Key Workflows

1. **Real-Time Live Reviews (`/product/:id`)**: Public SSE stream syncs review inserts, edits, and deletes instantly across open tabs with spring animations, live average rating recalculation, duplicate-review prevention, admin alerts, and admin notifications.
2. **Automatic Map Tracking (`/track/:trackingId`)**: 5-second simulated courier progression updates both `order_tracking` and `tracking_sessions` (`courier_lat`, `courier_lng`, `eta_minutes`) and dispatches SMS/Email alerts on `Out for Delivery` and `Delivered`.
3. **Help Center (`/help-center`)**: Submit support tickets (`help_tickets` + instant admin alert) or start a browser-based support call using `MediaRecorder` that auto-records audio and saves it securely (`call_recordings`, streamed via authenticated `/api/help/recordings/:id/audio`; when deploying standalone on Supabase, create a private Storage bucket named `call-recordings`).
4. **Admin Portal (`/admin`)**: Click the subtle triple-line icon next to **Developer Access** in the footer, enter `ADMIN_PASSWORD`, and inspect Analytics, Users, Products, Orders, Order Tracking, Cart, Wishlist, Reviews (with live delete), Coupons, Notifications, Help Tickets, Call Recordings (with playback), Message Logs, Tracking Sessions, Admin Alerts (with live SSE bell), and Q&A.

## Apple Sign-In Setup (Firebase)

Kartx uses Firebase `OAuthProvider("apple.com")` with `signInWithPopup` (scopes: `email`, `name`). Phone OTP login has been completely removed; phone numbers are collected only as optional contact information in user profiles and checkout.

To enable Apple Sign-In:

1. Open [Firebase Console → Authentication → Sign-in method](https://console.firebase.google.com/project/sigma-territory-hn2tx/authentication/providers) and **enable Apple**.
2. In the Apple provider settings, enter your **Service ID**, **Apple Team ID**, **Key ID**, and **Private Key** from your Apple Developer account.
3. Go to **Authentication → Settings → Authorized domains** and add `localhost`, your AI Studio preview domain, and your Netlify production domain (e.g. `your-site.netlify.app`).
4. Note: Configuring Sign in with Apple requires an active **Apple Developer Program** membership ($99/year). Until the provider is enabled in Firebase, clicking **Sign in with Apple** safely displays a toast message (`"Apple Sign-In not configured yet"`) instead of crashing.

## Scripts

```bash
npm install
npm run build
npm start
```
