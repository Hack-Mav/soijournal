# Cloud Backup Implementation

## Quick Start

```typescript
import { BackupIntegration } from '$lib/components/BackupIntegration.svelte';
```

Add to your main app to enable cloud backup functionality.

## Features

- Encrypted backups to Cloudflare R2 or Supabase
- Automatic scheduling (daily/weekly/monthly)
- Manual and incremental backups
- Secure restore with integrity verification
- Backup history and management UI

## Security

- AES-256-GCM encryption
- Per-backup encryption keys
- Zero-knowledge architecture
- Digital signatures for integrity

## Setup

### Cloudflare R2
1. Create R2 bucket
2. Get API credentials
3. Configure in BackupSettings

### Supabase
1. Create storage bucket
2. Get API key
3. Configure in BackupSettings

## Usage

The BackupIntegration component provides:
- Status indicator
- Quick backup button
- Settings access
- Restore dialog

All backup operations are handled automatically through the UI.
