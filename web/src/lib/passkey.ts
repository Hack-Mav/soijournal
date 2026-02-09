// WebAuthn passkey service for web platform

export interface PasskeyCredential {
  id: string;
  username: string;
  displayName: string;
  userId: string;
  createdAt: Date;
}

export interface PasskeyAuthenticationResult {
  credentialId: string;
  username: string;
  displayName: string;
  userId: string;
  authenticatedAt: Date;
}

export class PasskeyService {
  private static readonly RP_ID = 'localhost'; // Change to your domain in production
  private static readonly RP_NAME = 'SolJournal';
  private static readonly STORAGE_PREFIX = 'passkey_';

  static async initialize(): Promise<void> {
    try {
      // Check if WebAuthn is supported
      if (!window.PublicKeyCredential) {
        throw new PasskeyException('WebAuthn is not supported on this browser');
      }

      // Check if platform authenticator is available
      const available = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
      if (!available) {
        console.warn('Platform authenticator (passkeys) not available');
      }
    } catch (error) {
      throw new PasskeyException(`Failed to initialize passkey service: ${error}`);
    }
  }

  static async registerPasskey(options: {
    username: string;
    displayName: string;
    userId?: string;
  }): Promise<PasskeyCredential> {
    try {
      const { username, displayName, userId = crypto.randomUUID() } = options;

      const credentialCreationOptions: CredentialCreationOptions = {
        publicKey: {
          challenge: this.generateChallenge(),
          rp: {
            id: this.RP_ID,
            name: this.RP_NAME,
          },
          user: {
            id: new TextEncoder().encode(userId),
            name: username,
            displayName: displayName,
          },
          pubKeyCredParams: [
            { alg: -7, type: 'public-key' }, // ES256
            { alg: -257, type: 'public-key' }, // RS256
          ],
          authenticatorSelection: {
            authenticatorAttachment: 'platform',
            userVerification: 'required',
            residentKey: 'required',
          },
          timeout: 60000,
          attestation: 'none',
        },
      };

      const credential = (await navigator.credentials.create(credentialCreationOptions)) as PublicKeyCredential;
      
      if (!credential) {
        throw new PasskeyException('Failed to create passkey credential');
      }

      const response = credential.response as AuthenticatorAttestationResponse;
      const publicKeyArray = new Uint8Array(response.getPublicKey() || []);
      
      if (publicKeyArray.length === 0) {
        throw new PasskeyException('Failed to get public key from credential');
      }

      // Store passkey metadata
      await this.storePasskeyMetadata({
        credentialId: credential.id,
        username,
        displayName,
        userId,
        publicKey: this.arrayBufferToBase64(publicKeyArray.buffer),
      });

      return {
        id: credential.id,
        username,
        displayName,
        userId,
        createdAt: new Date(),
      };
    } catch (error) {
      throw new PasskeyException(`Failed to register passkey: ${error}`);
    }
  }

  static async authenticateWithPasskey(options: {
    username?: string;
  } = {}): Promise<PasskeyAuthenticationResult> {
    try {
      const { username } = options;
      
      // Get stored passkey IDs
      const storedPasskeys = await this.getStoredPasskeyIds(username);
      
      if (storedPasskeys.length === 0) {
        throw new PasskeyException('No passkeys found for authentication');
      }

      const credentialRequestOptions: CredentialRequestOptions = {
        publicKey: {
          challenge: this.generateChallenge(),
          allowCredentials: storedPasskeys.map(id => ({
            type: 'public-key',
            id: this.base64ToArrayBuffer(id),
            transports: ['internal', 'hybrid', 'usb', 'nfc', 'ble'],
          })),
          userVerification: 'required',
          timeout: 60000,
        },
      };

      const credential = (await navigator.credentials.get(credentialRequestOptions)) as PublicKeyCredential;
      
      if (!credential) {
        throw new PasskeyException('Failed to authenticate with passkey');
      }

      // Get associated user info
      const passkeyInfo = await this.getPasskeyInfo(credential.id);
      
      return {
        credentialId: credential.id,
        username: passkeyInfo.username,
        displayName: passkeyInfo.displayName,
        userId: passkeyInfo.userId,
        authenticatedAt: new Date(),
      };
    } catch (error) {
      throw new PasskeyException(`Passkey authentication failed: ${error}`);
    }
  }

  static async getRegisteredPasskeys(options: {
    username?: string;
  } = {}): Promise<PasskeyCredential[]> {
    try {
      const { username } = options;
      const passkeys: PasskeyCredential[] = [];
      
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith(this.STORAGE_PREFIX)) {
          try {
            const data = JSON.parse(localStorage.getItem(key) || '{}');
            if (!username || data.username === username) {
              passkeys.push({
                id: data.credentialId,
                username: data.username,
                displayName: data.displayName,
                userId: data.userId,
                createdAt: new Date(data.createdAt),
              });
            }
          } catch (e) {
            // Skip invalid entries
            continue;
          }
        }
      }
      
      return passkeys;
    } catch (error) {
      throw new PasskeyException(`Failed to get registered passkeys: ${error}`);
    }
  }

  static async deletePasskey(credentialId: string): Promise<boolean> {
    try {
      localStorage.removeItem(`${this.STORAGE_PREFIX}${credentialId}`);
      return true;
    } catch (error) {
      throw new PasskeyException(`Failed to delete passkey: ${error}`);
    }
  }

  static async deleteAllPasskeys(options: {
    username?: string;
  } = {}): Promise<boolean> {
    try {
      const { username } = options;
      const keysToDelete: string[] = [];
      
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith(this.STORAGE_PREFIX)) {
          try {
            const data = JSON.parse(localStorage.getItem(key) || '{}');
            if (!username || data.username === username) {
              keysToDelete.push(key);
            }
          } catch (e) {
            // Skip invalid entries
            continue;
          }
        }
      }
      
      keysToDelete.forEach(key => localStorage.removeItem(key));
      return true;
    } catch (error) {
      throw new PasskeyException(`Failed to delete passkeys: ${error}`);
    }
  }

  static async hasRegisteredPasskeys(options: {
    username?: string;
  } = {}): Promise<boolean> {
    try {
      const passkeys = await this.getRegisteredPasskeys(options);
      return passkeys.length > 0;
    } catch (error) {
      return false;
    }
  }

  private static generateChallenge(): ArrayBuffer {
    const challenge = new Uint8Array(32);
    crypto.getRandomValues(challenge);
    return challenge.buffer;
  }

  private static base64ToArrayBuffer(base64: string): ArrayBuffer {
    const binaryString = atob(base64.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes.buffer;
  }

  private static arrayBufferToBase64(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
  }

  private static async storePasskeyMetadata(data: {
    credentialId: string;
    username: string;
    displayName: string;
    userId: string;
    publicKey: string;
  }): Promise<void> {
    const metadata = {
      ...data,
      createdAt: new Date().toISOString(),
    };
    
    localStorage.setItem(`${this.STORAGE_PREFIX}${data.credentialId}`, JSON.stringify(metadata));
  }

  private static async getStoredPasskeyIds(username?: string): Promise<string[]> {
    const passkeyIds: string[] = [];
    
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(this.STORAGE_PREFIX)) {
        try {
          const data = JSON.parse(localStorage.getItem(key) || '{}');
          if (!username || data.username === username) {
            passkeyIds.push(data.credentialId);
          }
        } catch (e) {
          // Skip invalid entries
          continue;
        }
      }
    }
    
    return passkeyIds;
  }

  private static async getPasskeyInfo(credentialId: string): Promise<{
    username: string;
    displayName: string;
    userId: string;
  }> {
    const stored = localStorage.getItem(`${this.STORAGE_PREFIX}${credentialId}`);
    if (!stored) {
      throw new PasskeyException(`Passkey not found: ${credentialId}`);
    }
    
    const data = JSON.parse(stored);
    return {
      username: data.username,
      displayName: data.displayName,
      userId: data.userId,
    };
  }
}

export class PasskeyException extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PasskeyException';
  }
}
