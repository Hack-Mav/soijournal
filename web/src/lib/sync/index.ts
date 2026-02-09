export * from './types';
export * from './vector_clock';
export * from './operation_log';
export * from './sync_manager';
export * from './metadata_tracker';

import { SyncManager } from './sync_manager';
import { VectorClockService } from './vector_clock';
import { MetadataTracker } from './metadata_tracker';
import type { SyncState, SyncPeer, ConflictResolution } from './types';

export class SyncEngine {
	private syncManager: SyncManager;
	private metadataTracker: MetadataTracker;
	private deviceId: string;

	constructor(deviceId?: string) {
		this.deviceId = deviceId || this.generateDeviceId();
		this.syncManager = SyncManager.getInstance(this.deviceId);
		this.metadataTracker = new MetadataTracker(this.deviceId);
	}

	private generateDeviceId(): string {
		// Generate a unique device ID based on browser fingerprint
		const nav = navigator;
		const scr = screen;
		const fingerprint = [
			nav.userAgent,
			nav.language,
			scr.colorDepth,
			scr.width + 'x' + scr.height,
			new Date().getTimezoneOffset(),
			nav.hardwareConcurrency || 'unknown'
		].join('|');
		
		return btoa(fingerprint).replace(/[^a-zA-Z0-9]/g, '').substring(0, 16);
	}

	async initialize(): Promise<void> {
		console.log(`Initializing sync engine for device: ${this.deviceId}`);
		
		// Load any pending operations from storage
		await this.loadPendingOperations();
		
		// Set up event listeners
		this.setupEventListeners();
		
		console.log('Sync engine initialized successfully');
	}

	getDeviceId(): string {
		return this.deviceId;
	}

	getSyncState(): SyncState {
		return this.syncManager.getSyncState();
	}

	getSyncStatistics() {
		return this.metadataTracker.getSyncStatistics();
	}

	getSyncStatus() {
		return this.metadataTracker.getSyncStatus();
	}

	async syncWithPeer(peerId: string): Promise<void> {
		return this.syncManager.syncWithPeer(peerId);
	}

	addPeer(peer: SyncPeer): void {
		this.syncManager.addPeer(peer);
	}

	removePeer(peerId: string): void {
		this.syncManager.removePeer(peerId);
	}

	getPeers(): SyncPeer[] {
		return this.syncManager.getPeers();
	}

	async resolveConflict(operationId: string, resolution: ConflictResolution): Promise<void> {
		return this.syncManager.resolveConflict(operationId, resolution);
	}

	async clearSyncData(): Promise<void> {
		await this.syncManager.clearSyncData();
		await this.metadataTracker.resetMetadata();
	}

	exportSyncData(): string {
		return this.metadataTracker.exportMetadata();
	}

	async importSyncData(data: string): Promise<void> {
		await this.metadataTracker.importMetadata(data);
	}

	on(event: string, callback: Function): void {
		this.syncManager.on(event, callback);
	}

	off(event: string, callback: Function): void {
		this.syncManager.off(event, callback);
	}

	private async loadPendingOperations(): Promise<void> {
		// Load any pending operations from storage
		// This would be implemented with actual storage persistence
		console.log('Loading pending operations from storage');
	}

	private setupEventListeners(): void {
		// Set up event listeners for sync events
		this.syncManager.on('sync:started', (data: unknown) => {
			console.log('Sync started:', data);
		});

		this.syncManager.on('sync:completed', (data: unknown) => {
			console.log('Sync completed:', data);
		});

		this.syncManager.on('sync:error', (data: unknown) => {
			console.error('Sync error:', data);
		});

		this.syncManager.on('conflict:detected', (data: unknown) => {
			console.warn('Conflict detected:', data);
		});

		this.syncManager.on('conflict:resolved', (data: unknown) => {
			console.log('Conflict resolved:', data);
		});
	}

	// Convenience methods for accessing the sync manager
	getSyncManager(): SyncManager {
		return this.syncManager;
	}

	getMetadataTracker(): MetadataTracker {
		return this.metadataTracker;
	}

	// Static method to get vector clock service
	static getVectorClockService() {
		return VectorClockService;
	}
}

// Export a singleton instance
let syncEngineInstance: SyncEngine | null = null;

export function getSyncEngine(deviceId?: string): SyncEngine {
	if (!syncEngineInstance) {
		syncEngineInstance = new SyncEngine(deviceId);
	}
	return syncEngineInstance;
}

export function resetSyncEngine(): void {
	syncEngineInstance = null;
}
