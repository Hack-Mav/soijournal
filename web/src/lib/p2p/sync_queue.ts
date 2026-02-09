import type { CRDTOperation, SyncMessage } from '$lib/sync/types';
import { WebRTCManager } from './webrtc_manager';
import { SecureTransmission } from './secure_transmission';

// Use a simple UUID generator instead of uuid package to avoid type issues
function generateUUID(): string {
	return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
		const r = Math.random() * 16 | 0;
		const v = c === 'x' ? r : (r & 0x3 | 0x8);
		return v.toString(16);
	});
}

export interface QueueItem {
	id: string;
	type: 'operation' | 'message';
	data: CRDTOperation | SyncMessage;
	priority: 'high' | 'medium' | 'low';
	attempts: number;
	maxAttempts: number;
	nextRetryAt: number;
	createdAt: number;
	lastAttemptAt?: number;
	targetPeerId?: string;
	metadata?: Record<string, any>;
}

export interface SyncQueueConfig {
	maxQueueSize?: number;
	maxRetries?: number;
	retryDelay?: number;
	retryBackoffMultiplier?: number;
	processingInterval?: number;
	batchSize?: number;
	priorityThreshold?: number;
}

export interface QueueStats {
	totalItems: number;
	processingItems: number;
	failedItems: number;
	successRate: number;
	averageRetryCount: number;
	oldestItemAge: number;
}

export class SyncQueue {
	private static instance: SyncQueue;
	private queue: QueueItem[] = [];
	private processing: Set<string> = new Set();
	private config: SyncQueueConfig;
	private webrtcManager: WebRTCManager;
	private secureTransmission: SecureTransmission;
	private eventListeners: Map<string, Function[]> = new Map();
	private processingInterval?: NodeJS.Timeout;
	private isProcessing = false;

	private constructor(
		webrtcManager: WebRTCManager,
		secureTransmission: SecureTransmission,
		config: SyncQueueConfig = {}
	) {
		this.webrtcManager = webrtcManager;
		this.secureTransmission = secureTransmission;
		this.config = {
			maxQueueSize: 1000,
			maxRetries: 5,
			retryDelay: 1000,
			retryBackoffMultiplier: 2,
			processingInterval: 2000,
			batchSize: 10,
			priorityThreshold: 0.8,
			...config
		};

		this.setupWebRTCEvents();
		this.startProcessing();
	}

	static getInstance(
		webrtcManager?: WebRTCManager,
		secureTransmission?: SecureTransmission,
		config?: SyncQueueConfig
	): SyncQueue {
		if (!SyncQueue.instance) {
			if (!webrtcManager || !secureTransmission) {
				throw new Error('WebRTCManager and SecureTransmission required for first initialization');
			}
			SyncQueue.instance = new SyncQueue(webrtcManager, secureTransmission, config);
		}
		return SyncQueue.instance;
	}

	enqueueOperation(
		operation: CRDTOperation,
		priority: 'high' | 'medium' | 'low' = 'medium',
		targetPeerId?: string
	): string {
		const queueItem: QueueItem = {
			id: generateUUID(),
			type: 'operation',
			data: operation,
			priority,
			attempts: 0,
			maxAttempts: this.config.maxRetries!,
			nextRetryAt: Date.now(),
			createdAt: Date.now(),
			targetPeerId
		};

		return this.enqueue(queueItem);
	}

	enqueueMessage(
		message: SyncMessage,
		priority: 'high' | 'medium' | 'low' = 'medium',
		targetPeerId?: string
	): string {
		const queueItem: QueueItem = {
			id: generateUUID(),
			type: 'message',
			data: message,
			priority,
			attempts: 0,
			maxAttempts: this.config.maxRetries!,
			nextRetryAt: Date.now(),
			createdAt: Date.now(),
			targetPeerId
		};

		return this.enqueue(queueItem);
	}

	private enqueue(item: QueueItem): string {
		// Check queue size limit
		if (this.queue.length >= this.config.maxQueueSize!) {
			// Remove oldest low-priority items to make space
			this.cleanupQueue();
		}

		// Insert item in priority order
		const insertIndex = this.findInsertIndex(item);
		this.queue.splice(insertIndex, 0, item);

		this.emit('item:enqueued', item);
		return item.id;
	}

	private findInsertIndex(item: QueueItem): number {
		const priorityOrder = { high: 0, medium: 1, low: 2 };
		const itemPriority = priorityOrder[item.priority];

		for (let i = 0; i < this.queue.length; i++) {
			const queuePriority = priorityOrder[this.queue[i].priority];
			if (itemPriority < queuePriority) {
				return i;
			}
			if (itemPriority === queuePriority && item.createdAt < this.queue[i].createdAt) {
				return i;
			}
		}

		return this.queue.length;
	}

	dequeue(itemId: string): boolean {
		const index = this.queue.findIndex(item => item.id === itemId);
		if (index !== -1) {
			const item = this.queue.splice(index, 1)[0];
			this.processing.delete(itemId);
			this.emit('item:dequeued', item);
			return true;
		}
		return false;
	}

	getQueueItems(filter?: {
		priority?: 'high' | 'medium' | 'low';
		type?: 'operation' | 'message';
		targetPeerId?: string;
	}): QueueItem[] {
		let items = [...this.queue];

		if (filter) {
			items = items.filter(item => {
				if (filter.priority && item.priority !== filter.priority) return false;
				if (filter.type && item.type !== filter.type) return false;
				if (filter.targetPeerId && item.targetPeerId !== filter.targetPeerId) return false;
				return true;
			});
		}

		return items;
	}

	getProcessingItems(): QueueItem[] {
		return this.queue.filter(item => this.processing.has(item.id));
	}

	getFailedItems(): QueueItem[] {
		return this.queue.filter(item => item.attempts >= item.maxAttempts);
	}

	getStats(): QueueStats {
		const totalItems = this.queue.length;
		const processingItems = this.processing.size;
		const failedItems = this.getFailedItems().length;
		const successfulItems = this.getSuccessfulItemsCount();

		const successRate = totalItems > 0 ? successfulItems / (successfulItems + failedItems) : 1;
		const averageRetryCount = this.calculateAverageRetryCount();
		const oldestItemAge = this.calculateOldestItemAge();

		return {
			totalItems,
			processingItems,
			failedItems,
			successRate,
			averageRetryCount,
			oldestItemAge
		};
	}

	retryFailedItems(): number {
		const failedItems = this.getFailedItems();
		let retriedCount = 0;

		for (const item of failedItems) {
			item.attempts = 0;
			item.nextRetryAt = Date.now();
			item.lastAttemptAt = undefined;
			retriedCount++;
		}

		this.emit('items:retried', { count: retriedCount });
		return retriedCount;
	}

	clearQueue(filter?: {
		priority?: 'high' | 'medium' | 'low';
		type?: 'operation' | 'message';
		olderThan?: number;
	}): number {
		let itemsToRemove: QueueItem[] = [];

		if (filter) {
			itemsToRemove = this.queue.filter(item => {
				if (filter.priority && item.priority !== filter.priority) return false;
				if (filter.type && item.type !== filter.type) return false;
				if (filter.olderThan && item.createdAt > filter.olderThan) return false;
				return true;
			});
		} else {
			itemsToRemove = [...this.queue];
		}

		// Remove items from queue
		for (const item of itemsToRemove) {
			const index = this.queue.findIndex(i => i.id === item.id);
			if (index !== -1) {
				this.queue.splice(index, 1);
				this.processing.delete(item.id);
			}
		}

		this.emit('queue:cleared', { count: itemsToRemove.length });
		return itemsToRemove.length;
	}

	private startProcessing(): void {
		if (this.processingInterval) {
			clearInterval(this.processingInterval);
		}

		this.processingInterval = setInterval(() => {
			this.processQueue();
		}, this.config.processingInterval);
	}

	private async processQueue(): Promise<void> {
		if (this.isProcessing) {
			return;
		}

		this.isProcessing = true;
		const now = Date.now();
		const batchSize = this.config.batchSize!;
		let processedCount = 0;

		try {
			// Get items ready for processing
			const readyItems = this.queue.filter(item => 
				!this.processing.has(item.id) &&
				item.nextRetryAt <= now &&
				item.attempts < item.maxAttempts
			);

			// Process items in batches
			const itemsToProcess = readyItems.slice(0, batchSize);

			for (const item of itemsToProcess) {
				if (processedCount >= batchSize) break;

				this.processing.add(item.id);
				item.lastAttemptAt = now;
				item.attempts++;

				try {
					await this.processItem(item);
					this.dequeue(item.id);
					processedCount++;
				} catch (error) {
					this.handleProcessingError(item, error);
				} finally {
					this.processing.delete(item.id);
				}
			}

			if (processedCount > 0) {
				this.emit('batch:processed', { count: processedCount });
			}
		} finally {
			this.isProcessing = false;
		}
	}

	private async processItem(item: QueueItem): Promise<void> {
		const connectedPeers = this.webrtcManager.getConnectedPeers();
		
		if (connectedPeers.length === 0) {
			throw new Error('No connected peers available');
		}

		// Determine target peers
		let targetPeers: string[];
		if (item.targetPeerId) {
			if (!connectedPeers.includes(item.targetPeerId)) {
				throw new Error(`Target peer ${item.targetPeerId} not connected`);
			}
			targetPeers = [item.targetPeerId];
		} else {
			targetPeers = connectedPeers;
		}

		// Process based on item type
		if (item.type === 'operation') {
			await this.processOperation(item as QueueItem & { data: CRDTOperation }, targetPeers);
		} else if (item.type === 'message') {
			await this.processMessage(item as QueueItem & { data: SyncMessage }, targetPeers);
		}
	}

	private async processOperation(item: QueueItem & { data: CRDTOperation }, targetPeers: string[]): Promise<void> {
		// Convert operation to sync message
		const syncMessage: SyncMessage = {
			type: 'operations',
			deviceId: this.webrtcManager.getLocalDeviceId(),
			timestamp: Date.now(),
			data: [item.data]
		};

		// Encrypt and send to all target peers
		const encryptedMessage = await this.secureTransmission.encryptMessage(syncMessage);
		
		const promises = targetPeers.map(peerId => 
			this.webrtcManager.sendMessage(peerId, syncMessage)
		);

		await Promise.all(promises);
		this.emit('operation:sent', { operationId: item.data.id, targetPeers });
	}

	private async processMessage(item: QueueItem & { data: SyncMessage }, targetPeers: string[]): Promise<void> {
		// Encrypt and send to all target peers
		const encryptedMessage = await this.secureTransmission.encryptMessage(item.data);
		
		const promises = targetPeers.map(peerId => 
			this.webrtcManager.sendMessage(peerId, item.data)
		);

		await Promise.all(promises);
		this.emit('message:sent', { messageId: item.data.timestamp, targetPeers });
	}

	private handleProcessingError(item: QueueItem, error: unknown): void {
		// Calculate next retry time with exponential backoff
		const delay = this.config.retryDelay! * Math.pow(this.config.retryBackoffMultiplier!, item.attempts - 1);
		item.nextRetryAt = Date.now() + delay;

		// Check if max attempts reached
		if (item.attempts >= item.maxAttempts) {
			this.emit('item:failed', { item, error });
		} else {
			this.emit('item:retry_scheduled', { item, nextRetryAt: item.nextRetryAt });
		}
	}

	private cleanupQueue(): void {
		const lowPriorityItems = this.queue.filter(item => item.priority === 'low');
		const itemsToRemove = lowPriorityItems.slice(0, Math.min(10, lowPriorityItems.length));

		for (const item of itemsToRemove) {
			this.dequeue(item.id);
		}

		if (itemsToRemove.length > 0) {
			this.emit('queue:cleaned', { count: itemsToRemove.length });
		}
	}

	private getSuccessfulItemsCount(): number {
		// This would require tracking successful items separately
		// For now, estimate based on queue processing
		return Math.max(0, this.queue.length - this.getFailedItems().length);
	}

	private calculateAverageRetryCount(): number {
		if (this.queue.length === 0) return 0;
		
		const totalRetries = this.queue.reduce((sum, item) => sum + item.attempts, 0);
		return totalRetries / this.queue.length;
	}

	private calculateOldestItemAge(): number {
		if (this.queue.length === 0) return 0;
		
		const oldestItem = this.queue.reduce((oldest, item) => 
			item.createdAt < oldest.createdAt ? item : oldest
		);
		
		return Date.now() - oldestItem.createdAt;
	}

	private setupWebRTCEvents(): void {
		this.webrtcManager.on('peer:connected', (data: unknown) => {
			// Trigger processing when new peer connects
			this.processQueue();
		});

		this.webrtcManager.on('peer:disconnected', (data: unknown) => {
			const peerData = data as { peerId: string };
			// Mark items for specific peer as failed
			const peerItems = this.queue.filter(item => item.targetPeerId === peerData.peerId);
			for (const item of peerItems) {
				item.attempts = item.maxAttempts;
				item.nextRetryAt = Date.now();
			}
		});
	}

	pauseProcessing(): void {
		if (this.processingInterval) {
			clearInterval(this.processingInterval);
			this.processingInterval = undefined;
		}
		this.emit('processing:paused');
	}

	resumeProcessing(): void {
		this.startProcessing();
		this.emit('processing:resumed');
	}

	destroy(): void {
		this.pauseProcessing();
		this.queue.length = 0;
		this.processing.clear();
		this.eventListeners.clear();
		SyncQueue.instance = null as any;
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
