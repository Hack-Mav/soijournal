import initSqlJs from 'sql.js';
import type { Database } from 'sql.js';
import { EncryptionService } from './encryption';
import { KeyManager } from './key_manager';
import type { JournalEntry, MoodEntry } from '$lib/types';
import { MigrationService } from './migrations';
import { getSyncEngine } from './sync';
import { 
  TypeGuards, 
  InputValidator, 
  InputSanitizer,
  ErrorHandler, 
  SafeOperation 
} from './validation';

export class DatabaseService {
	private db: Database | null = null;
	private readonly dbName = 'soljournal.db';
	private readonly dbVersion = 1;
	private initPromise: Promise<void> | null = null;
	private isInitialized = false;

	async initialize(): Promise<void> {
		// If already initializing, return the existing promise
		if (this.initPromise) {
			return this.initPromise;
		}

		// If already initialized, return immediately
		if (this.isInitialized) {
			return;
		}

		this.initPromise = this._doInitialize();
		return this.initPromise;
	}

	async clearAllData(): Promise<void> {
		// Clear all localStorage data
		localStorage.removeItem('soljournal_db');
		localStorage.removeItem('soljournal_master_key');
		localStorage.removeItem('soljournal_database_key');
		
		// Remove all entry keys
		const keys = Object.keys(localStorage).filter(k => k.startsWith('soljournal_entry_key'));
		keys.forEach(key => localStorage.removeItem(key));
		
		// Clear backup-related data
		localStorage.removeItem('soljournal_backup_schedule');
		localStorage.removeItem('soljournal_backup_history');
		
		console.log('All local storage data cleared');
		
		// Close and reset database
		if (this.db) {
			this.db.close();
			this.db = null;
		}
		this.isInitialized = false;
		this.initPromise = null;
		
		console.log('Database reset complete');
	}

	/**
	 * Clear corrupted entries that cannot be decrypted
	 */
	async clearCorruptedEntries(): Promise<number> {
		await this.ensureInitialized();
		if (!this.db) throw new Error('Database not initialized');
		
		const allEntries = await this.getAllEntries();
		const corruptedEntries = allEntries.filter(entry => 
			entry.content_encrypted.includes('[CORRUPTED DATA]')
		);
		
		console.log(`Found ${corruptedEntries.length} corrupted entries to clear`);
		
		for (const entry of corruptedEntries) {
			await this.deleteEntry(entry.id);
			console.log(`Deleted corrupted entry: ${entry.id}`);
		}
		
		return corruptedEntries.length;
	}

	private async _doInitialize(): Promise<void> {
		try {
			// Initialize key management system
			await KeyManager.initialize();
			
			// Initialize SQL.js
			const SQLModule = await initSqlJs({
				locateFile: (file: string) => `/${file}`
			});

			// Try to load existing database from IndexedDB
			const data = await this.loadDatabaseFromStorage();
			
			this.db = new SQLModule.Database(data);
			
			// Configure database for performance and crash safety
			this.configureDatabase();
			
			// Run migrations
			const migrationService = new MigrationService(this.db);
			await migrationService.migrateTo();
			
			this.isInitialized = true;
			console.log('Database initialized successfully');
		} catch (error) {
			console.error('Failed to initialize database:', error);
			this.initPromise = null; // Reset to allow retry
			throw new Error('Database initialization failed');
		}
	}

	private configureDatabase(): void {
		if (!this.db) throw new Error('Database not initialized');
		
		// Enable WAL mode for performance and crash safety
		this.db.run('PRAGMA journal_mode = WAL;');
		// Optimize for performance
		this.db.run('PRAGMA synchronous = NORMAL;');
		this.db.run('PRAGMA cache_size = 10000;');
		this.db.run('PRAGMA temp_store = MEMORY;');
		this.db.run('PRAGMA mmap_size = 268435456;'); // 256MB memory mapping
		
		console.log('Database configured with WAL mode and optimizations');
	}

	private async loadDatabaseFromStorage(): Promise<Uint8Array | undefined> {
		try {
			const encryptedData = localStorage.getItem('soljournal_db');
			if (encryptedData) {
				const databaseKey = KeyManager.getDatabaseKey();
				const decryptedData = await EncryptionService.decrypt(databaseKey, encryptedData);
				return new Uint8Array(JSON.parse(decryptedData));
			}
		} catch (error) {
			console.warn('Failed to load existing database:', error);
			// Clear incompatible encrypted data to start fresh
			localStorage.removeItem('soljournal_db');
			console.log('Cleared incompatible encrypted data from localStorage');
		}
		return undefined;
	}

	/**
	 * Fix corrupted entries in the database
	 */
	async fixCorruptedEntries(): Promise<{ fixed: number; errors: string[] }> {
		await this.ensureInitialized();
		if (!this.db) throw new Error('Database not initialized');
		
		const errors: string[] = [];
		let fixed = 0;
		
		try {
			// Get all entries
			const allEntries = await this.getAllEntries();
			
			for (const entry of allEntries) {
				if (entry.content_encrypted.includes('[CORRUPTED DATA]')) {
					// Delete corrupted entries
					await this.deleteEntry(entry.id);
					fixed++;
					console.log(`Deleted corrupted entry: ${entry.id}`);
				}
			}
		} catch (error) {
			const errorMessage = error instanceof Error ? error.message : String(error);
			errors.push(`Failed to fix corrupted entries: ${errorMessage}`);
		}
		
		return { fixed, errors };
	}

	private async saveDatabaseToStorage(): Promise<void> {
		if (!this.db) throw new Error('Database not initialized');

		try {
			const data = this.db.export();
			const dataJson = JSON.stringify(Array.from(data));
			const databaseKey = KeyManager.getDatabaseKey();
			const encryptedData = await EncryptionService.encrypt(databaseKey, dataJson);
			localStorage.setItem('soljournal_db', encryptedData);
		} catch (error) {
			console.error('Failed to save database:', error);
			throw ErrorHandler.wrapError(error, 'Database backup failed');
		}
	}

	/**
	 * Create a new journal entry
	 */
	async createEntry(entry: Omit<JournalEntry, 'id' | 'createdAt' | 'updatedAt'>): Promise<JournalEntry> {
		const result = await SafeOperation.safeAsync(async () => {
			await this.ensureInitialized();
			this.validateDatabaseState();
			
			// Validate input
			const validation = InputValidator.validateJournalEntry(entry.content_encrypted, entry.mood);
			if (!validation.isValid) {
				throw ErrorHandler.createValidationError('Invalid journal entry data', validation.errors);
			}
			
			// Log warnings if any
			if (validation.warnings.length > 0) {
				console.warn('Journal entry validation warnings:', validation.warnings);
			}
			
			try {
				if (!this.db) throw new Error('Database not initialized');
				
				const id = crypto.randomUUID();
				if (!TypeGuards.isValidUUID(id)) {
					throw ErrorHandler.createDatabaseError('Failed to generate valid UUID for entry', 'createEntry');
				}
				
				const now = new Date().toISOString();
				if (!TypeGuards.isValidString(now)) {
					throw ErrorHandler.createDatabaseError('Failed to generate valid timestamp', 'createEntry');
				}
				
				// Get entry-specific encryption key
				const entryKey = await KeyManager.getOrCreateEntryKey(id);
				
				// Sanitize content before encryption
				const sanitizedContent = InputSanitizer.sanitizeForDatabase(entry.content_encrypted);
				
				// Encrypt the content
				const encryptedContent = await EncryptionService.encrypt(entryKey, sanitizedContent);
				
				const stmt = this.db.prepare(`
					INSERT INTO entries (
						id, content_encrypted, mood, created_at, updated_at
					) VALUES (?, ?, ?, ?, ?)
				`);
				
				if (!stmt) {
					throw ErrorHandler.createDatabaseError('Failed to prepare database statement', 'createEntry');
				}
				
				try {
					stmt.run([
						id,
						encryptedContent,
						InputSanitizer.sanitizeForDatabase(entry.mood || null),
						now,
						now
					]);
				} finally {
					stmt.free();
				}
				
				await this.logAuditAction('entry_created', { entry_id: id });
				await this.saveDatabaseToStorage();
				
				return {
					id,
					content_encrypted: entry.content_encrypted,
					mood: entry.mood,
					createdAt: now,
					updatedAt: now
				};
			} catch (error) {
				if (error instanceof Error && error.name === 'ValidationError') {
					throw error;
				}
				throw ErrorHandler.wrapError(error, 'Failed to create journal entry');
			}
		}, undefined, 'database-createEntry');
		
		if (result === null) {
			throw ErrorHandler.createDatabaseError('Entry creation failed', 'createEntry');
		}
		return result;
	}

	async getEntry(id: string): Promise<JournalEntry | null> {
		await this.ensureInitialized();
		if (!this.db) throw new Error('Database not initialized');
		
		const stmt = this.db.prepare('SELECT * FROM entries WHERE id = ?');
		const result = stmt.get([id]) as any;
		stmt.free();
		
		if (!result) return null;
		
		// Handle null or undefined content immediately
		if (!result.content_encrypted) {
			console.warn(`Entry ${id} has null or undefined content`);
			return {
				id: result.id,
				content_encrypted: '[CORRUPTED DATA - Missing content]',
				mood: result.mood,
				createdAt: result.created_at,
				updatedAt: result.updated_at
			};
		}
		
		// Check for already marked corrupted data
		if (result.content_encrypted.includes('[CORRUPTED DATA]')) {
			return {
				id: result.id,
				content_encrypted: result.content_encrypted,
				mood: result.mood,
				createdAt: result.created_at,
				updatedAt: result.updated_at
			};
		}
		
		// Get entry-specific key to decrypt content
		const entryKey = await KeyManager.getOrCreateEntryKey(id);
		
		try {
			const decryptedContent = await EncryptionService.decrypt(entryKey, result.content_encrypted);
			
			return {
				id: result.id,
				content_encrypted: decryptedContent,
				mood: result.mood,
				createdAt: result.created_at,
				updatedAt: result.updated_at
			};
		} catch (decryptError) {
			console.error(`Failed to decrypt entry ${id}:`, decryptError);
			
			// Check if this is legacy unencrypted data
			if (typeof result.content_encrypted === 'string') {
				// Better detection of plain text vs encrypted data
				const hasPlainTextIndicators = /\s|[.,!?;:'"()\[\]{}]/.test(result.content_encrypted) ||
											/^[a-zA-Z\s]+$/.test(result.content_encrypted) ||
											result.content_encrypted.length < 20;
				
				// Check if it looks like base64 encrypted data
				const looksLikeBase64 = /^[A-Za-z0-9+/]*={0,2}$/.test(result.content_encrypted) && 
									  result.content_encrypted.length > 20 &&
									  !/\s/.test(result.content_encrypted);
				
				if (hasPlainTextIndicators && !looksLikeBase64) {
					console.log(`Migrating legacy unencrypted entry ${id}`);
					// This looks like unencrypted text, return it directly
					// and migrate it to encrypted format on next save
					return {
						id: result.id,
						content_encrypted: result.content_encrypted,
						mood: result.mood,
						createdAt: result.created_at,
						updatedAt: result.updated_at
					};
				}
			}
			
			// Try to regenerate the entry key and attempt decryption once more
			try {
				console.log(`Attempting to regenerate key for entry ${id}`);
				// Clear the cached key for this entry
				const entryKeyPrefix = 'soljournal_entry_key_';
				localStorage.removeItem(entryKeyPrefix + id);
				
				// Get a fresh key
				const freshEntryKey = await KeyManager.getOrCreateEntryKey(id);
				const decryptedContent = await EncryptionService.decrypt(freshEntryKey, result.content_encrypted);
				
				console.log(`Successfully decrypted entry ${id} with fresh key`);
				return {
					id: result.id,
					content_encrypted: decryptedContent,
					mood: result.mood,
					createdAt: result.created_at,
					updatedAt: result.updated_at
				};
			} catch (retryError) {
				console.error(`Retry failed for entry ${id}:`, retryError);
				
				// Return entry with corrupted content indicator and more helpful message
				return {
					id: result.id,
					content_encrypted: '[CORRUPTED DATA - Unable to decrypt. The entry may have been created with a different encryption key.]',
					mood: result.mood,
					createdAt: result.created_at,
					updatedAt: result.updated_at
				};
			}
		}
	}

	async getAllEntries(): Promise<JournalEntry[]> {
		await this.ensureInitialized();
		if (!this.db) throw new Error('Database not initialized');
		
		// First check if entries table exists and has data
		const tableCheck = this.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='entries'");
		const tableResult = tableCheck.get();
		tableCheck.free();
		console.log('Entries table exists:', !!tableResult);
		
		if (!tableResult) {
			console.log('Entries table does not exist!');
			return [];
		}
		
		const countStmt = this.db.prepare('SELECT COUNT(*) as count FROM entries');
		const countResult = countStmt.get();
		countStmt.free();
		const totalCount = Number(countResult?.count ?? 0);
		console.log('Total entries in database:', totalCount);
		
		// Debug: Inspect raw entries table content
		const debugStmt = this.db.prepare('SELECT id, created_at, updated_at, mood FROM entries');
		const debugRows: any[] = [];
		while (debugStmt.step()) {
			debugRows.push(debugStmt.getAsObject());
		}
		debugStmt.free();
		console.log('Raw entries table rows (without content):', debugRows);
		
		// Use debugRows length as fallback for count
		const actualCount = debugRows.length;
		console.log('Actual row count from debug query:', actualCount);
		
		if (actualCount === 0) {
			console.log('Database is empty - no entries found');
			return [];
		}
		
		const stmt = this.db.prepare('SELECT * FROM entries ORDER BY created_at DESC');
		const results: any[] = [];
		
		while (stmt.step()) {
			results.push(stmt.getAsObject());
		}
		
		stmt.free();
		
		console.log(`Found ${results.length} raw entries in database:`, results);
		
		const entries: JournalEntry[] = [];
		
		for (const row of results) {
			// Handle null or undefined content immediately
			if (!row.content_encrypted) {
				console.warn(`Entry ${row.id} has null or undefined content`);
				entries.push({
					id: row.id,
					content_encrypted: '[CORRUPTED DATA - Missing content]',
					mood: row.mood,
					createdAt: row.created_at,
					updatedAt: row.updated_at
				});
				continue; // Skip to next entry
			}
			
			// Check for already marked corrupted data
			if (row.content_encrypted.includes('[CORRUPTED DATA]')) {
				entries.push({
					id: row.id,
					content_encrypted: row.content_encrypted,
					mood: row.mood,
					createdAt: row.created_at,
					updatedAt: row.updated_at
				});
				continue; // Skip to next entry
			}
			
			// Get entry-specific key to decrypt content
			const entryKey = await KeyManager.getOrCreateEntryKey(row.id);
			
			try {
				const decryptedContent = await EncryptionService.decrypt(entryKey, row.content_encrypted);
				
				entries.push({
					id: row.id,
					content_encrypted: decryptedContent,
					mood: row.mood,
					createdAt: row.created_at,
					updatedAt: row.updated_at
				});
			} catch (decryptError) {
				console.error(`Failed to decrypt entry ${row.id}:`, decryptError);
				
				// Check if this is legacy unencrypted data
				if (typeof row.content_encrypted === 'string') {
					// Better detection of plain text vs encrypted data
					const isEncrypted = /^[A-Za-z0-9+/]*={0,2}$/.test(row.content_encrypted) && 
										row.content_encrypted.length > 20 &&
										row.content_encrypted.includes('/');
					
					if (!isEncrypted) {
						console.log(`Migrating legacy unencrypted entry ${row.id}`);
						// This looks like unencrypted text, return it directly
						// and migrate it to encrypted format on next save
						entries.push({
							id: row.id,
							content_encrypted: row.content_encrypted,
							mood: row.mood,
							createdAt: row.created_at,
							updatedAt: row.updated_at
						});
						continue; // Skip to next entry
					}
				}
				
				// Try to regenerate the entry key and attempt decryption once more
				try {
					console.log(`Attempting to regenerate key for entry ${row.id}`);
					// Clear the cached key for this entry
					const entryKeyPrefix = 'soljournal_entry_key_';
					localStorage.removeItem(entryKeyPrefix + row.id);
					
					// Get a fresh key
					const freshEntryKey = await KeyManager.getOrCreateEntryKey(row.id);
					const decryptedContent = await EncryptionService.decrypt(freshEntryKey, row.content_encrypted);
					
					console.log(`Successfully decrypted entry ${row.id} with fresh key`);
					entries.push({
						id: row.id,
						content_encrypted: decryptedContent,
						mood: row.mood,
						createdAt: row.created_at,
						updatedAt: row.updated_at
					});
				} catch (retryError) {
					console.error(`Retry failed for entry ${row.id}:`, retryError);
					
					// Add entry with corrupted content indicator
					entries.push({
						id: row.id,
						content_encrypted: '[CORRUPTED DATA - Unable to decrypt]',
						mood: row.mood,
						createdAt: row.created_at,
						updatedAt: row.updated_at
					});
				}
			}
		}
		
		console.log(`Returning ${entries.length} processed entries:`, entries);
		return entries;
	}

	async updateEntry(id: string, updates: Partial<JournalEntry>): Promise<JournalEntry> {
		await this.ensureInitialized();
		if (!this.db) throw new Error('Database not initialized');
		
		const existing = await this.getEntry(id);
		if (!existing) throw new Error('Entry not found');
		
		const updated = { ...existing, ...updates, updatedAt: new Date().toISOString() };
		
		// Get entry-specific key and encrypt new content
		const entryKey = await KeyManager.getOrCreateEntryKey(id);
		const encryptedContent = await EncryptionService.encrypt(entryKey, updated.content_encrypted);
		
		const stmt = this.db.prepare(`
			UPDATE entries SET 
				content_encrypted = ?, mood = ?, updated_at = ?
			WHERE id = ?
		`);
		
		stmt.run([
			encryptedContent,
			updated.mood || null,
			updated.updatedAt,
			id
		]);
		
		stmt.free();
		
		await this.logAuditAction('entry_updated', { entry_id: id });
		await this.saveDatabaseToStorage();
		
		// Log operation for sync
		try {
			const syncEngine = getSyncEngine();
			await syncEngine.getSyncManager().logEntryUpdate(id, updates, existing);
		} catch (syncError) {
			console.warn('Failed to log sync operation:', syncError);
		}
		
		return updated;
	}

	async deleteEntry(id: string): Promise<void> {
		await this.ensureInitialized();
		if (!this.db) throw new Error('Database not initialized');
		
		// Get entry data before deletion for sync logging
		const existing = await this.getEntry(id);
		
		const stmt = this.db.prepare('DELETE FROM entries WHERE id = ?');
		stmt.run([id]);
		stmt.free();
		
		await this.logAuditAction('entry_deleted', { entry_id: id });
		await this.saveDatabaseToStorage();
		
		// Log operation for sync
		if (existing) {
			try {
				const syncEngine = getSyncEngine();
				await syncEngine.getSyncManager().logEntryDelete(id, existing);
			} catch (syncError) {
				console.warn('Failed to log sync operation:', syncError);
			}
		}
	}

	async createMoodEntry(mood: Omit<MoodEntry, 'id' | 'createdAt'>): Promise<MoodEntry> {
		await this.ensureInitialized();
		if (!this.db) throw new Error('Database not initialized');
		
		const id = crypto.randomUUID();
		const now = new Date().toISOString();
		
		const stmt = this.db.prepare(`
			INSERT OR REPLACE INTO moods (id, date, mood, created_at)
			VALUES (?, ?, ?, ?)
		`);
		
		stmt.run([id, mood.date, mood.mood, now]);
		stmt.free();
		
		await this.logAuditAction('mood_created', { date: mood.date });
		await this.saveDatabaseToStorage();
		
		// Log operation for sync
		try {
			const syncEngine = getSyncEngine();
			await syncEngine.getSyncManager().logMoodCreate({
				id,
				...mood,
				createdAt: now
			});
		} catch (syncError) {
			console.warn('Failed to log sync operation:', syncError);
		}
		
		return {
			id,
			...mood,
			createdAt: now
		};
	}

	async getMoodByDate(date: string): Promise<MoodEntry | null> {
		await this.ensureInitialized();
		if (!this.db) throw new Error('Database not initialized');
		
		const stmt = this.db.prepare('SELECT * FROM moods WHERE date = ?');
		const result = stmt.get([date]) as any;
		stmt.free();
		
		if (!result) return null;
		
		return {
			id: result.id,
			date: result.date,
			mood: result.mood,
			createdAt: result.created_at
		};
	}

	async getAllMoods(): Promise<MoodEntry[]> {
		await this.ensureInitialized();
		if (!this.db) throw new Error('Database not initialized');
		
		const stmt = this.db.prepare('SELECT * FROM moods ORDER BY date DESC');
		const results: any[] = [];
		
		while (stmt.step()) {
			results.push(stmt.getAsObject());
		}
		
		stmt.free();
		
		return results.map(row => ({
			id: row.id,
			date: row.date,
			mood: row.mood,
			createdAt: row.created_at
		}));
	}

	async updateMoodEntry(id: string, updates: Partial<Pick<MoodEntry, 'mood'>>): Promise<MoodEntry> {
		await this.ensureInitialized();
		if (!this.db) throw new Error('Database not initialized');
		
		const updateFields: string[] = [];
		const updateValues: any[] = [];
		
		if (updates.mood !== undefined) {
			updateFields.push('mood = ?');
			updateValues.push(updates.mood);
		}
		
		if (updateFields.length === 0) {
			throw new Error('No valid fields to update');
		}
		
		updateValues.push(id);
		
		const stmt = this.db.prepare(`
			UPDATE moods 
			SET ${updateFields.join(', ')}
			WHERE id = ?
		`);
		
		stmt.run(updateValues);
		stmt.free();
		
		await this.saveDatabaseToStorage();
		
		// Get updated mood entry
		const updatedMood = await this.getMoodById(id);
		if (!updatedMood) {
			throw new Error('Failed to retrieve updated mood entry');
		}
		
		return updatedMood;
	}

	async getMoodById(id: string): Promise<MoodEntry | null> {
		await this.ensureInitialized();
		if (!this.db) throw new Error('Database not initialized');
		
		const stmt = this.db.prepare('SELECT * FROM moods WHERE id = ?');
		const result = stmt.get([id]) as any;
		stmt.free();
		
		if (!result) return null;
		
		return {
			id: result.id,
			date: result.date,
			mood: result.mood,
			createdAt: result.created_at
		};
	}

	private validateDatabaseState(): void {
		if (!this.db) {
			throw ErrorHandler.createDatabaseError('Database not initialized', 'validateDatabaseState');
		}
	}

	private async ensureInitialized(): Promise<void> {
		if (!this.isInitialized) {
			await this.initialize();
		}
	}

	private async logAuditAction(action: string, metadata: Record<string, any>): Promise<void> {
		if (!this.db) throw new Error('Database not initialized');
		
		const stmt = this.db.prepare(`
			INSERT INTO audit_logs (id, timestamp, action, metadata_encrypted)
			VALUES (?, ?, ?, ?)
		`);
		
		stmt.run([
			crypto.randomUUID(),
			new Date().toISOString(),
			action,
			JSON.stringify(metadata)
		]);
		
		stmt.free();
	}

	async exportDatabase(): Promise<ArrayBuffer> {
		await this.ensureInitialized();
		if (!this.db) throw new Error('Database not initialized');
		
		const data = this.db.export();
		// Create a new ArrayBuffer from the Uint8Array to ensure type safety
		const arrayBuffer = new ArrayBuffer(data.byteLength);
		const view = new Uint8Array(arrayBuffer);
		view.set(data);
		return arrayBuffer;
	}

	async close(): Promise<void> {
		if (this.db) {
			await this.saveDatabaseToStorage();
			this.db.close();
			this.db = null;
		}
	}
}

export const db = new DatabaseService();
export const database = db;
