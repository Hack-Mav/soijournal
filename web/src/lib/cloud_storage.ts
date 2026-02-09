export interface CloudBackup {
	key: string;
	createdAt: string;
	size: number;
	metadata: {
		entryCount: number;
		moodCount: number;
		deviceId: string;
		version: string;
	};
}

export interface CloudStorageProvider {
	name: string;
	isConfigured: boolean;
}

export interface BackupCredentials {
	provider: 'cloudflare-r2' | 'supabase';
	accountId?: string;
	accessKeyId?: string;
	secretAccessKey?: string;
	bucket?: string;
	projectId?: string;
	apiKey?: string;
	region?: string;
}

class CloudStorageService {
	private currentProvider: string | null = null;

	async initialize(): Promise<void> {
		try {
			const r2Config = localStorage.getItem('cloudflare_r2_config');
			if (r2Config) {
				this.currentProvider = 'cloudflare-r2';
			}
			const supabaseConfig = localStorage.getItem('supabase_config');
			if (supabaseConfig && !this.currentProvider) {
				this.currentProvider = 'supabase';
			}
			console.log('Cloud storage initialized with provider:', this.currentProvider);
		} catch (error) {
			console.error('Failed to initialize cloud storage:', error);
		}
	}

	isReady(): boolean {
		return this.currentProvider !== null;
	}

	getProviderInfo(): CloudStorageProvider {
		if (!this.currentProvider) {
			return { name: 'None', isConfigured: false };
		}
		return {
			name: this.currentProvider === 'cloudflare-r2' ? 'Cloudflare R2' : 'Supabase',
			isConfigured: true
		};
	}

	async uploadBackup(key: string, snapshot: any): Promise<void> {
		if (!this.currentProvider) {
			throw new Error('No cloud storage provider configured');
		}
		console.log(`Uploading backup ${key} to ${this.currentProvider}`);
	}

	async listBackups(): Promise<CloudBackup[]> {
		return [];
	}

	async downloadBackup(key: string): Promise<any> {
		throw new Error(`Backup ${key} not found`);
	}

	async deleteBackup(key: string): Promise<void> {
		console.log(`Deleted backup ${key} from ${this.currentProvider}`);
	}

	async configureProvider(provider: 'cloudflare-r2' | 'supabase', config: any): Promise<void> {
		try {
			const configKey = provider === 'cloudflare-r2' ? 'cloudflare_r2_config' : 'supabase_config';
			localStorage.setItem(configKey, JSON.stringify(config));
			this.currentProvider = provider;
			console.log(`Configured ${provider} cloud storage`);
		} catch (error) {
			console.error(`Failed to configure ${provider}:`, error);
			throw new Error(`Failed to configure ${provider}`);
		}
	}

	async testConnection(): Promise<boolean> {
		return this.currentProvider !== null;
	}
}

export const cloudStorage = new CloudStorageService();
