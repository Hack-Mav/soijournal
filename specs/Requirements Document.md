# SolJournal – Requirements Document

*A Privacy-First, AI-Enhanced, Offline-First Journaling Platform*

- **Version**: 1.0
- **Format**: Markdown
- **Date**: December 2025
- **Based on**: Technical Specification v1.0

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [MVP Requirements](#2-mvp-requirements)
3. [Version 1 Requirements](#3-version-1-requirements)
4. [Version 2 Requirements](#4-version-2-requirements)
5. [Cross-Cutting Requirements](#5-cross-cutting-requirements)

---

## 1. Project Overview

### 1.1 Vision
SolJournal is a privacy-first journaling application that puts users in complete control of their data through offline-first architecture, zero-knowledge encryption, and optional on-device AI assistance.

### 1.2 Core Principles
- **Privacy by Design** — User data stays encrypted, local-first
- **Device Sovereignty** — The user, not the cloud, owns their data
- **AI-Assisted Reflection** — Optional and on-device by default
- **Beautiful Simplicity** — Clean UI, fast startup, distraction-free writing
- **Offline-first** — Journaling must always work without internet

### 1.3 Target Platforms
- Mobile (iOS & Android)
- Web (PWA)
- Desktop (Windows, macOS, Linux)

---

## 2. MVP Requirements (8–10 Weeks)

### 2.1 Core Journaling Functionality

#### 2.1.1 Entry Management
- **FR-MVP-001**: Users must be able to create new journal entries
- **FR-MVP-002**: Users must be able to edit existing journal entries
- **FR-MVP-003**: Users must be able to delete journal entries
- **FR-MVP-004**: Entries must support plain text content only
- **FR-MVP-005**: System must automatically save entries every 3 seconds
- **FR-MVP-006**: Entries must have timestamps (created_at, updated_at)

#### 2.1.2 Basic Views
- **FR-MVP-007**: Users must be able to view entries in a chronological timeline
- **FR-MVP-008**: Users must be able to search through their entries
- **FR-MVP-009**: Users must be able to navigate to specific dates

#### 2.1.3 Mood Tracking
- **FR-MVP-010**: Users must be able to set a daily mood
- **FR-MVP-011**: System must display mood history in a simple view
- **FR-MVP-012**: Mood data must be stored locally and encrypted

### 2.2 Security & Privacy

#### 2.2.1 Local Encryption
- **FR-MVP-013**: All journal entries must be encrypted at rest using AES-256-GCM
- **FR-MVP-014**: Encryption keys must be derived using Argon2id
- **FR-MVP-015**: No plaintext data should be stored unencrypted on device

#### 2.2.2 Authentication
- **FR-MVP-016**: Users must authenticate using passkeys (FIDO2)
- **FR-MVP-017**: System must support biometric authentication (FaceID/Fingerprint)
- **FR-MVP-018**: Authentication must be required on app launch

### 2.3 Data Storage

#### 2.3.1 Local Database
- **FR-MVP-019**: System must use SQLite with SQLCipher for encrypted local storage
- **FR-MVP-020**: Database must operate in WAL mode for performance
- **FR-MVP-021**: System must prevent data loss through automatic backups

#### 2.3.2 Data Model
- **FR-MVP-022**: Entry model must include: id, content, mood, created_at, updated_at
- **FR-MVP-023**: User settings must be stored locally and encrypted
- **FR-MVP-024**: System must maintain audit logs locally

### 2.4 Sync Capabilities

#### 2.4.1 Basic Sync
- **FR-MVP-025**: System must support basic sync between devices
- **FR-MVP-026**: Sync must work using CRDT-based conflict resolution
- **FR-MVP-027**: Sync must be optional and user-controlled
- **FR-MVP-028**: Only encrypted data should be transmitted during sync

### 2.5 Platform Support

#### 2.5.1 Mobile Application
- **FR-MVP-029**: Flutter-based mobile app for iOS and Android
- **FR-MVP-030**: App must work completely offline
- **FR-MVP-031**: App startup time must be ≤ 2 seconds

#### 2.5.2 Web Application
- **FR-MVP-032**: SvelteKit-based web application
- **FR-MVP-033**: Web app must function as PWA
- **FR-MVP-034**: Web app must work offline using service workers

### 2.6 Performance Requirements

#### 2.6.1 Response Times
- **NFR-MVP-001**: App load time ≤ 2 seconds
- **NFR-MVP-002**: Local search results ≤ 100 ms
- **NFR-MVP-003**: Editor latency ≤ 16 ms
- **NFR-MVP-004**: Sync operations must be non-blocking

#### 2.6.2 Reliability
- **NFR-MVP-005**: Application must work entirely offline
- **NFR-MVP-006**: No data loss during app crashes
- **NFR-MVP-007**: Automatic local snapshots every 24 hours

---

## 3. Version 1 Requirements

### 3.1 Enhanced Editor Experience

#### 3.1.1 Rich Text Editing
- **FR-V1-001**: Users must be able to format text (bold, italic, underline)
- **FR-V1-002**: Users must be able to create lists (ordered and unordered)
- **FR-V1-003**: Users must be able to add headers and subheadings
- **FR-V1-004**: Editor must support Markdown syntax
- **FR-V1-005**: Rich text must be preserved during sync

#### 3.1.2 Media Support
- **FR-V1-006**: Users must be able to attach images to entries
- **FR-V1-007**: Users must be able to attach audio recordings
- **FR-V1-008**: Media files must be encrypted using XChaCha20-Poly1305
- **FR-V1-009**: System must generate thumbnails for images
- **FR-V1-010**: Media attachments must sync between devices

### 3.2 AI-Assisted Features

#### 3.2.1 Entry Summaries
- **FR-V1-011**: System must generate automatic summaries for long entries
- **FR-V1-012**: Users must be able to view AI-generated insights
- **FR-V1-013**: AI processing must be optional and user-controlled
- **FR-V1-014**: AI features must work with cloud API (OpenAI/Anthropic)

#### 3.2.2 Emotional Analysis
- **FR-V1-015**: System must detect sentiment in journal entries
- **FR-V1-016**: Users must be able to view emotional trends over time
- **FR-V1-017**: System must provide mood-based insights
- **FR-V1-018**: Sentiment analysis must be optional

### 3.3 Advanced Views & Analytics

#### 3.3.1 Calendar View
- **FR-V1-019**: Users must be able to view entries in a calendar format
- **FR-V1-020**: Calendar must show entry density and mood indicators
- **FR-V1-021**: Users must be able to navigate months/years

#### 3.3.2 Weekly Reflection
- **FR-V1-022**: System must generate weekly summary reports
- **FR-V1-023**: Weekly reports must include mood trends and key themes
- **FR-V1-024**: Users must be able to customize weekly reflection frequency

#### 3.3.3 Advanced Filtering
- **FR-V1-025**: Users must be able to filter entries by mood
- **FR-V1-026**: Users must be able to filter entries by date ranges
- **FR-V1-027**: Users must be able to search within specific date ranges

### 3.4 Personalization

#### 3.4.1 Themes & Customization
- **FR-V1-028**: Users must be able to select from multiple themes (light, dark, auto)
- **FR-V1-029**: Users must be able to customize font sizes
- **FR-V1-030**: Theme preferences must sync across devices

#### 3.4.2 Reminders & Goals
- **FR-V1-031**: Users must be able to set daily journaling reminders
- **FR-V1-032**: System must track journaling streaks
- **FR-V1-033**: Users must be able to set journaling goals
- **FR-V1-034**: Reminders must work with device notifications

### 3.5 Backup & Recovery

#### 3.5.1 Cloud Backup
- **FR-V1-035**: Users must be able to backup encrypted data to cloud storage
- **FR-V1-036**: Cloud backup must support Cloudflare R2 and Supabase Storage
- **FR-V1-037**: Backup process must be automatic and incremental
- **FR-V1-038**: Users must be able to restore from cloud backups

#### 3.5.2 Export Functionality
- **FR-V1-039**: Users must be able to export their journal data
- **FR-V1-040**: Export formats must include JSON, Markdown, and PDF
- **FR-V1-041**: Exported data must include all entries and media

### 3.6 Enhanced Sync

#### 3.6.1 Conflict Resolution
- **FR-V1-042**: System must handle concurrent edits gracefully
- **FR-V1-043**: Users must be able to review and resolve sync conflicts
- **FR-V1-044**: Sync history must be viewable by users

#### 3.6.2 Device Management
- **FR-V1-045**: Users must be able to register multiple devices
- **FR-V1-046**: Users must be able to revoke device access
- **FR-V1-047**: Device registration must use ECDH key exchange

---

## 4. Version 2 Requirements

### 4.1 On-Device AI Processing

#### 4.1.1 Local LLM Integration
- **FR-V2-001**: System must run AI models locally on device
- **FR-V2-002**: Local models must include Mistral 7B or Llama 3 8B (quantized)
- **FR-V2-003**: AI processing must work completely offline
- **FR-V2-004**: Local AI must provide summaries, insights, and mood analysis

#### 4.1.2 Voice Processing
- **FR-V2-005**: System must support voice-to-text using Whisper models
- **FR-V2-006**: Voice journaling must work offline
- **FR-V2-007**: Users must be able to dictate entries hands-free
- **FR-V2-008**: Voice recordings must be transcribed and stored as text

### 4.2 Advanced Analytics

#### 4.2.1 Emotional Trend Analysis
- **FR-V2-009**: System must provide detailed emotional trend analytics
- **FR-V2-010**: Users must be able to view mood correlations with tags
- **FR-V2-011**: System must identify patterns in writing behavior
- **FR-V2-012**: Analytics must include visual charts and graphs

#### 4.2.2 Life Insights
- **FR-V2-013**: System must detect life events automatically
- **FR-V2-014**: Users must be able to view life timeline visualizations
- **FR-V2-015**: System must provide personalized growth insights
- **FR-V2-016**: Users must be able to set custom tracking categories

### 4.3 Desktop Application

#### 4.3.1 Native Desktop App
- **FR-V2-017**: Tauri-based desktop application for Windows, macOS, Linux
- **FR-V2-018**: Desktop app must have native performance and memory efficiency
- **FR-V2-019**: Desktop app must support keyboard shortcuts
- **FR-V2-020**: Desktop app must integrate with system notifications

#### 4.3.2 Advanced Desktop Features
- **FR-V2-021**: Desktop app must support multiple journal windows
- **FR-V2-022**: Desktop app must have advanced export capabilities
- **FR-V2-023**: Desktop app must support local file attachments
- **FR-V2-024**: Desktop app must have system tray integration

### 4.4 Enhanced Journaling Modes

#### 4.4.1 Guided Journaling
- **FR-V2-025**: System must provide guided journaling prompts
- **FR-V2-026**: Users must be able to follow structured journaling programs
- **FR-V2-027**: Prompts must be personalized based on user history
- **FR-V2-028**: Users must be able to create custom prompt templates

#### 4.4.2 Specialized Modes
- **FR-V2-029**: System must support "One Line a Day" mode
- **FR-V2-030**: System must support gratitude journaling mode
- **FR-V2-031**: System must support meditation journaling
- **FR-V2-032**: Users must be able to switch between modes seamlessly

### 4.5 Social & Sharing Features

#### 4.5.1 Controlled Sharing
- **FR-V2-033**: Users must be able to share individual entries
- **FR-V2-034**: Shared entries must be anonymized by default
- **FR-V2-035**: Users must be able to create shareable excerpts
- **FR-V2-036**: Sharing must respect privacy settings

#### 4.5.2 Community Features (Optional)
- **FR-V2-037**: Users must be able to join anonymous writing groups
- **FR-V2-038**: Community features must be opt-in only
- **FR-V2-039**: Community data must be completely separate from private journals
- **FR-V2-040**: Users must be able to leave communities at any time

### 4.6 Advanced Integrations

#### 4.6.1 Health & Wellness
- **FR-V2-041**: System must integrate with Apple Health (iOS)
- **FR-V2-042**: System must integrate with Fitbit/Google Fit
- **FR-V2-043**: Health data must be used to correlate with journal entries
- **FR-V2-044**: Health integration must be optional and clearly disclosed

#### 4.6.2 Calendar Integration
- **FR-V2-045**: System must integrate with device calendars
- **FR-V2-046**: Calendar events must be available for journal context
- **FR-V2-047**: Users must be able to link entries to calendar events
- **FR-V2-048**: Calendar integration must respect privacy settings

---

## 5. Cross-Cutting Requirements

### 5.1 Security Requirements

#### 5.1.1 Encryption Standards
- **SEC-001**: All data at rest must use AES-256-GCM encryption
- **SEC-002**: Media files must use XChaCha20-Poly1305 encryption
- **SEC-003**: Key derivation must use Argon2id with appropriate parameters
- **SEC-004**: Device communication must use ECDH key exchange

#### 5.1.2 Privacy Protection
- **SEC-005**: Zero-knowledge architecture - server cannot access plaintext
- **SEC-006**: All telemetry must be opt-in and anonymized
- **SEC-007**: No personal data should be transmitted without explicit consent
- **SEC-008**: Audit logs must be stored locally only

### 5.2 Performance Requirements

#### 5.2.1 Response Times (All Versions)
- **PERF-001**: App startup ≤ 2 seconds
- **PERF-002**: Search results ≤ 100 ms for local databases up to 10,000 entries
- **PERF-003**: Editor input latency ≤ 16 ms
- **PERF-004**: Sync operations must not block UI

#### 5.2.2 Scalability
- **PERF-005**: System must handle 100,000+ entries without performance degradation
- **PERF-006**: Media attachments must not exceed 1GB total storage without compression
- **PERF-007**: AI processing must complete within 30 seconds for single entry

### 5.3 Usability Requirements

#### 5.3.1 Accessibility
- **USAB-001**: App must support screen readers
- **USAB-002**: App must support high contrast modes
- **USAB-003**: Text must be resizable up to 200%
- **USAB-004**: App must be navigable via keyboard

#### 5.3.2 Internationalization
- **USAB-005**: App must support multiple languages
- **USAB-006**: Date/time formats must respect locale settings
- **USAB-007**: RTL language support must be implemented
- **USAB-008**: Unicode and emoji support must be complete

### 5.4 Reliability Requirements

#### 5.4.1 Data Integrity
- **REL-001**: No data loss during app crashes or device failures
- **REL-002**: Automatic backup creation every 24 hours
- **REL-003**: Data corruption detection and recovery mechanisms
- **REL-004**: Complete data export capability at all times

#### 5.4.2 Availability
- **REL-005**: Core journaling functions must work 100% offline
- **REL-006**: Sync must be resilient to network interruptions
- **REL-007**: App must function on devices with < 1GB storage available
- **REL-008**: Graceful degradation when AI services are unavailable

### 5.5 Compatibility Requirements

#### 5.5.1 Platform Support
- **COMP-001**: iOS 14+ and Android 8+ support for mobile
- **COMP-002**: Modern browsers (Chrome 90+, Firefox 88+, Safari 14+) for web
- **COMP-003**: Windows 10+, macOS 10.15+, Ubuntu 20.04+ for desktop
- **COMP-004**: PWA installation support on compatible platforms

#### 5.5.2 Data Migration
- **COMP-005**: Users must be able to import from other journaling apps
- **COMP-006**: Data format must be backward compatible
- **COMP-007**: Migration tools must preserve all metadata
- **COMP-008**: Export formats must be industry-standard

---

## Appendix A: Requirement Traceability Matrix

| MVP Requirement | Version 1 Enhancement | Version 2 Enhancement |
|-----------------|----------------------|----------------------|
| FR-MVP-001 (Create entries) | FR-V1-001 (Rich text) | FR-V2-005 (Voice creation) |
| FR-MVP-010 (Basic mood) | FR-V1-015 (Sentiment analysis) | FR-V2-009 (Advanced analytics) |
| FR-MVP-025 (Basic sync) | FR-V1-042 (Conflict resolution) | FR-V2-040 (Community features) |
| FR-MVP-013 (Encryption) | FR-V1-008 (Media encryption) | FR-V2-001 (On-device AI) |

---

## Appendix B: Acceptance Criteria Summary

### MVP Success Criteria
- Users can write, edit, and delete journal entries offline
- All data is encrypted at rest with user-controlled keys
- Basic sync works between two devices
- App launches in under 2 seconds
- Mood tracking is functional

### Version 1 Success Criteria
- Rich text editor with formatting capabilities
- Media attachment support with encryption
- AI-powered summaries and insights
- Cloud backup and restore functionality
- Advanced views and filtering options

### Version 2 Success Criteria
- Complete offline AI processing
- Desktop application with native performance
- Advanced analytics and trend analysis
- Voice journaling capabilities
- Health and calendar integrations

---

## Document History

| Version | Date | Changes | Author |
|---------|------|---------|--------|
| 1.0 | December 2025 | Initial requirements document based on Technical Specification | Generated from Technical Specification |

---

*This requirements document is derived from the SolJournal Technical Specification v1.0 and serves as the foundation for development planning and project management.*
