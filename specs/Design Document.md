# SolJournal – Design Document (MVP → Version 1 → Version 2)

_This design document is derived from the SolJournal Requirements Document v1.0 and Technical Specification v1.0. It describes **how** we will implement the system across three phases: **MVP**, **Version 1**, and **Version 2**._

---

## 1. System Overview

SolJournal is a **privacy-first, offline-first**, AI-assisted journaling platform targeting:

- **Mobile**: Flutter (iOS, Android)  
- **Web**: SvelteKit PWA  
- **Desktop**: Tauri (later phase)

Core technical pillars across all phases:

- **Local, encrypted database**: SQLite / SQLCipher (SQL.js + AES-GCM on web)
- **End-to-end encryption**: AES-256-GCM, XChaCha20-Poly1305 (media), Argon2id key derivation
- **CRDT-based sync**: P2P-first, optional encrypted cloud snapshots
- **AI features**: Start with cloud-based, evolve to on-device LLM and Whisper
- **Zero-knowledge**: Servers never see plaintext content

---

## 2. High-Level Architecture

### 2.1 Layered Architecture

- **Presentation Layer**
  - Flutter mobile app
  - SvelteKit web app (PWA)
  - Tauri desktop shell (later)
- **Application Layer**
  - Journaling domain logic (entries, moods, tags, views)
  - AI feature orchestrator
  - Sync controller
  - Settings & personalization
- **Data Layer**
  - Local DB (SQLite / SQLCipher / SQL.js)
  - Attachment storage (local filesystem / sandbox, encrypted)
  - Sync metadata (CRDT logs, vector clocks)
- **Security & Crypto Layer**
  - Key management (Argon2id, master keys, entry keys)
  - Encryption/decryption services
  - Auth & passkeys (FIDO2) and biometrics
- **Integration Layer (Optional Cloud)**
  - Backup & restore (Cloudflare R2, Supabase Storage)
  - Cloud AI providers (OpenAI / Anthropic)
  - Notifications & reminders
  - Health & calendar APIs (later)

### 2.2 Cross-Phase Evolution

- **MVP**:  
  Single-user, offline-first journaling with **text-only**, encryption, basic mood tracking, and **basic sync**. No rich media or heavy AI.

- **Version 1**:  
  Enhance journaling experience (rich text, media, views), introduce **cloud AI** and **cloud backup**, advanced filtering and personalization, better sync UX.

- **Version 2**:  
  Shift intelligence **on-device** (LLMs, Whisper), add desktop, advanced analytics, health/calendar/social integrations, and richer journaling modes.

---

## 3. Phase 1 – MVP Design (8–10 Weeks)

### 3.1 MVP Scope

Implements Requirements §2 + relevant cross-cutting items:

- Create/edit/delete **plain text** entries
- Autosave, timestamps, local search, date navigation
- Basic mood tracking
- Local encrypted storage
- Basic sync (CRDT-based, optional, encrypted)
- Authentication with passkeys + biometrics
- Mobile app (Flutter) + Web app (SvelteKit PWA)
- Offline-first behavior

### 3.2 Architecture for MVP

#### 3.2.1 Client Applications

- **Flutter (Mobile)**
  - State: Riverpod/Bloc for journals, moods, auth, sync state
  - UI:
    - Simple timeline list
    - Editor screen with plain text field
    - Mood picker (daily)
    - Settings (encryption, sync toggle, passkey management)
  - Platform services:
    - Biometric unlock (FaceID/TouchID/Android Biometrics)
    - Local notifications for basic reminders (if included early)

- **SvelteKit (Web)**
  - PWA with service worker for offline caching of app shell + key APIs
  - Storage:
    - SQL.js (WASM) DB stored in IndexedDB
    - AES-GCM encryption at blob level (aligned with SQLCipher schema)
  - Views:
    - Timeline
    - Entry editor (textarea)
    - Mood history page

#### 3.2.2 Data Storage & Models

- **Database**: SQLite / SQLCipher (mobile & desktop later), SQL.js (web)
  - WAL mode enabled for performance
- **Initial schema (MVP subset)**:
  - `entries`
    - `id (uuid)`
    - `content (text, encrypted)`
    - `mood (nullable, string)`
    - `created_at (timestamp)`
    - `updated_at (timestamp)`
  - `moods`
    - `id (uuid)`
    - `date (date)`
    - `mood (string)`
    - `created_at`
  - `settings`
    - `id`
    - `key`
    - `value (encrypted json)`
  - `audit_logs`
    - `id`
    - `timestamp`
    - `action`
    - `metadata (encrypted json)`
  - `sync_metadata`
    - `device_id`
    - `vector_clock`
    - `last_sync_at`
    - `crdt_log (optional)` or CRDT tables

> Note: The `Entry` model is future-proofed to later add `title`, `tags`, `sentiment_score`, `media` references (as per Technical Spec §6), but MVP only uses `content`, `mood`, timestamps.

#### 3.2.3 Encryption & Key Management

- **Key Hierarchy (MVP)** (per Tech Spec §7):
  - Master Key (MK):
    - Derived via Argon2id from passphrase/secret or passkey-linked secret
    - Stored only as Argon2id parameters + salt
  - Entry Encryption Keys (EEKs):
    - One per entry or per-database key (MVP can start per-database for simplicity)
  - Device Key Pair (for sync):
    - ECDH keys per device, stored encrypted by MK

- **Encryption flows**:
  - On entry save:
    - Generate or reuse EEK
    - Encrypt `content` (and mood metadata if needed) using AES-256-GCM
    - Store ciphertext, nonce, auth tag
  - On app startup:
    - User authenticates (passkey/biometric)
    - Derive MK → decrypt DB key / EEKs

#### 3.2.4 Authentication & App Lock

- **Passkeys (FIDO2)**:
  - Backend (minimal) or device-bound WebAuthn-based implementation
  - Store only public keys remotely if needed, secrets never leave device unencrypted
- **Biometrics**:
  - Wrap MK or the EEK with OS secure storage (Keychain / Keystore / Windows Hello)
  - Require biometric on app launch and after inactivity timeout

#### 3.2.5 Sync Design (Basic)

- **Engine choice**:  
  Start with **GunDB** (or Yjs fallback) for CRDT-based sync, with a thin abstraction:

  - Local DB remains the system of record
  - CRDT operation logs mirror operations impacting `entries`, `moods`, and settings
  - Sync module:
    - Serializes encrypted deltas to CRDT operations
    - Uses P2P transport (WebRTC / WebSocket relay)
    - Optional: Periodic encrypted snapshot to cloud (Cloudflare R2/Supabase)

- **Constraints (MVP)**:
  - No complex UI for conflict resolution, rely on CRDT automatic merge
  - Sync **off by default**, explicit opt-in
  - Only encrypted blobs transmitted, never plaintext

#### 3.2.6 Search & Views

- **Search**:
  - Local full-text search on decrypted entries in memory
  - Limit: up to 10,000 entries with ≤100 ms search (PERF constraints)
- **Views**:
  - Timeline (infinite scroll)
  - Date picker / calendar-light navigation
  - Mood history simple list or chart

#### 3.2.7 Non-Functional (MVP)

- **Performance**:
  - App startup: Pre-load minimal UI, lazy-load heavy modules
  - Search: Index in memory at startup or incremental; leverage DB indices
- **Reliability**:
  - WAL mode for crash safety
  - Local snapshot job every 24 hours (within device storage)
- **Telemetry**:
  - Minimal, opt-in, anonymized (errors/crashes without content)

---

## 4. Phase 2 – Version 1 Design

Version 1 builds on MVP to deliver a rich journaling experience, AI insights (cloud-powered), backup & export, and advanced views.

### 4.1 Scope

Implements Requirements §3:

- Rich text editor with Markdown support
- Media attachments (images, audio) with encryption
- Cloud AI features (summaries, sentiment, insights)
- Calendar view, weekly reflections, advanced filtering
- Themes, font sizes, reminders, streaks, goals
- Cloud backup & restore, export (JSON/Markdown/PDF)
- Enhanced sync (conflict resolution UX, device management)

### 4.2 Rich Text & Media Pipeline

#### 4.2.1 Editor Architecture

- **Representation options**:
  - Markdown source + optional block JSON (as per Tech Spec)
- **Mobile (Flutter)**:
  - Custom rich text editor widget:
    - Inline formatting (B/I/U)
    - Lists, headings
    - Markdown shortcuts (`**bold**`, `# heading`)
- **Web (SvelteKit)**:
  - Rich text editor with Markdown support (e.g., a Svelte-based Markdown editor or custom implementation)

- **Storage**:
  - `entries.content` becomes Markdown or JSON blocks
  - Ensure backward compatibility with MVP text-only entries

#### 4.2.2 Media Handling

- **New `media` table**:
  - `id (uuid)`
  - `type (image | audio | video)`
  - `size`
  - `encrypted_blob`
  - `thumbnail` (image only)
  - `created_at`

- **Encryption**:
  - XChaCha20-Poly1305 for media blobs
  - Thumbnails:
    - Either separately encrypted with same key or derived key
  - Store references to media IDs in `entries.media` (array of IDs)

- **Sync considerations**:
  - Media synced as separate encrypted blobs with metadata
  - URL/handle for cloud backups must be encrypted as well

### 4.3 AI-Assisted Features (Cloud-Based)

#### 4.3.1 Architecture

- **AI Orchestrator** module:
  - Reads decrypted entry content locally
  - Sends **only necessary, minimized text** to cloud AI API (if user enabled)
  - Receives summaries, sentiment scores, insights
  - Stores:
    - `sentiment_score`
    - `summary` (optional)
    - `tags/themes` (optional)
  - All AI data stored encrypted like other content

- **Cloud providers**:
  - Abstracted interface (OpenAI / Anthropic) with:
    - Summarization API
    - Sentiment detection
    - Insight generation

- **Controls**:
  - Per-user toggle: “AI features enabled”
  - Per-entry toggle or “analyze now” action
  - Ensure compliance with privacy policy (explicit consent)

### 4.4 Advanced Views & Analytics

- **Calendar view**:
  - Uses entries & mood logs
  - Entry density + mood color coding
- **Weekly reflection**:
  - Cron-like client job:
    - Aggregates week’s entries
    - Generates summary locally or via AI
- **Filtering & search**:
  - Filter by mood, date range
  - Combine full-text search with date filters and tags (when added)

### 4.5 Personalization

- **Themes**:
  - Theme config in `settings` table (light/dark/auto, future themes)
- **Fonts & accessibility**:
  - Font size and type preferences stored locally and synced
- **Reminders & goals**:
  - Local scheduler + optional backend notification service
  - Streak tracking computed from entries/mood logs

### 4.6 Backup & Export

#### 4.6.1 Cloud Backup

- **Architecture**:
  - Client-side encryption → upload encrypted snapshot to:
    - Cloudflare R2 or
    - Supabase Storage
  - No decryption keys ever uploaded
- **Snapshot format**:
  - Encrypted DB file (SQLite/SQLCipher) or full export JSON, then encrypted
- **Restore**:
  - Download encrypted blob
  - Decrypt locally with MK
  - Replace or merge with local DB

#### 4.6.2 Export

- **Formats**: JSON, Markdown, PDF
- **Implementation**:
  - Generate export from decrypted data in memory
  - Optionally, allow partial export (date range, filtered tags)
  - PDF generation per entry or compiled journal

### 4.7 Enhanced Sync & Device Management

- **Conflict resolution UI**:
  - Provide view of conflicting versions:
    - Show diff of entries
    - Let user choose “local vs remote vs merge” (where applicable)
- **Device management**:
  - Device registry:
    - Device ID, name, created_at
  - UI to revoke devices → stops sync, invalidates keys for that device (using ECDH re-keying)

---

## 5. Phase 3 – Version 2 Design

Version 2 focuses on **on-device AI**, **desktop application**, **advanced analytics**, and **integrations**.

### 5.1 Scope

Implements Requirements §4:

- On-device LLMs (Mistral/Llama; summaries, insights, mood)
- Whisper-based on-device speech-to-text
- Advanced emotional trend analytics and life insights
- Tauri desktop application
- Guided journaling modes and specialized modes
- Social/sharing features (privacy-preserving)
- Health & calendar integrations

### 5.2 On-Device AI Architecture

#### 5.2.1 Local LLM Integration

- **Engines**:
  - `llama.cpp` (mobile & desktop)
  - WebGPU inference engine (web)
- **Model packaging**:
  - Quantized GGUF models (Mistral 7B / Llama 3 8B)
  - Optional download step with:
    - Clear size estimates
    - Wi-Fi-only option
- **AI Service Layer**:
  - Unified interface for:
    - Summaries
    - Mood/emotion inference
    - Title generation
    - Prompt suggestions
  - Routing logic:
    - Prefer local model if installed and enabled
    - Fallback to cloud (if allowed) or disable feature gracefully

#### 5.2.2 Whisper Voice Processing

- **Whisper (tiny/medium)** via `whisper.cpp` (mobile/desktop) or WebAssembly/web workers (web)
- **Flow**:
  1. User records audio (voice journaling)
  2. Audio chunk is processed locally by Whisper
  3. Transcript is stored as `content` in a new entry (or attached as note)
  4. Original audio stored as encrypted media file (if user chooses)
- **Offline**:
  - Entire pipeline must function without network
  - Only optional backup/sync touches network

### 5.3 Desktop Application (Tauri)

#### 5.3.1 Architecture

- **Shell**:
  - Tauri hosting SvelteKit-based UI or shared component library
- **Rust core**:
  - Encryption, DB access (SQLite/SQLCipher)
  - File storage (local file system)
  - Sync engine
  - AI integration (llama.cpp, whisper.cpp)

- **Features**:
  - Multiple windows for different views (timeline, editor, analytics)
  - System tray for quick capture/reminders
  - Keyboard shortcuts for editor and navigation
  - Advanced export tools (bulk PDF, archival formats)

### 5.4 Advanced Analytics & Life Insights

#### 5.4.1 Emotional Trend Analytics

- **Data sources**:
  - Mood logs
  - Sentiment scores from AI
  - Tags/categories
- **Analytics engine**:
  - Local computation:
    - Time series analysis over moods & sentiment
    - Histograms, correlations (e.g., tags vs mood)
  - Visualization:
    - Charts (line, bar, heatmaps)
    - Highlight anomalies (e.g., sudden mood drops)

#### 5.4.2 Life Insights

- **Pattern detection**:
  - Local AI to infer:
    - Life events (new job, breakups, travel)
    - Recurring themes
  - Generate:
    - “Life timeline” view
    - Suggestions for prompts, goals, reflection themes

- **Custom tracking categories**:
  - User-defined dimensions (e.g., “work stress”, “relationships”)
  - Tagging system integrated with analytics dashboards

### 5.5 Enhanced Journaling Modes

- **Guided journaling**:
  - Prompt engine:
    - Curated prompt sets (gratitude, CBT-style reflection, daily check-in)
    - Personalization using local AI and historical data
- **Specialized modes**:
  - “One Line a Day”
  - Gratitude journal
  - Meditation journal
- **Mode switching**:
  - Mode metadata per entry
  - Filter views based on mode

### 5.6 Social & Integrations

#### 5.6.1 Controlled Sharing

- **Per-entry sharing**:
  - Export anonymized excerpts
  - Remove PII using AI redaction (on-device if possible)
- **Sharing channels**:
  - Generate shareable links (server-side minimal service)
  - Or export to image/PDF snippet
- **Community (opt-in)**:
  - Completely separate store from private journals
  - Anonymous user IDs
  - Hard separation of encryption domains

#### 5.6.2 Health & Calendar

- **Health integration**:
  - Apple Health, Google Fit/Fitbit:
    - Retrieve steps, sleep, heart rate, etc.
    - Store only summarized, user-approved data locally
  - Correlate with mood / sentiment over time

- **Calendar integration**:
  - Access events to add contextual metadata to entries
  - Allow linking an entry to one or more events
  - Respect platform privacy & permission models

---

## 6. Cross-Cutting Concerns

### 6.1 Security & Privacy

- Consistent use of:
  - AES-256-GCM (data)
  - XChaCha20-Poly1305 (media)
  - Argon2id (key derivation)
  - ECDH (device key exchange)
- Zero-knowledge policy:
  - No plaintext leaves device
  - Cloud usage always opt-in and minimized
- Telemetry:
  - Strictly opt-in, anonymized, no content logs

### 6.2 Performance & Scalability

- Target performance across phases:
  - Startup ≤ 2s
  - Search ≤ 100ms up to 10,000 entries; scale to 100,000+ with indexing
  - Editor latency ≤ 16ms
- Strategies:
  - Lazy loading of heavy components (AI models, analytics)
  - Background workers for sync, backup, AI jobs

### 6.3 Accessibility & Internationalization

- Accessibility:
  - Screen reader support
  - High contrast themes
  - Resizable text (up to 200%)
  - Keyboard navigation (web/desktop)
- i18n:
  - Localized strings
  - Locale-aware dates/times
  - RTL support

---

## 7. Phase-by-Phase Deliverables Summary

- **MVP**
  - Text-only, encrypted journaling
  - Basic mood tracking
  - Local DB + basic P2P sync
  - Flutter mobile + SvelteKit PWA
  - Passkeys + biometrics

- **Version 1**
  - Rich text + media
  - Cloud AI summaries & sentiment
  - Calendar, weekly reflection, filtering
  - Themes, reminders, streaks
  - Cloud backup & export
  - Enhanced sync and device management

- **Version 2**
  - On-device LLMs & Whisper
  - Tauri desktop app
  - Advanced analytics & life insights
  - Guided & specialized journaling modes
  - Social/sharing (opt-in), health & calendar integrations

---
