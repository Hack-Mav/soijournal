import { EncryptionService } from './encryption';
import { 
  TypeGuards, 
  InputValidator, 
  ErrorHandler, 
  SafeOperation 
} from './validation';

export class KeyManager {
  private static readonly MASTER_KEY_KEY = 'soljournal_master_key';
  private static readonly DATABASE_KEY_KEY = 'soljournal_database_key';
  private static readonly ENTRY_KEY_PREFIX = 'soljournal_entry_key_';
  private static readonly KEY_SALT_KEY = 'soljournal_key_salt';
  
  private static masterKey: CryptoKey | null = null;
  private static databaseKey: CryptoKey | null = null;
  private static entryKeys: Map<string, CryptoKey> = new Map();

  /**
   * Initialize the key management system
   */
  static async initialize(): Promise<void> {
    await SafeOperation.safeAsync(async () => {
      try {
        // Generate or load master key
        const storedMasterKey = localStorage.getItem('soljournal_master_key');
        if (storedMasterKey) {
          // Validate stored key format
          const validation = InputValidator.validateEncryptionKey(storedMasterKey);
          if (!validation.isValid) {
            console.warn('Invalid master key format in localStorage, generating new key:', validation.errors);
            localStorage.removeItem('soljournal_master_key');
            this.masterKey = await EncryptionService.generateKey();
            const exportedKey = await EncryptionService.exportKey(this.masterKey);
            localStorage.setItem('soljournal_master_key', exportedKey);
          } else {
            try {
              this.masterKey = await EncryptionService.importKey(storedMasterKey);
            } catch (importError) {
              console.warn('Failed to import master key, generating new key:', importError);
              localStorage.removeItem('soljournal_master_key');
              this.masterKey = await EncryptionService.generateKey();
              const exportedKey = await EncryptionService.exportKey(this.masterKey);
              localStorage.setItem('soljournal_master_key', exportedKey);
            }
          }
        } else {
          this.masterKey = await EncryptionService.generateKey();
          const exportedKey = await EncryptionService.exportKey(this.masterKey);
          localStorage.setItem('soljournal_master_key', exportedKey);
        }

        // Generate or load database key
        const storedDatabaseKey = localStorage.getItem('soljournal_database_key');
        if (storedDatabaseKey) {
          // Validate stored key format
          const validation = InputValidator.validateEncryptionKey(storedDatabaseKey);
          if (!validation.isValid) {
            console.warn('Invalid database key format in localStorage, generating new key:', validation.errors);
            localStorage.removeItem('soljournal_database_key');
            this.databaseKey = await EncryptionService.generateKey();
            const exportedKey = await EncryptionService.exportKey(this.databaseKey);
            localStorage.setItem('soljournal_database_key', exportedKey);
          } else {
            try {
              this.databaseKey = await EncryptionService.importKey(storedDatabaseKey);
            } catch (importError) {
              console.warn('Failed to import database key, generating new key:', importError);
              localStorage.removeItem('soljournal_database_key');
              this.databaseKey = await EncryptionService.generateKey();
              const exportedKey = await EncryptionService.exportKey(this.databaseKey);
              localStorage.setItem('soljournal_database_key', exportedKey);
            }
          }
        } else {
          this.databaseKey = await EncryptionService.generateKey();
          const exportedKey = await EncryptionService.exportKey(this.databaseKey);
          localStorage.setItem('soljournal_database_key', exportedKey);
        }

        console.log('Key manager initialized');
      } catch (error) {
        throw ErrorHandler.wrapError(error, 'Key manager initialization failed');
      }
    }, undefined, 'keyManager-initialize');
  }

  /**
   * Derive key from passphrase
   */
  static async deriveKeyFromPassphrase(passphrase: string, salt?: string): Promise<string> {
    return await SafeOperation.safeAsync(async () => {
      // Validate input
      if (!TypeGuards.isNonEmptyString(passphrase)) {
        throw ErrorHandler.createValidationError('Invalid passphrase', ['Passphrase must be a non-empty string']);
      }
      
      if (passphrase.length < 8) {
        throw ErrorHandler.createValidationError('Passphrase too short', ['Passphrase must be at least 8 characters']);
      }
      
      if (passphrase.length > 1000) {
        throw ErrorHandler.createValidationError('Passphrase too long', ['Passphrase must be less than 1000 characters']);
      }
      
      try {
        // Generate or use provided salt
        const keySalt = salt || btoa(crypto.getRandomValues(new Uint8Array(16)).join(''));
        
        if (!window.crypto?.subtle) {
          throw ErrorHandler.createEncryptionError('Web Crypto API not available', 'deriveKeyFromPassphrase');
        }
        
        // Derive key using PBKDF2
        const encoder = new TextEncoder();
        const keyMaterial = await window.crypto.subtle.importKey(
          'raw',
          encoder.encode(passphrase),
          { name: 'PBKDF2' },
          false,
          ['deriveBits', 'deriveKey']
        );
        
        if (!keyMaterial) {
          throw ErrorHandler.createEncryptionError('Failed to import key material', 'deriveKeyFromPassphrase');
        }
        
        const key = await window.crypto.subtle.deriveKey(
          {
            name: 'PBKDF2',
            salt: encoder.encode(keySalt),
            iterations: 100000,
            hash: 'SHA-256'
          },
          keyMaterial,
          { name: 'AES-GCM', length: 256 },
          true,
          ['encrypt', 'decrypt']
        );
        
        if (!key) {
          throw ErrorHandler.createEncryptionError('Failed to derive key', 'deriveKeyFromPassphrase');
        }
        
        const exportedKey = await EncryptionService.exportKey(key);
        return `${exportedKey}:${keySalt}`;
      } catch (error) {
        if (error instanceof Error && error.name === 'ValidationError') {
          throw error;
        }
        throw ErrorHandler.wrapError(error, 'Key derivation failed');
      }
    }, undefined, 'keyManager-deriveKey') ?? (() => { throw ErrorHandler.createEncryptionError('Key derivation failed', 'deriveKeyFromPassphrase'); })();
  }

  /**
   * Get the database encryption key
   */
  static getDatabaseKey(): CryptoKey {
    if (!this.databaseKey) {
      throw new Error('Database key not initialized');
    }
    return this.databaseKey;
  }

  /**
   * Get or create an entry-specific encryption key
   */
  static async getOrCreateEntryKey(entryId: string): Promise<CryptoKey> {
    const result = await SafeOperation.safeAsync(async () => {
      // Validate entry ID
      if (!TypeGuards.isNonEmptyString(entryId)) {
        throw ErrorHandler.createValidationError('Invalid entry ID', ['Entry ID must be a non-empty string']);
      }
      
      // Check if we already have this key
      if (this.entryKeys.has(entryId)) {
        const existingKey = this.entryKeys.get(entryId);
        if (existingKey) {
          return existingKey;
        }
      }
      
      // Try to load from localStorage
      const storageKey = `${this.ENTRY_KEY_PREFIX}${entryId}`;
      const storedKey = localStorage.getItem(storageKey);
      
      if (storedKey) {
        try {
          // Validate stored key format
          const validation = InputValidator.validateEncryptionKey(storedKey);
          if (validation.isValid) {
            const key = await EncryptionService.importKey(storedKey);
            this.entryKeys.set(entryId, key);
            return key;
          } else {
            console.warn('Invalid entry key format in localStorage, generating new key:', validation.errors);
            localStorage.removeItem(storageKey);
          }
        } catch (importError) {
          console.warn('Failed to import entry key, generating new key:', importError);
          localStorage.removeItem(storageKey);
        }
      }
      
      // Generate new entry key
      const newKey = await EncryptionService.generateKey();
      const exportedKey = await EncryptionService.exportKey(newKey);
      
      // Store in memory and localStorage
      this.entryKeys.set(entryId, newKey);
      localStorage.setItem(storageKey, exportedKey);
      
      return newKey;
    }, undefined, 'keyManager-getOrCreateEntryKey');
    
    if (result === null) {
      throw ErrorHandler.createEncryptionError('Failed to get or create entry key', 'getOrCreateEntryKey');
    }
    return result;
  }

  /**
   * Get the master key
   */
  static getMasterKey(): CryptoKey {
    if (!this.masterKey) {
      throw new Error('Master key not initialized');
    }
    return this.masterKey;
  }

  /**
   * Change the master key
   */
  static async changeMasterKey(newPassphrase: string): Promise<void> {
    // Derive new master key from passphrase
    const newMasterKeyBase64 = await this.deriveKeyFromPassphrase(newPassphrase);
    const newMasterKey = await EncryptionService.importKey(newMasterKeyBase64);
    
    // Update stored master key
    const exportedKey = await EncryptionService.exportKey(newMasterKey);
    localStorage.setItem(this.MASTER_KEY_KEY, exportedKey);
    
    this.masterKey = newMasterKey;
  }

  /**
   * Generate a secure random key
   */
  static async generateSecureRandomKey(length: number = 32): Promise<string> {
    const key = await EncryptionService.generateKey();
    return await EncryptionService.exportKey(key);
  }

  /**
   * Generate a unique device ID
   */
  static generateDeviceId(): string {
    let deviceId = localStorage.getItem('soljournal_device_id');
    
    if (!deviceId) {
      deviceId = crypto.randomUUID();
      localStorage.setItem('soljournal_device_id', deviceId);
    }
    
    return deviceId;
  }

  /**
   * Clear all stored keys (for testing or reset)
   */
  static clearAllKeys(): void {
    // Clear from memory
    this.masterKey = null;
    this.databaseKey = null;
    this.entryKeys.clear();
    
    // Clear from localStorage
    localStorage.removeItem(this.MASTER_KEY_KEY);
    localStorage.removeItem(this.DATABASE_KEY_KEY);
    localStorage.removeItem(this.KEY_SALT_KEY);
    
    // Clear all entry keys
    Object.keys(localStorage).forEach(key => {
      if (key.startsWith(this.ENTRY_KEY_PREFIX)) {
        localStorage.removeItem(key);
      }
    });
  }

  /**
   * Hash a password using SHA-256
   */
  static async hashPassword(password: string): Promise<string> {
    const encoder = new TextEncoder();
    const data = encoder.encode(password);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }

  /**
   * Verify a password against a hash
   */
  static async verifyPassword(password: string, hash: string): Promise<boolean> {
    const computedHash = await this.hashPassword(password);
    return computedHash === hash;
  }
}
