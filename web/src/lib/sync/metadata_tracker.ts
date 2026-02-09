import type { SyncMetadata, VectorClock, CRDTOperation } from './types';
import { VectorClockService } from './vector_clock';

export class MetadataTracker {
	private metadata: SyncMetadata;
	private storageKey = 'soljournal_sync_metadata';

	constructor(deviceId: string) {
		this.metadata = this.loadMetadata(deviceId);
	}

	private loadMetadata(deviceId: string): SyncMetadata {
		try {
			const stored = localStorage.getItem(this.storageKey);
			if (stored) {
				const parsed = JSON.parse(stored);
				if (parsed.deviceId === deviceId) {
					return {
						deviceId: parsed.deviceId,
						vectorClock: parsed.vectorClock || VectorClockService.create(),
						lastSyncAt: parsed.lastSyncAt,
						syncedOperations: parsed.syncedOperations || []
					};
				}
			}
		} catch (error) {
			console.warn('Failed to load sync metadata:', error);
		}

		// Create new metadata if none exists or invalid
		return {
			deviceId,
			vectorClock: VectorClockService.create(),
			syncedOperations: []
		};
	}

	async saveMetadata(): Promise<void> {
		try {
			localStorage.setItem(this.storageKey, JSON.stringify(this.metadata));
		} catch (error) {
			console.error('Failed to save sync metadata:', error);
			throw new Error('Failed to persist sync metadata');
		}
	}

	getMetadata(): SyncMetadata {
		return { ...this.metadata };
	}

	updateVectorClock(newClock: VectorClock): void {
		this.metadata.vectorClock = VectorClockService.merge(this.metadata.vectorClock, newClock);
	}

	updateLastSync(timestamp?: number): void {
		this.metadata.lastSyncAt = timestamp || Date.now();
	}

	addSyncedOperation(operationId: string): void {
		if (!this.metadata.syncedOperations.includes(operationId)) {
			this.metadata.syncedOperations.push(operationId);
			
			// Trim synced operations list to prevent unlimited growth
			if (this.metadata.syncedOperations.length > 10000) {
				const excess = this.metadata.syncedOperations.length - 10000;
				this.metadata.syncedOperations.splice(0, excess);
			}
		}
	}

	removeSyncedOperation(operationId: string): void {
		const index = this.metadata.syncedOperations.indexOf(operationId);
		if (index > -1) {
			this.metadata.syncedOperations.splice(index, 1);
		}
	}

	isOperationSynced(operationId: string): boolean {
		return this.metadata.syncedOperations.includes(operationId);
	}

	getUnsyncedOperations(operations: CRDTOperation[]): CRDTOperation[] {
		return operations.filter(op => !this.isOperationSynced(op.id));
	}

	markOperationsSynced(operations: CRDTOperation[]): void {
		for (const op of operations) {
			this.addSyncedOperation(op.id);
		}
	}

	getSyncStatus(): {
		lastSyncAt?: number;
		syncedOperationCount: number;
		vectorClockSize: number;
		deviceId: string;
	} {
		return {
			lastSyncAt: this.metadata.lastSyncAt,
			syncedOperationCount: this.metadata.syncedOperations.length,
			vectorClockSize: Object.keys(this.metadata.vectorClock).length,
			deviceId: this.metadata.deviceId
		};
	}

	async resetMetadata(): Promise<void> {
		this.metadata = {
			deviceId: this.metadata.deviceId,
			vectorClock: VectorClockService.create(),
			syncedOperations: []
		};
		await this.saveMetadata();
	}

	exportMetadata(): string {
		return JSON.stringify(this.metadata, null, 2);
	}

	async importMetadata(metadataJson: string): Promise<void> {
		try {
			const imported = JSON.parse(metadataJson);
			
			// Validate imported metadata
			if (!imported.deviceId || !imported.vectorClock) {
				throw new Error('Invalid metadata format');
			}
			
			if (!VectorClockService.validate(imported.vectorClock)) {
				throw new Error('Invalid vector clock in metadata');
			}
			
			this.metadata = {
				deviceId: imported.deviceId,
				vectorClock: imported.vectorClock,
				lastSyncAt: imported.lastSyncAt,
				syncedOperations: Array.isArray(imported.syncedOperations) 
					? imported.syncedOperations 
					: []
			};
			
			await this.saveMetadata();
		} catch (error) {
			throw new Error(`Failed to import metadata: ${error}`);
		}
	}

	mergeWithRemote(remoteMetadata: SyncMetadata): SyncMetadata {
		const merged: SyncMetadata = {
			deviceId: this.metadata.deviceId,
			vectorClock: VectorClockService.merge(this.metadata.vectorClock, remoteMetadata.vectorClock),
			lastSyncAt: Math.max(this.metadata.lastSyncAt || 0, remoteMetadata.lastSyncAt || 0),
			syncedOperations: [...new Set([
				...this.metadata.syncedOperations,
				...remoteMetadata.syncedOperations
			])]
		};

		this.metadata = merged;
		return merged;
	}

	getDeviceSyncHistory(deviceId: string): {
		deviceId: string;
		lastSeen: number;
		operationCount: number;
	} {
		const deviceOps = this.metadata.syncedOperations.filter(opId => 
			opId.includes(deviceId)
		);

		return {
			deviceId,
			lastSeen: this.metadata.lastSyncAt || 0,
			operationCount: deviceOps.length
		};
	}

	cleanupOldOperations(olderThan: number): void {
		const cutoff = Date.now() - olderThan;
		const originalCount = this.metadata.syncedOperations.length;
		
		// This is a simplified cleanup - in practice, you'd need more sophisticated
		// tracking to know which operations are old enough to remove
		this.metadata.syncedOperations = this.metadata.syncedOperations.filter(opId => {
			// For now, keep all operations as we don't have timestamps per operation
			// In a full implementation, you'd store operation timestamps
			return true;
		});

		const removed = originalCount - this.metadata.syncedOperations.length;
		if (removed > 0) {
			console.log(`Cleaned up ${removed} old sync operations`);
		}
	}

	getSyncStatistics(): {
		totalOperations: number;
		uniqueDevices: number;
		averageOperationsPerDevice: number;
		syncAge: number;
	} {
		const deviceCounts = new Map<string, number>();
		
		for (const opId of this.metadata.syncedOperations) {
			// Extract device ID from operation ID (simplified)
			const deviceId = opId.split('-')[0] || 'unknown';
			deviceCounts.set(deviceId, (deviceCounts.get(deviceId) || 0) + 1);
		}

		const totalOperations = this.metadata.syncedOperations.length;
		const uniqueDevices = deviceCounts.size;
		const averageOperationsPerDevice = uniqueDevices > 0 ? totalOperations / uniqueDevices : 0;
		const syncAge = this.metadata.lastSyncAt ? Date.now() - this.metadata.lastSyncAt : 0;

		return {
			totalOperations,
			uniqueDevices,
			averageOperationsPerDevice,
			syncAge
		};
	}
}
