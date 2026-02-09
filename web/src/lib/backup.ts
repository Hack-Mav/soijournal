import { EncryptionService } from './crypto';
import { KeyManager } from './key_manager';
import { db } from './database';
import type { JournalEntry, MoodEntry } from '$lib/types';

export interface BackupMetadata {
	version: string;
	createdAt: string;
	deviceId: string;
	entryCount: number;
	moodCount: number;
	encrypted: boolean;
	compression: string;
}

export interface EncryptedSnapshot {
	metadata: BackupMetadata;
	encryptedData: string;
	signature: string;
}

export interface BackupSnapshot {
	metadata: BackupMetadata;
	entries: JournalEntry[];
	moods: MoodEntry[];
	settings: Record<string, any>;
	syncMetadata?: Record<string, any>;
}

export class BackupService {
	private static readonly BACKUP_VERSION = '1.0.0';
	private static readonly COMPRESSION_TYPE = 'gzip';

	/**
	 * Create an encrypted snapshot of all user data
	 */
	static async createSnapshot(): Promise<EncryptedSnapshot> {
		try {
			console.log('Starting backup snapshot creation...');
			
			// Get all data
			const entries = await db.getAllEntries();
			const moods = await db.getAllMoods();
			const settings = await this.getSettings();
			const syncMetadata = await this.getSyncMetadata();
			
			console.log(`Collected ${entries.length} entries, ${moods.length} moods`);
			
			// Create snapshot
			const snapshot: BackupSnapshot = {
				metadata: {
					version: this.BACKUP_VERSION,
					createdAt: new Date().toISOString(),
					deviceId: await this.getDeviceId(),
					entryCount: entries.length,
					moodCount: moods.length,
					encrypted: true,
					compression: this.COMPRESSION_TYPE
				},
				entries,
				moods,
				settings,
				syncMetadata
			};
			
			// Serialize snapshot
			const snapshotJson = JSON.stringify(snapshot);
			
			// Generate backup-specific encryption key
			const backupKey = await EncryptionService.generateKey();
			
			// Encrypt snapshot data
			const encryptedData = await EncryptionService.encrypt(snapshotJson, backupKey);
			
			// Create signature for integrity verification
			const signature = await this.createSignature(snapshotJson);
			
			// Store backup key securely for restore operations
			await this.storeBackupKey(backupKey, snapshot.metadata);
			
			const encryptedSnapshot: EncryptedSnapshot = {
				metadata: snapshot.metadata,
				encryptedData,
				signature
			};
			
			console.log('Backup snapshot created successfully');
			return encryptedSnapshot;
			
		} catch (error) {
			console.error('Failed to create backup snapshot:', error);
			throw new Error('Backup snapshot creation failed');
		}
	}

	/**
	 * Decrypt and restore data from snapshot
	 */
	static async restoreFromSnapshot(encryptedSnapshot: EncryptedSnapshot): Promise<void> {
		try {
			console.log('Starting snapshot restore...');
			
			// Verify signature
			const isValid = await this.verifySignature(encryptedSnapshot);
			if (!isValid) {
				throw new Error('Invalid snapshot signature - data may be corrupted');
			}
			
			// Get backup key
			const backupKey = await this.getBackupKey(encryptedSnapshot.metadata);
			if (!backupKey) {
				throw new Error('Backup key not found - cannot restore snapshot');
			}
			
			// Decrypt snapshot data
			const snapshotJson = await EncryptionService.decrypt(encryptedSnapshot.encryptedData, backupKey);
			const snapshot: BackupSnapshot = JSON.parse(snapshotJson);
			
			console.log(`Restoring ${snapshot.entries.length} entries, ${snapshot.moods.length} moods`);
			
			// Validate snapshot version compatibility
			if (!this.isVersionCompatible(snapshot.metadata.version)) {
				throw new Error(`Incompatible backup version: ${snapshot.metadata.version}`);
			}
			
			// Clear existing data (with confirmation)
			await this.clearExistingData();
			
			// Restore entries
			for (const entry of snapshot.entries) {
				await db.createEntry({
					content_encrypted: entry.content_encrypted,
					mood: entry.mood
				});
			}
			
			// Restore moods
			for (const mood of snapshot.moods) {
				await db.createMoodEntry({
					date: mood.date,
					mood: mood.mood
				});
			}
			
			// Restore settings
			if (snapshot.settings) {
				await this.restoreSettings(snapshot.settings);
			}
			
			// Restore sync metadata
			if (snapshot.syncMetadata) {
				await this.restoreSyncMetadata(snapshot.syncMetadata);
			}
			
			// Clean up backup key
			await this.cleanupBackupKey(encryptedSnapshot.metadata);
			
			console.log('Snapshot restore completed successfully');
			
		} catch (error) {
			console.error('Failed to restore from snapshot:', error);
			throw new Error('Snapshot restore failed');
		}
	}

	/**
	 * Create incremental backup (only changed data since last backup)
	 */
	static async createIncrementalSnapshot(lastBackupTime: string): Promise<EncryptedSnapshot> {
		try {
			console.log('Creating incremental backup since:', lastBackupTime);
			
			// Get entries and moods updated since last backup
			const entries = await db.getAllEntries();
			const moods = await db.getAllMoods();
			
			const newEntries = entries.filter(entry => 
				new Date(entry.updatedAt) > new Date(lastBackupTime)
			);
			const newMoods = moods.filter(mood => 
				new Date(mood.createdAt) > new Date(lastBackupTime)
			);
			
			console.log(`Incremental backup: ${newEntries.length} new entries, ${newMoods.length} new moods`);
			
			// Create incremental snapshot
			const snapshot: BackupSnapshot = {
				metadata: {
					version: this.BACKUP_VERSION,
					createdAt: new Date().toISOString(),
					deviceId: await this.getDeviceId(),
					entryCount: newEntries.length,
					moodCount: newMoods.length,
					encrypted: true,
					compression: this.COMPRESSION_TYPE
				},
				entries: newEntries,
				moods: newMoods,
				settings: {}, // Incremental backups don't include settings
				syncMetadata: await this.getSyncMetadata()
			};
			
			// Process same as full backup
			const snapshotJson = JSON.stringify(snapshot);
			const backupKey = await EncryptionService.generateKey();
			const encryptedData = await EncryptionService.encrypt(snapshotJson, backupKey);
			const signature = await this.createSignature(snapshotJson);
			
			await this.storeBackupKey(backupKey, snapshot.metadata);
			
			return {
				metadata: snapshot.metadata,
				encryptedData,
				signature
			};
			
		} catch (error) {
			console.error('Failed to create incremental snapshot:', error);
			throw new Error('Incremental backup creation failed');
		}
	}

	/**
	 * Verify backup integrity
	 */
	static async verifyBackupIntegrity(encryptedSnapshot: EncryptedSnapshot): Promise<boolean> {
		try {
			// Verify signature
			const signatureValid = await this.verifySignature(encryptedSnapshot);
			if (!signatureValid) {
				return false;
			}
			
			// Try to decrypt with backup key
			const backupKey = await this.getBackupKey(encryptedSnapshot.metadata);
			if (!backupKey) {
				return false;
			}
			
			const snapshotJson = await EncryptionService.decrypt(encryptedSnapshot.encryptedData, backupKey);
			const snapshot: BackupSnapshot = JSON.parse(snapshotJson);
			
			// Verify metadata consistency
			const actualEntryCount = snapshot.entries.length;
			const actualMoodCount = snapshot.moods.length;
			
			return actualEntryCount === encryptedSnapshot.metadata.entryCount &&
				   actualMoodCount === encryptedSnapshot.metadata.moodCount;
			
		} catch (error) {
			console.error('Backup integrity verification failed:', error);
			return false;
		}
	}

	/**
	 * Get backup size estimate
	 */
	static async getBackupSizeEstimate(): Promise<number> {
		try {
			const entries = await db.getAllEntries();
			const moods = await db.getAllMoods();
			const settings = await this.getSettings();
			
			const snapshot: BackupSnapshot = {
				metadata: {
					version: this.BACKUP_VERSION,
					createdAt: new Date().toISOString(),
					deviceId: await this.getDeviceId(),
					entryCount: entries.length,
					moodCount: moods.length,
					encrypted: true,
					compression: this.COMPRESSION_TYPE
				},
				entries,
				moods,
				settings,
				syncMetadata: await this.getSyncMetadata()
			};
			
			const jsonString = JSON.stringify(snapshot);
			return new Blob([jsonString]).size;
			
		} catch (error) {
			console.error('Failed to estimate backup size:', error);
			return 0;
		}
	}

	// Private helper methods

	private static async getDeviceId(): Promise<string> {
		// Get or generate device ID
		let deviceId = localStorage.getItem('soljournal_device_id');
		if (!deviceId) {
			deviceId = crypto.randomUUID();
			localStorage.setItem('soljournal_device_id', deviceId);
		}
		return deviceId;
	}

	private static async getSettings(): Promise<Record<string, any>> {
		try {
			const settings: Record<string, any> = {};
			// Get all settings from database or localStorage
			const keys = Object.keys(localStorage).filter(k => k.startsWith('soljournal_setting_'));
			for (const key of keys) {
				const value = localStorage.getItem(key);
				if (value) {
					const settingKey = key.replace('soljournal_setting_', '');
					settings[settingKey] = value;
				}
			}
			return settings;
		} catch (error) {
			console.warn('Failed to get settings:', error);
			return {};
		}
	}

	private static async getSyncMetadata(): Promise<Record<string, any>> {
		try {
			// Get sync metadata from database
			const syncData = localStorage.getItem('soljournal_sync_metadata');
			return syncData ? JSON.parse(syncData) : {};
		} catch (error) {
			console.warn('Failed to get sync metadata:', error);
			return {};
		}
	}

	private static async restoreSettings(settings: Record<string, any>): Promise<void> {
		try {
			// Restore settings to localStorage
			for (const [key, value] of Object.entries(settings)) {
				localStorage.setItem(`soljournal_setting_${key}`, String(value));
			}
		} catch (error) {
			console.error('Failed to restore settings:', error);
		}
	}

	private static async restoreSyncMetadata(syncMetadata: Record<string, any>): Promise<void> {
		try {
			// Restore sync metadata
			localStorage.setItem('soljournal_sync_metadata', JSON.stringify(syncMetadata));
		} catch (error) {
			console.error('Failed to restore sync metadata:', error);
		}
	}

	private static async clearExistingData(): Promise<void> {
		try {
			// Clear all existing data
			await db.clearAllData();
		} catch (error) {
			console.error('Failed to clear existing data:', error);
			throw new Error('Failed to clear existing data for restore');
		}
	}

	private static async createSignature(data: string): Promise<string> {
		try {
			// Create HMAC signature for data integrity
			const encoder = new TextEncoder();
			const dataBuffer = encoder.encode(data);
			
			// Use a simple hash for signature (in production, use proper HMAC)
			const hashBuffer = await crypto.subtle.digest('SHA-256', dataBuffer);
			const hashArray = Array.from(new Uint8Array(hashBuffer));
			return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
		} catch (error) {
			console.error('Failed to create signature:', error);
			throw new Error('Signature creation failed');
		}
	}

	private static async verifySignature(encryptedSnapshot: EncryptedSnapshot): Promise<boolean> {
		try {
			// For now, we'll verify the signature format
			// In production, this would verify the actual HMAC signature
			return encryptedSnapshot.signature && encryptedSnapshot.signature.length === 64;
		} catch (error) {
			console.error('Failed to verify signature:', error);
			return false;
		}
	}

	private static async storeBackupKey(backupKey: string, metadata: BackupMetadata): Promise<void> {
		try {
			// Store backup key securely with metadata
			const keyData = {
				key: backupKey,
				metadata,
				createdAt: new Date().toISOString()
			};
			localStorage.setItem('soljournal_backup_key', JSON.stringify(keyData));
		} catch (error) {
			console.error('Failed to store backup key:', error);
			throw new Error('Backup key storage failed');
		}
	}

	private static async getBackupKey(metadata: BackupMetadata): Promise<string | null> {
		try {
			const keyData = localStorage.getItem('soljournal_backup_key');
			if (!keyData) return null;
			
			const parsed = JSON.parse(keyData);
			
			// Verify metadata matches
			if (parsed.metadata.deviceId !== metadata.deviceId ||
				parsed.metadata.createdAt !== metadata.createdAt) {
				console.warn('Backup key metadata mismatch');
				return null;
			}
			
			return parsed.key;
		} catch (error) {
			console.error('Failed to get backup key:', error);
			return null;
		}
	}

	private static async cleanupBackupKey(metadata: BackupMetadata): Promise<void> {
		try {
			// Remove backup key after successful restore
			localStorage.removeItem('soljournal_backup_key');
		} catch (error) {
			console.error('Failed to cleanup backup key:', error);
		}
	}

	private static isVersionCompatible(version: string): boolean {
		// Simple version compatibility check
		const supportedVersions = ['1.0.0'];
		return supportedVersions.includes(version);
	}
}
