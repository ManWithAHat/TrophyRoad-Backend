# TrophyRoad Backend — Technical Documentation

> **App:** TrophyRoad  
> **Stack:** Node.js · Express 4 · Supabase (PostgreSQL + Storage + Auth)  
> **Server port:** `3001` (default)

---

## Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [Getting Started](#2-getting-started)
3. [Authentication Flow](#3-authentication-flow)
4. [API Reference](#4-api-reference)
   - [Health Check](#health-check)
   - [Users](#users)
   - [Achievements](#achievements)
   - [Medals](#medals)
   - [Media](#media)
5. [Medal Generation System](#5-medal-generation-system)
6. [Database Schema](#6-database-schema)
7. [Storage Buckets](#7-storage-buckets)
8. [Error Handling](#8-error-handling)
9. [Rate Limiting](#9-rate-limiting)
10. [Testing Guide](#10-testing-guide)

---

## 1. Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                        CLIENT (React)                        │
│                    http://localhost:5173                      │
└──────────────────────────────┬──────────────────────────────┘
                               │ HTTP + Bearer token
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                    EXPRESS SERVER :3001                       │
│                                                              │
│  ┌──────────────┐  ┌───────────────────────────────────┐    │
│  │  Rate Limiter │  │   CORS (allow localhost:5173)     │    │
│  │  (global)     │  │   Morgan logger (dev only)        │    │
│  └──────┬───────┘  └───────────────────────────────────┘    │
│         │                                                    │
│  ┌──────▼──────────────────────────────────────────────┐    │
│  │                    Routes                            │    │
│  │  /api/users  /api/achievements  /api/medals          │    │
│  │  /api/media                                          │    │
│  └──────┬──────────────────────────────────────────────┘    │
│         │                                                    │
│  ┌──────▼──────────────────────────────────────────────┐    │
│  │               authGuard middleware                   │    │
│  │  Verifies Bearer token → attaches req.user           │    │
│  └──────┬──────────────────────────────────────────────┘    │
│         │                                                    │
│  ┌──────▼──────────────────────────────────────────────┐    │
│  │                  Controllers                         │    │
│  │  usersController  achievementsController             │    │
│  │  medalsController  mediaController                   │    │
│  └──────┬──────────────────────────────────────────────┘    │
│         │                                                    │
│  ┌──────▼──────────────────────────────────────────────┐    │
│  │              supabaseClient (service role)           │    │
│  │  Bypasses RLS — ownership checks done in code        │    │
│  └─────────────────────────────────────────────────────┘    │
└──────────────────────────────┬──────────────────────────────┘
                               │
              ┌────────────────┴────────────────┐
              │                                 │
     ┌────────▼────────┐             ┌──────────▼──────────┐
     │  Supabase DB     │             │  Supabase Storage    │
     │  (PostgreSQL)    │             │  achievement-media   │
     │  users           │             │  medal-images        │
     │  achievements    │             └─────────────────────┘
     │  medals          │
     │  achievement_    │
     │  media           │
     └─────────────────┘
```

### Request Lifecycle

```
Request
  → CORS check
  → Rate limiter (global 100/15min, upload 20/hr)
  → Router match
  → authGuard (if protected route) → 401 if invalid
  → Controller
      → Supabase query
      → Ownership check (req.user.id === resource.user_id)
      → Business logic
  → JSON response  { data: ... }
  → errorHandler (if next(error) was called) → { error, message, status }
```

---

## 2. Getting Started

### Prerequisites

- Node.js ≥ 14.17 (Node 20 recommended — eliminates polyfill warnings)
- A Supabase project with the four tables already created

### Environment Setup

```bash
cp .env.example .env
```

Edit `.env`:

```
SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJhbGci...   # Settings → API → service_role key
PORT=3001
NODE_ENV=development
```

**Never expose `SUPABASE_SERVICE_ROLE_KEY` to the client.** It bypasses all Row Level Security.

### Supabase Storage Buckets

Create two public buckets in your Supabase dashboard:

| Bucket | Public | Purpose |
|--------|--------|---------|
| `achievement-media` | ✅ | User-uploaded photos, videos, docs |
| `medal-images` | ✅ | Auto-generated 3D medal PNGs |

### Running

```bash
# Development (auto-restart on file change, Node 18+)
npm run dev

# Production
npm start
```

---

## 3. Authentication Flow

TrophyRoad delegates all auth to Supabase Auth. The backend never stores passwords.

```
1. Client signs in via Supabase Auth (email/password, OAuth, magic link)
   → Supabase returns { access_token, user }

2. Client sends:
   Authorization: Bearer <access_token>

3. authGuard calls supabase.auth.getUser(token)
   → Supabase validates the JWT and returns the user object
   → req.user is set to the Supabase auth user

4. Controllers use req.user.id to scope all queries
   → All DB access uses the service role key (RLS bypassed)
   → Ownership is checked manually: req.user.id === resource.user_id
```

**Important:** The `users` table mirrors `auth.users.id`. When a user signs up, you must insert a row into `public.users` with the same UUID (typically via a Supabase trigger or from the client after signup).

---

## 4. API Reference

### Base URL

```
http://localhost:3001
```

### Common Response Shapes

**Success (single)**
```json
{ "data": { ...object } }
```

**Success (list)**
```json
{ "data": [ ...items ], "count": 12 }
```

**Error**
```json
{ "error": true, "message": "...", "status": 404 }
```

---

### Health Check

#### `GET /health`

No auth required.

**Response `200`**
```json
{
  "status": "ok",
  "timestamp": "2025-01-15T10:30:00.000Z"
}
```

---

### Users

#### `GET /api/users/me`

Returns the authenticated user's full profile.

**Headers:** `Authorization: Bearer <token>`

**Response `200`**
```json
{
  "data": {
    "id": "uuid",
    "username": "johndoe",
    "display_name": "John Doe",
    "avatar_url": "https://...",
    "bio": "Marathon runner",
    "location": "New York",
    "created_at": "2025-01-01T00:00:00.000Z"
  }
}
```

---

#### `PUT /api/users/me`

Update the authenticated user's profile. All fields optional.

**Headers:** `Authorization: Bearer <token>`  
**Body:** `application/json`

```json
{
  "display_name": "John Doe",
  "bio": "Marathon runner & learner",
  "avatar_url": "https://cdn.example.com/avatar.jpg",
  "location": "New York, NY"
}
```

**Response `200`** — updated user object

---

#### `GET /api/users/:username`

Public route. Returns a user's profile + medal count.

**Response `200`**
```json
{
  "data": {
    "id": "uuid",
    "username": "johndoe",
    "display_name": "John Doe",
    "avatar_url": "https://...",
    "bio": "...",
    "location": "...",
    "created_at": "...",
    "medal_count": 7
  }
}
```

**Response `404`** — user not found

---

### Achievements

All achievement routes require authentication.

#### `GET /api/achievements`

List all achievements for the authenticated user.

**Headers:** `Authorization: Bearer <token>`  
**Query params:** `?status=active` or `?status=completed` (optional filter)

**Response `200`**
```json
{
  "data": [
    {
      "id": "uuid",
      "user_id": "uuid",
      "title": "Run a 5K",
      "description": "First 5K race",
      "category": "fitness",
      "status": "active",
      "target_date": "2025-06-01",
      "created_at": "2025-01-10T00:00:00.000Z",
      "completed_at": null
    }
  ],
  "count": 1
}
```

---

#### `POST /api/achievements`

Create a new achievement.

**Headers:** `Authorization: Bearer <token>`  
**Body:**

```json
{
  "title": "Run a 5K",
  "description": "Complete my first 5K race under 30 minutes",
  "category": "fitness",
  "target_date": "2025-06-01"
}
```

| Field | Required | Values |
|-------|----------|--------|
| `title` | ✅ | any string |
| `description` | ❌ | any string |
| `category` | ✅ | `fitness` · `learning` · `personal` · `custom` |
| `target_date` | ❌ | `YYYY-MM-DD` |

**Response `201`** — created achievement

---

#### `GET /api/achievements/:id`

Get a single achievement with its associated media items.

**Headers:** `Authorization: Bearer <token>`

**Response `200`**
```json
{
  "data": {
    "id": "uuid",
    "title": "Run a 5K",
    "category": "fitness",
    "status": "active",
    "media": [
      {
        "id": "uuid",
        "file_url": "https://...",
        "file_type": "photo",
        "caption": "Training run",
        "uploaded_at": "2025-01-12T08:00:00.000Z"
      }
    ]
  }
}
```

---

#### `PUT /api/achievements/:id`

Update an achievement. Only the owner can update.

**Headers:** `Authorization: Bearer <token>`  
**Body:** Any subset of `{ title, description, category, target_date }`

**Response `200`** — updated achievement  
**Response `403`** — not the owner  
**Response `404`** — not found

---

#### `DELETE /api/achievements/:id`

Delete an achievement and all its associated media (DB records + Storage files).

**Headers:** `Authorization: Bearer <token>`

**Response `200`**
```json
{ "data": { "deleted": true } }
```

---

#### `PATCH /api/achievements/:id/complete`  ⭐ Key Endpoint

Mark an achievement as completed. This triggers the 3D medal generation pipeline.

**Headers:** `Authorization: Bearer <token>`

**What happens internally:**
1. Validates ownership and that it's not already complete
2. Fetches the user's profile
3. Looks up the most recent **photo** uploaded to this achievement
4. If a photo exists, downloads it and uses it as the medal **face image**
5. Renders a 3D medal PNG using the `canvas` package
6. Uploads the PNG to Supabase Storage `medal-images` bucket
7. Inserts a row into the `medals` table
8. Updates achievement `status → completed`, sets `completed_at`
9. Returns the new medal

**Response `201`**
```json
{
  "data": {
    "id": "uuid",
    "achievement_id": "uuid",
    "user_id": "uuid",
    "title": "Run a 5K",
    "description": "...",
    "medal_image_url": "https://xxxx.supabase.co/storage/v1/object/public/medal-images/medals/{user_id}/{tokenId}.png",
    "metadata": {
      "tokenId": "uuid",
      "title": "Run a 5K",
      "category": "fitness",
      "earned_date": "2025-01-15T10:30:00.000Z",
      "earned_by": {
        "user_id": "uuid",
        "username": "johndoe",
        "display_name": "John Doe"
      },
      "has_custom_face": true,
      "attributes": [
        { "trait_type": "category", "value": "fitness" },
        { "trait_type": "earned_date", "value": "2025-01-15" }
      ]
    },
    "is_sponsored": false,
    "created_at": "2025-01-15T10:30:00.000Z"
  }
}
```

**Response `409`** — achievement already completed

---

#### `POST /api/achievements/:id/strava`

Attach a Strava activity URL to an achievement (stored in the achievement's `metadata` JSON column).

**Headers:** `Authorization: Bearer <token>`  
**Body:**
```json
{ "strava_url": "https://www.strava.com/activities/12345678" }
```

**Response `200`** — updated achievement with `metadata.strava_url` set

---

### Medals

#### `GET /api/medals`

Get all medals earned by the authenticated user.

**Headers:** `Authorization: Bearer <token>`

**Response `200`**
```json
{
  "data": [ ...medal objects ],
  "count": 5
}
```

---

#### `GET /api/medals/:id`

Get a single medal. Public (any user can view any medal by ID).

**Response `200`** — full medal object with metadata  
**Response `404`** — not found

---

#### `GET /api/users/:username/medals`

Get all medals for a user by username. Public.

**Response `200`** — list of medal objects

---

### Media

#### `POST /api/media/upload`

Upload a file and attach it to an achievement.

**Headers:** `Authorization: Bearer <token>`  
**Content-Type:** `multipart/form-data`

| Field | Type | Required |
|-------|------|----------|
| `file` | File | ✅ |
| `achievement_id` | string (UUID) | ✅ |
| `caption` | string | ❌ |

**Accepted types:** images (`image/*`), videos (`video/*`), PDFs (`application/pdf`)  
**Max size:** 10 MB  
**Rate limit:** 20 uploads per hour per IP

**Storage path:** `achievement-media/{user_id}/{achievement_id}/{uuid}.{ext}`

**Response `201`**
```json
{
  "data": {
    "id": "uuid",
    "achievement_id": "uuid",
    "user_id": "uuid",
    "file_url": "https://xxxx.supabase.co/storage/v1/object/public/achievement-media/...",
    "file_type": "photo",
    "caption": "Finish line!",
    "uploaded_at": "2025-01-15T10:00:00.000Z"
  }
}
```

**Tip:** Upload a photo to an achievement *before* completing it — the photo becomes the face art of the generated medal.

---

#### `DELETE /api/media/:id`

Delete a media item. Removes both the DB record and the file from Supabase Storage.

**Headers:** `Authorization: Bearer <token>`

**Response `200`**
```json
{ "data": { "deleted": true } }
```

**Response `403`** — not the owner  
**Response `404`** — not found

---

## 5. Medal Generation System

### Overview

When an achievement is completed, TrophyRoad generates a **400×560px PNG** image of a 3D medal. The medal is entirely drawn server-side using the `canvas` npm package (no browser, no WebGL).

### Visual Anatomy

```
┌─────────────────────────────────┐
│        [dark background]        │  ← 400 × 560 px
│                                 │
│    ╲──────────────────────╱     │  ← Ribbon wings (V-shape)
│     ╲                    ╱      │    category color gradient
│      ╲                  ╱       │    3D fold effect via
│       ╲                ╱        │    linear gradients
│        ╲──────────────╱         │
│            [clasp]              │  ← Gold metallic clasp
│                                 │
│         ┌────────────┐          │
│        ╱              ╲         │  ← Outer gold rim
│       │  ┌──────────┐  │        │    radial gradient from
│       │  │          │  │        │    top-left light source
│       │  │  [face]  │  │        │  ← Medal face (sphere illusion)
│       │  │          │  │        │    gold radial gradient
│       │  │  [icon   │  │        │  ← Category icon (engraved)
│       │  │  or img] │  │        │    OR user's achievement photo
│       │  │          │  │        │
│       │  │  [title] │  │        │  ← Engraved text
│       │  │  [user]  │  │        │
│       │  └──────────┘  │        │
│        ╲              ╱         │
│         └────────────┘          │
│                                 │
│          [TrophyRoad]           │  ← Watermark
└─────────────────────────────────┘
```

### Category → Ribbon Color

| Category | Base | Highlight | Shadow |
|----------|------|-----------|--------|
| `fitness` | `#E85D26` (orange) | `#FF8C5A` | `#5C1E08` |
| `learning` | `#1A6E96` (blue) | `#3BA8D4` | `#082A3A` |
| `personal` | `#6E22A8` (purple) | `#A050E0` | `#280940` |
| `custom` | `#C87C10` (gold) | `#F5B030` | `#4E2E04` |

### Category → Face Icon (when no photo)

| Category | Icon | Style |
|----------|------|-------|
| `fitness` | ⚡ Lightning bolt | Energy / power |
| `learning` | 📖 Open book | Pages with text lines |
| `personal` | ❤️ Heart | Bezier curves |
| `custom` | 👑 Crown | Crown with three points |

All icons are drawn with an engraved effect: dark shadow pass + bright highlight pass, making them look pressed into the gold medal face.

### Face Image Pipeline

```
Achievement completed
        │
        ▼
Query latest photo in achievement_media
  WHERE achievement_id = :id
  AND   file_type = 'photo'
  ORDER BY uploaded_at DESC LIMIT 1
        │
  ┌─────┴─────────┐
  │ photo found?  │
  └──┬────────────┘
     │ YES                        NO
     ▼                             ▼
fetch(file_url)            Draw category icon
     │                     (lightning/book/heart/crown)
     ▼
Buffer.from(arrayBuffer)
     │
     ▼
loadImage(buffer)  ← canvas API
     │
     ▼
clip ctx to circle
drawImage (cover-fit)
     │
     ▼
Golden tint overlay (rgba(255,200,0,0.18))
```

### 3D Rendering Techniques

| Effect | How it's done |
|--------|---------------|
| Ribbon 3D fold | `createLinearGradient` across ribbon width: dark–mid–light–mid–dark |
| Medal sphere illusion | `createRadialGradient` with light source at top-left (35% offset from center), white highlight → gold → dark gold |
| Outer rim depth | Second `createRadialGradient` from top-left; includes a mid-tone "catch light" at 88% to simulate rim curvature |
| Drop shadow | `ctx.shadowColor/shadowBlur/shadowOffsetX/Y` before drawing rim circle |
| Specular highlight | Post-composite `createRadialGradient` clipped to face circle: `rgba(255,255,255,0.52) → transparent` |
| Engraved text | Draw text twice: bright offset at `(x, y-0.75)`, dark at `(x, y)` |
| Engraved icons | Draw icon twice: `rgba(0,0,0,0.55)` at `(+1.2, +1.5)` offset, `rgba(255,255,255,0.22)` at origin |

### Storage Path

```
medal-images/
  medals/
    {user_id}/
      {tokenId}.png
```

Public URL: `https://{project}.supabase.co/storage/v1/object/public/medal-images/medals/{user_id}/{tokenId}.png`

---

## 6. Database Schema

```sql
-- Users (mirrors auth.users)
users (
  id            uuid        PRIMARY KEY,  -- same as auth.users.id
  username      text        UNIQUE NOT NULL,
  display_name  text,
  avatar_url    text,
  bio           text,
  location      text,
  created_at    timestamptz DEFAULT now()
)

-- Achievements
achievements (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid        REFERENCES users(id) ON DELETE CASCADE,
  title         text        NOT NULL,
  description   text,
  category      text        CHECK (category IN ('fitness','learning','personal','custom')),
  status        text        DEFAULT 'active' CHECK (status IN ('active','completed')),
  target_date   date,
  metadata      jsonb,      -- strava_url stored here
  created_at    timestamptz DEFAULT now(),
  completed_at  timestamptz
)

-- Medals
medals (
  id              uuid    PRIMARY KEY DEFAULT gen_random_uuid(),
  achievement_id  uuid    REFERENCES achievements(id) ON DELETE CASCADE,
  user_id         uuid    REFERENCES users(id) ON DELETE CASCADE,
  title           text,
  description     text,
  medal_image_url text,
  metadata        jsonb,  -- tokenId, attributes, earned_by, has_custom_face
  is_sponsored    bool    DEFAULT false,
  sponsor_id      uuid,
  created_at      timestamptz DEFAULT now()
)

-- Media attachments
achievement_media (
  id              uuid    PRIMARY KEY DEFAULT gen_random_uuid(),
  achievement_id  uuid    REFERENCES achievements(id) ON DELETE CASCADE,
  user_id         uuid    REFERENCES users(id) ON DELETE CASCADE,
  file_url        text    NOT NULL,
  file_type       text    CHECK (file_type IN ('photo','video','doc')),
  caption         text,
  uploaded_at     timestamptz DEFAULT now()
)
```

### Key Relationships

```
users ──< achievements ──< achievement_media
      ──< medals
achievements ──< medals
```

---

## 7. Storage Buckets

| Bucket | Path pattern | Access | Who writes |
|--------|-------------|--------|-----------|
| `achievement-media` | `{user_id}/{achievement_id}/{uuid}.{ext}` | Public | `POST /api/media/upload` |
| `medal-images` | `medals/{user_id}/{tokenId}.png` | Public | `PATCH /api/achievements/:id/complete` |

Both buckets are **public** — anyone with the URL can view the file. Access control is enforced at the API level: only the owner can upload/delete their own files.

---

## 8. Error Handling

All errors flow through the global `errorHandler` middleware (registered last in `app.js`).

### Error Response Format

```json
{
  "error": true,
  "message": "Achievement not found",
  "status": 404
}
```

In `NODE_ENV=development`, the response also includes:
```json
{
  "stack": "Error: ...\n    at ..."
}
```

### HTTP Status Codes Used

| Code | Meaning |
|------|---------|
| `200` | Success |
| `201` | Created (new achievement, medal, media) |
| `400` | Bad request (missing required fields) |
| `401` | Unauthorized (missing/invalid token) |
| `403` | Forbidden (not the owner) |
| `404` | Not found |
| `409` | Conflict (e.g., achievement already completed) |
| `429` | Too many requests (rate limited) |
| `500` | Internal server error |

---

## 9. Rate Limiting

| Route | Limit | Window |
|-------|-------|--------|
| All routes | 100 requests | 15 minutes |
| `POST /api/media/upload` | 20 requests | 1 hour |

Both limits are **per IP**. Headers returned:

```
RateLimit-Limit: 100
RateLimit-Remaining: 87
RateLimit-Reset: 1705314600
```

---

## 10. Testing Guide

### Setup

Install a Supabase project, create the four tables and two storage buckets, then fill in `.env`.

You'll also need a valid Supabase JWT. The easiest way to get one is to call the Supabase Auth API directly:

```bash
curl -X POST https://YOUR_PROJECT.supabase.co/auth/v1/token?grant_type=password \
  -H "apikey: YOUR_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{ "email": "you@example.com", "password": "yourpassword" }'
```

Save the `access_token` from the response. Use it as `TOKEN` in all examples below.

---

### Manual Testing with curl

#### 1. Health check

```bash
curl http://localhost:3001/health
```

Expected: `{"status":"ok","timestamp":"..."}`

---

#### 2. Get own profile

```bash
curl http://localhost:3001/api/users/me \
  -H "Authorization: Bearer $TOKEN"
```

---

#### 3. Update profile

```bash
curl -X PUT http://localhost:3001/api/users/me \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"display_name":"Jane Doe","bio":"Chasing goals","location":"London"}'
```

---

#### 4. Get public profile

```bash
curl http://localhost:3001/api/users/janedoe
```

---

#### 5. Create an achievement

```bash
curl -X POST http://localhost:3001/api/achievements \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"title":"Run a 5K","description":"First 5K under 30 minutes","category":"fitness","target_date":"2025-06-01"}'
```

Save the `id` from the response as `ACH_ID`.

---

#### 6. List achievements (with filter)

```bash
curl "http://localhost:3001/api/achievements?status=active" \
  -H "Authorization: Bearer $TOKEN"
```

---

#### 7. Upload a photo (becomes medal face art)

```bash
curl -X POST http://localhost:3001/api/media/upload \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@/path/to/finish-line.jpg" \
  -F "achievement_id=$ACH_ID" \
  -F "caption=Crossed the finish line!"
```

---

#### 8. Complete the achievement → generate 3D medal

```bash
curl -X PATCH http://localhost:3001/api/achievements/$ACH_ID/complete \
  -H "Authorization: Bearer $TOKEN"
```

Response includes `medal_image_url` — open it in a browser to see the 3D medal.

---

#### 9. View all my medals

```bash
curl http://localhost:3001/api/medals \
  -H "Authorization: Bearer $TOKEN"
```

---

#### 10. View public medals for a user

```bash
curl http://localhost:3001/api/users/janedoe/medals
```

---

#### 11. Add a Strava link

```bash
curl -X POST http://localhost:3001/api/achievements/$ACH_ID/strava \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"strava_url":"https://www.strava.com/activities/12345678"}'
```

---

#### 12. Delete a media item

```bash
curl -X DELETE http://localhost:3001/api/media/$MEDIA_ID \
  -H "Authorization: Bearer $TOKEN"
```

---

### Full Happy-Path Flow

This is the primary user journey in TrophyRoad:

```
1. User signs up / logs in (Supabase Auth — handled by client)
   → client inserts row in public.users

2. POST /api/achievements  → creates achievement (status: active)

3. POST /api/media/upload  → uploads completion photo (optional but recommended)
   → stored in achievement-media bucket
   → file_type: 'photo'

4. PATCH /api/achievements/:id/complete
   → fetches the photo uploaded in step 3
   → renders 3D medal PNG (ribbon in category color, photo on medal face)
   → uploads PNG to medal-images bucket
   → inserts medal row with tokenId + metadata
   → marks achievement completed
   → returns medal with medal_image_url

5. GET /api/medals  → shows the user's full medal collection

6. GET /api/users/:username/medals  → public showcase of medals
```

---

### VS Code REST Client

Install the [REST Client](https://marketplace.visualstudio.com/items?itemName=humao.rest-client) extension and open `test/api.http` to run all endpoints interactively with one click.

---

### Common Issues

| Problem | Fix |
|---------|-----|
| `401 Invalid or expired token` | Token expired — re-authenticate and get a fresh `access_token` |
| `403 Forbidden` | Trying to edit/delete a resource owned by a different user |
| `409 Achievement already completed` | Can't complete twice — create a new achievement |
| Medal image not rendering | Check that the `medal-images` bucket exists and is set to **public** in Supabase |
| Upload fails | Check that `achievement-media` bucket exists and is **public** |
| Canvas build errors | canvas requires native build tools; on Windows: `npm install --global windows-build-tools` |
