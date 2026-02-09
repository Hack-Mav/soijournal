import type { CRDTOperation, VectorClock } from './types';
import { VectorClockService } from './vector_clock';

export class OperationLog {
	private operations: CRDTOperation[] = [];
	private maxLogSize = 10000;

	async logOperation(
		type: 'create' | 'update' | 'delete',
		entityType: 'entry' | 'mood',
		entityId: string,
		data?: Partial<any>,
		previousData?: Partial<any>,
		existingClock?: VectorClock
	): Promise<CRDTOperation> {
		const clock = existingClock 
			? VectorClockService.increment(existingClock)
			: VectorClockService.create();

		const operation: CRDTOperation = {
			id: crypto.randomUUID(),
			type,
			entityType,
			entityId,
			timestamp: Date.now(),
			vectorClock: clock,
			deviceId: VectorClockService.getDeviceId(),
			data,
			previousData
		};

		this.operations.push(operation);
		this.trimLog();
		
		return operation;
	}

	getOperations(entityId?: string, entityType?: 'entry' | 'mood'): CRDTOperation[] {
		let filtered = this.operations;
		
		if (entityId) {
			filtered = filtered.filter(op => op.entityId === entityId);
		}
		
		if (entityType) {
			filtered = filtered.filter(op => op.entityType === entityType);
		}
		
		return filtered.sort((a, b) => a.timestamp - b.timestamp);
	}

	getOperationsAfter(timestamp: number): CRDTOperation[] {
		return this.operations.filter(op => op.timestamp > timestamp);
	}

	getConflictingOperations(operation: CRDTOperation): CRDTOperation[] {
		return this.operations.filter(op => {
			if (op.id === operation.id) return false;
			if (op.entityId !== operation.entityId) return false;
			if (op.entityType !== operation.entityType) return false;
			
			const comparison = VectorClockService.compare(op.vectorClock, operation.vectorClock);
			return comparison === 'concurrent';
		});
	}

	resolveConflicts(operations: CRDTOperation[]): CRDTOperation[] {
		const resolved: CRDTOperation[] = [];
		const entityGroups = new Map<string, CRDTOperation[]>();

		// Group operations by entity
		for (const op of operations) {
			const key = `${op.entityType}:${op.entityId}`;
			if (!entityGroups.has(key)) {
				entityGroups.set(key, []);
			}
			entityGroups.get(key)!.push(op);
		}

		// Resolve conflicts within each entity group
		for (const [key, group] of entityGroups) {
			const resolvedForEntity = this.resolveEntityConflicts(group);
			resolved.push(...resolvedForEntity);
		}

		return resolved.sort((a, b) => a.timestamp - b.timestamp);
	}

	private resolveEntityConflicts(operations: CRDTOperation[]): CRDTOperation[] {
		if (operations.length <= 1) return operations;

		// Sort by vector clock to establish causal order
		const sorted = operations.sort((a, b) => {
			const comparison = VectorClockService.compare(a.vectorClock, b.vectorClock);
			if (comparison === 'before') return -1;
			if (comparison === 'after') return 1;
			// If concurrent, use timestamp as tie-breaker
			return a.timestamp - b.timestamp;
		});

		const resolved: CRDTOperation[] = [];
		let lastOp: CRDTOperation | null = null;

		for (const op of sorted) {
			if (!lastOp) {
				resolved.push(op);
				lastOp = op;
				continue;
			}

			// Handle delete operations
			if (op.type === 'delete') {
				// Remove all previous operations for this entity
				resolved.length = 0;
				resolved.push(op);
				lastOp = op;
				continue;
			}

			// Handle update vs create conflicts
			if (lastOp.type === 'delete') {
				// Skip this operation as entity was deleted
				continue;
			}

			if (op.type === 'update' && lastOp.type === 'create') {
				// Merge update with create
				const mergedOperation: CRDTOperation = { ...lastOp, ...op };
				mergedOperation.vectorClock = VectorClockService.merge(lastOp.vectorClock, op.vectorClock);
				mergedOperation.timestamp = Math.max(lastOp.timestamp, op.timestamp);
				resolved[resolved.length - 1] = mergedOperation;
				lastOp = mergedOperation;
			} else {
				resolved.push(op);
				lastOp = op;
			}
		}

		return resolved;
	}

	private trimLog(): void {
		if (this.operations.length > this.maxLogSize) {
			const excess = this.operations.length - this.maxLogSize;
			this.operations.splice(0, excess);
		}
	}

	clear(): void {
		this.operations = [];
	}

	getLogSize(): number {
		return this.operations.length;
	}

	exportLog(): string {
		return JSON.stringify(this.operations);
	}

	importLog(logData: string): void {
		try {
			this.operations = JSON.parse(logData);
			this.trimLog();
		} catch (error) {
			throw new Error('Invalid operation log data');
		}
	}
}
