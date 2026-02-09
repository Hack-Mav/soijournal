import { WebRTCManager } from './webrtc_manager';
import { v4 as uuidv4 } from 'uuid';

export interface DiscoveredDevice {
	id: string;
	name: string;
	type: 'web' | 'mobile' | 'desktop';
	lastSeen: number;
	signalData?: string;
	isOnline: boolean;
	metadata?: {
		version: string;
		platform: string;
		userAgent?: string;
	};
}

export interface DiscoveryConfig {
	broadcastInterval?: number;
	discoveryTimeout?: number;
	maxDevices?: number;
	enableMulticast?: boolean;
}

export interface DiscoveryMessage {
	type: 'discovery_request' | 'discovery_response' | 'device_announcement';
	deviceId: string;
	deviceName: string;
	deviceType: string;
	timestamp: number;
	metadata?: any;
	responseTo?: string;
}

export class DeviceDiscovery {
	private static instance: DeviceDiscovery;
	private webrtcManager: WebRTCManager;
	private discoveredDevices: Map<string, DiscoveredDevice> = new Map();
	private config: DiscoveryConfig;
	private eventListeners: Map<string, Function[]> = new Map();
	private broadcastInterval?: NodeJS.Timeout;
	private localDeviceId: string;
	private localDeviceName: string;
	private discoveryCallbacks: Map<string, (device: DiscoveredDevice) => void> = new Map();

	private constructor(webrtcManager: WebRTCManager, config: DiscoveryConfig = {}) {
		this.webrtcManager = webrtcManager;
		this.localDeviceId = webrtcManager.getLocalDeviceId();
		this.localDeviceName = this.generateDeviceName();
		this.config = {
			broadcastInterval: 10000, // 10 seconds
			discoveryTimeout: 30000,  // 30 seconds
			maxDevices: 10,
			enableMulticast: false,
			...config
		};

		this.setupWebRTCEvents();
	}

	static getInstance(webrtcManager?: WebRTCManager, config?: DiscoveryConfig): DeviceDiscovery {
		if (!DeviceDiscovery.instance) {
			if (!webrtcManager) {
				throw new Error('WebRTCManager required for first initialization');
			}
			DeviceDiscovery.instance = new DeviceDiscovery(webrtcManager, config);
		}
		return DeviceDiscovery.instance;
	}

	startDiscovery(): void {
		this.stopDiscovery(); // Ensure no duplicate intervals
		
		this.broadcastInterval = setInterval(() => {
			this.broadcastDiscoveryRequest();
			this.cleanupStaleDevices();
		}, this.config.broadcastInterval);

		// Initial broadcast
		this.broadcastDiscoveryRequest();
		
		this.emit('discovery:started');
	}

	stopDiscovery(): void {
		if (this.broadcastInterval) {
			clearInterval(this.broadcastInterval);
			this.broadcastInterval = undefined;
		}
		this.emit('discovery:stopped');
	}

	async discoverDevices(timeout: number = 10000): Promise<DiscoveredDevice[]> {
		return new Promise((resolve) => {
			const discovered: DiscoveredDevice[] = [];
			const timeoutId = setTimeout(() => {
				this.off('device:discovered', onDeviceDiscovered);
				resolve(discovered);
			}, timeout);

			const onDeviceDiscovered = (device: DiscoveredDevice) => {
				discovered.push(device);
			};

			this.on('device:discovered', onDeviceDiscovered);
			this.startDiscovery();
		});
	}

	async connectToDevice(deviceId: string): Promise<string> {
		const device = this.discoveredDevices.get(deviceId);
		if (!device) {
			throw new Error(`Device ${deviceId} not found`);
		}

		try {
			// Initiate WebRTC connection
			const signalData = await this.webrtcManager.initiateConnection(deviceId);
			
			// Update device with our signal data
			device.signalData = signalData;
			device.lastSeen = Date.now();
			
			this.emit('connection:initiated', { deviceId, signalData });
			return signalData;
		} catch (error) {
			this.emit('connection:error', { deviceId, error });
			throw error;
		}
	}

	async acceptConnection(deviceId: string, signalData: string): Promise<string> {
		try {
			const responseSignal = await this.webrtcManager.acceptConnection(deviceId, signalData);
			
			// Update or create device entry
			let device = this.discoveredDevices.get(deviceId);
			if (!device) {
				device = {
					id: deviceId,
					name: `Device ${deviceId.slice(0, 8)}`,
					type: 'web',
					lastSeen: Date.now(),
					isOnline: true
				};
				this.discoveredDevices.set(deviceId, device);
			}
			
			device.signalData = responseSignal;
			device.lastSeen = Date.now();
			device.isOnline = true;
			
			this.emit('connection:accepted', { deviceId, signalData: responseSignal });
			return responseSignal;
		} catch (error) {
			this.emit('connection:error', { deviceId, error });
			throw error;
		}
	}

	getDiscoveredDevices(): DiscoveredDevice[] {
		return Array.from(this.discoveredDevices.values());
	}

	getDevice(deviceId: string): DiscoveredDevice | undefined {
		return this.discoveredDevices.get(deviceId);
	}

	removeDevice(deviceId: string): void {
		const device = this.discoveredDevices.get(deviceId);
		if (device) {
			this.discoveredDevices.delete(deviceId);
			this.emit('device:removed', device);
		}
	}

	private broadcastDiscoveryRequest(): void {
		const message: DiscoveryMessage = {
			type: 'discovery_request',
			deviceId: this.localDeviceId,
			deviceName: this.localDeviceName,
			deviceType: 'web',
			timestamp: Date.now(),
			metadata: this.getDeviceMetadata()
		};

		this.broadcastMessage(message);
		this.emit('discovery:broadcasted', message);
	}

	private broadcastDiscoveryResponse(requestMessage: DiscoveryMessage): void {
		const response: DiscoveryMessage = {
			type: 'discovery_response',
			deviceId: this.localDeviceId,
			deviceName: this.localDeviceName,
			deviceType: 'web',
			timestamp: Date.now(),
			metadata: this.getDeviceMetadata(),
			responseTo: requestMessage.deviceId
		};

		this.broadcastMessage(response);
		this.emit('discovery:response_sent', response);
	}

	private broadcastDeviceAnnouncement(): void {
		const message: DiscoveryMessage = {
			type: 'device_announcement',
			deviceId: this.localDeviceId,
			deviceName: this.localDeviceName,
			deviceType: 'web',
			timestamp: Date.now(),
			metadata: this.getDeviceMetadata()
		};

		this.broadcastMessage(message);
		this.emit('announcement:broadcasted', message);
	}

	private broadcastMessage(message: DiscoveryMessage): void {
		// In a real implementation, this would use local network discovery methods
		// such as mDNS, WebSocket broadcast, or WebRTC data channels
		// For now, we'll simulate discovery through localStorage events
		
		const messageString = JSON.stringify(message);
		
		// Use localStorage as a broadcast channel for same-origin discovery
		try {
			localStorage.setItem('soljournal_discovery', messageString);
			localStorage.removeItem('soljournal_discovery');
		} catch (error) {
			// localStorage might be disabled or full
			console.warn('Failed to broadcast discovery message:', error);
		}

		// In a real implementation, you would also:
		// 1. Use mDNS/Bonjour for local network discovery
		// 2. Use WebSocket connections to a discovery server
		// 3. Use WebRTC broadcast channels
		// 4. Use Bluetooth API for nearby device discovery
	}

	private handleDiscoveryMessage(message: DiscoveryMessage): void {
		// Ignore our own messages
		if (message.deviceId === this.localDeviceId) {
			return;
		}

		const existingDevice = this.discoveredDevices.get(message.deviceId);
		
		switch (message.type) {
			case 'discovery_request':
				// Respond to discovery requests
				this.broadcastDiscoveryResponse(message);
				// Fall through to add/update device
				
			case 'discovery_response':
			case 'device_announcement':
				this.addOrUpdateDevice(message);
				break;
		}
	}

	private addOrUpdateDevice(message: DiscoveryMessage): void {
		const device: DiscoveredDevice = {
			id: message.deviceId,
			name: message.deviceName,
			type: message.deviceType as 'web' | 'mobile' | 'desktop',
			lastSeen: message.timestamp,
			isOnline: true,
			metadata: message.metadata
		};

		const existingDevice = this.discoveredDevices.get(message.deviceId);
		const isNewDevice = !existingDevice;

		this.discoveredDevices.set(message.deviceId, device);

		if (isNewDevice) {
			this.emit('device:discovered', device);
		} else {
			this.emit('device:updated', device);
		}

		// Check if we have a pending connection callback
		const callback = this.discoveryCallbacks.get(message.deviceId);
		if (callback) {
			callback(device);
			this.discoveryCallbacks.delete(message.deviceId);
		}
	}

	private cleanupStaleDevices(): void {
		const now = Date.now();
		const staleDevices: string[] = [];

		for (const [deviceId, device] of this.discoveredDevices) {
			if (now - device.lastSeen > this.config.discoveryTimeout!) {
				staleDevices.push(deviceId);
			}
		}

		for (const deviceId of staleDevices) {
			this.removeDevice(deviceId);
		}
	}

	private setupWebRTCEvents(): void {
		// Listen for WebRTC connection events
		this.webrtcManager.on('peer:connected', ({ peerId }: { peerId: string }) => {
			const device = this.discoveredDevices.get(peerId);
			if (device) {
				device.isOnline = true;
				device.lastSeen = Date.now();
				this.emit('device:connected', device);
			}
		});

		this.webrtcManager.on('peer:disconnected', ({ peerId }: { peerId: string }) => {
			const device = this.discoveredDevices.get(peerId);
			if (device) {
				device.isOnline = false;
				device.lastSeen = Date.now();
				this.emit('device:disconnected', device);
			}
		});
	}

	private generateDeviceName(): string {
		const platform = navigator.platform || 'Unknown Platform';
		const browser = this.getBrowserName();
		return `${browser} on ${platform}`;
	}

	private getBrowserName(): string {
		const userAgent = navigator.userAgent;
		if (userAgent.includes('Chrome')) return 'Chrome';
		if (userAgent.includes('Firefox')) return 'Firefox';
		if (userAgent.includes('Safari')) return 'Safari';
		if (userAgent.includes('Edge')) return 'Edge';
		return 'Unknown Browser';
	}

	private getDeviceMetadata(): any {
		return {
			version: '1.0.0',
			platform: navigator.platform,
			userAgent: navigator.userAgent,
			language: navigator.language,
			screenResolution: `${screen.width}x${screen.height}`,
			timestamp: Date.now()
		};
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
		this.stopDiscovery();
		this.discoveredDevices.clear();
		this.discoveryCallbacks.clear();
		DeviceDiscovery.instance = null as any;
	}
}

// Set up localStorage event listener for cross-tab discovery
if (typeof window !== 'undefined') {
	window.addEventListener('storage', (event) => {
		if (event.key === 'soljournal_discovery' && event.newValue) {
			try {
				const message: DiscoveryMessage = JSON.parse(event.newValue);
				const discovery = DeviceDiscovery.getInstance();
				discovery.handleDiscoveryMessage(message);
			} catch (error) {
				console.warn('Failed to parse discovery message:', error);
			}
		}
	});
}
