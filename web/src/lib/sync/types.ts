import type { JournalEntry, MoodEntry } from '$lib/types';

export interface VectorClock {
	[deviceId: string]: number;
}

export interface CRDTOperation {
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

export interface SyncMetadata {
	deviceId: string;
	vectorClock: VectorClock;
	lastSyncAt?: number;
	syncedOperations: string[];
}

export interface SyncState {
	isConnected: boolean;
	isSyncing: boolean;
	lastSyncAt?: number;
	pendingOperations: number;
	conflictedOperations: number;
}

export interface ConflictResolution {
	operationId: string;
	strategy: 'local' | 'remote' | 'merge' | 'manual';
	resolvedData?: Partial<JournalEntry | MoodEntry>;
	timestamp: number;
}

export interface SyncPeer {
	id: string;
	name: string;
	lastSeen: number;
	isConnected: boolean;
	vectorClock: VectorClock;
}

export interface SyncMessage {
	type: 'operations' | 'request' | 'response' | 'heartbeat';
	deviceId: string;
	timestamp: number;
	data?: any;
}

export interface CRDTDocument<T> {
	doc: T;
	vectorClock: VectorClock;
	lastModified: number;
	deviceId: string;
}

export interface SyncQueue {
	operations: CRDTOperation[];
	maxSize: number;
	isProcessing: boolean;
}
