// Web-based passkey recovery service
import { EncryptionService } from './crypto';
import { SecureStorageService } from './secure_storage';

export interface RecoveryOptions {
  recoveryCodes: boolean;
  backups: boolean;
  deviceBinding: boolean;
}

export interface PasskeyBackup {
  credentialId: string;
  username: string;
  displayName: string;
  userId: string;
  publicKey: string;
  createdAt: string;
  backupCreatedAt: string;
  backupId: string;
  version: string;
}

export class PasskeyRecoveryService {
  private static readonly RECOVERY_MASTER_KEY = 'soljournal_recovery_master_key';

  static async generateRecoveryCodes(credentialId: string): Promise<string[]> {
    try {
      const codes: string[] = [];
      
      // Generate 10 recovery codes
      for (let i = 0; i < 10; i++) {
        const code = this.generateRecoveryCode();
        codes.push(code);
      }
      
      // Store encrypted recovery codes
      const recoveryData = {
        credentialId,
        codes,
        createdAt: new Date().toISOString(),
        usedCodes: [] as string[],
      };
      
      const encryptedData = await this.encryptRecoveryData(recoveryData);
      localStorage.setItem(`recovery_${credentialId}`, encryptedData);
      
      return codes;
    } catch (error) {
      throw new PasskeyRecoveryException(`Failed to generate recovery codes: ${error}`);
    }
  }

  static async getRecoveryCodes(credentialId: string): Promise<string[]> {
    try {
      const encryptedData = localStorage.getItem(`recovery_${credentialId}`);
      
      if (!encryptedData) {
        return [];
      }
      
      const recoveryData = await this.decryptRecoveryData(encryptedData);
      const usedCodes = recoveryData.usedCodes as string[] || [];
      
      // Return unused codes only
      const allCodes = recoveryData.codes as string[];
      return allCodes.filter(code => !usedCodes.includes(code));
    } catch (error) {
      throw new PasskeyRecoveryException(`Failed to get recovery codes: ${error}`);
    }
  }

  static async useRecoveryCode(options: {
    credentialId: string;
    recoveryCode: string;
    newUsername: string;
    newDisplayName: string;
  }): Promise<boolean> {
    try {
      const { credentialId, recoveryCode, newUsername, newDisplayName } = options;
      
      const encryptedData = localStorage.getItem(`recovery_${credentialId}`);
      
      if (!encryptedData) {
        throw new PasskeyRecoveryException('No recovery data found for this passkey');
      }
      
      const recoveryData = await this.decryptRecoveryData(encryptedData);
      const codes = recoveryData.codes as string[];
      const usedCodes = recoveryData.usedCodes as string[] || [];
      
      // Validate recovery code
      if (!codes.includes(recoveryCode) || usedCodes.includes(recoveryCode)) {
        throw new PasskeyRecoveryException('Invalid or already used recovery code');
      }
      
      // Mark code as used
      usedCodes.push(recoveryCode);
      recoveryData.usedCodes = usedCodes;
      
      // Update recovery data
      const updatedEncryptedData = await this.encryptRecoveryData(recoveryData);
      localStorage.setItem(`recovery_${credentialId}`, updatedEncryptedData);
      
      // Create recovery backup
      await this.createRecoveryBackup(credentialId, newUsername, newDisplayName);
      
      return true;
    } catch (error) {
      throw new PasskeyRecoveryException(`Failed to use recovery code: ${error}`);
    }
  }

  static async createPasskeyBackup(credentialId: string): Promise<string> {
    try {
      // Get passkey metadata
      const passkeyData = await SecureStorageService.getDeviceBoundPasskey(credentialId);
      
      if (!passkeyData) {
        throw new PasskeyRecoveryException('Passkey not found');
      }
      
      // Create backup data
      const backupData: PasskeyBackup = {
        credentialId,
        username: passkeyData.username,
        displayName: passkeyData.displayName,
        userId: passkeyData.userId,
        publicKey: passkeyData.publicKey,
        createdAt: passkeyData.createdAt,
        backupCreatedAt: new Date().toISOString(),
        backupId: crypto.randomUUID(),
        version: '1.0',
      };
      
      // Encrypt backup data
      const backupKey = await this.generateBackupKey();
      const encryptedBackup = await EncryptionService.encrypt(
        JSON.stringify(backupData),
        backupKey,
      );
      
      // Store backup
      localStorage.setItem(
        `backup_${credentialId}_${backupData.backupId}`,
        encryptedBackup,
      );
      
      // Return backup key for user to save
      return backupKey;
    } catch (error) {
      throw new PasskeyRecoveryException(`Failed to create passkey backup: ${error}`);
    }
  }

  static async restoreFromBackup(options: {
    backupKey: string;
    encryptedBackup: string;
    newUsername: string;
    newDisplayName: string;
  }): Promise<boolean> {
    try {
      const { backupKey, encryptedBackup, newUsername, newDisplayName } = options;
      
      // Decrypt backup data
      const decryptedBackup = await EncryptionService.decrypt(encryptedBackup, backupKey);
      const backupData = JSON.parse(decryptedBackup) as PasskeyBackup;
      
      // Store restored passkey
      await SecureStorageService.storeDeviceBoundPasskey({
        credentialId: backupData.credentialId,
        username: newUsername,
        displayName: newDisplayName,
        userId: backupData.userId,
        publicKey: backupData.publicKey,
        deviceSignature: await SecureStorageService.createDeviceSignature(),
      });
      
      // Mark backup as used
      localStorage.setItem(
        `backup_used_${backupData.backupId}`,
        new Date().toISOString(),
      );
      
      return true;
    } catch (error) {
      throw new PasskeyRecoveryException(`Failed to restore from backup: ${error}`);
    }
  }

  static async getRecoveryOptions(credentialId: string): Promise<RecoveryOptions> {
    try {
      const recoveryData = localStorage.getItem(`recovery_${credentialId}`);
      const hasRecoveryCodes = recoveryData !== null;
      
      const backupKeys = this.getBackupKeys(credentialId);
      const hasBackups = backupKeys.length > 0;
      
      const hasDeviceBinding = await this.hasDeviceBinding(credentialId);
      
      return {
        recoveryCodes: hasRecoveryCodes,
        backups: hasBackups,
        deviceBinding: hasDeviceBinding,
      };
    } catch (error) {
      return {
        recoveryCodes: false,
        backups: false,
        deviceBinding: false,
      };
    }
  }

  static async generateEmergencyToken(credentialId: string): Promise<string> {
    try {
      const tokenData = {
        credentialId,
        token: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        isEmergencyToken: true,
      };
      
      // Encrypt token data
      const encryptedToken = await this.encryptRecoveryData(tokenData);
      localStorage.setItem(`emergency_${credentialId}`, encryptedToken);
      
      return tokenData.token;
    } catch (error) {
      throw new PasskeyRecoveryException(`Failed to generate emergency token: ${error}`);
    }
  }

  static async useEmergencyToken(token: string): Promise<boolean> {
    try {
      // Find token in storage
      let credentialId: string | null = null;
      let encryptedToken: string | null = null;
      
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith('emergency_')) {
          try {
            const tokenData = await this.decryptRecoveryData(localStorage.getItem(key)!);
            if (tokenData.token === token) {
              credentialId = key.replace('emergency_', '');
              encryptedToken = localStorage.getItem(key)!;
              break;
            }
          } catch (e) {
            continue;
          }
        }
      }
      
      if (!credentialId || !encryptedToken) {
        throw new PasskeyRecoveryException('Invalid emergency token');
      }
      
      const tokenData = await this.decryptRecoveryData(encryptedToken);
      const expiresAt = new Date(tokenData.expiresAt);
      
      if (new Date() > expiresAt) {
        throw new PasskeyRecoveryException('Emergency token has expired');
      }
      
      // Mark token as used
      localStorage.removeItem(`emergency_${credentialId}`);
      
      // Create full recovery access
      await this.createFullRecoveryAccess(credentialId);
      
      return true;
    } catch (error) {
      throw new PasskeyRecoveryException(`Failed to use emergency token: ${error}`);
    }
  }

  // Private helper methods

  private static generateRecoveryCode(): string {
    const array = new Uint8Array(8);
    crypto.getRandomValues(array);
    
    const code = btoa(String.fromCharCode(...array))
      .replace(/\+/g, '')
      .replace(/\//g, '')
      .substring(0, 12)
      .toUpperCase();
    
    // Format as XXXX-XXXX-XXXX
    return `${code.substring(0, 4)}-${code.substring(4, 8)}-${code.substring(8, 12)}`;
  }

  private static async encryptRecoveryData(data: any): Promise<string> {
    const jsonString = JSON.stringify(data);
    const recoveryKey = await this.getRecoveryKey();
    return await EncryptionService.encrypt(jsonString, recoveryKey);
  }

  private static async decryptRecoveryData(encryptedData: string): Promise<any> {
    const recoveryKey = await this.getRecoveryKey();
    const decryptedJson = await EncryptionService.decrypt(encryptedData, recoveryKey);
    return JSON.parse(decryptedJson);
  }

  private static async getRecoveryKey(): Promise<string> {
    let recoveryKey = localStorage.getItem(this.RECOVERY_MASTER_KEY);
    
    if (!recoveryKey) {
      recoveryKey = await EncryptionService.generateKey();
      localStorage.setItem(this.RECOVERY_MASTER_KEY, recoveryKey);
    }
    
    return recoveryKey;
  }

  private static async generateBackupKey(): Promise<string> {
    return await EncryptionService.generateKey();
  }

  private static async createRecoveryBackup(
    credentialId: string,
    username: string,
    displayName: string,
  ): Promise<void> {
    try {
      // Get existing passkey data
      const passkeyData = await SecureStorageService.getDeviceBoundPasskey(credentialId);
      
      if (passkeyData) {
        // Create recovery backup
        const backupData = {
          credentialId,
          username,
          displayName,
          userId: passkeyData.userId,
          publicKey: passkeyData.publicKey,
          createdAt: passkeyData.createdAt,
          recoveryCreatedAt: new Date().toISOString(),
          recoveryId: crypto.randomUUID(),
          isRecoveryBackup: true,
        };
        
        // Store recovery backup
        localStorage.setItem(
          `recovery_backup_${credentialId}`,
          JSON.stringify(backupData),
        );
      }
    } catch (e) {
      // Don't throw - recovery backup is optional
    }
  }

  private static getBackupKeys(credentialId: string): string[] {
    const backupKeys: string[] = [];
    
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(`backup_${credentialId}_`) && !key.includes('_used')) {
        backupKeys.push(key);
      }
    }
    
    return backupKeys;
  }

  private static async hasDeviceBinding(credentialId: string): Promise<boolean> {
    try {
      const passkeyData = await SecureStorageService.getDeviceBoundPasskey(credentialId);
      return passkeyData !== null && passkeyData.isDeviceBound === true;
    } catch (e) {
      return false;
    }
  }

  private static async createFullRecoveryAccess(credentialId: string): Promise<void> {
    try {
      const recoveryAccess = {
        credentialId,
        fullAccessGranted: true,
        grantedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      };
      
      localStorage.setItem(
        `full_recovery_${credentialId}`,
        JSON.stringify(recoveryAccess),
      );
    } catch (e) {
      throw new PasskeyRecoveryException(`Failed to create full recovery access: ${e}`);
    }
  }
}

export class PasskeyRecoveryException extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PasskeyRecoveryException';
  }
}
