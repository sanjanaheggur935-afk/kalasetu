# KalaSetu — Where Indian Heritage Finds Its Home

KalaSetu is a luxury Indian handmade craft marketplace connecting independent master artisans directly with collectors across India and worldwide.

## Key Capabilities

- **Dual Independent Portals**: Simultaneous Collector Account and Artisan Bento Studio authentication with `scrypt` salted password hashing, HTTP-only DB-backed session cookies, Firebase Google Sign-In synchronization, and role-based access control.
- **Persistent Relational Storage**: Powered by Node's built-in SQLite (`data/kalasetu.db`) with Write-Ahead Logging and foreign-key constraints—user profiles, studio details, craft catalogs, immutable edit histories, 7-stage orders, bulk commissions, and AI chat histories persist across restarts and logouts.
- **Artisan-Controlled 3-Step Craft Publishing**: Photo upload (auto-compressed <= 960px), optional Gemini AI photo catalog drafting, and explicit Workshop Price, Stock, and Prep Lead Time controls.
- **Gemini AI Integrations**: Craft Concierge Chat, Curated Gift Finder, Visual Craft Lens & Smart Search, Artisan Sales Insights, and Collector Craft Discovery Match.
- **Indian Craft Heritage Atlas & Raw Material Supply Hub**: Interactive pan-India craft cluster directory with Digital Craft Passports and cooperative raw material sourcing.

## Local Setup & Run Instructions

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables (see `.env.example`):
   - `GEMINI_API_KEY`: Google Gemini API key for AI catalog drafting, search, insights, and concierge chat.
   - `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` (optional): Enables live Razorpay order creation and HMAC signature verification (falls back to signed test mode when omitted).
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` or `RESEND_API_KEY` (optional): Enables 6-digit OTP password reset email delivery.
3. Start the full-stack Express + Vite server on port `3000`:
   ```bash
   npm run dev
   ```
4. Build for production:
   ```bash
   npm run build
   npm start
   ```
5. Run unit tests:
   ```bash
   npx tsx --test src/utils/craftLogic.test.ts
   ```
