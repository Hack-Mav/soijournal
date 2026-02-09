<script lang="ts">
	import { onMount } from 'svelte';
	import { backupManager } from '$lib/backup_manager';
	import { cloudStorage } from '$lib/cloud_storage';
	import type { BackupCredentials } from '$lib/cloud_storage';
	import type { BackupSchedule, BackupHistory, CloudBackup } from '$lib/backup_manager';

	export let show = false;

	let schedule: BackupSchedule | null = null;
	let history: BackupHistory[] = [];
	let cloudBackups: CloudBackup[] = [];
	let isLoading = false;
	let isBackupRunning = false;
	let stats = {
		totalBackups: 0,
		totalSize: 0,
		lastBackup: null as string | null,
		nextBackup: null as string | null,
		provider: null as string | null
	};

	// Form state
	let showCloudSetup = false;
	let cloudProvider = 'cloudflare-r2';
	let credentials = {
		accountId: '',
		accessKeyId: '',
		secretAccessKey: '',
		bucket: '',
		projectId: '',
		apiKey: '',
		region: ''
	};
	let scheduleForm = {
		enabled: false,
		frequency: 'daily' as 'daily' | 'weekly' | 'monthly',
		timeOfDay: '02:00'
	};

	onMount(async () => {
		await loadData();
	});

	async function loadData() {
		isLoading = true;
		try {
			// Initialize backup manager
			await backupManager.initialize();
			
			// Load data
			schedule = backupManager.getSchedule();
			history = backupManager.getHistory();
			cloudBackups = await backupManager.getCloudBackups();
			stats = await backupManager.getBackupStats();
			isBackupRunning = backupManager.isBackupRunning();

			// Update form state
			if (schedule) {
				scheduleForm.enabled = schedule.enabled;
				scheduleForm.frequency = schedule.frequency;
				scheduleForm.timeOfDay = schedule.timeOfDay;
				cloudProvider = schedule.provider;
			}
		} catch (error) {
			console.error('Failed to load backup data:', error);
		} finally {
			isLoading = false;
		}
	}

	async function setupCloudStorage() {
		try {
			const backupCredentials: BackupCredentials = {
				provider: cloudProvider as 'cloudflare-r2' | 'supabase',
				...credentials
			};

			await cloudStorage.initialize(backupCredentials);
			
			// Set up schedule if not already configured
			if (!schedule) {
				await backupManager.setSchedule({
					enabled: scheduleForm.enabled,
					frequency: scheduleForm.frequency,
					timeOfDay: scheduleForm.timeOfDay,
					provider: cloudProvider as 'cloudflare-r2' | 'supabase'
				});
			}

			showCloudSetup = false;
			await loadData();
		} catch (error) {
			console.error('Failed to setup cloud storage:', error);
			alert('Failed to setup cloud storage. Please check your credentials.');
		}
	}

	async function runManualBackup(type: 'full' | 'incremental' = 'full') {
		try {
			await backupManager.runManualBackup(type);
			await loadData();
		} catch (error) {
			console.error('Manual backup failed:', error);
			alert('Backup failed: ' + (error instanceof Error ? error.message : 'Unknown error'));
		}
	}

	async function restoreFromBackup(backupKey: string) {
		if (!confirm('Restoring from backup will replace all current data. Are you sure?')) {
			return;
		}

		try {
			await backupManager.restoreFromBackup(backupKey);
			await loadData();
			alert('Restore completed successfully!');
		} catch (error) {
			console.error('Restore failed:', error);
			alert('Restore failed: ' + (error instanceof Error ? error.message : 'Unknown error'));
		}
	}

	async function deleteBackup(backupKey: string) {
		if (!confirm('Are you sure you want to delete this backup?')) {
			return;
		}

		try {
			await backupManager.deleteBackup(backupKey);
			await loadData();
		} catch (error) {
			console.error('Delete backup failed:', error);
			alert('Failed to delete backup: ' + (error instanceof Error ? error.message : 'Unknown error'));
		}
	}

	async function toggleAutomaticBackups() {
		try {
			await backupManager.toggleAutomaticBackups(scheduleForm.enabled);
			await loadData();
		} catch (error) {
			console.error('Failed to toggle automatic backups:', error);
		}
	}

	async function updateSchedule() {
		try {
			if (schedule) {
				await backupManager.setSchedule({
					enabled: scheduleForm.enabled,
					frequency: scheduleForm.frequency,
					timeOfDay: scheduleForm.timeOfDay,
					provider: schedule.provider
				});
				await loadData();
			}
		} catch (error) {
			console.error('Failed to update schedule:', error);
		}
	}

	function formatFileSize(bytes: number): string {
		const sizes = ['Bytes', 'KB', 'MB', 'GB'];
		if (bytes === 0) return '0 Bytes';
		const i = Math.floor(Math.log(bytes) / Math.log(1024));
		return Math.round(bytes / Math.pow(1024, i) * 100) / 100 + ' ' + sizes[i];
	}

	function formatDate(dateString: string): string {
		return new Date(dateString).toLocaleString();
	}

	function getStatusColor(status: string): string {
		switch (status) {
			case 'success': return 'text-green-600';
			case 'failed': return 'text-red-600';
			case 'in_progress': return 'text-blue-600';
			default: return 'text-gray-600';
		}
	}
</script>

{#if show}
	<div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50" role="dialog" aria-modal="true" aria-labelledby="backup-settings-title" on:click={() => show = false} on:keydown={(e) => { if (e.key === 'Escape') show = false; }} tabindex="-1">
		<div class="bg-white rounded-lg p-6 max-w-4xl max-h-[90vh] overflow-y-auto w-full mx-4" role="document">
			<div class="flex justify-between items-center mb-6">
				<h2 id="backup-settings-title" class="text-2xl font-bold">Cloud Backup Settings</h2>
				<button on:click={() => show = false} class="text-gray-500 hover:text-gray-700" aria-label="Close dialog">
					<svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
					</svg>
				</button>
			</div>

			{#if isLoading}
				<div class="flex justify-center py-8">
					<div class="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
				</div>
			{:else if !cloudStorage.isReady()}
				<!-- Cloud Storage Setup -->
				<div class="space-y-6">
					<div class="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
						<h3 class="text-lg font-semibold text-yellow-800 mb-2">Setup Cloud Storage</h3>
						<p class="text-yellow-700">Configure cloud storage to enable automatic backups.</p>
					</div>

					<div class="space-y-4">
						<div>
							<label for="cloud-provider" class="block text-sm font-medium text-gray-700 mb-2">Cloud Provider</label>
							<select id="cloud-provider" bind:value={cloudProvider} class="w-full p-2 border border-gray-300 rounded-md">
								<option value="cloudflare-r2">Cloudflare R2</option>
								<option value="supabase">Supabase Storage</option>
							</select>
						</div>

						{#if cloudProvider === 'cloudflare-r2'}
							<div class="space-y-4">
								<div>
									<label for="account-id" class="block text-sm font-medium text-gray-700 mb-2">Account ID</label>
									<input id="account-id" type="text" bind:value={credentials.accountId} class="w-full p-2 border border-gray-300 rounded-md" placeholder="your-account-id">
								</div>
								<div>
									<label for="access-key-id" class="block text-sm font-medium text-gray-700 mb-2">Access Key ID</label>
									<input id="access-key-id" type="text" bind:value={credentials.accessKeyId} class="w-full p-2 border border-gray-300 rounded-md" placeholder="your-access-key-id">
								</div>
								<div>
									<label for="secret-access-key" class="block text-sm font-medium text-gray-700 mb-2">Secret Access Key</label>
									<input id="secret-access-key" type="password" bind:value={credentials.secretAccessKey} class="w-full p-2 border border-gray-300 rounded-md" placeholder="your-secret-access-key">
								</div>
								<div>
									<label for="bucket-name" class="block text-sm font-medium text-gray-700 mb-2">Bucket Name</label>
									<input id="bucket-name" type="text" bind:value={credentials.bucket} class="w-full p-2 border border-gray-300 rounded-md" placeholder="your-bucket-name">
								</div>
							</div>
						{:else}
							<div class="space-y-4">
								<div>
									<label for="project-id" class="block text-sm font-medium text-gray-700 mb-2">Project ID</label>
									<input id="project-id" type="text" bind:value={credentials.projectId} class="w-full p-2 border border-gray-300 rounded-md" placeholder="your-project-id">
								</div>
								<div>
									<label for="api-key" class="block text-sm font-medium text-gray-700 mb-2">API Key</label>
									<input id="api-key" type="password" bind:value={credentials.apiKey} class="w-full p-2 border border-gray-300 rounded-md" placeholder="your-api-key">
								</div>
								<div>
									<label for="region" class="block text-sm font-medium text-gray-700 mb-2">Region</label>
									<input id="region" type="text" bind:value={credentials.region} class="w-full p-2 border border-gray-300 rounded-md" placeholder="us-east-1">
								</div>
							</div>
						{/if}

						<button on:click={setupCloudStorage} class="w-full bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700">
							Setup Cloud Storage
						</button>
					</div>
				</div>
			{:else}
				<!-- Backup Management -->
				<div class="space-y-6">
					<!-- Statistics -->
					<div class="grid grid-cols-1 md:grid-cols-3 gap-4">
						<div class="bg-blue-50 p-4 rounded-lg">
							<h3 class="text-sm font-medium text-blue-800">Total Backups</h3>
							<p class="text-2xl font-bold text-blue-900">{stats.totalBackups}</p>
						</div>
						<div class="bg-green-50 p-4 rounded-lg">
							<h3 class="text-sm font-medium text-green-800">Total Size</h3>
							<p class="text-2xl font-bold text-green-900">{formatFileSize(stats.totalSize)}</p>
						</div>
						<div class="bg-purple-50 p-4 rounded-lg">
							<h3 class="text-sm font-medium text-purple-800">Provider</h3>
							<p class="text-lg font-bold text-purple-900">{stats.provider || 'Not configured'}</p>
						</div>
					</div>

					<!-- Schedule Configuration -->
					<div class="bg-gray-50 p-4 rounded-lg">
						<h3 class="text-lg font-semibold mb-4">Automatic Backup Schedule</h3>
						<div class="grid grid-cols-1 md:grid-cols-3 gap-4">
							<div>
								<label class="flex items-center space-x-2">
									<input type="checkbox" bind:checked={scheduleForm.enabled} on:change={toggleAutomaticBackups} class="rounded">
									<span class="text-sm font-medium">Enable automatic backups</span>
								</label>
							</div>
							<div>
								<label for="frequency" class="block text-sm font-medium text-gray-700 mb-1">Frequency</label>
								<select id="frequency" bind:value={scheduleForm.frequency} on:change={updateSchedule} class="w-full p-2 border border-gray-300 rounded-md text-sm">
									<option value="daily">Daily</option>
									<option value="weekly">Weekly</option>
									<option value="monthly">Monthly</option>
								</select>
							</div>
							<div>
								<label for="backup-time" class="block text-sm font-medium text-gray-700 mb-1">Time</label>
								<input id="backup-time" type="time" bind:value={scheduleForm.timeOfDay} on:change={updateSchedule} class="w-full p-2 border border-gray-300 rounded-md text-sm">
							</div>
						</div>
						{#if schedule?.nextBackup}
							<div class="mt-2 text-sm text-gray-600">
								Next backup: {formatDate(schedule.nextBackup)}
							</div>
						{/if}
					</div>

					<!-- Manual Actions -->
					<div class="flex flex-wrap gap-2">
						<button on:click={() => runManualBackup('full')} disabled={isBackupRunning} class="bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 disabled:opacity-50">
							{#if isBackupRunning}
								<span>Backup in progress...</span>
							{:else}
								<span>Run Full Backup</span>
							{/if}
						</button>
						<button on:click={() => runManualBackup('incremental')} disabled={isBackupRunning} class="bg-green-600 text-white py-2 px-4 rounded-md hover:bg-green-700 disabled:opacity-50">
							Run Incremental Backup
						</button>
					</div>

					<!-- Cloud Backups -->
					<div>
						<h3 class="text-lg font-semibold mb-4">Cloud Backups</h3>
						{#if cloudBackups.length === 0}
							<p class="text-gray-500">No cloud backups available</p>
						{:else}
							<div class="space-y-2">
								{#each cloudBackups as backup}
									<div class="flex items-center justify-between p-3 bg-white border border-gray-200 rounded-lg">
										<div class="flex-1">
											<div class="font-medium">{backup.key}</div>
											<div class="text-sm text-gray-500">
												{formatDate(backup.createdAt)} • {formatFileSize(backup.size)} • 
												{backup.metadata.entryCount} entries • {backup.metadata.moodCount} moods
											</div>
										</div>
										<div class="flex space-x-2">
											<button on:click={() => restoreFromBackup(backup.key)} class="text-blue-600 hover:text-blue-800 text-sm">
												Restore
											</button>
											<button on:click={() => deleteBackup(backup.key)} class="text-red-600 hover:text-red-800 text-sm">
												Delete
											</button>
										</div>
									</div>
								{/each}
							</div>
						{/if}
					</div>

					<!-- Backup History -->
					<div>
						<h3 class="text-lg font-semibold mb-4">Backup History</h3>
						{#if history.length === 0}
							<p class="text-gray-500">No backup history available</p>
						{:else}
							<div class="space-y-2">
								{#each history as entry}
									<div class="flex items-center justify-between p-3 bg-white border border-gray-200 rounded-lg">
										<div class="flex-1">
											<div class="font-medium capitalize">{entry.type} Backup</div>
											<div class="text-sm text-gray-500">
												{formatDate(entry.createdAt)} • {formatFileSize(entry.size)} • 
												{entry.entryCount} entries • {entry.moodCount} moods
											</div>
											{#if entry.error}
												<div class="text-sm text-red-600">{entry.error}</div>
											{/if}
										</div>
										<div class="flex items-center space-x-2">
											<span class="text-sm font-medium {getStatusColor(entry.status)}">
												{entry.status.replace('_', ' ')}
											</span>
											<span class="text-sm text-gray-500">{entry.provider}</span>
										</div>
									</div>
								{/each}
							</div>
						{/if}
					</div>
				</div>
			{/if}
		</div>
	</div>
{/if}
