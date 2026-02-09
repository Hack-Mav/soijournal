export interface JournalEntry {
	id: string;
	content_encrypted: string;
	mood?: string;
	createdAt: string;
	updatedAt: string;
}

export interface MoodEntry {
	id: string;
	date: string;
	mood: string;
	createdAt: string;
}

export interface Settings {
	id?: number;
	key: string;
	value_encrypted: string;
	createdAt: string;
	updatedAt: string;
}

export interface AuditLog {
	id: string;
	timestamp: string;
	action: string;
	metadata_encrypted: string;
}

export interface SyncMetadata {
	deviceId: string;
	vectorClock: string;
	lastSyncAt?: string;
}

export interface DatabaseSchema {
	entries: JournalEntry[];
	moods: MoodEntry[];
	settings: Settings[];
	auditLogs: AuditLog[];
	syncMetadata: SyncMetadata[];
}
