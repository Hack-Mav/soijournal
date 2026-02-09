// Web-based secure storage with device binding
import { EncryptionService } from './crypto';

export interface DeviceBoundPasskey {
  credentialId: string;
  username: string;
  displayName: string;
  userId: string;
  publicKey: string;
  deviceSignature: string;
  createdAt: string;
  deviceId: string;
  platform: string;
  isDeviceBound: boolean;
  isFromBackup?: boolean;
  backupWarning?: string;
}

export class SecureStorageService {
  private static readonly DEVICE_ID_KEY = 'soljournal_device_id';
  private static readonly DEVICE_STORAGE_KEY = 'soljournal_device_storage_key';
  private static readonly PASSKEY_PREFIX = 'passkey_device_';
  private static readonly BACKUP_PREFIX = 'passkey_backup_';

  static async storeDeviceBoundPasskey(data: {
    credentialId: string;
    username: string;
    displayName: string;
    userId: string;
    publicKey: string;
    deviceSignature: string;
  }): Promise<void> {
    try {
      const deviceId = await this.getDeviceId();
      const platform = this.getPlatform();
      
      const metadata: DeviceBoundPasskey = {
        ...data,
        createdAt: new Date().toISOString(),
        deviceId,
        platform,
        isDeviceBound: true,
      };

      // Encrypt the metadata
      const encryptedMetadata = await this.encryptMetadata(metadata);
      
      // Store with device-bound key
      localStorage.setItem(`${this.PASSKEY_PREFIX}${data.credentialId}`, encryptedMetadata);

      // Store a backup for recovery
      const backup = {
        credentialId: data.credentialId,
        username: data.username,
        displayName: data.displayName,
        userId: data.userId,
        createdAt: metadata.createdAt,
        isBackup: true,
      };
      
      localStorage.setItem(
        `${this.BACKUP_PREFIX}${data.credentialId}`, 
        JSON.stringify(backup)
      );
    } catch (error) {
      throw new SecureStorageException(`Failed to store device-bound passkey: ${error}`);
    }
  }

  static async getDeviceBoundPasskey(credentialId: string): Promise<DeviceBoundPasskey | null> {
    try {
      // Try device-bound storage first
      const encryptedData = localStorage.getItem(`${this.PASSKEY_PREFIX}${credentialId}`);
      
      if (encryptedData) {
        const metadata = await this.decryptMetadata(encryptedData);
        
        // Verify device binding
        if (await this.verifyDeviceBinding(metadata)) {
          return metadata;
        } else {
          // Device binding failed, try backup
          const backupPasskey = await this.getBackupPasskey(credentialId);
          if (backupPasskey) {
            // If backup exists, try to re-store with new device binding
            await this.storeDeviceBoundPasskey({
              credentialId: backupPasskey.credentialId,
              username: backupPasskey.username,
              displayName: backupPasskey.displayName,
              userId: backupPasskey.userId,
              publicKey: backupPasskey.publicKey,
              deviceSignature: await this.createDeviceSignature(),
            });
            return await this.getDeviceBoundPasskey(credentialId);
          } else {
            return null;
          }
        }
      }
      
      // Fallback to backup storage
      return this.getBackupPasskey(credentialId);
    } catch (error) {
      throw new SecureStorageException(`Failed to retrieve device-bound passkey: ${error}`);
    }
  }

  static async deleteDeviceBoundPasskey(credentialId: string): Promise<boolean> {
    try {
      localStorage.removeItem(`${this.PASSKEY_PREFIX}${credentialId}`);
      localStorage.removeItem(`${this.BACKUP_PREFIX}${credentialId}`);
      return true;
    } catch (error) {
      throw new SecureStorageException(`Failed to delete device-bound passkey: ${error}`);
    }
  }

  static async getAllDeviceBoundPasskeys(): Promise<DeviceBoundPasskey[]> {
    try {
      const passkeys: DeviceBoundPasskey[] = [];
      
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith(this.PASSKEY_PREFIX)) {
          try {
            const encryptedData = localStorage.getItem(key);
            if (encryptedData) {
              const metadata = await this.decryptMetadata(encryptedData);
              if (await this.verifyDeviceBinding(metadata)) {
                passkeys.push(metadata);
              }
            }
          } catch (e) {
            // Skip invalid entries
            continue;
          }
        }
      }
      
      return passkeys;
    } catch (error) {
      throw new SecureStorageException(`Failed to get device-bound passkeys: ${error}`);
    }
  }

  static async createDeviceSignature(): Promise<string> {
    try {
      const deviceId = await this.getDeviceId();
      const platform = this.getPlatform();
      const timestamp = Date.now().toString();
      
      // Create device fingerprint
      const fingerprint = `${deviceId}|${platform}|${timestamp}`;
      
      // Sign with device-specific key
      const encoder = new TextEncoder();
      const data = encoder.encode(fingerprint);
      const hashBuffer = await crypto.subtle.digest('SHA-256', data);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
      
      return hashHex;
    } catch (error) {
      throw new SecureStorageException(`Failed to create device signature: ${error}`);
    }
  }

  static async verifyDeviceBinding(metadata: DeviceBoundPasskey): Promise<boolean> {
    try {
      if (!metadata.deviceSignature || !metadata.deviceId || !metadata.platform) {
        return false;
      }
      
      const currentDeviceId = await this.getDeviceId();
      const currentPlatform = this.getPlatform();
      
      // Verify device ID and platform match
      if (metadata.deviceId !== currentDeviceId || metadata.platform !== currentPlatform) {
        return false;
      }
      
      // Verify signature format (simplified check)
      return metadata.deviceSignature.length === 64; // SHA256 hash length
    } catch (error) {
      return false;
    }
  }

  static async migratePasskeysToDeviceBound(): Promise<void> {
    try {
      const keysToMigrate: string[] = [];
      
      // Find existing passkeys that need migration
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith('passkey_') && 
            !key.includes('_device_') && 
            !key.includes('_backup_')) {
          keysToMigrate.push(key);
        }
      }
      
      // Migrate each passkey
      for (const key of keysToMigrate) {
        try {
          const data = JSON.parse(localStorage.getItem(key) || '{}');
          
          // Create device signature
          const deviceSignature = await this.createDeviceSignature();
          
          // Store as device-bound
          await this.storeDeviceBoundPasskey({
            credentialId: data.credentialId,
            username: data.username,
            displayName: data.displayName,
            userId: data.userId,
            publicKey: data.publicKey,
            deviceSignature,
          });
          
          // Remove old storage
          localStorage.removeItem(key);
        } catch (e) {
          // Skip entries that can't be migrated
          continue;
        }
      }
    } catch (error) {
      throw new SecureStorageException(`Failed to migrate passkeys: ${error}`);
    }
  }

  // Private helper methods

  private static async getDeviceId(): Promise<string> {
    let deviceId = localStorage.getItem(this.DEVICE_ID_KEY);
    
    if (!deviceId) {
      // Generate new device ID
      const timestamp = Date.now().toString();
      const random = Math.random().toString(36).substring(2);
      const encoder = new TextEncoder();
      const data = encoder.encode(`${timestamp}${random}`);
      const hashBuffer = await crypto.subtle.digest('SHA-256', data);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      deviceId = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
      
      localStorage.setItem(this.DEVICE_ID_KEY, deviceId);
    }
    
    return deviceId;
  }

  private static getPlatform(): string {
    // Detect platform
    const userAgent = navigator.userAgent.toLowerCase();
    
    if (userAgent.includes('mobile')) {
      return 'mobile';
    } else if (userAgent.includes('tablet')) {
      return 'tablet';
    } else {
      return 'desktop';
    }
  }

  private static async encryptMetadata(metadata: DeviceBoundPasskey): Promise<string> {
    try {
      const jsonString = JSON.stringify(metadata);
      const encryptionKey = await this.getDeviceStorageKey();
      return await EncryptionService.encrypt(jsonString, encryptionKey);
    } catch (error) {
      throw new SecureStorageException(`Failed to encrypt metadata: ${error}`);
    }
  }

  private static async decryptMetadata(encryptedData: string): Promise<DeviceBoundPasskey> {
    try {
      const encryptionKey = await this.getDeviceStorageKey();
      const decryptedJson = await EncryptionService.decrypt(encryptedData, encryptionKey);
      return JSON.parse(decryptedJson) as DeviceBoundPasskey;
    } catch (error) {
      throw new SecureStorageException(`Failed to decrypt metadata: ${error}`);
    }
  }

  private static async getDeviceStorageKey(): Promise<string> {
    let deviceKey = localStorage.getItem(this.DEVICE_STORAGE_KEY);
    
    if (!deviceKey) {
      // Generate new device-specific key
      deviceKey = await EncryptionService.generateKey();
      localStorage.setItem(this.DEVICE_STORAGE_KEY, deviceKey);
    }
    
    return deviceKey;
  }

  private static async getBackupPasskey(credentialId: string): Promise<DeviceBoundPasskey | null> {
    try {
      const backupData = localStorage.getItem(`${this.BACKUP_PREFIX}${credentialId}`);
      
      if (backupData) {
        const metadata = JSON.parse(backupData);
        
        // Add warning that this is from backup
        return {
          ...metadata,
          isFromBackup: true,
          backupWarning: 'Device binding verification failed - using backup',
        } as DeviceBoundPasskey;
      }
      
      return null;
    } catch (error) {
      return null;
    }
  }
}

export class SecureStorageException extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SecureStorageException';
  }
}
