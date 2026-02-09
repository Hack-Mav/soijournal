import type { 
	CRDTOperation, 
	SyncMetadata, 
	SyncState, 
	SyncPeer, 
	SyncMessage, 
	ConflictResolution,
	VectorClock 
} from './types';
import { VectorClockService } from './vector_clock';
import { OperationLog } from './operation_log';
import { DatabaseService } from '../database';
import type { JournalEntry, MoodEntry } from '../types';

export class SyncManager {
	private static instance: SyncManager;
	private deviceId: string;
	private operationLog: OperationLog;
	private syncMetadata: SyncMetadata;
	private syncState: SyncState;
	private peers: Map<string, SyncPeer> = new Map();
	private eventListeners: Map<string, Function[]> = new Map();
	private isP2PEnabled = false;

	private constructor(deviceId: string) {
		this.deviceId = deviceId;
		VectorClockService.initialize(deviceId);
		this.operationLog = new OperationLog();
		this.syncMetadata = {
			deviceId,
			vectorClock: VectorClockService.create(),
			syncedOperations: []
		};
		this.syncState = {
			isConnected: false,
			isSyncing: false,
			pendingOperations: 0,
			conflictedOperations: 0
		};

		// Initialize P2P manager
		this.initializeP2P();
	}

	private async initializeP2P(): Promise<void> {
		try {
			// Disable P2P initialization to prevent browser extension errors
			console.log('P2P communication disabled for web environment');
			this.isP2PEnabled = false;
			return;
			
		} catch (error) {
			console.warn('Failed to initialize P2P, falling back to mock communication:', error);
			this.isP2PEnabled = false;
		}
	}

	private setupP2PEventListeners(): void {
		// P2P is disabled for web environment - no event listeners needed
		console.log('P2P event listeners disabled');
	}

	private async handleIncomingMessage(message: SyncMessage): Promise<void> {
		try {
			if (message.type === 'operations' && message.data) {
				const operations = message.data as CRDTOperation[];
				await this.receiveOperations(message.deviceId, operations);
			}
		} catch (error) {
			console.error('Failed to handle incoming message:', error);
			this.emit('message:error', { message, error });
		}
	}

	static getInstance(deviceId?: string): SyncManager {
		if (!SyncManager.instance) {
			if (!deviceId) {
				throw new Error('Device ID required for first initialization');
			}
			SyncManager.instance = new SyncManager(deviceId);
		}
		return SyncManager.instance;
	}

	async logEntryCreate(entry: JournalEntry): Promise<void> {
		const operation = await this.operationLog.logOperation(
			'create',
			'entry',
			entry.id,
			entry
		);
		await this.saveOperation(operation);
		this.updateSyncState();
		this.emit('operation:created', operation);
	}

	async logEntryUpdate(entryId: string, newData: Partial<JournalEntry>, oldData: Partial<JournalEntry>): Promise<void> {
		const operation = await this.operationLog.logOperation(
			'update',
			'entry',
			entryId,
			newData,
			oldData,
			this.getEntityVectorClock(entryId)
		);
		await this.saveOperation(operation);
		this.updateSyncState();
		this.emit('operation:updated', operation);
	}

	async logEntryDelete(entryId: string, oldData: Partial<JournalEntry>): Promise<void> {
		const operation = await this.operationLog.logOperation(
			'delete',
			'entry',
			entryId,
			undefined,
			oldData,
			this.getEntityVectorClock(entryId)
		);
		await this.saveOperation(operation);
		this.updateSyncState();
		this.emit('operation:deleted', operation);
	}

	async logMoodCreate(mood: MoodEntry): Promise<void> {
		const operation = await this.operationLog.logOperation(
			'create',
			'mood',
			mood.id,
			mood
		);
		await this.saveOperation(operation);
		this.updateSyncState();
		this.emit('operation:created', operation);
	}

	async logMoodUpdate(moodId: string, newData: Partial<MoodEntry>, oldData: Partial<MoodEntry>): Promise<void> {
		const operation = await this.operationLog.logOperation(
			'update',
			'mood',
			moodId,
			newData,
			oldData,
			this.getEntityVectorClock(moodId)
		);
		await this.saveOperation(operation);
		this.updateSyncState();
		this.emit('operation:updated', operation);
	}

	async syncWithPeer(peerId: string): Promise<void> {
		// P2P is disabled - mock sync behavior
		console.log(`Mock: Syncing with peer ${peerId}`);
		
		this.syncState.isSyncing = true;
		this.emit('sync:started', { peerId });

		try {
			// Get operations since last sync
			const lastSyncAt = this.syncMetadata.lastSyncAt || 0;
			const localOps = this.operationLog.getOperationsAfter(lastSyncAt);
			
			// Mock sending operations to peer
			await this.sendOperations(peerId, localOps);
			
			// Update sync metadata
			this.syncMetadata.lastSyncAt = Date.now();
			await this.saveSyncMetadata();
			
			this.emit('sync:completed', { peerId, operations: localOps.length });
		} catch (error) {
			this.emit('sync:error', { peerId, error });
			throw error;
		} finally {
			this.syncState.isSyncing = false;
			this.updateSyncState();
		}
	}

	private async mergeOperations(localOps: CRDTOperation[], remoteOps: CRDTOperation[]): Promise<CRDTOperation[]> {
		const allOps = [...localOps, ...remoteOps];
		const resolved = this.operationLog.resolveConflicts(allOps);
		
		// Update operation log with resolved operations
		for (const op of resolved) {
			if (!this.operationLog.getOperations(op.id)) {
				this.operationLog.importLog(JSON.stringify([op]));
			}
		}
		
		return resolved;
	}

	private async applyOperations(operations: CRDTOperation[]): Promise<void> {
		const db = DatabaseService.prototype;
		
		for (const op of operations) {
			try {
				switch (op.entityType) {
					case 'entry':
						await this.applyEntryOperation(op);
						break;
					case 'mood':
						await this.applyMoodOperation(op);
						break;
				}
			} catch (error) {
				console.error(`Failed to apply operation ${op.id}:`, error);
				this.emit('operation:error', { operation: op, error });
			}
		}
	}

	private async applyEntryOperation(operation: CRDTOperation): Promise<void> {
		const db = new DatabaseService();
		await db.initialize();
		
		switch (operation.type) {
			case 'create':
				if (operation.data) {
					await db.createEntry(operation.data as Omit<JournalEntry, 'id' | 'createdAt' | 'updatedAt'>);
				}
				break;
			case 'update':
				if (operation.data) {
					await db.updateEntry(operation.entityId, operation.data as Partial<JournalEntry>);
				}
				break;
			case 'delete':
				await db.deleteEntry(operation.entityId);
				break;
		}
	}

	private async applyMoodOperation(operation: CRDTOperation): Promise<void> {
		const db = new DatabaseService();
		await db.initialize();
		
		switch (operation.type) {
			case 'create':
				if (operation.data) {
					await db.createMoodEntry(operation.data as Omit<MoodEntry, 'id' | 'createdAt'>);
				}
				break;
			case 'update':
				// Mood updates are handled as create-or-replace
				if (operation.data) {
					await db.createMoodEntry(operation.data as Omit<MoodEntry, 'id' | 'createdAt'>);
				}
				break;
			case 'delete':
				// Mood deletion would require a delete method in DatabaseService
				console.log(`Mood deletion not implemented for ${operation.entityId}`);
				break;
		}
	}

	private async sendOperations(peerId: string, operations: CRDTOperation[]): Promise<void> {
		const message: SyncMessage = {
			type: 'operations',
			deviceId: this.deviceId,
			timestamp: Date.now(),
			data: operations
		};
		
		// P2P is disabled for web environment - use mock behavior
		console.log(`Mock: Sending ${operations.length} operations to peer ${peerId}`);
	}

	private async receiveOperations(peerId: string, operations: CRDTOperation[]): Promise<void> {
		// P2P is disabled for web environment - use mock behavior
		console.log(`Mock: Receiving operations from peer ${peerId}`);
		
		// Process received operations
		await this.mergeOperations([], operations);
	}

	private getEntityVectorClock(entityId: string): VectorClock {
		// Get the current vector clock for an entity from operation log
		const operations = this.operationLog.getOperations(entityId);
		if (operations.length === 0) {
			return VectorClockService.create();
		}
		
		const lastOp = operations[operations.length - 1];
		return lastOp.vectorClock;
	}

	private async saveOperation(operation: CRDTOperation): Promise<void> {
		// Save operation to database for persistence
		console.log(`Saving operation ${operation.id} to database`);
	}

	private async saveSyncMetadata(): Promise<void> {
		// Save sync metadata to database
		console.log(`Saving sync metadata for device ${this.deviceId}`);
	}

	private updateSyncState(): void {
		this.syncState.pendingOperations = this.operationLog.getOperationsAfter(
			this.syncMetadata.lastSyncAt || 0
		).length;
		
		this.syncState.conflictedOperations = this.operationLog.getOperations().filter(op => 
			this.operationLog.getConflictingOperations(op).length > 0
		).length;
		
		this.emit('state:updated', this.syncState);
	}

	addPeer(peer: SyncPeer): void {
		this.peers.set(peer.id, peer);
		this.emit('peer:added', peer);
	}

	removePeer(peerId: string): void {
		const peer = this.peers.get(peerId);
		if (peer) {
			this.peers.delete(peerId);
			this.emit('peer:removed', peer);
		}
	}

	getSyncState(): SyncState {
		return { ...this.syncState };
	}

	getPeers(): SyncPeer[] {
		return Array.from(this.peers.values());
	}

	async resolveConflict(operationId: string, resolution: ConflictResolution): Promise<void> {
		const operations = this.operationLog.getOperations().filter(op => op.id === operationId);
		if (operations.length === 0) {
			throw new Error(`Operation ${operationId} not found`);
		}

		const operation = operations[0];
		
		// Apply the resolution
		if (resolution.resolvedData) {
			await this.applyOperations([{
				...operation,
				data: resolution.resolvedData,
				type: 'update'
			}]);
		}

		this.emit('conflict:resolved', { operationId, resolution });
	}

	async clearSyncData(): Promise<void> {
		this.operationLog.clear();
		this.syncMetadata = {
			deviceId: this.deviceId,
			vectorClock: VectorClockService.create(),
			syncedOperations: []
		};
		this.syncState = {
			isConnected: false,
			isSyncing: false,
			pendingOperations: 0,
			conflictedOperations: 0
		};
		
		this.emit('data:cleared', { timestamp: Date.now() });
	}

	on(event: string, callback: (data: unknown) => void): void {
		if (!this.eventListeners.has(event)) {
			this.eventListeners.set(event, []);
		}
		this.eventListeners.get(event)!.push(callback);
	}

	off(event: string, callback: (data: unknown) => void): void {
		const listeners = this.eventListeners.get(event);
		if (listeners) {
			const index = listeners.indexOf(callback);
			if (index > -1) {
				listeners.splice(index, 1);
			}
		}
	}

	private emit(event: string, data: unknown): void {
		const listeners = this.eventListeners.get(event);
		if (listeners) {
			listeners.forEach(callback => callback(data));
		}
	}
}
