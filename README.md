# 🎁 Wishlist App

A modern wishlist application built with **Svelte + Vite + Tailwind CSS**.

Minimalist design, dark/light theme support, multi-language interface (Russian, English, Serbian), and anonymous gift reservations.

## ✨ Features

- ➕ Add gifts with category, priority, description, price, and link
- 🔗 **Add by link**: Paste a link to a product and get its name, picture and price; no AI needed
- 🤖 **AI-powered autofill**: Paste a link or describe a gift — AI extracts name, price, category, priority, and image
- 🏷️ **Categories**: Electronics, Smart Home, Accessories, Education, and more
- ⭐ **Priorities**: Really want, Would be nice, Just a dream
- 🔒 **Anonymous reservation** with secret codes from gift givers
- ✅ **Statuses**: Available → Reserved → Purchased
- 🖼️ Image support (auto-extracted from product URLs via Open Graph metadata)
- 🗑️ Delete gifts
- 📱 Fully responsive design
- 💾 SQLite storage (all data in `wishlist.db`) or PostgreSQL
- 🎨 **Svelte + Tailwind CSS 4** — modern reactive UI
- 🌙 **Theme toggle** (light/dark) with preference persistence
- 🔔 **Toast notifications** for user feedback
- 🌍 **Multi-language support**: Russian, English, Serbian
- 🔐 **JWT authentication** with local password login and optional Authentik or generic OIDC SSO
- 👥 **Member directory**: after login, the home page links to everyone's wishlist; guests see no list there
- ✉️ **Invite-link registration**: any member can invite friends, up to five active links at a time
- 🛡️ **Admin controls**: all invites, admin grants, and AI access

## 🚀 Installation

### Requirements
- Node.js (v20 or higher)

### Quick Start

```bash
# 1. Install root dependencies
npm install

# 2. Install frontend dependencies
cd frontend && npm install && cd ..

# 3. Configure environment variables
cp .env.example .env
# Edit .env and add your JWT_SECRET, USERS, and optional GEMINI_API_KEY

# 4. Run in development mode (backend + frontend)
npm run dev
```

The app will be available at:
- **Frontend**: http://localhost:5173
- **Backend API**: http://localhost:3000

**Important**: To use AI-powered gift autofill, get a free Gemini API key at https://makersuite.google.com/app/apikey and add it to your `.env` file:
```bash
GEMINI_API_KEY=your_api_key_here
```

For authenticated wishlist management, configure at least one bootstrap user:
```bash
JWT_SECRET=   # output of: openssl rand -hex 32
USERS=owner:Owner:change_me_please:🎁:owner@example.test
```

`USERS` creates missing accounts at startup. If there is no admin yet, the first listed user becomes admin and receives AI access. Accounts that already exist are not overwritten: changes to name, emoji, email, password and access made in the app survive restarts.

To use PostgreSQL instead of SQLite, set `DATABASE_URL=postgres://...`. To move existing data, start the app once against the empty database without `USERS`, stop it, then run `DATABASE_URL=postgres://... node scripts/migrate-sqlite-to-pg.js wishlist.db`.

### Production

```bash
# Build frontend
npm run build

# Start server (will serve static files from frontend/dist/)
npm start
```

### 🔒 Authentication, Invites, and AI Access

Local password login remains available at `/api/auth/login` in every mode. It issues the app's own seven-day JWT and is independent of OIDC. Generic OIDC creates this app JWT after validating the provider identity; provider access tokens are never used as Wishlist API credentials. Generic OIDC requires one existing account with an exactly matching, unique email. A boolean `email_verified: true` from either the signed ID token or matching UserInfo is accepted; if both omit the claim, Wishlist trusts the configured issuer's email-verification policy. Any present false or malformed value is rejected. If the ID token includes an email, it must exactly match UserInfo's nonempty email, and UserInfo's `sub` must match the signed ID token's `sub`. Use only issuers that prevent users from self-asserting unverified email addresses. OIDC does not create accounts or change roles, profile data, or ownership. Legacy Authentik keeps its existing callback behavior.

#### Optional generic OIDC

Generic OIDC is disabled by default. Set all of these values to enable it:

```dotenv
OIDC_ENABLED=true
OIDC_ISSUER=https://issuer.example.test
OIDC_CLIENT_ID=wishlist-synthetic-client
OIDC_CLIENT_SECRET=replace-with-client-secret
APP_URL=https://wishlist.example.test
```

Register this exact redirect URI with the provider: `https://wishlist.example.test/api/auth/sso/callback`. `APP_URL` must be a fixed HTTPS origin with no path, query, or fragment. Discovery runs only when `OIDC_ENABLED=true`; the app requires HTTPS issuer discovery, authorization code with S256 PKCE, a signed ID token, matching state and nonce, a UserInfo subject matching the ID token, and an exact email match to one existing account. Present `email_verified` claims must be boolean true; when both ID token and UserInfo omit the claim, the configured issuer is trusted to verify email ownership.

For an Authentik-to-Cloudflare Access SaaS OIDC transition, register the fixed callback above and configure the Cloudflare-issued issuer, client ID, and client secret in generic OIDC mode. Cloudflare Access authenticates the user; Wishlist still issues and validates its own local JWT for app sessions and API ownership checks. Keep local password login available during the transition, and verify that the configured issuer prevents self-asserted or unverified email addresses before relying on omitted `email_verified` claims. Wishlist's fixed diagnostics distinguish missing, false, and malformed claims without logging claim values.

The legacy Authentik integration remains available with `AUTHENTIK_ENABLED=true`, `AUTHENTIK_URL`, `AUTHENTIK_CLIENT_ID`, and `AUTHENTIK_CLIENT_SECRET`. Generic OIDC and Authentik cannot be enabled together. Partial credential sets and unsafe generic OIDC URLs fail startup. With OIDC disabled, there is no provider discovery request.

`WISHLIST_DB_PATH` optionally selects the SQLite file path; when unset, the app uses `wishlist.db` in the project root.

**Recommended authenticated flow:**

- Configure `JWT_SECRET` and at least one `USERS` entry.
- Log in as the bootstrap admin.
- Open Settings → Admin.
- Create an invite link for a new user.
- The new user opens `#/invite/<token>`, chooses a slug/name/password, and registers.
- Admin grants `can_use_ai` separately when the user should be allowed to use AI parsing or translation.

**Email is optional.** Invite links may include an email hint, but registration does not require one.

**Access rules:**
- Creating, editing, deleting, or archiving gifts requires the wishlist owner to be logged in.
- AI gift parsing and translation require both login and `can_use_ai=true`. Each user can choose the language AI writes in (Settings → Profile); until then it follows the interface language.
- Invites, user access and the shared category and priority lists require `is_admin=true`.
- Reservation, unreserve, and purchased flows remain available to gift givers through secret codes. Logged-in members need no code and see their reservations on the "I'm giving" page.

**Important production setting:** Always set `JWT_SECRET` in production. If it is missing or is one of the examples published in this repository, the app replaces it with a random one at every start, which logs everyone out.

Passwords need at least 8 characters (at most 72 bytes). Changing or resetting a password ends all other sessions of that user.

OIDC environment variables: `OIDC_ENABLED`, `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, and `APP_URL`. Use generic OIDC or legacy Authentik at a time. Password login and the existing local JWT remain available in either mode.

## 🌍 Languages

The app supports three languages:
- 🇷🇺 **Russian** (default)
- 🇬🇧 **English**
- 🇷🇸 **Serbian**

Language preference is saved in localStorage and persists across sessions. The app automatically detects browser language on first visit.

## 🛠️ Tech Stack

### Frontend
- **Svelte 5** — reactive framework with excellent performance
- **Vite 7** — lightning-fast build tool
- **Tailwind CSS 4** — utility-first CSS with dark theme
- **Vitest** — unit testing

### Backend
- **Express.js** — REST API
- **sql.js** — SQLite in pure JavaScript (no native compilation)
- **Google Generative AI (Gemini)** — AI-powered gift parsing from natural language or URLs
- **htmlparser2** — Open Graph metadata extraction from product pages
- **node-fetch** — HTTP client for metadata extraction
- **dotenv** — environment variables
- **express-rate-limit** — rate limiting protection

## 📂 Project Structure

```
wishlist/
├── server.js              # Express + sql.js backend
├── server/                # Modular backend structure
│   ├── config/
│   │   └── env.js        # Environment configuration (CORS, etc.)
│   ├── middleware/
│   │   ├── access.js         # Admin and AI access checks
│   │   ├── auth.js           # JWT auth helpers
│   │   ├── rateLimiter.js    # Rate limiting
│   │   └── validation.js     # Request validation
│   ├── models/
│   │   ├── Gift.js       # Gift model
│   │   ├── Invite.js     # Invite-token lifecycle
│   │   └── User.js       # User profiles and access flags
│   └── migrations/
│       ├── migrationManager.js  # Migration system
│       ├── 0001-initial-schema.js
│       ├── 0002-add-category-codes.js
│       ├── 0003-add-priority-codes.js
│       └── ...
├── package.json           # Root dependencies and scripts
├── .env                   # Environment variables
├── wishlist.db            # SQLite database
├── Dockerfile             # Docker configuration
├── docker-compose.yml     # Docker Compose configuration
├── frontend/              # Svelte application
│   ├── src/
│   │   ├── App.svelte              # Main component
│   │   ├── app.css                # Global styles with Tailwind
│   │   └── lib/
│   │       ├── GiftCard.svelte     # Gift card component
│   │       ├── InviteRegistration.svelte # Invite-link registration
│   │       ├── LoginModal.svelte    # Login modal
│   │       ├── AddGiftModal.svelte # Add gift modal with AI autofill
│   │       ├── EditGiftModal.svelte # Edit gift modal
│   │       ├── ReserveModal.svelte # Reserve modal
│   │       ├── DeleteModal.svelte  # Delete modal
│   │       ├── components/         # Reusable components
│   │       │   ├── Toast.svelte
│   │       │   ├── ToastContainer.svelte
│   │       │   └── LanguageSwitcher.svelte
│   │       ├── stores/             # Svelte stores
│   │       │   ├── theme.js        # Theme management
│   │       │   ├── locale.js       # Locale management
│   │       │   └── toasts.js       # Toast notifications
│   │       ├── locales/            # Translations
│   │       │   ├── ru.json         # Russian
│   │       │   ├── en.json         # English
│   │       │   ├── sr.json         # Serbian
│   │       │   └── index.js
│   │       └── utils/              # Utilities
│   │           ├── api.js          # API client
│   │           ├── validation.js   # Form validation
│   │           └── i18n.js         # i18n utilities
│   ├── tests/               # Unit tests (Vitest)
│   ├── package.json
│   ├── vite.config.js       # Vite config + proxy
│   ├── postcss.config.js    # PostCSS config
│   ├── vitest.config.js     # Vitest config
│   └── svelte.config.js
├── CLAUDE.md             # Documentation for Claude Code
└── README.md
```

## 🎨 Design

- 🌙 **Theme toggle** (light/dark) with automatic system preference detection
- ⚡ **Minimalist interface** without unnecessary effects
- 💫 **Smooth transitions** and hover effects
- 📱 **Responsive design** for all devices
- 🎨 **Centralized design system** with tokens for colors, typography, spacing
- ♿ **Accessible**: Proper ARIA labels, keyboard navigation, semantic HTML

### Design System Architecture

**Color Palette:**
- Primary brand colors with light/dark variants
- Semantic colors: available (emerald), reserved (amber), purchased (emerald)
- Priority colors: hot (red), medium (amber), low (blue)
- Neutral grays for text, borders, backgrounds

**Typography Scale:**
- Sizes: xs (12px) → 4xl (36px)
- Weights: normal, medium, semibold, bold
- Tracking: normal, tight, tighter, widest
- Predefined combinations for common elements (labels, buttons, modals)

**Tokens:**
- Spacing: input, modal, xs, sm, md, lg, xl
- Shadows: editorial, editorial-lg, raised
- Radius: modal (12px), button (4px), card (12px)

## 🎭 How Anonymity Works

1. Gift giver reserves a gift and enters a **secret code**
2. This code is saved in the database but **not displayed** in the UI
3. Wishlist owner promises not to look at the database before the holiday
4. Gift giver can cancel or change status only knowing the code
5. The gift giver's name is optional. It is stored in the database but never returned by the API

## 🔄 Data Import

The database is created automatically on first run through the migration system.

Initialization includes:
- Creating the `gifts` table with all necessary fields
- Adding category and priority codes for better i18n support
- Ready to work with categories and priorities

## 👥 User Onboarding Process

1. A bootstrap admin logs in.
2. The admin creates an invite link in Settings → Invites, or any member does in the menu → Invite a friend.
3. The invite link is sent to the new user.
4. The new user registers from the invite link. Email is optional.
5. The user can create and manage only their own wishlist after login.
6. The admin separately enables AI access when needed.

Invite tokens expire automatically and can be revoked before use. Used or revoked invite links cannot register another user.

## 🔧 API

Most owner/admin write endpoints use JWT authentication:

```http
Authorization: Bearer <token>
```

### POST /api/auth/login
Log in with slug and password.
```json
{
  "slug": "alexey",
  "password": "change_me"
}
```

### GET /api/auth/me
Return the current authenticated user or `null`.

### POST /api/admin/invites
Create an invite link. Requires admin access.
```json
{
  "email": "optional@example.com",
  "name_hint": "Optional Name",
  "can_use_ai": false
}
```

### GET, POST /api/my/invites
List your own invites or create one (`name_hint` is optional). For any member, up to five active at a time; such invites never give AI access. The link is returned only once.

### POST /api/my/invites/:id/revoke
Revoke your own active invite.

### GET /api/invites/:token
Return public invite details before registration.

### POST /api/invites/:token/accept
Register a new user from an active invite.
```json
{
  "slug": "new-user",
  "name": "New User",
  "password": "strong-password"
}
```

### PATCH /api/admin/users/:id/access
Update user access flags. Requires admin access.
```json
{
  "is_admin": false,
  "can_use_ai": true
}
```

### GET /api/users
Get all wishlist owners: `id`, `slug`, `name`, `avatar_emoji`, `available_count` (gifts nobody has taken) and `preview_images` (up to 6). Requires login.

### GET /api/users/:slug
Get one wishlist owner by address, with `id`, `slug`, `name`, `avatar_emoji`. Public: guests open wishlists by link.

### GET /api/images/:hash
The app's own copy of a gift picture (WebP, at most 1000 px). Gifts have its address in `image_copy_url`, or `null` while there is no copy; `image_url` stays the original address. Pictures are copied in the background when a gift is saved, and missing ones at startup and every 12 hours, up to 5 attempts. Copies are stored in the database. `IMAGE_COPIES=false` turns copying off.

### GET /api/users/:slug/gifts
Get all gifts for a wishlist owner (sorted by priority).

### GET /api/users/:slug/gifts/:id
Get information about a specific gift.

### POST /api/users/:slug/gifts
Add a new gift. Requires authenticated owner access.
```json
{
  "name": "Gift Name",
  "description": "Description",
  "category_code": "electronics",
  "priority_code": "hot",
  "link": "https://...",
  "image_url": "https://...",
  "price": "1000 ₽ + доставка"
}
```

**Category codes:** `electronics`, `home`, `accessories`, `education`, `games`, `clothing`, `sports`, `creativity`

**Priority codes:** `hot`, `medium`, `low`

### Holidays
- `GET /api/my/holidays` - the member's own yearly dates
- `POST /api/my/holidays` - `{ "title": "Name day", "month": 5, "day": 7 }`; without `title` it is a birthday. Up to 20 dates
- `DELETE /api/my/holidays/:id`

Other members see them in `GET /api/users` (`holidays`). Guests do not. The home page can save all dates as a calendar file with a reminder two weeks before; dates added later need a new file.

### Joint gifts
For members only. The wishlist owner and guests see an ordinary reserved gift.
- `POST /api/users/:slug/gifts/:id/reserve` with `{ "joint": true }` - reserve and let others join
- `PUT /api/users/:slug/gifts/:id/joint` - `{ "open": true }` or `false`; for the member who reserved the gift
- `POST /api/users/:slug/gifts/:id/join` and `/leave`

When the organizer cancels, the first participant becomes the organizer. The price is divided equally.

### GET /api/my/reservations
Gifts reserved by the logged-in member, each with the `owner` of the wishlist. `deleted` means that the owner has deleted the gift. Requires login.

### DELETE /api/my/reservations/:id
Remove a gift that its owner has deleted from the list above. Requires login.

### POST /api/users/:slug/gifts/:id/claim
Link a reservation made with a secret code to the logged-in member. Body: `secret_code`.

### POST /api/users/:slug/gifts/:id/reserve
`secret_code` is required for guests and optional for logged-in members, here and in `unreserve` and `purchased`.

Reserve a gift
```json
{
  "secret_code": "SantaHelper123",
  "reserved_by": "Gift Giver"
}
```

### POST /api/users/:slug/gifts/:id/unreserve
Cancel reservation
```json
{
  "secret_code": "SantaHelper123"
}
```

### POST /api/users/:slug/gifts/:id/purchased
Mark as purchased
```json
{
  "secret_code": "SantaHelper123"
}
```

### POST /api/users/:slug/gifts/:id/gifted
Archive a received gift. Requires authenticated owner access.

### PUT /api/users/:slug/gifts/:id
Edit a gift. Requires authenticated owner access.
```json
{
  "name": "New Name",
  "description": "New Description",
  "category_code": "electronics",
  "priority_code": "medium",
  "link": "https://...",
  "image_url": "https://...",
  "price": "$100 + shipping"
}
```

Omitted fields keep their value; `null` clears an optional field.

### DELETE /api/users/:slug/gifts/:id
Delete a gift. Requires authenticated owner access.

### POST /api/parse-gift
Parse gift information from text or URL using AI. Requires authenticated user with `can_use_ai=true`.
```json
{
  "text": "iPhone 15 Pro 256GB"
}
```

**Response:**
```json
{
  "name": "iPhone 15 Pro 256GB",
  "description": null,
  "price": null,
  "category": "electronics",
  "priority": "hot",
  "link": null,
  "image_url": null
}
```

**Supported inputs:**
- Natural language: "Хочу iPhone 15 Pro", "I really want a PS5"
- Product URLs: Automatically extracts name, price, image via Open Graph metadata
- Category detection: Auto-detects from keywords (laptop → electronics, book → education)
- Priority detection: Analyzes phrases like "very want" → hot, "would be nice" → medium

### POST /api/extract-metadata
Read the name, picture and price of a product from a public HTTP(S) URL, without AI. Requires a Bearer JWT for an existing user (AI permission is not required).
```json
{
  "url": "https://example.com/product"
}
```

**Response:**
```json
{
  "title": "Product Name",
  "description": "Product description",
  "image": "https://example.com/image.jpg",
  "url": "https://example.com/product",
  "name": "Product",
  "price_amount": 2990,
  "price_currency": "RSD"
}
```
`name` and the price come from the product data that shops publish for search engines (schema.org JSON-LD), then from meta tags. `name` is null when the page is not about a product; the price is null when there is none or its currency is not EUR, USD or RSD.

### Errors
Errors look like `{ "error": "English message", "code": "ALREADY_RESERVED" }`. The frontend translates known codes (`serverErrors` in `frontend/src/lib/locales/`).

## Metadata request safety

Both metadata extraction and URL-based AI parsing use the same destination policy and per-user budget (10 metadata attempts per minute, at most 4 concurrent loads per process). Plain text AI parsing does not consume this budget. Private, loopback, link-local, reserved, own-infrastructure addresses and nonstandard ports are rejected, including redirects and mixed DNS answers. Connections use only the validated IP addresses; HTTPS certificate validation remains enabled.

Metadata loads allow at most 3 redirects, a 10-second total deadline and 2 MiB of decoded HTML. Policy failures stop AI parsing before calling the AI provider. Ordinary public-page availability failures retain the existing text-only AI fallback.

Errors have the form `{ "error": "safe message", "code": "METADATA_URL_BLOCKED" }`: 400 for invalid/forbidden URLs, 401 for missing user authentication, 429 for exhausted budgets, 422 when the page is unsuitable, too large or does not answer in time (not 502 or 504, which a CDN may replace with its own page). Internal destinations and URL query strings are not included in these messages. The add-gift dialog localizes metadata policy errors.

JSON APIs accept uncompressed bodies up to 100 KiB. Compressed JSON returns 415, oversized JSON 413 and malformed JSON 400. The resolved `body-parser` version is pinned to 1.20.9 for CVE-2026-111181; Docker uses `npm ci` to preserve the reviewed lockfile.

## 🌐 Reverse Proxy and Outbound URL Policy

All settings below are optional; without them the app works both directly (`-p 3000:3000`) and behind a proxy.

### Client IP for rate limits (`TRUSTED_PROXIES`)

Login, password-reset and reservation limits are counted per client IP. The app reads `X-Forwarded-For` only from trusted hops: loopback and Cloudflare edge ranges are built in. Express `trust proxy` stays off.

| Setup | What to set |
|---|---|
| Direct, no proxy | nothing: the socket IP is used and `X-Forwarded-For` is ignored |
| Proxy on the same host (`127.0.0.1`) | nothing |
| Proxy in Docker or on another host (Traefik, nginx, Caddy) | `TRUSTED_PROXIES` = the proxy's address or network, e.g. `172.19.0.0/16` |
| Behind Cloudflare | add your proxy's network (Cloudflare itself is already trusted) |

If a proxy is not listed, the app keeps working, but every request looks like it comes from the proxy, so all visitors share one limit. Never list networks that clients can reach directly. Any trusted peer can choose the IP that a request is counted under.

```bash
TRUSTED_PROXIES=172.19.0.0/16
```

### Own hosts for metadata fetching (`SSRF_DENIED_DOMAINS`, `SSRF_ORIGIN_ADDRESSES`)

The metadata fetcher never contacts private, loopback, link-local or special-purpose addresses, and never contacts `localhost`/`.local`/`.internal`/`.home.arpa` names. The `APP_URL` host and its subdomains are denied automatically. Add your own public infrastructure as well:

```bash
# Your zones: the domain and all of its subdomains are denied
SSRF_DENIED_DOMAINS=example.com,example.org
# Public IPs of the server running wishlist (IPv4 and IPv6).
# Behind a CDN your hostnames resolve to edge IPs, so list the origin IPs explicitly.
SSRF_ORIGIN_ADDRESSES=203.0.113.10,2001:db8::10
```

An invalid IP in `SSRF_ORIGIN_ADDRESSES` stops the app at startup.

## 🔒 CORS Configuration

### Development
Allows localhost origins only (ports 5173, 5174, 5175, 5176, 3000)

### Production
Only the app's own address is allowed: the host of the request and `APP_URL`. Frontend and backend are served from the same origin, so nothing needs to be configured.

**To allow other sites to call the API** (`*` allows all):

Via `.env` file:
```bash
ALLOWED_ORIGINS=https://yourdomain.com,https://www.yourdomain.com
```

Via Docker:
```bash
docker run -d \
  -e ALLOWED_ORIGINS=https://yourdomain.com,https://www.yourdomain.com \
  -p 3000:3000 \
  wishlist-app
```

Via docker-compose:
```yaml
environment:
  - ALLOWED_ORIGINS=https://yourdomain.com,https://www.yourdomain.com
```

## 🐳 Docker

### Using pre-built image (recommended)
```bash
# Create the database file first, otherwise Docker mounts a directory
touch wishlist.db
# Keep this value: a new one logs everyone out
JWT_SECRET=$(openssl rand -hex 32)

# With docker-compose (uses image from Docker Hub; put JWT_SECRET and USERS in .env)
docker-compose up -d

# Or manually
docker run -d \
  --name wishlist \
  -p 3000:3000 \
  -v $(pwd)/wishlist.db:/app/wishlist.db \
  -e JWT_SECRET="$JWT_SECRET" \
  -e USERS="owner:Owner:change_me_please:🎁:owner@example.test" \
  -e ALLOWED_ORIGINS="https://yourdomain.com" \
  dzarlax/wishlist-app:latest
```

### Local build
```bash
# Local build with docker-compose
docker-compose -f docker-compose.dev.yml up -d

# Or build manually
docker build -t wishlist-app .

# Run local image
docker run -d \
  --name wishlist \
  -p 3000:3000 \
  -v $(pwd)/wishlist.db:/app/wishlist.db \
  -e JWT_SECRET="$JWT_SECRET" \
  -e USERS="owner:Owner:change_me_please:🎁:owner@example.test" \
  wishlist-app
```

## 💡 Tips

- **Invite Registration**: Admin-created links are the normal way to add new wishlist owners
- **AI Autofill**: Paste any product link or describe a gift in plain language — AI will extract all details automatically when your user has AI access
- **Image Extraction**: When pasting product URLs, the app automatically extracts images via Open Graph metadata
- **Persistent Authentication**: JWT session is saved in localStorage
- **Database**: Created automatically on first run, all data saved in `wishlist.db`
- **Gift Sorting**: By priority (🔥 > ⭐ > 💭), then by creation date
- **Price Format**: The form stores an amount and a currency (EUR, USD, RSD). Older text prices such as "15000 ₽ + доставка" are still shown and kept
- **Language Preference**: Auto-detected from browser, saved in localStorage
- **Keyboard Shortcuts**: Press ESC to close any modal, Enter to submit forms
- **Accessibility**: All modals support keyboard navigation and screen readers

## 📝 License

MIT
