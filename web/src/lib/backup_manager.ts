import { BackupService } from './backup';
import { cloudStorage } from './cloud_storage';
import type { CloudBackup } from './cloud_storage';
import { 
  TypeGuards, 
  InputValidator, 
  ErrorHandler, 
  SafeOperation 
} from './validation';

export interface BackupSchedule {
	id: string;
	enabled: boolean;
	frequency: 'daily' | 'weekly' | 'monthly';
	timeOfDay: string; // HH:MM format
	lastBackup?: string;
	nextBackup?: string;
	provider: 'cloudflare-r2' | 'supabase';
}

export interface BackupHistory {
	id: string;
	createdAt: string;
	type: 'full' | 'incremental';
	status: 'success' | 'failed' | 'in_progress';
	size: number;
	entryCount: number;
	moodCount: number;
	provider: string;
	error?: string;
}

export class BackupManager {
	private schedule: BackupSchedule | null = null;
	private history: BackupHistory[] = [];
	private isRunning = false;
	private backupTimer: NodeJS.Timeout | null = null;

	/**
	 * Initialize backup manager
	 */
	async initialize(): Promise<void> {
		return SafeOperation.safeAsync(async () => {
			try {
				// Load backup schedule from localStorage with validation
				const savedSchedule = localStorage.getItem('soljournal_backup_schedule');
				if (savedSchedule) {
					try {
						const parsedSchedule = JSON.parse(savedSchedule);
						const validation = InputValidator.validateBackupSchedule(parsedSchedule);
						
						if (validation.isValid) {
							this.schedule = parsedSchedule;
						} else {
							console.warn('Invalid backup schedule in localStorage:', validation.errors);
							localStorage.removeItem('soljournal_backup_schedule');
						}
					} catch (parseError) {
						console.warn('Failed to parse backup schedule:', parseError);
						localStorage.removeItem('soljournal_backup_schedule');
					}
				}

				// Load backup history with validation
				const savedHistory = localStorage.getItem('soljournal_backup_history');
				if (savedHistory) {
					try {
						const parsedHistory = JSON.parse(savedHistory);
						if (TypeGuards.isValidArray(parsedHistory)) {
							this.history = parsedHistory.filter(entry => 
								TypeGuards.isValidObject(entry) && 
								TypeGuards.isValidString(entry.id) &&
								TypeGuards.isValidString(entry.createdAt)
							);
						} else {
							console.warn('Invalid backup history format in localStorage');
							localStorage.removeItem('soljournal_backup_history');
						}
					} catch (parseError) {
						console.warn('Failed to parse backup history:', parseError);
						localStorage.removeItem('soljournal_backup_history');
					}
				}

				// Only start scheduler if cloud storage is ready and schedule is enabled
				if (this.schedule?.enabled && cloudStorage.isReady()) {
					this.startScheduler();
				} else if (this.schedule?.enabled && !cloudStorage.isReady()) {
					console.log('Backup schedule exists but cloud storage not ready - scheduler not started');
				}

				console.log('Backup manager initialized');
			} catch (error) {
				throw ErrorHandler.wrapError(error, 'Backup manager initialization failed');
			}
		}, undefined, 'backupManager-initialize') ?? (() => { throw ErrorHandler.createDatabaseError('Backup manager initialization failed', 'initialize'); })();
	}

	/**
	 * Set up backup schedule
	 */
	async setSchedule(schedule: Omit<BackupSchedule, 'id' | 'lastBackup' | 'nextBackup'>): Promise<void> {
		return SafeOperation.safeAsync(async () => {
			// Validate input
			const validation = InputValidator.validateBackupSchedule(schedule);
			if (!validation.isValid) {
				throw ErrorHandler.createValidationError('Invalid backup schedule', validation.errors);
			}
			
			// Log warnings if any
			if (validation.warnings.length > 0) {
				console.warn('Backup schedule validation warnings:', validation.warnings);
			}
			
			try {
				const id = crypto.randomUUID();
				if (!TypeGuards.isValidUUID(id)) {
					throw ErrorHandler.createDatabaseError('Failed to generate valid UUID for schedule', 'setSchedule');
				}
				
				this.schedule = {
					...schedule,
					id,
					lastBackup: undefined,
					nextBackup: this.calculateNextBackup(schedule.frequency, schedule.timeOfDay)
				};

				// Save schedule
				localStorage.setItem('soljournal_backup_schedule', JSON.stringify(this.schedule));

				// Start scheduler if enabled
				if (this.schedule.enabled) {
					this.startScheduler();
				}

				console.log('Backup schedule configured:', this.schedule);
			} catch (error) {
				throw ErrorHandler.wrapError(error, 'Failed to set backup schedule');
			}
		}, undefined, 'backupManager-setSchedule') ?? (() => { throw ErrorHandler.createDatabaseError('Failed to set backup schedule', 'setSchedule'); })();
	}

	/**
	 * Get current backup schedule
	 */
	getSchedule(): BackupSchedule | null {
		return this.schedule;
	}

	/**
	 * Enable/disable automatic backups
	 */
	async toggleAutomaticBackups(enabled: boolean): Promise<void> {
		if (!this.schedule) {
			throw new Error('No backup schedule configured');
		}

		this.schedule.enabled = enabled;
		localStorage.setItem('soljournal_backup_schedule', JSON.stringify(this.schedule));

		if (enabled) {
			this.startScheduler();
		} else {
			this.stopScheduler();
		}

		console.log(`Automatic backups ${enabled ? 'enabled' : 'disabled'}`);
	}

	/**
	 * Run manual backup
	 */
	async runManualBackup(type: 'full' | 'incremental' = 'full'): Promise<void> {
		if (this.isRunning) {
			throw new Error('Backup already in progress');
		}

		if (!cloudStorage.isReady()) {
			throw new Error('Cloud storage not configured');
		}

		this.isRunning = true;

		try {
			const backupId = crypto.randomUUID();
			const startTime = new Date().toISOString();

			// Add to history as in progress
			const historyEntry: BackupHistory = {
				id: backupId,
				createdAt: startTime,
				type,
				status: 'in_progress',
				size: 0,
				entryCount: 0,
				moodCount: 0,
				provider: cloudStorage.getProviderInfo().name
			};
			this.addToHistory(historyEntry);

			console.log(`Starting ${type} backup...`);

			// Create snapshot
			let snapshot;
			if (type === 'full') {
				snapshot = await BackupService.createSnapshot();
			} else {
				const lastBackupTime = this.getLastSuccessfulBackupTime();
				if (!lastBackupTime) {
					throw new Error('No previous backup found for incremental backup');
				}
				snapshot = await BackupService.createIncrementalSnapshot(lastBackupTime);
			}

			// Generate backup key
			const backupKey = this.generateBackupKey(type, snapshot.metadata);

			// Upload to cloud storage
			await cloudStorage.uploadBackup(backupKey, snapshot);

			// Update history entry
			const updatedEntry: BackupHistory = {
				...historyEntry,
				status: 'success',
				size: JSON.stringify(snapshot).length,
				entryCount: snapshot.metadata.entryCount,
				moodCount: snapshot.metadata.moodCount
			};
			this.updateHistoryEntry(updatedEntry);

			// Update schedule
			if (this.schedule) {
				this.schedule.lastBackup = startTime;
				this.schedule.nextBackup = this.calculateNextBackup(this.schedule.frequency, this.schedule.timeOfDay);
				localStorage.setItem('soljournal_backup_schedule', JSON.stringify(this.schedule));
			}

			console.log(`${type} backup completed successfully`);
		} catch (error) {
			console.error('Manual backup failed:', error);
			
			// Update history entry with error
			const failedEntry: BackupHistory = {
				id: crypto.randomUUID(),
				createdAt: new Date().toISOString(),
				type,
				status: 'failed',
				size: 0,
				entryCount: 0,
				moodCount: 0,
				provider: cloudStorage.getProviderInfo().name,
				error: error instanceof Error ? error.message : 'Unknown error'
			};
			this.addToHistory(failedEntry);

			throw error;
		} finally {
			this.isRunning = false;
		}
	}

	/**
	 * Get backup history
	 */
	getHistory(): BackupHistory[] {
		return this.history.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
	}

	/**
	 * Get available cloud backups
	 */
	async getCloudBackups(): Promise<CloudBackup[]> {
		if (!cloudStorage.isReady()) {
			return [];
		}

		try {
			return await cloudStorage.listBackups();
		} catch (error) {
			console.error('Failed to get cloud backups:', error);
			return [];
		}
	}

	/**
	 * Restore from backup
	 */
	async restoreFromBackup(backupKey: string): Promise<void> {
		if (!cloudStorage.isReady()) {
			throw new Error('Cloud storage not configured');
		}

		try {
			console.log('Starting restore from backup...');
			
			// Download backup
			const snapshot = await cloudStorage.downloadBackup(backupKey);
			
			// Restore from snapshot
			await BackupService.restoreFromSnapshot(snapshot);
			
			// Add to history
			const restoreEntry: BackupHistory = {
				id: crypto.randomUUID(),
				createdAt: new Date().toISOString(),
				type: 'full',
				status: 'success',
				size: JSON.stringify(snapshot).length,
				entryCount: snapshot.metadata.entryCount,
				moodCount: snapshot.metadata.moodCount,
				provider: cloudStorage.getProviderInfo().name
			};
			this.addToHistory(restoreEntry);

			console.log('Restore completed successfully');
		} catch (error) {
			console.error('Restore failed:', error);
			throw error;
		}
	}

	/**
	 * Delete backup
	 */
	async deleteBackup(backupKey: string): Promise<void> {
		if (!cloudStorage.isReady()) {
			throw new Error('Cloud storage not configured');
		}

		try {
			await cloudStorage.deleteBackup(backupKey);
			console.log('Backup deleted successfully');
		} catch (error) {
			console.error('Failed to delete backup:', error);
			throw error;
		}
	}

	/**
	 * Get backup statistics
	 */
	async getBackupStats(): Promise<{
		totalBackups: number;
		totalSize: number;
		lastBackup: string | null;
		nextBackup: string | null;
		provider: string | null;
	}> {
		const cloudBackups = await this.getCloudBackups();
		
		return {
			totalBackups: cloudBackups.length,
			totalSize: cloudBackups.reduce((sum, backup) => sum + backup.size, 0),
			lastBackup: this.schedule?.lastBackup || null,
			nextBackup: this.schedule?.nextBackup || null,
			provider: cloudStorage.isReady() ? cloudStorage.getProviderInfo().name : null
		};
	}

	// Private methods

	private startScheduler(): void {
		this.stopScheduler();
		
		if (!this.schedule?.enabled) {
			return;
		}

		const now = new Date();
		const nextBackupTime = new Date(this.schedule.nextBackup!);
		const delay = nextBackupTime.getTime() - now.getTime();

		if (delay > 0) {
			this.backupTimer = setTimeout(() => {
				this.runScheduledBackup();
			}, delay);
		}

		console.log(`Next automatic backup scheduled for: ${this.schedule.nextBackup}`);
	}

	private stopScheduler(): void {
		if (this.backupTimer) {
			clearTimeout(this.backupTimer);
			this.backupTimer = null;
		}
	}

	private async runScheduledBackup(): Promise<void> {
		try {
			console.log('Running scheduled automatic backup...');
			await this.runManualBackup('full');
		} catch (error) {
			console.error('Scheduled backup failed:', error);
		}

		// Schedule next backup
		if (this.schedule?.enabled) {
			this.schedule.nextBackup = this.calculateNextBackup(this.schedule.frequency, this.schedule.timeOfDay);
			localStorage.setItem('soljournal_backup_schedule', JSON.stringify(this.schedule));
			this.startScheduler();
		}
	}

	private calculateNextBackup(frequency: 'daily' | 'weekly' | 'monthly', timeOfDay: string): string {
		const now = new Date();
		const [hours, minutes] = timeOfDay.split(':').map(Number);
		
		let nextBackup = new Date(now);
		nextBackup.setHours(hours, minutes, 0, 0);

		switch (frequency) {
			case 'daily':
				if (nextBackup <= now) {
					nextBackup.setDate(nextBackup.getDate() + 1);
				}
				break;
			case 'weekly':
				nextBackup.setDate(nextBackup.getDate() + (7 - nextBackup.getDay()));
				if (nextBackup <= now) {
					nextBackup.setDate(nextBackup.getDate() + 7);
				}
				break;
			case 'monthly':
				nextBackup.setDate(1);
				nextBackup.setMonth(nextBackup.getMonth() + 1);
				if (nextBackup <= now) {
					nextBackup.setMonth(nextBackup.getMonth() + 1);
				}
				break;
		}

		return nextBackup.toISOString();
	}

	private generateBackupKey(type: 'full' | 'incremental', metadata: any): string {
		const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
		const deviceId = metadata.deviceId || 'unknown';
		return `${type}_backup_${deviceId}_${timestamp}.json`;
	}

	private addToHistory(entry: BackupHistory): void {
		this.history.push(entry);
		this.saveHistory();
	}

	private updateHistoryEntry(updatedEntry: BackupHistory): void {
		const index = this.history.findIndex(entry => entry.id === updatedEntry.id);
		if (index !== -1) {
			this.history[index] = updatedEntry;
			this.saveHistory();
		}
	}

	private saveHistory(): void {
		localStorage.setItem('soljournal_backup_history', JSON.stringify(this.history));
	}

	private getLastSuccessfulBackupTime(): string | null {
		const successfulBackups = this.history.filter(entry => entry.status === 'success');
		if (successfulBackups.length === 0) {
			return null;
		}
		return successfulBackups[0].createdAt;
	}

	/**
	 * Check if backup is currently running
	 */
	isBackupRunning(): boolean {
		return this.isRunning;
	}

	/**
	 * Cleanup old backups (keep last 10)
	 */
	async cleanupOldBackups(): Promise<void> {
		try {
			const cloudBackups = await this.getCloudBackups();
			if (cloudBackups.length <= 10) {
				return;
			}

			// Sort by creation date and keep only the 10 most recent
			const sortedBackups = cloudBackups.sort((a, b) => 
				new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
			);

			const backupsToDelete = sortedBackups.slice(10);
			for (const backup of backupsToDelete) {
				await this.deleteBackup(backup.key);
				console.log(`Deleted old backup: ${backup.key}`);
			}

			console.log(`Cleaned up ${backupsToDelete.length} old backups`);
		} catch (error) {
			console.error('Failed to cleanup old backups:', error);
		}
	}
}

// Global backup manager instance
export const backupManager = new BackupManager();
