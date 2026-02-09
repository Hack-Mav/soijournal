// Enhanced encryption utilities using Web Crypto API
export class EncryptionService {
	private static readonly ALGORITHM = 'AES-GCM';
	private static readonly KEY_LENGTH = 32;
	private static readonly IV_LENGTH = 12;
	private static readonly SALT_LENGTH = 32;
	private static readonly ITERATIONS = 100000;

	static async generateKey(): Promise<string> {
		const key = await crypto.subtle.generateKey(
			{
				name: this.ALGORITHM,
				length: 256,
			},
			true,
			['encrypt', 'decrypt']
		);
		const exported = await crypto.subtle.exportKey('raw', key);
		return btoa(String.fromCharCode(...new Uint8Array(exported)));
	}

	static async deriveKeyFromPassphrase(passphrase: string, salt?: Uint8Array): Promise<string> {
		const encoder = new TextEncoder();
		const passphraseBytes = encoder.encode(passphrase);
		const keyMaterial = await crypto.subtle.importKey(
			'raw',
			passphraseBytes.buffer,
			{ name: 'PBKDF2' },
			false,
			['deriveKey']
		);

		const actualSalt = salt || crypto.getRandomValues(new Uint8Array(this.SALT_LENGTH));
		
		const derivedKey = await crypto.subtle.deriveKey(
			{
				name: 'PBKDF2',
				salt: actualSalt.buffer as ArrayBuffer,
				iterations: this.ITERATIONS,
				hash: 'SHA-256',
			},
			keyMaterial,
			{
				name: this.ALGORITHM,
				length: 256,
			},
			true,
			['encrypt', 'decrypt']
		);

		const exported = await crypto.subtle.exportKey('raw', derivedKey);
		const combined = new Uint8Array(actualSalt.length + exported.byteLength);
		combined.set(actualSalt);
		combined.set(new Uint8Array(exported), actualSalt.length);
		
		return btoa(String.fromCharCode(...combined));
	}

	static async encrypt(plaintext: string, key: string): Promise<string> {
		const keyData = this.extractKeyData(key);
		const keyBuffer = keyData.keyBuffer;
		const cryptoKey = await crypto.subtle.importKey(
			'raw',
			keyBuffer.buffer as ArrayBuffer,
			{ name: this.ALGORITHM },
			false,
			['encrypt']
		);
		
		const iv = crypto.getRandomValues(new Uint8Array(this.IV_LENGTH));
		const plaintextBytes = new TextEncoder().encode(plaintext);
		
		const encrypted = await crypto.subtle.encrypt(
			{
				name: this.ALGORITHM,
				iv: iv.buffer as ArrayBuffer,
			},
			cryptoKey,
			plaintextBytes.buffer as ArrayBuffer
		);
		
		// Combine iv + encrypted data
		const combined = new Uint8Array(iv.length + encrypted.byteLength);
		combined.set(iv);
		combined.set(new Uint8Array(encrypted), iv.length);
		
		return btoa(String.fromCharCode(...combined));
	}

	static async decrypt(encryptedData: string, key: string): Promise<string> {
		const keyData = this.extractKeyData(key);
		const keyBuffer = keyData.keyBuffer;
		const combined = Uint8Array.from(atob(encryptedData), c => c.charCodeAt(0));
		
		// Extract iv and encrypted data
		const iv = combined.slice(0, this.IV_LENGTH);
		const encrypted = combined.slice(this.IV_LENGTH);
		
		const cryptoKey = await crypto.subtle.importKey(
			'raw',
			keyBuffer.buffer as ArrayBuffer,
			{ name: this.ALGORITHM },
			false,
			['decrypt']
		);
		
		const decrypted = await crypto.subtle.decrypt(
			{
				name: this.ALGORITHM,
				iv: iv.buffer as ArrayBuffer,
			},
			cryptoKey,
			encrypted.buffer as ArrayBuffer
		);
		
		return new TextDecoder().decode(decrypted);
	}

	private static extractKeyData(encodedKey: string): { keyBuffer: Uint8Array; salt?: Uint8Array } {
		const decoded = Uint8Array.from(atob(encodedKey), c => c.charCodeAt(0));
		
		// Check if this is a derived key (contains salt) or raw key
		if (decoded.length === this.SALT_LENGTH + this.KEY_LENGTH) {
			return {
				salt: decoded.slice(0, this.SALT_LENGTH),
				keyBuffer: decoded.slice(this.SALT_LENGTH)
			};
		}
		
		// Raw key
		return { keyBuffer: decoded };
	}

	static async hashPassword(password: string, salt?: Uint8Array): Promise<string> {
		const encoder = new TextEncoder();
		const passwordBytes = encoder.encode(password);
		const actualSalt = salt || crypto.getRandomValues(new Uint8Array(this.SALT_LENGTH));
		
		const keyMaterial = await crypto.subtle.importKey(
			'raw',
			passwordBytes.buffer as ArrayBuffer,
			{ name: 'PBKDF2' },
			false,
			['deriveKey']
		);

		const derivedKey = await crypto.subtle.deriveKey(
			{
				name: 'PBKDF2',
				salt: actualSalt.buffer as ArrayBuffer,
				iterations: this.ITERATIONS,
				hash: 'SHA-256',
			},
			keyMaterial,
			{ name: 'AES-GCM', length: 256 },
			true,
			[]
		);

		const exported = await crypto.subtle.exportKey('raw', derivedKey);
		const combined = new Uint8Array(actualSalt.length + exported.byteLength);
		combined.set(actualSalt);
		combined.set(new Uint8Array(exported), actualSalt.length);
		
		return btoa(String.fromCharCode(...combined));
	}

	static async generateDatabaseKey(): Promise<string> {
		return this.generateKey();
	}
}

// Default encryption functions using a generated key
let databaseKey: string | null = null;

export async function initializeEncryption(): Promise<void> {
	if (!databaseKey) {
		// Try to get from localStorage first
		const storedKey = localStorage.getItem('soljournal_db_key');
		if (storedKey) {
			databaseKey = storedKey;
		} else {
			// Generate new key and store it
			databaseKey = await EncryptionService.generateDatabaseKey();
			localStorage.setItem('soljournal_db_key', databaseKey);
		}
	}
}

export async function encrypt(plaintext: string): Promise<string> {
	await initializeEncryption();
	return EncryptionService.encrypt(plaintext, databaseKey!);
}

export async function decrypt(encryptedData: string): Promise<string> {
	await initializeEncryption();
	return EncryptionService.decrypt(encryptedData, databaseKey!);
}

export async function getDatabaseKey(): Promise<string> {
	await initializeEncryption();
	return databaseKey!;
}
