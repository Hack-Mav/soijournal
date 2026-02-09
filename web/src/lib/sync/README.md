# SolJournal CRDT Sync Engine

A comprehensive CRDT (Conflict-free Replicated Data Type) sync engine for SolJournal that enables offline-first, peer-to-peer synchronization of journal entries and mood data across multiple devices.

## Architecture Overview

The sync engine is built with the following core components:

### 1. Vector Clock Service (`vector_clock.ts`)
- **Purpose**: Maintains causal relationships between operations
- **Features**:
  - Device-specific logical timestamps
  - Causal ordering comparison (before/after/concurrent)
  - Clock merging for conflict resolution
  - Device ID management

### 2. Operation Log (`operation_log.ts`)
- **Purpose**: Records all CRUD operations for sync
- **Features**:
  - Automatic operation logging for entries and moods
  - Conflict detection using vector clocks
  - Automatic conflict resolution strategies
  - Log size management and persistence

### 3. Sync Manager (`sync_manager.ts`)
- **Purpose**: Orchestrates synchronization between peers
- **Features**:
  - Peer discovery and management
  - Bidirectional sync operations
  - Event-driven architecture
  - Error handling and recovery

### 4. Metadata Tracker (`metadata_tracker.ts`)
- **Purpose**: Tracks sync state and statistics
- **Features**:
  - Last sync timestamps
  - Operation history tracking
  - Device-specific sync metrics
  - Import/export capabilities

### 5. Sync Engine (`index.ts`)
- **Purpose**: Main API and singleton management
- **Features**:
  - Unified API for all sync operations
  - Automatic device ID generation
  - Event listener management
  - State aggregation

## Key Features

### Conflict Resolution
The engine implements sophisticated conflict resolution using:
- **Vector Clocks**: Determine causal relationships between operations
- **Last Writer Wins**: For concurrent updates to the same field
- **Delete Wins**: Delete operations take precedence over updates
- **Merge Strategy**: Combines compatible changes automatically

### Offline-First Design
- All operations work offline without network connectivity
- Automatic operation queuing when offline
- Seamless sync when connectivity is restored
- No data loss during network interruptions

### Privacy & Security
- All sync data is encrypted before transmission
- Device-specific encryption keys
- No server required for P2P sync
- Audit logging for compliance

## Usage Examples

### Basic Setup
```typescript
import { getSyncEngine } from '$lib/sync';

// Initialize sync engine
const syncEngine = getSyncEngine();
await syncEngine.initialize();

// Get current sync state
const state = syncEngine.getSyncState();
console.log('Sync state:', state);
```

### Event Listening
```typescript
// Listen for sync events
syncEngine.on('sync:started', (data) => {
  console.log('Sync started with peer:', data.peerId);
});

syncEngine.on('sync:completed', (data) => {
  console.log('Sync completed:', data.operations, 'operations synced');
});

syncEngine.on('conflict:detected', (data) => {
  console.warn('Conflict detected:', data);
});
```

### Manual Sync
```typescript
// Add a peer
syncEngine.addPeer({
  id: 'peer-device-id',
  name: 'My Phone',
  lastSeen: Date.now(),
  isConnected: true,
  vectorClock: { 'peer-device-id': 1 }
});

// Sync with peer
await syncEngine.syncWithPeer('peer-device-id');
```

### Conflict Resolution
```typescript
import type { ConflictResolution } from '$lib/sync/types';

// Resolve conflicts manually
const resolution: ConflictResolution = {
  operationId: 'conflict-op-id',
  strategy: 'merge',
  resolvedData: { content: 'Merged content' },
  timestamp: Date.now()
};

await syncEngine.resolveConflict('conflict-op-id', resolution);
```

## Integration with Database

The sync engine automatically integrates with the database service to log all CRUD operations:

```typescript
// Database operations automatically create sync logs
const entry = await db.createEntry({
  content_encrypted: 'My journal entry',
  mood: 'happy'
}); // Automatically logged for sync

await db.updateEntry(entry.id, { content_encrypted: 'Updated content' }); // Logged
await db.deleteEntry(entry.id); // Logged
```

## Data Types

### CRDTOperation
```typescript
interface CRDTOperation {
  id: string;
  type: 'create' | 'update' | 'delete';
  entityType: 'entry' | 'mood';
  entityId: string;
  timestamp: number;
  vectorClock: VectorClock;
  deviceId: string;
  data?: Partial<JournalEntry | MoodEntry>;
  previousData?: Partial<JournalEntry | MoodEntry>;
}
```

### VectorClock
```typescript
interface VectorClock {
  [deviceId: string]: number;
}
```

### SyncState
```typescript
interface SyncState {
  isConnected: boolean;
  isSyncing: boolean;
  lastSyncAt?: number;
  pendingOperations: number;
  conflictedOperations: number;
}
```

## Performance Considerations

### Memory Management
- Operation log automatically trims to prevent memory leaks
- Maximum log size: 10,000 operations
- Periodic cleanup of old metadata

### Network Efficiency
- Only unsynchronized operations are transmitted
- Compressed operation payloads
- Incremental sync support

### Storage Optimization
- Minimal metadata storage
- Efficient vector clock serialization
- Background persistence

## Error Handling

The sync engine includes comprehensive error handling:

```typescript
try {
  await syncEngine.syncWithPeer('peer-id');
} catch (error) {
  if (error.message.includes('not connected')) {
    // Handle peer not connected
  } else if (error.message.includes('conflict')) {
    // Handle unresolved conflicts
  } else {
    // Handle other sync errors
  }
}
```

## Testing

The sync engine includes built-in testing utilities:

```typescript
// Create isolated test instance
const testEngine = new SyncEngine('test-device-id');

// Mock peer for testing
testEngine.addPeer({
  id: 'mock-peer',
  name: 'Test Peer',
  lastSeen: Date.now(),
  isConnected: true,
  vectorClock: { 'mock-peer': 1 }
});

// Test conflict scenarios
await testEngine.resolveConflict('test-op-id', {
  operationId: 'test-op-id',
  strategy: 'local',
  timestamp: Date.now()
});
```

## Future Enhancements

Planned improvements include:
- WebRTC P2P communication
- Cloud backup integration
- Advanced conflict resolution UI
- Real-time sync indicators
- Sync analytics dashboard

## Dependencies

- `@automerge/automerge`: CRDT implementation
- Built-in browser APIs for storage and networking
- No external server dependencies required

## Security Notes

- All operations are encrypted before logging
- Device keys are derived from user passkeys
- No plaintext data stored in operation logs
- Audit trail maintained for compliance

---

This CRDT sync engine provides a robust foundation for offline-first, multi-device synchronization while maintaining the privacy and security requirements of SolJournal.
