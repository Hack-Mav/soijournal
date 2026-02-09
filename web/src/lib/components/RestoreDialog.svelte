<script lang="ts">
	import { onMount } from 'svelte';
	import { backupManager } from '$lib/backup_manager';
	import { cloudStorage } from '$lib/cloud_storage';
	import type { CloudBackup } from '$lib/cloud_storage';

	export let show = false;

	let cloudBackups: CloudBackup[] = [];
	let isLoading = false;
	let selectedBackup: CloudBackup | null = null;
	let isRestoring = false;
	let restoreProgress = 0;
	let restoreStep = '';

	onMount(async () => {
		await loadBackups();
	});

	async function loadBackups() {
		isLoading = true;
		try {
			await backupManager.initialize();
			cloudBackups = await backupManager.getCloudBackups();
		} catch (error) {
			console.error('Failed to load cloud backups:', error);
		} finally {
			isLoading = false;
		}
	}

	async function startRestore() {
		if (!selectedBackup) return;

		if (!confirm('This will replace all your current journal data with the selected backup. This action cannot be undone. Are you sure you want to continue?')) {
			return;
		}

		isRestoring = true;
		restoreProgress = 0;
		restoreStep = 'Downloading backup...';

		try {
			// Simulate progress updates
			const progressInterval = setInterval(() => {
				if (restoreProgress < 30) {
					restoreProgress += 5;
					restoreStep = 'Downloading backup...';
				} else if (restoreProgress < 60) {
					restoreProgress += 5;
					restoreStep = 'Verifying backup integrity...';
				} else if (restoreProgress < 90) {
					restoreProgress += 5;
					restoreStep = 'Restoring entries...';
				} else if (restoreProgress < 100) {
					restoreProgress += 2;
					restoreStep = 'Finalizing restore...';
				} else {
					clearInterval(progressInterval);
				}
			}, 100);

			await backupManager.restoreFromBackup(selectedBackup.key);
			
			clearInterval(progressInterval);
			restoreProgress = 100;
			restoreStep = 'Restore completed successfully!';

			setTimeout(() => {
				show = false;
			}, 2000);

		} catch (error) {
			console.error('Restore failed:', error);
			restoreStep = `Restore failed: ${error instanceof Error ? error.message : 'Unknown error'}`;
		} finally {
			isRestoring = false;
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

	function getRelativeTime(dateString: string): string {
		const date = new Date(dateString);
		const now = new Date();
		const diffMs = now.getTime() - date.getTime();
		const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

		if (diffDays === 0) return 'Today';
		if (diffDays === 1) return 'Yesterday';
		if (diffDays < 7) return `${diffDays} days ago`;
		if (diffDays < 30) return `${Math.floor(diffDays / 7)} week${Math.floor(diffDays / 7) > 1 ? 's' : ''} ago`;
		return `${Math.floor(diffDays / 30)} month${Math.floor(diffDays / 30) > 1 ? 's' : ''} ago`;
	}
</script>

{#if show}
	<div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50" role="dialog" aria-modal="true" aria-labelledby="restore-dialog-title" on:click={() => show = false} on:keydown={(e) => { if (e.key === 'Escape') show = false; }} tabindex="-1">
		<div class="bg-white rounded-lg p-6 max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto" role="document">
			<div class="flex justify-between items-center mb-6">
				<h2 id="restore-dialog-title" class="text-2xl font-bold">Restore from Backup</h2>
				<button on:click={() => show = false} class="text-gray-500 hover:text-gray-700" disabled={isRestoring} aria-label="Close dialog">
					<svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
					</svg>
				</button>
			</div>

			{#if isRestoring}
				<!-- Restore Progress -->
				<div class="text-center py-8">
					<div class="mb-4">
						<div class="w-16 h-16 mx-auto bg-blue-100 rounded-full flex items-center justify-center">
							{#if restoreProgress < 100}
								<svg class="animate-spin h-8 w-8 text-blue-600" fill="none" viewBox="0 0 24 24">
									<circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
									<path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
								</svg>
							{:else}
								<svg class="h-8 w-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
									<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path>
								</svg>
							{/if}
						</div>
					</div>
					
					<h3 class="text-lg font-semibold mb-2">{restoreStep}</h3>
					
					<div class="w-full bg-gray-200 rounded-full h-2 mb-4">
						<div class="bg-blue-600 h-2 rounded-full transition-all duration-300" style="width: {restoreProgress}%"></div>
					</div>
					
					<p class="text-sm text-gray-600">{restoreProgress}% complete</p>
				</div>
			{:else if isLoading}
				<div class="flex justify-center py-8">
					<div class="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
				</div>
			{:else if cloudBackups.length === 0}
				<div class="text-center py-8">
					<div class="w-16 h-16 mx-auto bg-gray-100 rounded-full flex items-center justify-center mb-4">
						<svg class="h-8 w-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
							<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4"></path>
						</svg>
					</div>
					<h3 class="text-lg font-semibold text-gray-900 mb-2">No Backups Available</h3>
					<p class="text-gray-600 mb-4">You don't have any cloud backups to restore from. Create a backup first.</p>
				</div>
			{:else}
				<!-- Backup Selection -->
				<div class="space-y-4">
					<div class="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
						<h3 class="text-sm font-semibold text-yellow-800 mb-1">⚠️ Important Notice</h3>
						<p class="text-sm text-yellow-700">
							Restoring from a backup will replace all your current journal data. This action cannot be undone. 
							Make sure you have a current backup before proceeding.
						</p>
					</div>

					<div>
						<h3 class="text-lg font-semibold mb-4">Select Backup to Restore</h3>
						<div class="space-y-3">
							{#each cloudBackups as backup}
								<div 
									role="button"
									tabindex="0"
									aria-pressed={selectedBackup?.key === backup.key}
									class="border border-gray-200 rounded-lg p-4 cursor-pointer transition-all hover:border-blue-300 hover:bg-blue-50 {selectedBackup?.key === backup.key ? 'border-blue-500 bg-blue-50' : ''}"
									on:click={() => selectedBackup = backup}
									on:keydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectedBackup = backup; } }}
								>
									<div class="flex items-start justify-between">
										<div class="flex-1">
											<div class="flex items-center space-x-2 mb-2">
												<input 
													type="radio" 
													checked={selectedBackup?.key === backup.key} 
													on:change={() => selectedBackup = backup}
													class="text-blue-600"
												/>
												<span class="font-medium text-gray-900">{backup.key}</span>
											</div>
											
											<div class="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm text-gray-600">
												<div>
													<span class="font-medium">Created:</span>
													<div>{formatDate(backup.createdAt)}</div>
													<div class="text-xs text-gray-500">{getRelativeTime(backup.createdAt)}</div>
												</div>
												<div>
													<span class="font-medium">Size:</span>
													<div>{formatFileSize(backup.size)}</div>
												</div>
												<div>
													<span class="font-medium">Entries:</span>
													<div>{backup.metadata.entryCount}</div>
												</div>
												<div>
													<span class="font-medium">Moods:</span>
													<div>{backup.metadata.moodCount}</div>
												</div>
											</div>

											{#if backup.metadata.deviceId}
												<div class="mt-2 text-xs text-gray-500">
													Device ID: {backup.metadata.deviceId}
												</div>
											{/if}
										</div>
									</div>
								</div>
							{/each}
						</div>
					</div>

					<div class="flex justify-end space-x-3 pt-4 border-t">
						<button 
							on:click={() => show = false} 
							class="px-4 py-2 text-gray-700 bg-gray-100 rounded-md hover:bg-gray-200"
						>
							Cancel
						</button>
						<button 
							on:click={startRestore} 
							disabled={!selectedBackup || isRestoring}
							class="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
						>
							Restore Selected Backup
						</button>
					</div>
				</div>
			{/if}
		</div>
	</div>
{/if}
