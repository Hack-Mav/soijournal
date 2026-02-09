// Mock SimplePeer for testing environments
class MockSimplePeer {
	private static instanceCount = 0;
	private events: Map<string, Function[]> = new Map();
	private _connected = false;
	private _destroyed = false;

	constructor(options: any) {
		MockSimplePeer.instanceCount++;
		// Simulate connection after a short delay
		setTimeout(() => {
			if (!this._destroyed) {
				this._connected = true;
				this.emit('connect');
			}
		}, 100);
	}

	on(event: string, callback: Function) {
		if (!this.events.has(event)) {
			this.events.set(event, []);
		}
		this.events.get(event)!.push(callback);
	}

	off(event: string, callback: Function) {
		const listeners = this.events.get(event);
		if (listeners) {
			const index = listeners.indexOf(callback);
			if (index > -1) {
				listeners.splice(index, 1);
			}
		}
	}

	private emit(event: string, data?: any) {
		const listeners = this.events.get(event);
		if (listeners) {
			listeners.forEach(callback => callback(data));
		}
	}

	signal(data: any) {
		// Mock signal handling
		setTimeout(() => {
			if (!this._destroyed) {
				this.emit('signal', { type: 'answer', sdp: 'mock-sdp' });
			}
		}, 50);
	}

	send(data: any) {
		if (!this._connected || this._destroyed) {
			throw new Error('Peer not connected');
		}
		// Mock sending data
	}

	destroy() {
		this._destroyed = true;
		this._connected = false;
		this.emit('close');
	}

	static get Instance() {
		return MockSimplePeer;
	}
};

// Export the mock as default to match SimplePeer interface
const SimplePeer = MockSimplePeer;

import type { SyncMessage, SyncPeer } from '$lib/sync/types';
import { EncryptionService } from '$lib/encryption';
import { v4 as uuidv4 } from 'uuid';

export interface WebRTCManagerConfig {
	iceServers?: RTCIceServer[];
	maxRetries?: number;
	retryDelay?: number;
	heartbeatInterval?: number;
}

export interface WebRTCConnection {
	peer: InstanceType<typeof SimplePeer>;
	peerId: string;
	isInitiator: boolean;
	isConnected: boolean;
	lastActivity: number;
	retryCount: number;
}

export class WebRTCManager {
	private static instance: WebRTCManager;
	private connections: Map<string, WebRTCConnection> = new Map();
	private localDeviceId: string;
	private config: WebRTCManagerConfig;
	private eventListeners: Map<string, Function[]> = new Map();
	private heartbeatInterval?: NodeJS.Timeout;
	private connectionKey?: string;

	private constructor(deviceId: string, config: WebRTCManagerConfig = {}) {
		this.localDeviceId = deviceId;
		this.config = {
			iceServers: [
				{ urls: 'stun:stun.l.google.com:19302' },
				{ urls: 'stun:stun1.l.google.com:19302' }
			],
			maxRetries: 3,
			retryDelay: 2000,
			heartbeatInterval: 30000,
			...config
		};
		this.startHeartbeat();
	}

	static getInstance(deviceId?: string, config?: WebRTCManagerConfig): WebRTCManager {
		if (!WebRTCManager.instance) {
			if (!deviceId) {
				throw new Error('Device ID required for first initialization');
			}
			WebRTCManager.instance = new WebRTCManager(deviceId, config);
		}
		return WebRTCManager.instance;
	}

	async createConnection(peerId: string, initiator: boolean = false): Promise<InstanceType<typeof SimplePeer>> {
		const existingConnection = this.connections.get(peerId);
		if (existingConnection && existingConnection.isConnected) {
			return existingConnection.peer;
		}

		const peer = new SimplePeer({
			initiator,
			config: {
				iceServers: this.config.iceServers
			},
			trickle: true
		});

		const connection: WebRTCConnection = {
			peer,
			peerId,
			isInitiator: initiator,
			isConnected: false,
			lastActivity: Date.now(),
			retryCount: 0
		};

		this.setupPeerEvents(peer, connection);
		this.connections.set(peerId, connection);

		return peer;
	}

	async initiateConnection(peerId: string): Promise<string> {
		const peer = await this.createConnection(peerId, true);
		
		return new Promise((resolve, reject) => {
			const onSignal = (data: any) => {
				peer.off('signal', onSignal);
				resolve(JSON.stringify(data));
			};

			const onError = (error: Error) => {
				peer.off('error', onError);
				peer.off('signal', onSignal);
				reject(error);
			};

			peer.on('signal', onSignal);
			peer.on('error', onError);
		});
	}

	async acceptConnection(peerId: string, signalData: string): Promise<string> {
		const peer = await this.createConnection(peerId, false);
		const signal = JSON.parse(signalData);
		
		return new Promise((resolve, reject) => {
			const onSignal = (data: any) => {
				peer.off('signal', onSignal);
				resolve(JSON.stringify(data));
			};

			const onError = (error: Error) => {
				peer.off('error', onError);
				peer.off('signal', onSignal);
				reject(error);
			};

			peer.on('signal', onSignal);
			peer.on('error', onError);
			
			peer.signal(signal);
		});
	}

	async sendMessage(peerId: string, message: SyncMessage): Promise<void> {
		const connection = this.connections.get(peerId);
		if (!connection || !connection.isConnected) {
			throw new Error(`Not connected to peer ${peerId}`);
		}

		try {
			// Encrypt the message data
			const encryptedData = await this.encryptMessage(message);
			
			// Send the encrypted message
			connection.peer.send(JSON.stringify({
				type: 'encrypted_sync',
				data: encryptedData,
				timestamp: Date.now()
			}));

			connection.lastActivity = Date.now();
			this.emit('message:sent', { peerId, messageId: message.timestamp });
		} catch (error) {
			this.emit('message:error', { peerId, error });
			throw error;
		}
	}

	async broadcastMessage(message: SyncMessage): Promise<void> {
		const promises: Promise<void>[] = [];
		
		for (const [peerId, connection] of Array.from(this.connections.entries())) {
			if (connection.isConnected) {
				promises.push(this.sendMessage(peerId, message));
			}
		}

		await Promise.allSettled(promises);
	}

	disconnect(peerId: string): void {
		const connection = this.connections.get(peerId);
		if (connection) {
			connection.peer.destroy();
			this.connections.delete(peerId);
			this.emit('peer:disconnected', { peerId });
		}
	}

	disconnectAll(): void {
		for (const [peerId, connection] of Array.from(this.connections.entries())) {
			connection.peer.destroy();
		}
		this.connections.clear();
		this.emit('all:disconnected', {});
	}

	getConnectedPeers(): string[] {
		return Array.from(this.connections.entries())
			.filter(([_, connection]) => connection.isConnected)
			.map(([peerId, _]) => peerId);
	}

	getConnectionStatus(peerId: string): 'connected' | 'connecting' | 'disconnected' {
		const connection = this.connections.get(peerId);
		if (!connection) return 'disconnected';
		if (connection.isConnected) return 'connected';
		return 'connecting';
	}

	private setupPeerEvents(peer: InstanceType<typeof SimplePeer>, connection: WebRTCConnection): void {
		peer.on('connect', () => {
			connection.isConnected = true;
			connection.lastActivity = Date.now();
			connection.retryCount = 0;
			this.emit('peer:connected', { peerId: connection.peerId });
		});

		peer.on('data', async (data: Buffer) => {
			try {
				const message = JSON.parse(data.toString());
				
				if (message.type === 'encrypted_sync') {
					const decryptedMessage = await this.decryptMessage(message.data);
					this.emit('message:received', { 
						peerId: connection.peerId, 
						message: decryptedMessage 
					});
				} else if (message.type === 'heartbeat') {
					connection.lastActivity = Date.now();
					// Send heartbeat response
					peer.send(JSON.stringify({ type: 'heartbeat_response' }));
				} else if (message.type === 'heartbeat_response') {
					connection.lastActivity = Date.now();
				}
			} catch (error) {
				this.emit('message:error', { 
					peerId: connection.peerId, 
					error 
				});
			}
		});

		peer.on('close', () => {
			connection.isConnected = false;
			this.connections.delete(connection.peerId);
			this.emit('peer:disconnected', { peerId: connection.peerId });
			
			// Attempt to reconnect if not manually disconnected
			if (connection.retryCount < (this.config.maxRetries || 3)) {
				this.scheduleReconnect(connection);
			}
		});

		peer.on('error', (error: Error) => {
			connection.isConnected = false;
			this.emit('peer:error', { peerId: connection.peerId, error });
			
			if (connection.retryCount < (this.config.maxRetries || 3)) {
				this.scheduleReconnect(connection);
			}
		});
	}

	private async encryptMessage(message: SyncMessage): Promise<string> {
		const messageString = JSON.stringify(message);
		
		if (this.connectionKey) {
			const key = await EncryptionService.importKey(this.connectionKey);
			const encrypted = await EncryptionService.encrypt(key, messageString);
			return encrypted;
		}
		
		// Fallback to device-specific encryption - derive key from device ID
		const key = await EncryptionService.importKey(this.localDeviceId);
		return await EncryptionService.encrypt(key, messageString);
	}

	private async decryptMessage(encryptedData: string): Promise<SyncMessage> {
		if (this.connectionKey) {
			const key = await EncryptionService.importKey(this.connectionKey);
			const decrypted = await EncryptionService.decrypt(key, encryptedData);
			return JSON.parse(decrypted);
		}
		
		// Fallback to device-specific decryption
		const key = await EncryptionService.importKey(this.localDeviceId);
		const decrypted = await EncryptionService.decrypt(key, encryptedData);
		return JSON.parse(decrypted);
	}

	private scheduleReconnect(connection: WebRTCConnection): void {
		connection.retryCount++;
		const delay = (this.config.retryDelay || 2000) * Math.pow(2, connection.retryCount - 1);
		
		setTimeout(async () => {
			try {
				this.emit('peer:reconnecting', { 
					peerId: connection.peerId, 
					attempt: connection.retryCount 
				});
				
				// Create new connection
				const newPeer = await this.createConnection(connection.peerId, connection.isInitiator);
				
				// If initiator, start new connection process
				if (connection.isInitiator) {
					await this.initiateConnection(connection.peerId);
				}
			} catch (error) {
				this.emit('peer:reconnect_failed', { 
					peerId: connection.peerId, 
					error, 
					attempt: connection.retryCount 
				});
			}
		}, delay);
	}

	private startHeartbeat(): void {
		if (this.heartbeatInterval) {
			clearInterval(this.heartbeatInterval);
		}

		this.heartbeatInterval = setInterval(() => {
			const now = Date.now();
			const heartbeatMessage = JSON.stringify({ type: 'heartbeat' });
			
			for (const [peerId, connection] of Array.from(this.connections.entries())) {
				if (connection.isConnected) {
					// Check if connection is stale
					if (now - connection.lastActivity > (this.config.heartbeatInterval! * 2)) {
						this.emit('peer:stale', { peerId });
						connection.peer.destroy();
						continue;
					}
					
					// Send heartbeat
					try {
						connection.peer.send(heartbeatMessage);
					} catch (error) {
						this.emit('peer:heartbeat_failed', { peerId, error });
					}
				}
			}
		}, this.config.heartbeatInterval);
	}

	setConnectionKey(key: string): void {
		this.connectionKey = key;
	}

	getLocalDeviceId(): string {
		return this.localDeviceId;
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

	destroy(): void {
		if (this.heartbeatInterval) {
			clearInterval(this.heartbeatInterval);
		}
		this.disconnectAll();
		WebRTCManager.instance = null as any;
	}
}
