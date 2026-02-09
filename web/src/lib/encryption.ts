// Use Web Crypto API - available in browser environment

import { 
  TypeGuards, 
  InputValidator, 
  ErrorHandler, 
  SafeOperation 
} from './validation';

export class EncryptionService {
  private static readonly ALGORITHM = 'AES-GCM';
  private static readonly KEY_LENGTH = 256; // 256 bits = 32 bytes
  private static readonly IV_LENGTH = 12; // 96 bits for GCM
  private static readonly TAG_LENGTH = 128; // 128 bits authentication tag

  /**
   * Generate a new AES-256-GCM key
   */
  static async generateKey(): Promise<CryptoKey> {
    const result = await SafeOperation.safeAsync(async () => {
      if (!window.crypto?.subtle) {
        throw ErrorHandler.createEncryptionError('Web Crypto API not available', 'generateKey');
      }
      
      const key = await window.crypto.subtle.generateKey(
        {
          name: this.ALGORITHM,
          length: this.KEY_LENGTH,
        },
        true, // extractable
        ['encrypt', 'decrypt']
      );
      
      if (!key) {
        throw ErrorHandler.createEncryptionError('Failed to generate encryption key', 'generateKey');
      }
      
      return key;
    }, undefined, 'generateKey');
    
    if (result === null) {
      throw ErrorHandler.createEncryptionError('Key generation failed', 'generateKey');
    }
    return result;
  }

  /**
   * Generate a random IV for GCM
   */
  static generateIv(): Uint8Array {
    try {
      if (!window.crypto?.getRandomValues) {
        throw ErrorHandler.createEncryptionError('Secure random number generation not available', 'generateIv');
      }
      
      const iv = window.crypto.getRandomValues(new Uint8Array(this.IV_LENGTH));
      
      if (!iv || iv.length !== this.IV_LENGTH) {
        throw ErrorHandler.createEncryptionError('Failed to generate IV of correct length', 'generateIv');
      }
      
      return iv;
    } catch (error) {
      throw ErrorHandler.wrapError(error, 'IV generation failed');
    }
  }

  /**
   * Export a CryptoKey to base64 string
   */
  static async exportKey(key: CryptoKey): Promise<string> {
    const result = await SafeOperation.safeAsync(async () => {
      if (!key || !window.crypto?.subtle) {
        throw ErrorHandler.createEncryptionError('Invalid key or crypto API not available', 'exportKey');
      }
      
      const exported = await window.crypto.subtle.exportKey('raw', key);
      
      if (!exported) {
        throw ErrorHandler.createEncryptionError('Failed to export key', 'exportKey');
      }
      
      // Convert ArrayBuffer to base64 safely
      try {
        const bytes = new Uint8Array(exported);
        let binary = '';
        
        // Process in chunks to avoid stack overflow
        const chunkSize = 8192;
        for (let i = 0; i < bytes.length; i += chunkSize) {
          const chunk = bytes.subarray(i, i + chunkSize);
          binary += String.fromCharCode.apply(null, Array.from(chunk));
        }
        
        return btoa(binary);
      } catch (conversionError) {
        throw ErrorHandler.wrapError(conversionError, 'Failed to convert key to base64');
      }
    }, undefined, 'exportKey');
    
    if (result === null) {
      throw ErrorHandler.createEncryptionError('Key export failed', 'exportKey');
    }
    return result;
  }

  /**
   * Import a base64 string to CryptoKey
   */
  static async importKey(keyData: string): Promise<CryptoKey> {
    const result = await SafeOperation.safeAsync(async () => {
      // Validate input
      if (!TypeGuards.isNonEmptyString(keyData)) {
        throw ErrorHandler.createValidationError('Invalid key data', ['Key data must be a non-empty string']);
      }
      
      if (!window.crypto?.subtle) {
        throw ErrorHandler.createEncryptionError('Web Crypto API not available', 'importKey');
      }
      
      try {
        // Validate base64 format
        const base64Regex = /^[A-Za-z0-9+/]*={0,2}$/;
        if (!base64Regex.test(keyData)) {
          throw ErrorHandler.createValidationError('Invalid base64 format', ['Key data must be valid base64']);
        }
        
        // Convert base64 to binary safely
        const binaryString = atob(keyData);
        const bytes = new Uint8Array(binaryString.length);
        
        for (let i = 0; i < binaryString.length; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }
        
        // Check minimum key length (32 bytes for AES-256)
        if (bytes.length < 32) {
          throw ErrorHandler.createValidationError('Key too short', ['Key must be at least 32 bytes']);
        }
        
        const key = await window.crypto.subtle.importKey(
          'raw',
          bytes.buffer,
          {
            name: this.ALGORITHM,
            length: this.KEY_LENGTH,
          },
          true, // extractable
          ['encrypt', 'decrypt']
        );
        
        if (!key) {
          throw ErrorHandler.createEncryptionError('Failed to import key', 'importKey');
        }
        
        return key;
      } catch (error) {
        if (error instanceof Error && error.name === 'ValidationError') {
          throw error;
        }
        throw ErrorHandler.wrapError(error, 'Key import failed');
      }
    }, undefined, 'importKey');
    
    if (result === null) {
      throw ErrorHandler.createEncryptionError('Key import failed', 'importKey');
    }
    return result;
  }

  /**
   * Encrypt data using AES-256-GCM
   * Returns: base64(iv + ciphertext + tag)
   */
  static async encrypt(key: CryptoKey, data: string): Promise<string> {
    const result = await SafeOperation.safeAsync(async () => {
      // Validate inputs
      if (!key || !window.crypto?.subtle) {
        throw ErrorHandler.createEncryptionError('Invalid key or crypto API not available', 'encrypt');
      }
      
      if (!TypeGuards.isNonEmptyString(data)) {
        throw ErrorHandler.createValidationError('Invalid data for encryption', ['Data must be a non-empty string']);
      }
      
      try {
        const iv = this.generateIv();
        const encoder = new TextEncoder();
        const encodedData = encoder.encode(data);
        
        // Check data size limits
        if (encodedData.length > 1000000) { // 1MB limit
          throw ErrorHandler.createValidationError('Data too large', ['Data exceeds maximum encryption size of 1MB']);
        }
        
        const encrypted = await window.crypto.subtle.encrypt(
          {
            name: this.ALGORITHM,
            iv: iv.buffer as ArrayBuffer,
            tagLength: this.TAG_LENGTH,
          },
          key,
          encodedData.buffer as ArrayBuffer
        );
        
        if (!encrypted) {
          throw ErrorHandler.createEncryptionError('Encryption failed', 'encrypt');
        }
        
        // Combine IV + encrypted data
        const combined = new Uint8Array(iv.length + encrypted.byteLength);
        combined.set(iv);
        combined.set(new Uint8Array(encrypted), iv.length);
        
        // Convert Uint8Array to base64 safely
        let binary = '';
        const chunkSize = 8192;
        for (let i = 0; i < combined.length; i += chunkSize) {
          const chunk = combined.slice(i, i + chunkSize);
          binary += String.fromCharCode.apply(null, Array.from(chunk));
        }
        
        return btoa(binary);
      } catch (error) {
        if (error instanceof Error && error.name === 'ValidationError') {
          throw error;
        }
        throw ErrorHandler.wrapError(error, 'Encryption operation failed');
      }
    }, undefined, 'encrypt');
    
    if (result === null) {
      throw ErrorHandler.createEncryptionError('Encryption failed', 'encrypt');
    }
    return result;
  }

  /**
   * Decrypt data using AES-256-GCM
   * Input: base64(iv + ciphertext + tag)
   */
  static async decrypt(key: CryptoKey, encryptedData: string): Promise<string> {
    // Validate input before attempting to decode
    if (!encryptedData || typeof encryptedData !== 'string') {
      throw new Error('Invalid encrypted data: input is not a valid string');
    }
    
    // Check for empty string or whitespace-only data
    if (encryptedData.trim() === '') {
      throw new Error('Invalid encrypted data: empty or whitespace-only string');
    }
    
    // More robust base64 validation - handle edge cases
    try {
      // Check if it looks like base64 by trying to decode it
      const binaryString = atob(encryptedData);
      const combined = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        combined[i] = binaryString.charCodeAt(i);
      }

      // Check minimum length (IV + some encrypted data + tag)
      if (combined.length < this.IV_LENGTH + 16) { // 16 bytes minimum for encrypted data + tag
        throw new Error('Invalid encrypted data: data too short to contain IV and encrypted content');
      }

      // Extract IV and encrypted data
      const iv = combined.slice(0, this.IV_LENGTH);
      const encrypted = combined.slice(this.IV_LENGTH);

      const decrypted = await window.crypto.subtle.decrypt(
        {
          name: this.ALGORITHM,
          iv: iv,
          tagLength: this.TAG_LENGTH,
        },
        key,
        encrypted.buffer as ArrayBuffer
      );

      const decoder = new TextDecoder();
      return decoder.decode(decrypted);
    } catch (error) {
      if (error instanceof DOMException) {
        if (error.name === 'InvalidCharacterError') {
          throw new Error('Failed to decode encrypted data: the string is not correctly encoded in base64');
        } else if (error.name === 'OperationError') {
          throw new Error('Failed to decrypt data: incorrect key or corrupted data');
        }
      }
      const errorMessage = error instanceof Error ? error.message : String(error);
      if (errorMessage && errorMessage.includes('Invalid encrypted data:')) {
        throw error;
      }
      throw new Error(`Decryption failed: ${errorMessage}`);
    }
  }

  /**
   * Derive a key from a passphrase using PBKDF2 (fallback for web)
   * Note: Argon2id would require WebAssembly implementation
   */
  static async deriveKeyFromPassphrase(
    passphrase: string,
    salt: Uint8Array
  ): Promise<CryptoKey> {
    const encoder = new TextEncoder();
    const passphraseData = encoder.encode(passphrase);

    const key = await window.crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: salt.buffer as ArrayBuffer,
        iterations: 100000,
        hash: 'SHA-256',
      },
      await window.crypto.subtle.importKey(
        'raw',
        passphraseData.buffer as ArrayBuffer,
        'PBKDF2',
        false,
        ['deriveBits', 'deriveKey']
      ),
      {
        name: this.ALGORITHM,
        length: this.KEY_LENGTH,
      },
      true,
      ['encrypt', 'decrypt']
    );

    return key;
  }

  /**
   * Generate a random salt for key derivation
   */
  static generateSalt(): Uint8Array {
    return window.crypto.getRandomValues(new Uint8Array(16)); // 128 bits
  }

  /**
   * Encrypt binary data (for media files)
   */
  static async encryptBytes(key: CryptoKey, data: Uint8Array): Promise<string> {
    const iv = this.generateIv();

    const encrypted = await window.crypto.subtle.encrypt(
      {
        name: this.ALGORITHM,
        iv: iv,
        tagLength: this.TAG_LENGTH,
      },
      key,
      data
    );

    // Combine IV + encrypted data
    const combined = new Uint8Array(iv.length + encrypted.byteLength);
    combined.set(iv);
    combined.set(new Uint8Array(encrypted), iv.length);

    // Convert Uint8Array to base64 without stack overflow
    let binary = '';
    for (let i = 0; i < combined.length; i++) {
      binary += String.fromCharCode(combined[i]);
    }
    return btoa(binary);
  }

  /**
   * Decrypt binary data (for media files)
   */
  static async decryptBytes(key: CryptoKey, encryptedData: string): Promise<Uint8Array> {
    const binaryString = atob(encryptedData);
    const combined = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      combined[i] = binaryString.charCodeAt(i);
    }

    // Extract IV and encrypted data
    const iv = combined.slice(0, this.IV_LENGTH);
    const encrypted = combined.slice(this.IV_LENGTH);

    const decrypted = await window.crypto.subtle.decrypt(
      {
        name: this.ALGORITHM,
        iv: iv,
        tagLength: this.TAG_LENGTH,
      },
      key,
      encrypted.buffer as ArrayBuffer
    );

    return new Uint8Array(decrypted);
  }

  /**
   * Argon2id implementation using WebAssembly (placeholder)
   * In a real implementation, you would load an Argon2 WASM module
   */
  static async deriveKeyWithArgon2id(
    passphrase: string,
    salt: Uint8Array
  ): Promise<Uint8Array> {
    // This is a placeholder implementation
    // In production, you would use a library like 'argon2-browser'
    // For now, we'll fall back to PBKDF2 with higher iterations
    
    console.warn('Argon2id not available in browser, falling back to PBKDF2');
    const encoder = new TextEncoder();
    const passphraseData = encoder.encode(passphrase);

    const key = await window.crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: salt.buffer as ArrayBuffer,
        iterations: 200000, // Higher iterations for better security
        hash: 'SHA-256',
      },
      await window.crypto.subtle.importKey(
        'raw',
        passphraseData.buffer as ArrayBuffer,
        'PBKDF2',
        false,
        ['deriveBits']
      ),
      256 // 256 bits
    );

    return new Uint8Array(key);
  }
}
