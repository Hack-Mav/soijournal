<script lang="ts">
	import { onMount } from 'svelte';
	import { backupManager } from '$lib/backup_manager';
	import { cloudStorage } from '$lib/cloud_storage';

	let isConfigured = false;
	let isBackupRunning = false;
	let lastBackup: string | null = null;
	let nextBackup: string | null = null;
	let stats = {
		totalBackups: 0,
		totalSize: 0,
		provider: null as string | null
	};

	onMount(async () => {
		await updateStatus();
		
		// Update status every 30 seconds
		const interval = setInterval(updateStatus, 30000);
		return () => clearInterval(interval);
	});

	async function updateStatus() {
		try {
			await backupManager.initialize();
			
			isConfigured = cloudStorage.isReady();
			isBackupRunning = backupManager.isBackupRunning();
			
			const schedule = backupManager.getSchedule();
			lastBackup = schedule?.lastBackup || null;
			nextBackup = schedule?.nextBackup || null;
			
			const backupStats = await backupManager.getBackupStats();
			stats = {
				totalBackups: backupStats.totalBackups,
				totalSize: backupStats.totalSize,
				provider: backupStats.provider
			};
		} catch (error) {
			console.error('Failed to update backup status:', error);
		}
	}

	function formatFileSize(bytes: number): string {
		const sizes = ['Bytes', 'KB', 'MB', 'GB'];
		if (bytes === 0) return '0 Bytes';
		const i = Math.floor(Math.log(bytes) / Math.log(1024));
		return Math.round(bytes / Math.pow(1024, i) * 100) / 100 + ' ' + sizes[i];
	}

	function formatDate(dateString: string): string {
		const date = new Date(dateString);
		const now = new Date();
		const diffMs = now.getTime() - date.getTime();
		const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
		const diffDays = Math.floor(diffHours / 24);

		if (diffDays > 0) {
			return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
		} else if (diffHours > 0) {
			return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
		} else {
			return 'Recently';
		}
	}

	function getNextBackupText(dateString: string): string {
		const date = new Date(dateString);
		const now = new Date();
		const diffMs = date.getTime() - now.getTime();
		const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
		const diffDays = Math.floor(diffHours / 24);

		if (diffDays > 0) {
			return `In ${diffDays} day${diffDays > 1 ? 's' : ''}`;
		} else if (diffHours > 0) {
			return `In ${diffHours} hour${diffHours > 1 ? 's' : ''}`;
		} else {
			return 'Soon';
		}
	}

	function getStatusColor(): string {
		if (!isConfigured) return 'text-gray-500';
		if (isBackupRunning) return 'text-blue-500';
		if (stats.totalBackups === 0) return 'text-yellow-500';
		return 'text-green-500';
	}

	function getStatusText(): string {
		if (!isConfigured) return 'Not configured';
		if (isBackupRunning) return 'Backup in progress';
		if (stats.totalBackups === 0) return 'No backups';
		return 'Backed up';
	}
</script>

<div class="flex items-center space-x-2 text-sm">
	<!-- Status indicator -->
	<div class="flex items-center space-x-1">
		<div class="w-2 h-2 rounded-full {isConfigured ? (isBackupRunning ? 'bg-blue-500 animate-pulse' : 'bg-green-500') : 'bg-gray-400'}"></div>
		<span class="{getStatusColor()} font-medium">{getStatusText()}</span>
	</div>

	{#if isConfigured && stats.totalBackups > 0}
		<span class="text-gray-400">•</span>
		<span class="text-gray-600">{stats.totalBackups} backup{stats.totalBackups !== 1 ? 's' : ''}</span>
		
		{#if stats.totalSize > 0}
			<span class="text-gray-400">•</span>
			<span class="text-gray-600">{formatFileSize(stats.totalSize)}</span>
		{/if}

		{#if lastBackup}
			<span class="text-gray-400">•</span>
			<span class="text-gray-600">Last: {formatDate(lastBackup)}</span>
		{/if}

		{#if nextBackup && !isBackupRunning}
			<span class="text-gray-400">•</span>
			<span class="text-gray-600">Next: {getNextBackupText(nextBackup)}</span>
		{/if}
	{/if}

	{#if stats.provider}
		<span class="text-gray-400">•</span>
		<span class="text-gray-600">{stats.provider}</span>
	{/if}
</div>
