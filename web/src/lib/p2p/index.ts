import { WebRTCManager } from './webrtc_manager';
import { DeviceDiscovery } from './device_discovery';
import { SecureTransmission } from './secure_transmission';
import { SyncQueue } from './sync_queue';
import type { SyncMessage } from '$lib/sync/types';

export interface P2PConfig {
	webrtc?: {
		iceServers?: RTCIceServer[];
		maxRetries?: number;
		retryDelay?: number;
		heartbeatInterval?: number;
	};
	discovery?: {
		broadcastInterval?: number;
		discoveryTimeout?: number;
		maxDevices?: number;
		enableMulticast?: boolean;
	};
	transmission?: {
		encryptionAlgorithm?: string;
		keyExchangeAlgorithm?: string;
		signatureAlgorithm?: string;
		maxMessageSize?: number;
		compressionEnabled?: boolean;
	};
	queue?: {
		maxQueueSize?: number;
		maxRetries?: number;
		retryDelay?: number;
		retryBackoffMultiplier?: number;
		processingInterval?: number;
		batchSize?: number;
		priorityThreshold?: number;
	};
}

export class P2PManager {
	private static instance: P2PManager;
	private webrtcManager!: WebRTCManager;
	private deviceDiscovery!: DeviceDiscovery;
	private secureTransmission!: SecureTransmission;
	private syncQueue!: SyncQueue;
	private isInitialized = false;

	private constructor() {}

	static getInstance(): P2PManager {
		if (!P2PManager.instance) {
			P2PManager.instance = new P2PManager();
		}
		return P2PManager.instance;
	}

	async initialize(deviceId: string, config: P2PConfig = {}): Promise<void> {
		if (this.isInitialized) {
			return;
		}

		try {
			// Initialize WebRTC manager
			this.webrtcManager = WebRTCManager.getInstance(deviceId, config.webrtc);
			
			// Initialize device discovery
			this.deviceDiscovery = DeviceDiscovery.getInstance(this.webrtcManager, config.discovery);
			
			// Initialize secure transmission
			this.secureTransmission = SecureTransmission.getInstance(config.transmission);
			
			// Initialize sync queue
			this.syncQueue = SyncQueue.getInstance(
				this.webrtcManager,
				this.secureTransmission,
				config.queue
			);

			// Start device discovery
			this.deviceDiscovery.startDiscovery();

			// Set up event forwarding
			this.setupEventForwarding();

			this.isInitialized = true;
			console.log('P2P Manager initialized successfully');
		} catch (error) {
			console.error('Failed to initialize P2P Manager:', error);
			throw error;
		}
	}

	async sendMessage(message: SyncMessage, targetPeerId?: string): Promise<void> {
		this.ensureInitialized();
		
		try {
			// Queue the message for sending
			this.syncQueue.enqueueMessage(message, 'high', targetPeerId);
		} catch (error) {
			console.error('Failed to send message:', error);
			throw error;
		}
	}

	async broadcastMessage(message: SyncMessage): Promise<void> {
		this.ensureInitialized();
		
		try {
			// Queue the message for broadcasting to all connected peers
			this.syncQueue.enqueueMessage(message, 'medium');
		} catch (error)	{
			console.error('Failed to broadcast message:', error);
			throw error;
		}
	}

	async connectToDevice(deviceId: string): Promise<string> {
		this.ensureInitialized();
		
		try {
			return await this.deviceDiscovery.connectToDevice(deviceId);
		} catch (error) {
			console.error('Failed to connect to device:', error);
			throw error;
		}
	}

	async acceptConnection(deviceId: string, signalData: string): Promise<string> {
		this.ensureInitialized();
		
		try {
			return await this.webrtcManager.acceptConnection(deviceId, signalData);
		} catch (error) {
			console.error('Failed to accept connection:', error);
			throw error;
		}
	}

	getDiscoveredDevices() {
		this.ensureInitialized();
		return this.deviceDiscovery.getDiscoveredDevices();
	}

	getConnectedPeers() {
		this.ensureInitialized();
		return this.webrtcManager.getConnectedPeers();
	}

	getQueueStats() {
		this.ensureInitialized();
		return this.syncQueue.getStats();
	}

	getTransmissionStats() {
		this.ensureInitialized();
		return this.secureTransmission.getTransmissionStats();
	}

	getLocalDeviceId() {
		this.ensureInitialized();
		return this.webrtcManager.getLocalDeviceId();
	}

	getPublicKey() {
		this.ensureInitialized();
		return this.secureTransmission.getPublicKey();
	}

	async performKeyExchange(peerDeviceId: string, peerPublicKey: string): Promise<string> {
		this.ensureInitialized();
		
		try {
			return await this.secureTransmission.performKeyExchange(peerDeviceId, peerPublicKey);
		} catch (error) {
			console.error('Failed to perform key exchange:', error);
			throw error;
		}
	}

	async retryFailedOperations(): Promise<number> {
		this.ensureInitialized();
		return this.syncQueue.retryFailedItems();
	}

	clearQueue(filter?: {
		priority?: 'high' | 'medium' | 'low';
		type?: 'operation' | 'message';
		olderThan?: number;
	}): number {
		this.ensureInitialized();
		return this.syncQueue.clearQueue(filter);
	}

	pauseProcessing(): void {
		this.ensureInitialized();
		this.syncQueue.pauseProcessing();
	}

	resumeProcessing(): void {
		this.ensureInitialized();
		this.syncQueue.resumeProcessing();
	}

	disconnect(peerId: string): void {
		this.ensureInitialized();
		this.webrtcManager.disconnect(peerId);
	}

	disconnectAll(): void {
		this.ensureInitialized();
		this.webrtcManager.disconnectAll();
	}

	destroy(): void {
		if (!this.isInitialized) {
			return;
		}

		try {
			this.deviceDiscovery?.destroy();
			this.webrtcManager?.destroy();
			this.secureTransmission?.destroy();
			this.syncQueue?.destroy();
			
			this.isInitialized = false;
			P2PManager.instance = null as any;
		} catch (error) {
			console.error('Error during P2P Manager cleanup:', error);
		}
	}

	private setupEventForwarding(): void {
		// Forward WebRTC events
		this.webrtcManager.on('peer:connected', (data) => {
			console.log('P2P: Peer connected', data);
		});

		this.webrtcManager.on('peer:disconnected', (data) => {
			console.log('P2P: Peer disconnected', data);
		});

		this.webrtcManager.on('message:received', (data) => {
			console.log('P2P: Message received', data);
		});

		// Forward device discovery events
		this.deviceDiscovery.on('device:discovered', (data) => {
			console.log('P2P: Device discovered', data);
		});

		this.deviceDiscovery.on('device:connected', (data) => {
			console.log('P2P: Device connected', data);
		});

		// Forward sync queue events
		this.syncQueue.on('item:failed', (data) => {
			console.warn('P2P: Queue item failed', data);
		});

		this.syncQueue.on('batch:processed', (data) => {
			console.log('P2P: Batch processed', data);
		});
	}

	private ensureInitialized(): void {
		if (!this.isInitialized) {
			throw new Error('P2P Manager not initialized. Call initialize() first.');
		}
	}

	// Event listener methods
	on(event: string, callback: (data: unknown) => void): void {
		this.ensureInitialized();
		
		// Forward to appropriate component
		if (event.startsWith('webrtc:')) {
			this.webrtcManager.on(event.replace('webrtc:', ''), callback);
		} else if (event.startsWith('discovery:')) {
			this.deviceDiscovery.on(event.replace('discovery:', ''), callback);
		} else if (event.startsWith('queue:')) {
			this.syncQueue.on(event.replace('queue:', ''), callback);
		} else if (event.startsWith('transmission:')) {
			this.secureTransmission.on(event.replace('transmission:', ''), callback);
		}
	}

	off(event: string, callback: (data: unknown) => void): void {
		this.ensureInitialized();
		
		// Forward to appropriate component
		if (event.startsWith('webrtc:')) {
			this.webrtcManager.off(event.replace('webrtc:', ''), callback);
		} else if (event.startsWith('discovery:')) {
			this.deviceDiscovery.off(event.replace('discovery:', ''), callback);
		} else if (event.startsWith('queue:')) {
			this.syncQueue.off(event.replace('queue:', ''), callback);
		} else if (event.startsWith('transmission:')) {
			this.secureTransmission.off(event.replace('transmission:', ''), callback);
		}
	}
}

// Export individual components for advanced usage
export { WebRTCManager, DeviceDiscovery, SecureTransmission, SyncQueue };
export type { WebRTCManagerConfig } from './webrtc_manager';
export type { DiscoveredDevice } from './device_discovery';
export type { EncryptedMessage } from './secure_transmission';
export type { QueueItem } from './sync_queue';
