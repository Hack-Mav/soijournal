<script lang="ts">
	import { onMount } from 'svelte';
	import BackupSettings from '$lib/components/BackupSettings.svelte';
	import BackupStatus from '$lib/components/BackupStatus.svelte';
	import RestoreDialog from '$lib/components/RestoreDialog.svelte';
	import { backupManager } from '$lib/backup_manager';
	import { cloudStorage } from '$lib/cloud_storage';

	let showSettings = false;
	let showRestore = false;
	let isInitialized = false;

	onMount(async () => {
		try {
			await backupManager.initialize();
			isInitialized = true;
		} catch (error) {
			console.error('Failed to initialize backup system:', error);
		}
	});

	async function quickBackup() {
		try {
			await backupManager.runManualBackup('full');
		} catch (error) {
			console.error('Quick backup failed:', error);
		}
	}
</script>

{#if isInitialized}
	<div class="backup-integration">
		<!-- Backup Status Indicator -->
		<div class="mb-4">
			<BackupStatus />
		</div>

		<!-- Quick Actions -->
		<div class="flex flex-wrap gap-2 mb-4">
			<button 
				on:click={quickBackup} 
				class="px-3 py-1 bg-blue-600 text-white text-sm rounded hover:bg-blue-700 disabled:opacity-50"
			>
				Quick Backup
			</button>
			
			<button 
				on:click={() => showSettings = true} 
				class="px-3 py-1 bg-gray-600 text-white text-sm rounded hover:bg-gray-700"
			>
				Backup Settings
			</button>
			
			{#if cloudStorage.isReady()}
				<button 
					on:click={() => showRestore = true} 
					class="px-3 py-1 bg-purple-600 text-white text-sm rounded hover:bg-purple-700"
				>
					Restore Backup
				</button>
			{/if}
		</div>

		<!-- Modals -->
		<BackupSettings bind:show={showSettings} />
		<RestoreDialog bind:show={showRestore} />
	</div>
{:else}
	<div class="text-sm text-gray-500">
		Loading backup system...
	</div>
{/if}

<style>
	.backup-integration {
		/* Component-specific styles if needed */
	}
</style>
