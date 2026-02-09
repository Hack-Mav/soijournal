📘 **SolJournal – Technical Specification Document**

_A Privacy-First, AI-Enhanced, Offline-First Journaling Platform_

- **Version**: 1.0  
- **Format**: Markdown  
- **Date**: December 2025

---

## 1. Overview

SolJournal is a next-generation journaling application focused on:

- **Privacy** (zero-knowledge encryption)
- **Offline-first architecture**
- **On-device intelligence** (AI summaries, mood detection)
- **Cross-platform availability**
- **Sync without depending on a central server** (CRDT + P2P)
- **Intuitive writing experience**

This document describes the technical design, architecture, data models, security, and roadmap for SolJournal.

---

## 2. Core Principles

- **Privacy by Design** — user data stays encrypted, local-first.
- **Device Sovereignty** — the user, not the cloud, owns their data.
- **AI-Assisted Reflection** — optional and on-device by default.
- **Beautiful Simplicity** — clean UI, fast startup, distraction-free writing.
- **Offline-first** — journaling must always work without internet.

---

## 3. Technology Stack

### 3.1 Frontend Applications

#### Mobile App

- Flutter (Dart)
- Runs on iOS & Android
- High-performance text editing
- Local persistence using SQLCipher
- Background sync workers

#### Web App

- SvelteKit + Tailwind
- PWA capable
- Service Worker for offline support
- IndexedDB + SQL.js (WASM) for encrypted local storage
- WebGPU-based local LLM execution

#### Desktop App

- Tauri + Rust
- Secure, low-memory native wrapper
- Reuses Rust core encryption + sync libraries
- SQLite (SQLCipher) locally

### 3.2 Local Storage Layer

**Primary DB:**

- SQLite (SQLCipher) for encrypted local database
- WAL mode enabled for performance

Handles:

- Entries
- Tags
- Mood logs
- Sync metadata
- Attachments

**Web Equivalent:**

- SQL.js (WebAssembly)
- AES-GCM encryption layer

### 3.3 Sync Layer

**Sync Engine Options:**

- GunDB (CRDT-based P2P), or
- OrbitDB over IPFS

**Features:**

- P2P sync via WebRTC
- Offline-first eventual consistency
- No central server required
- Ability to store encrypted snapshots in cloud storage
- Sync conflict resolution via CRDT vectors

### 3.4 Encryption & Security

- AES-256-GCM for entry data
- XChaCha20-Poly1305 for media encryption
- Argon2id for key derivation
- Elliptic Curve Diffie-Hellman (ECDH) for device key exchange
- Zero-knowledge cloud (server cannot read user data)

### 3.5 AI & NLP Stack

**On-device models**

- Mistral 7B / Llama 3 8B (quantized GGUF) for:
  - Summaries
  - Insight extraction
  - Title generation
  - Mood inference

**Speech-to-Text**

- Whisper tiny/medium (on-device)

**Model Execution Engines:**

- `llama.cpp` (mobile, desktop)
- WebGPU inference engine (browser)

**Cloud fallback (optional):**

- OpenAI / Anthropic
- Only when user explicitly enables

---

## 4. Functional Requirements

### 4.1 Journaling Features

**Entry Management**

- Create, edit, delete entries
- Rich text formatting
- Markdown compatibility
- Autosave (every 3 seconds)
- Media attachments
- Version history (CRDT-based)
- Entry pinning
- Draft support

**Views**

- Calendar view
- Timeline feed
- Tag-based filtering
- Mood heatmap

### 4.2 AI-Assisted Features

- Automated entry summaries
- Emotion & sentiment detection
- Trend insights ("You are writing more positively this month")
- Weekly summary generation
- Prompt recommendations
- Personalized template suggestions

### 4.3 Journaling Modes

- Free-writing mode
- Guided journaling
- "One Line a Day" mode
- Voice journaling
- Photo journaling (auto-caption)

### 4.4 Mood Tracking

- Daily mood check-in
- Mood inference from text
- Mood-over-time visualization
- Tag-emotion correlation analytics

### 4.5 Personalization

- Multiple themes
- Custom fonts
- Daily reminders
- Streak tracking
- Custom categories
- Journaling goals

---

## 5. Non-Functional Requirements

### 5.1 Performance

- App load ≤ 2 seconds
- Local search results ≤ 100 ms
- Editor latency ≤ 16 ms
- Sync non-blocking in background

### 5.2 Reliability

- Must work entirely offline
- Data loss prevention with WAL mode
- Automatic local snapshots
- Sync resilience with retry queues

### 5.3 Privacy

- Zero-knowledge: no plaintext leaves the device
- Optional offline-only mode
- Biometric lock (FaceID / Fingerprint)
- Audit logs (local-only)

---

## 6. Data Model

### 6.1 Entry

```json
{
  "id": "uuid",
  "title": "string",
  "content": "markdown or block JSON",
  "media": ["media_id_1", "media_id_2"],
  "mood": "string",
  "tags": ["work", "gratitude"],
  "sentiment_score": 0.75,
  "created_at": 123456789,
  "updated_at": 123456789,
  "encrypted_blob": "bytes"
}
```

### 6.2 Media

```json
{
  "id": "uuid",
  "type": "image | audio | video",
  "size": 2048,
  "encrypted_blob": "bytes",
  "thumbnail": "bytes"
}
```

### 6.3 User

```json
{
  "id": "public_key",
  "settings": {"...": "..."},
  "theme": "dark",
  "encryption_key_metadata": {"...": "..."}
}
```

### 6.4 Sync Metadata

- Vector clocks
- Device IDs
- CRDT operation logs
- Last sync timestamp

---

## 7. Encryption Architecture

### 7.1 Key Hierarchy

- **Master Key (MK)** — derived via Argon2id
- **Entry Encryption Keys (EEK)** — generated per entry
- **Device Key Pair** — used for encrypted sync

### 7.2 Encryption Workflow

1. User writes entry.
2. App generates an EEK.
3. Entry is encrypted using EEK.
4. EEK is encrypted using MK.
5. Both are stored locally.
6. Sync transmits only encrypted deltas.

---

## 8. Sync Architecture

### 8.1 Key Concepts

- Sync uses CRDTs to merge entries across devices.
- Peer-discovery via WebRTC / WebSockets.
- Storage of encrypted snapshots in cloud is optional.

### 8.2 Sync Process

1. User edits entry → CRDT patch created.
2. Patch stored locally.
3. When network is available → patches exchanged.
4. Patches applied deterministically.
5. Conflicts automatically resolved.
6. No central server is ever required.

---

## 9. Frontend Architecture

### 9.1 Flutter (Mobile)

- State management: Riverpod or Bloc
- SQLite (via Drift ORM + SQLCipher)
- Custom rich-text editor

**Background jobs:**

- Sync
- Backups
- AI background tasks

### 9.2 SvelteKit (Web)

- Service worker for offline
- WASM SQLite
- WebGPU inference engine
- Svelte transitions for UI

### 9.3 Tauri (Desktop)

Rust core for:

- Encryption
- AI inference
- File storage
- Sync engine

---

## 10. Backend Architecture (Optional)

Although zero-backend is possible, optional cloud services improve UX.

### 10.1 Services

**Authentication**

- Passkeys (FIDO2)
- Device registration

**Backup Service**

- Encrypted blobs stored in:
  - Cloudflare R2
  - Supabase Storage

**Notification Service**

- Reminders
- Weekly reports

**Analytics (Opt-in)**

- Crash reporting
- Error telemetry
- No personal content logging

---

## 11. DevOps

### 11.1 CI/CD

- GitHub Actions
- Test pipeline (unit + integration)
- Auto-generate builds for iOS/Android/Web/Desktop

### 11.2 Deployment

- Web → Cloudflare Pages
- Backend → Cloudflare Workers / Supabase
- Mobile → App Store / Play Store
- Desktop → Auto-updates via Tauri updater

---

## 12. Roadmap

### 12.1 MVP (8–10 Weeks)

- Create/edit/delete entries
- Local encrypted storage
- Basic sync
- Text-only entries
- Mood tracking
- Passkey authentication

### 12.2 Version 1

- Rich text editor
- Media attachments
- AI summaries
- Weekly reflection
- Theme customization
- Cloud backup

### 12.3 Version 2

- On-device LLM processing
- Voice journaling
- Emotional trend analytics
- Desktop application
- Social sharing options

---

## 13. Future Extension Possibilities

- Integration with wearables (Apple Health, Fitbit)
- Meditation logbook
- Daily gratitude challenges
- Life timeline generator
- Automatic life-event detection via AI

---

## 14. Appendix

### 14.1 Tools and Libraries

| Category | Options                                 |
|----------|-----------------------------------------|
| Local DB | SQLite, SQLCipher, Drift                |
| Crypto   | libsodium, Ring (Rust), TweetNaCl       |
| Sync     | GunDB, OrbitDB, Yjs (fallback)          |
| AI       | llama.cpp, whisper.cpp, Mistral GGUF    |
| UI       | Flutter Widgets, SvelteKit Components   |
| Cloud    | Cloudflare R2, Supabase                 |