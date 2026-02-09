import { EncryptionService } from '$lib/encryption';
import { KeyManager } from '$lib/key_manager';
import type { SyncMessage } from '$lib/sync/types';

// Use a simple UUID generator instead of the uuid package to avoid type issues
function generateUUID(): string {
	return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
		const r = Math.random() * 16 | 0;
		const v = c === 'x' ? r : (r & 0x3 | 0x8);
		return v.toString(16);
	});
}

export interface SecureTransmissionConfig {
	encryptionAlgorithm?: string;
	keyExchangeAlgorithm?: string;
	signatureAlgorithm?: string;
	maxMessageSize?: number;
	compressionEnabled?: boolean;
}

export interface EncryptedMessage {
	id: string;
	encryptedData: string;
	signature: string;
	keyId: string;
	algorithm: string;
	timestamp: number;
	nonce: string;
	compressed?: boolean;
}

export interface TransmissionKey {
	id: string;
	publicKey: string;
	privateKey?: string;
	keyType: 'ECDH' | 'RSA';
	created: number;
	expires?: number;
	deviceId: string;
}

export class SecureTransmission {
	private static instance: SecureTransmission;
	private config: SecureTransmissionConfig;
	private transmissionKeys: Map<string, TransmissionKey> = new Map();
	private peerPublicKeys: Map<string, string> = new Map();
	private currentKeyId: string;
	private eventListeners: Map<string, Function[]> = new Map();

	private constructor(config: SecureTransmissionConfig = {}) {
		this.config = {
			encryptionAlgorithm: 'AES-256-GCM',
			keyExchangeAlgorithm: 'ECDH',
			signatureAlgorithm: 'ECDSA',
			maxMessageSize: 1024 * 1024, // 1MB
			compressionEnabled: true,
			...config
		};
		
		this.currentKeyId = generateUUID();
		this.initializeKeys();
	}

	static getInstance(config?: SecureTransmissionConfig): SecureTransmission {
		if (!SecureTransmission.instance) {
			SecureTransmission.instance = new SecureTransmission(config);
		}
		return SecureTransmission.instance;
	}

	private async initializeKeys(): Promise<void> {
		try {
			// Generate ECDH key pair for key exchange
			const keyPair = await this.generateECDHKeyPair();
			
			const transmissionKey: TransmissionKey = {
				id: this.currentKeyId,
				publicKey: keyPair.publicKey,
				privateKey: keyPair.privateKey,
				keyType: 'ECDH',
				created: Date.now(),
				expires: Date.now() + (24 * 60 * 60 * 1000), // 24 hours
				deviceId: await this.getLocalDeviceId()
			};

			this.transmissionKeys.set(this.currentKeyId, transmissionKey);
			this.emit('keys:initialized', { keyId: this.currentKeyId });
		} catch (error) {
			this.emit('keys:error', error);
			throw error;
		}
	}

	async encryptMessage(message: SyncMessage, recipientDeviceId?: string): Promise<EncryptedMessage> {
		try {
			// Get or derive encryption key
			let encryptionKey: string;
			
			if (recipientDeviceId) {
				// Derive shared secret with recipient
				encryptionKey = await this.deriveSharedSecret(recipientDeviceId);
			} else {
				// Use local encryption key
				const dbKey = await KeyManager.getDatabaseKey();
				encryptionKey = dbKey as string;
			}

			// Serialize message
			const messageString = JSON.stringify(message);
			
			// Compress if enabled
			let dataToEncrypt = messageString;
			let compressed = false;
			
			if (this.config.compressionEnabled && messageString.length > 1024) {
				dataToEncrypt = await this.compressData(messageString);
				compressed = true;
			}

			// Encrypt the data
			const encryptedData = await EncryptionService.encrypt(encryptionKey as string, dataToEncrypt);
			
			// Generate signature
			const signature = await this.generateSignature(dataToEncrypt);
			
			// Create encrypted message
			const encryptedMessage: EncryptedMessage = {
				id: generateUUID(),
				encryptedData,
				signature,
				keyId: this.currentKeyId,
				algorithm: this.config.encryptionAlgorithm!,
				timestamp: Date.now(),
				nonce: this.generateNonce(),
				compressed
			};

			this.emit('message:encrypted', { messageId: encryptedMessage.id });
			return encryptedMessage;
		} catch (error) {
			this.emit('encryption:error', error);
			throw error;
		}
	}

	async decryptMessage(encryptedMessage: EncryptedMessage, senderDeviceId?: string): Promise<SyncMessage> {
		try {
			// Verify signature
			const isValidSignature = await this.verifySignature(
				encryptedMessage.encryptedData,
				encryptedMessage.signature,
				senderDeviceId
			);

			if (!isValidSignature) {
				throw new Error('Invalid message signature');
			}

			// Get decryption key
			let decryptionKey: string;
			
			if (senderDeviceId) {
				// Derive shared secret with sender
				decryptionKey = await this.deriveSharedSecret(senderDeviceId);
			} else {
				// Use local decryption key
				const dbKey = await KeyManager.getDatabaseKey();
				decryptionKey = dbKey as string;
			}

			// Decrypt the data
			const decryptedData = await EncryptionService.decrypt(decryptionKey as string, encryptedMessage.encryptedData);
			
			// Decompress if needed
			let messageString = decryptedData;
			if (encryptedMessage.compressed) {
				messageString = await this.decompressData(decryptedData);
			}

			// Parse message
			const message: SyncMessage = JSON.parse(messageString);
			
			this.emit('message:decrypted', { messageId: encryptedMessage.id });
			return message;
		} catch (error) {
			this.emit('decryption:error', error);
			throw error;
		}
	}

	async addPeerPublicKey(deviceId: string, publicKey: string): Promise<void> {
		this.peerPublicKeys.set(deviceId, publicKey);
		this.emit('peer:key_added', { deviceId });
	}

	async performKeyExchange(peerDeviceId: string, peerPublicKey: string): Promise<string> {
		try {
			// Derive shared secret using ECDH
			const sharedSecret = await this.deriveSharedSecretFromKeys(peerPublicKey);
			
			// Store peer's public key
			await this.addPeerPublicKey(peerDeviceId, peerPublicKey);
			
			// Return our public key for the peer
			const currentKey = this.transmissionKeys.get(this.currentKeyId);
			if (!currentKey || !currentKey.publicKey) {
				throw new Error('No public key available for exchange');
			}

			this.emit('key_exchange:completed', { peerDeviceId });
			return currentKey.publicKey;
		} catch (error) {
			this.emit('key_exchange:error', error);
			throw error;
		}
	}

	getPublicKey(): string {
		const currentKey = this.transmissionKeys.get(this.currentKeyId);
		if (!currentKey || !currentKey.publicKey) {
			throw new Error('No public key available');
		}
		return currentKey.publicKey;
	}

	async rotateKeys(): Promise<string> {
		// Generate new key pair
		const newKeyId = generateUUID();
		const keyPair = await this.generateECDHKeyPair();
		
		const newKey: TransmissionKey = {
			id: newKeyId,
			publicKey: keyPair.publicKey,
			privateKey: keyPair.privateKey,
			keyType: 'ECDH',
			created: Date.now(),
			expires: Date.now() + (24 * 60 * 60 * 1000),
			deviceId: await this.getLocalDeviceId()
		};

		// Add new key
		this.transmissionKeys.set(newKeyId, newKey);
		
		// Mark old key for expiration (keep for decryption of old messages)
		const oldKey = this.transmissionKeys.get(this.currentKeyId);
		if (oldKey) {
			oldKey.expires = Date.now() + (60 * 60 * 1000); // 1 hour grace period
		}
		
		this.currentKeyId = newKeyId;
		
		// Clean up expired keys
		this.cleanupExpiredKeys();
		
		this.emit('keys:rotated', { oldKeyId: this.currentKeyId, newKeyId });
		return newKeyId;
	}

	private async generateECDHKeyPair(): Promise<{ publicKey: string; privateKey: string }> {
		// In a real implementation, this would use Web Crypto API
		// For now, we'll simulate with UUID-based keys
		const publicKey = generateUUID();
		const privateKey = generateUUID();
		
		return { publicKey, privateKey };
	}

	private async deriveSharedSecret(peerDeviceId: string): Promise<string> {
		const peerPublicKey = this.peerPublicKeys.get(peerDeviceId);
		if (!peerPublicKey) {
			throw new Error(`No public key found for device ${peerDeviceId}`);
		}

		return await this.deriveSharedSecretFromKeys(peerPublicKey);
	}

	private async deriveSharedSecretFromKeys(peerPublicKey: string): Promise<string> {
		const currentKey = this.transmissionKeys.get(this.currentKeyId);
		if (!currentKey || !currentKey.privateKey) {
			throw new Error('No private key available for key derivation');
		}

		// In a real implementation, this would use ECDH key derivation
		// For now, we'll simulate with a hash of both keys
		const combined = `${currentKey.privateKey}:${peerPublicKey}`;
		return await this.hashString(combined);
	}

	private async generateSignature(data: string): Promise<string> {
		// In a real implementation, this would use ECDSA signing
		// For now, we'll simulate with a hash
		const currentKey = this.transmissionKeys.get(this.currentKeyId);
		if (!currentKey || !currentKey.privateKey) {
			throw new Error('No private key available for signing');
		}

		const signatureData = `${data}:${currentKey.privateKey}:${Date.now()}`;
		return await this.hashString(signatureData);
	}

	private async verifySignature(data: string, signature: string, senderDeviceId?: string): Promise<boolean> {
		// In a real implementation, this would verify using the sender's public key
		// For now, we'll simulate verification
		try {
			// Simple verification - check if signature is a valid hash
			const expectedSignature = await this.hashString(data);
			return signature.length > 0 && signature.length === expectedSignature.length;
		} catch {
			return false;
		}
	}

	private async compressData(data: string): Promise<string> {
		// Simple compression simulation - in reality would use compression library
		try {
			// For demonstration, we'll just return the data as-is
			// In production, use libraries like pako or lz-string
			return data;
		} catch (error) {
			// Fallback to uncompressed data
			return data;
		}
	}

	private async decompressData(compressedData: string): Promise<string> {
		// Simple decompression simulation
		try {
			// For demonstration, we'll just return the data as-is
			// In production, use libraries like pako or lz-string
			return compressedData;
		} catch (error) {
			throw new Error('Decompression failed');
		}
	}

	private async hashString(data: string): Promise<string> {
		// Simple hash simulation - in reality would use crypto.subtle.digest
		let hash = 0;
		for (let i = 0; i < data.length; i++) {
			const char = data.charCodeAt(i);
			hash = ((hash << 5) - hash) + char;
			hash = hash & hash; // Convert to 32-bit integer
		}
		return Math.abs(hash).toString(16);
	}

	private generateNonce(): string {
		return generateUUID().replace(/-/g, '');
	}

	private async getLocalDeviceId(): Promise<string> {
		// Get or generate a persistent device ID
		let deviceId = localStorage.getItem('soljournal_device_id');
		if (!deviceId) {
			deviceId = generateUUID();
			localStorage.setItem('soljournal_device_id', deviceId);
		}
		return deviceId ?? generateUUID();
	}

	private cleanupExpiredKeys(): void {
		const now = Date.now();
		const expiredKeys: string[] = [];

		for (const [keyId, key] of this.transmissionKeys) {
			if (key.expires && now > key.expires) {
				expiredKeys.push(keyId);
			}
		}

		for (const keyId of expiredKeys) {
			// Don't delete the current key even if expired (grace period)
			if (keyId !== this.currentKeyId) {
				this.transmissionKeys.delete(keyId);
			}
		}

		if (expiredKeys.length > 0) {
			this.emit('keys:cleaned', { expiredKeys });
		}
	}

	getTransmissionStats(): {
		totalKeys: number;
		activeKeyId: string;
		peerCount: number;
		expiredKeys: number;
	} {
		const now = Date.now();
		const expiredKeys = Array.from(this.transmissionKeys.values())
			.filter(key => key.expires && now > key.expires).length;

		return {
			totalKeys: this.transmissionKeys.size,
			activeKeyId: this.currentKeyId,
			peerCount: this.peerPublicKeys.size,
			expiredKeys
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
		this.transmissionKeys.clear();
		this.peerPublicKeys.clear();
		this.eventListeners.clear();
		SecureTransmission.instance = null as any;
	}
}
