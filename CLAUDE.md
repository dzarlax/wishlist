# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Development Commands

```bash
# Install all dependencies (root + frontend)
npm install && cd frontend && npm install && cd ..

# Development mode (runs both backend on :3000 and frontend on :5173)
npm run dev

# Backend only
npm run server

# Frontend only (from root)
npm run frontend

# Production build
npm run build
npm start

# Checks (CI runs all of them)
npm run lint && npm test
cd frontend && npm run lint && npm test -- --run

# Also run the regression tests on PostgreSQL, the production database
TEST_DATABASE_URL=postgres://user:password@localhost:5432/postgres npm test
```

## Architecture Overview

This is a **full-stack application** with Svelte frontend and modular Express.js backend, using SQLite or PostgreSQL (`DATABASE_URL`) for data persistence. It hosts several wishlists, one per user.

### Technology Stack

- **Frontend**: Svelte 5 + Vite 7 + Tailwind CSS 4 (light and dark themes)
- **Backend**: Express.js 4, JWT sessions, optional OIDC SSO
- **Database**: PostgreSQL (`pg`) in production, sql.js (in-memory SQLite + file) by default
- **AI**: Google Generative AI (Gemini) for natural language gift parsing
- **Web Scraping**: htmlparser2 + node-fetch for Open Graph metadata extraction
- **Testing**: Vitest for unit tests
- **Deployment**: Docker multi-stage build
- **i18n**: Multi-language support (Russian, English, Serbian)

### Key Architectural Patterns

**Access rules:**
- Login returns a JWT (`Authorization: Bearer`), stored in `localStorage` as `auth_token`
- Gift create/update/delete/archive: the wishlist owner (`requireOwner`)
- User access, categories, priorities and all invites: admins (`requireAdmin`)
- Any member invites friends (`/api/my/invites`, `InviteFriendModal`): at most 5 active links, never with AI access
- AI parsing: login plus `can_use_ai`. It writes in `users.ai_language`; NULL means the interface language sent as `locale`
- Reserve/unreserve/purchased: guests are authorized by the `secret_code` chosen when reserving, members by their session (`gifts.reserved_by_user_id`). On their own wishlist an owner counts as a guest. `claim` links a reservation made with a code to a member
- The JWT carries `users.token_version`. Changing or resetting a password increments it, which revokes all earlier tokens
- `USERS` only creates missing accounts at startup; it never overwrites changes made in the app

**What the API must not reveal:**
- `reserved_by`, `reserved_by_user_id` and `secret_code` are never returned (`Gift.sanitizeGift`): they would spoil the surprise. Only the giver sees `reserved_by_me` and `GET /api/my/reservations`; pass the viewer's id to `sanitizeGift`
- Joint gifts (`gifts.joint`, `gift_participants`): only members other than the owner get `joint`, names only those who take part. A logged-out owner is a guest, so guests get nothing either. Return gifts to members with `Gift.present`, not `sanitizeGift`
- Holidays are returned to members only (`GET /api/users`), never by `GET /api/users/:slug`
- `GET /api/users` needs login; guests get one owner by `GET /api/users/:slug`, so a link does not reveal the other members
- User routes return `User.publicUser` (id, slug, name, avatar_emoji), never email or access flags

**Backend rules:**
- `withAsyncErrors(app)` forwards rejected async handlers to the error handler. Express 4 does not do this, and an unhandled rejection stops the process
- Validate every id and body field: PostgreSQL rejects values that SQLite accepts
- A deleted gift that a member has reserved keeps its row with `deleted_at` until the giver dismisses it. Every other query must filter `deleted_at IS NULL`
- Change reservation state only with conditional `UPDATE ... WHERE` statements (see `Gift.reserve`), not read-then-write
- The organizer of a joint gift is `reserved_by_user_id`. When they leave, the first participant takes over (`handOver`). Change participants in a transaction that starts with `lockGift`
- Errors are `{ error, code }` with an English message; the frontend translates `code` through `serverErrors.<CODE>`

**Adding by link, without AI:**
- `POST /api/extract-metadata` (any member) reads the product page: `server/utils/product.js` takes JSON-LD first, then meta tags
- Unsupported currencies give no price. A title that is only the name of the shop gives no name
- `AddGiftModal` fills in on paste and never replaces what the user typed; the AI button is only for `can_use_ai`
- AI writes the name, description, category and priority; for a link the price and picture come only from the page (`keepPageFacts`), AI would make them up. When the page cannot be read, the form asks AI by itself (`skip_page`)

**AI-Powered Gift Parsing:**
- `POST /api/parse-gift` endpoint uses Gemini AI to extract gift information
- Accepts natural language text or URLs
- For URLs: Extracts Open Graph metadata first, then enhances with AI if needed
- Automatic category detection from keywords
- Automatic priority detection from sentiment phrases
- Image extraction from product URLs via meta tags

**Database Schema:** tables `users`, `gifts` (`user_id`), `gift_images`, `gift_participants`, `holidays`, `invites`, `categories`, `priorities`, `currency_rates`. See `server/migrations/`.

Priority codes: `hot` (🔥 Очень хочу) > `medium` (⭐ Было бы здорово) > `low` (💭 Просто мечта)

Category codes: `electronics`, `home`, `accessories`, `education`, `games`, `clothing`, `sports`, `creativity`

Status transitions: `available` → `reserved` → `purchased` → `gifted` (archive)
- Owner can mark any non-gifted gift as `gifted` (admin-only action)
- `gifted` gifts are moved to a collapsed archive section

**API Proxying:**
- Development: Vite proxies `/api/*` to `http://localhost:3000`
- Production: Express serves static files from `frontend/dist/` and handles API routes
- `sendPage` in `server.js` puts `APP_URL` into the link preview tags of `index.html` (`og.png`). The wishlist is in the URL hash, which servers never get, so the preview is the same for all links

**Data Persistence:**
- All queries go through `server/db/adapter.js`: `?` placeholders, `transaction()`, same interface for both databases
- SQLite: the file is saved after every write and after COMMIT
- Migrations in `server/migrations/` must work on both databases
- `scripts/migrate-sqlite-to-pg.js` copies a SQLite file into an empty PostgreSQL schema

### Frontend Structure

`frontend/src/App.svelte` holds the page state. In `frontend/src/lib/`:
- `*Modal.svelte`, `GiftCard`, `HomePage` (guests; `GiftShelf` is a try-out of a reservation: a tapped gift gets wrapped; `WishlistDemo` is an example list as its owner and as friends see it; `HomeFeatures`), `MembersPage` (logged-in home: all wishlists; rows on phones, tiles with gift pictures from `sm` up), `InviteFriendModal`, `GivingPage` (`#/my/giving`: gifts the member has reserved), `InviteRegistration`, `PasswordReset`, `AdminUserCredentials`
- `HolidayList` (upcoming holidays on the logged-in home, calendar file)
- `SettingsModal` (list of sections, navigation) and `settings/` - one component per section, shared classes in `styles.js`. Phones show the list or one section, wider screens both. A section opens an item through `bind:detail`; a choice saves at once, text has a Save button, deleting shared items asks first
- `components/` - toasts, `Icon.svelte`
- `stores/` - `auth.js` (token and current user), `theme.js`, `locale.js`, `toasts.js`, `references.js` (`$categoryName`, `$priorityName`: names from the settings, not from `$t`)
- `locales/` - ru, en, sr; keep the same keys in all three
- `utils/` - `api.js` (API client), `pageHistory.js` (keeps the home page below other pages in the history: use `goHome`, do not push it again), `price.js` (price text parsing), `modal.js` (keyboard helpers), `i18n.js`, design tokens

Modals use Svelte event dispatchers for parent communication.

### Backend Structure

`server.js` holds all routes. In `server/`:
- `config/env.js` - environment configuration and validation
- `auth/oidc.js` - generic OIDC flow
- `db/` - database selection and adapters
- `middleware/` - `auth.js` (JWT), `access.js` (admin/AI), `validation.js`, `rateLimiter.js`
- `models/` - `Gift.js`, `GiftImage.js`, `Holiday.js`, `User.js`, `Invite.js`
- `migrations/` - numbered migrations and `migrationManager.js`
- `utils/` - `errors.js`, `password.js`, `client-ip.js`, `metadata.js`, `product.js` (product data of a page), `publicFetch.js` (SSRF-safe fetch), `imageCopies.js` (background copies of gift pictures, stored as WebP in `gift_images`), `translate.js`

**API Endpoints:** listed in README.md; gift routes are under `/api/users/:slug/gifts`.

### Internationalization (i18n)

**Supported Languages:**
- Russian (`ru`) - default language
- English (`en`)
- Serbian (`sr`)

**Locale Store (`lib/stores/locale.js`):**
- Persists to `localStorage` key `locale`
- Detects browser language on first visit
- Automatically loads appropriate translations

**Translation Usage in Components:**
```svelte
<script>
  import { t } from './lib/utils/i18n.js';
</script>

<h1>{$t('app.title')}</h1>
<p>{$t('filters.resultsCount', { count: 5, total: 10 })}</p>
```

**Adding New Translations:**
1. Add keys to all locale files in `frontend/src/lib/locales/`
2. Use with `{$t('key.path')}` in components
3. For dynamic values, use interpolation: `{$t('key', { param: value })}`

**Prices:**
- New prices: `price_amount` (number) + `price_currency` (EUR, USD, RSD); the server returns `price_display` and `price_rsd`
- Older gifts may have only the text `price` ("5000 ₽ + доставка"): show it and do not wipe it when editing other fields
- Show prices with `$formatPrice(gift)`: it formats amount and currency for the interface language and leaves text prices as they are
- Use `parsePrice` for price text from AI; it returns null rather than guess an unsupported currency

**Date Formatting:**
- Uses `Intl.DateTimeFormat` for locale-aware date formatting
- Format: `localeMap[$locale]` (ru-RU, en-US, sr-Latn-RS)

### CORS Configuration

**Development:** Allows localhost origins only (5173, 5174, 5175, 5176, 3000)

**Production:** only the request's own host and `APP_URL`. Add more origins via environment variable (`*` allows all):
```bash
ALLOWED_ORIGINS=https://other.example.com
```

**Docker:**
```yaml
environment:
  - ALLOWED_ORIGINS=https://mysite.com,https://app.mysite.com
```

### Design System

**Centralized Design Tokens (`lib/utils/design-system.js`):**
- Re-exports `colors` from `colors.js`
- Re-exports `typography` from `typography.js`
- Provides helper functions: `getPriorityColors()`, `getStatusColors()`
- Single `designSystem` object for common patterns

**Colors (`lib/utils/colors.js`):**

All colors support light/dark variants with consistent naming:
- `primary` - Brand colors (buttons, actions)
- `secondary` - Ghost buttons, secondary actions
- `status` - available/reserved/purchased states
- `priority` - hot/medium/low priority badges
- `neutral` - Text, backgrounds, borders

Each color object has: `text/textDark`, `bg/bgDark`, `border/borderDark`, `hover/hoverDark`

**Typography (`lib/utils/typography.js`):**
- `size` - xs, sm, base, lg, xl, 2xl, 3xl, 4xl
- `weight` - normal, medium, semibold, bold
- `tracking` - normal, tight, tighter, widest
- `leading` - none, tight, normal, relaxed, loose
- `combinations` - Predefined styles (label, button, modalTitle, etc.)
- `spacing` - Input/button padding presets

**Usage in Components:**
```svelte
<script>
  import { designSystem, getPriorityColors } from './lib/utils/design-system.js';
  // @ts-ignore
  import { colors, typography } from './lib/utils/design-system.js';
</script>

<!-- Typography -->
<h1 class="{designSystem.text['2xl']} {designSystem.text.weight.medium}">
  Title
</h1>

<!-- Colors -->
<div class="{designSystem.color.neutral.text.DEFAULT} {designSystem.color.neutral.text.dark}">
  Text
</div>

<!-- Priority badge -->
<span class="{getPriorityColors('hot').bg} {getPriorityColors('hot').text}">
  {$t('priorities.hot')}
</span>
```

**Theme Tokens (from app.css `@theme`):**
- Colors: `--color-ivory`, `--color-graphite`, `--color-dark-bg`, `--color-dark-text`
- Shadows: `--shadow-editorial`, `--shadow-editorial-lg`, `--shadow-raised`
- Spacing: `--spacing-input`, `--spacing-modal`, etc.
- Radius: `--radius-modal`, `--radius-btn-icon`
- Widths: `--width-modal`, `--width-modal-lg`

### Dark Mode

**Tailwind 4 Configuration:**
Dark mode is configured via CSS using `@variant` directive in `frontend/src/app.css`:

```css
@variant dark (&:where(.dark, .dark *));
```

This enables class-based dark mode where the `dark` class on `<html>` element activates `dark:` modifiers.

**Theme Store (`lib/stores/theme.js`):**
- The class also sets `color-scheme` in `app.css`: without it phones in the dark mode darken the light theme themselves
- An inline script in `index.html` repeats the initial choice before the first paint
- Persists to `localStorage` key `theme`
- Values: `'dark'` or `'light'`
- Automatically applies/removes `dark` class on `document.documentElement`
- Falls back to system preference on first visit

**Usage in Components:**
```svelte
<div class="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
  <!-- Content -->
</div>
```

### Accessibility

**Modal Components:**
- All modals have proper ARIA roles: `role="dialog"`, `aria-modal="true"`, `aria-labelledby`
- ESC key closes modals via `<svelte:window on:keydown />`
- All form labels have associated `for` attributes matching input `id`s
- Click outside closes modals
- Attach the modal's key handler to `svelte:window` only. The backdrop uses `isBackdropActivation`, because key presses inside the dialog bubble up to it
- Add `{@attach dialogFocus}` (`utils/modal.js`) to every `role="dialog"`: it moves focus in, keeps Tab inside, closes on swipe down and returns focus on close
- No `aria-hidden` on backdrop containers (avoided accessibility conflict with focused dialogs)

**Authentication Flow:**
1. LoginModal logs in with slug and password, or redirects to SSO
2. The token is stored by `stores/auth.js`; `api.js` adds it to requests
3. A 401 on an authenticated request clears the session
4. New users register through an invite link: `#/invite/<token>`

**Gift Card:**
- `<article>` with one button that opens the gift; from `sm` up the actions follow it in the card

**Svelte Transitions:**
- Use `transition:scale={{ duration, start, easing }}` (note: no `end` or `opacity` params)
- Use `transition:fly` for directional animations
- Use `transition:fade` for opacity transitions

### Code Conventions

- Multi-language support: Use `$t()` for all UI text
- No emoji as decoration: use `components/Icon.svelte`. Emoji are user content only (avatars, category settings)
- One action color, `accent-*` in `app.css`. No gradients, card borders or shadows; only floating layers use `shadow-raised`
- Show `gift.image_copy_url || gift.image_url`: the app's copy, or the shop's address until there is one. Forms edit `image_url`
- Wrap gift pictures in `.gift-picture`: it replaces their white background in the dark theme
- `WishlistCover` is the top of a wishlist: paper of one of four colours by the user id (`.cover-N` in `app.css`), a garland two weeks before a holiday, confetti on the day. Guests get the paper only: a garland would tell them the date. Keep it low, the gifts matter more
- A taken gift is shown wrapped (`GiftWrap`), a gift without a picture gets a drawing by category (`GiftDrawing`). Keep the gift list on the page while reloading it: the paper folds over the changed gift
- Unavailable gifts are muted and have a "Taken" badge, the same for reserved and purchased; `ViewGiftModal` shows the exact status
- Phones (below `sm`): gifts are rows of one list and their actions are in `ViewGiftModal`; dialogs (`.modal-backdrop`, `transition:sheet`), menus and filters (`.bottom-sheet`) slide from the bottom; touch targets are at least 44px. From `sm` up: a grid of cards
- **Toast Notifications**: Use `toasts.success()`, `toasts.error()`, `toasts.info()` for user feedback
- **API Calls**: Use utility functions from `lib/utils/api.js` instead of raw `fetch()`
- **AI Parsing**: Use `parseGift(text)` for AI-powered gift extraction
- **Form Validation**: Use validation utilities from `lib/utils/validation.js`
- **Reactive Translations**: Use reactive statements (`$:`) for translations that need to update on locale change
- **CSS Vendor Prefixes**: When using webkit-specific properties, also include standard properties (e.g., `-webkit-line-clamp` + `line-clamp`)

### TypeScript Configuration

**frontend/tsconfig.json:**
- `noEmit: true` - TypeScript only for type checking, Vite handles compilation
- `checkJs: true` - Type checking for .js files
- No `extends` - Standalone config for Svelte + Vite (not SvelteKit)
- `types: ["vite/client", "svelte"]` - Vite and Svelte type definitions

**Note:** VS Code CSS validation is disabled in `.vscode/settings.json` due to Tailwind v4's `@variant` and `@theme` at-rules not being recognized by the CSS language server.

### Environment Variables

**Required for production:**
- `JWT_SECRET` - Signs sessions. If missing or publicly known, a random one is used and sessions end on restart
- `USERS` - Accounts to create: `slug:Name:password[:emoji[:email]]`, comma-separated
- `GEMINI_API_KEY` - Google Gemini API key for AI gift parsing
- `PORT` - Server port (default: 3000)

**Optional:**
- `DATABASE_URL` - PostgreSQL; without it SQLite at `WISHLIST_DB_PATH`
- `APP_URL` - Public address (invite links, SSO callback, CORS)
- `TRUSTED_PROXIES`, `SSRF_*`, `OIDC_*` - See README.md
- `IMAGE_COPIES` - `false` stops copying gift pictures (default: on; off in tests)
- `GEMINI_MODEL` - Gemini model to use (default: `gemini-2.5-flash`)
- `ALLOWED_ORIGINS` - Comma-separated list of allowed CORS origins
- `NODE_ENV` - Environment mode (`development` or `production`)

### AI Gift Parsing

**Supported Input Types:**
1. **Natural Language**: "Хочу iPhone 15 Pro 256GB", "I really want a PS5"
2. **Product URLs**: Automatically extracts metadata via Open Graph
3. **Mixed**: Both text and URL in same input

**Detection Logic:**
- **Category**: Keywords like "laptop", "phone" → electronics; "book" → education
- **Priority**:
  - `hot`: "очень хочу", "need", "must have", "хочу"
  - `medium`: "было бы здорово", "would be nice", "хотелось бы"
  - `low`: "мечта", "someday", "just thinking", "мечтаю"
- **Images**: Extracted from `<meta property="og:image">` tags for URLs
- **Price**: Detected from text or product page metadata

**Error Handling:**
- Invalid API key → Returns 500 error
- No name detected → Returns 500 error
- Invalid URL → Continues with AI-only parsing
- Network errors → Caught and returned as 500 error
