<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';

	let settings = {
		theme: 'light',
		backupEnabled: true,
		autoSave: true,
		encryptionEnabled: false
	};

	function handleSave() {
		// Save settings to localStorage or database
		localStorage.setItem('journal-settings', JSON.stringify(settings));
		alert('Settings saved successfully!');
	}

	function handleReset() {
		if (confirm('Are you sure you want to reset all settings to default?')) {
			settings = {
				theme: 'light',
				backupEnabled: true,
				autoSave: true,
				encryptionEnabled: false
			};
			localStorage.removeItem('journal-settings');
		}
	}

	function goBack() {
		goto('/');
	}

	onMount(() => {
		const savedSettings = localStorage.getItem('journal-settings');
		if (savedSettings) {
			settings = JSON.parse(savedSettings);
		}
	});
</script>

<svelte:head>
	<title>Settings - SolJournal</title>
	<meta name="description" content="Configure your journal settings" />
</svelte:head>

<div class="settings-container">
	<div class="settings-header">
		<button class="back-button" on:click={goBack} aria-label="Go back">
			← Back
		</button>
		<h1>Settings</h1>
	</div>

	<div class="settings-content">
		<div class="setting-group">
			<h2>Appearance</h2>
			<div class="setting-item">
				<label for="theme">Theme</label>
				<select id="theme" bind:value={settings.theme}>
					<option value="light">Light</option>
					<option value="dark">Dark</option>
					<option value="system">System</option>
				</select>
			</div>
		</div>

		<div class="setting-group">
			<h2>Data & Privacy</h2>
			<div class="setting-item">
				<label for="backup-enabled">
					<input type="checkbox" id="backup-enabled" bind:checked={settings.backupEnabled} />
					Enable cloud backup
				</label>
			</div>
			<div class="setting-item">
				<label for="encryption-enabled">
					<input type="checkbox" id="encryption-enabled" bind:checked={settings.encryptionEnabled} />
					Enable encryption
				</label>
			</div>
		</div>

		<div class="setting-group">
			<h2>Behavior</h2>
			<div class="setting-item">
				<label for="auto-save">
					<input type="checkbox" id="auto-save" bind:checked={settings.autoSave} />
					Auto-save entries
				</label>
			</div>
		</div>

		<div class="setting-actions">
			<button class="save-button" on:click={handleSave}>Save Settings</button>
			<button class="reset-button" on:click={handleReset}>Reset to Default</button>
		</div>
	</div>
</div>

<style>
	.settings-container {
		max-width: 800px;
		margin: 0 auto;
		padding: 2rem;
		background: white;
		min-height: 100vh;
	}

	.settings-header {
		display: flex;
		align-items: center;
		margin-bottom: 2rem;
		padding-bottom: 1rem;
		border-bottom: 1px solid #e5e7eb;
	}

	.back-button {
		background: none;
		border: none;
		color: #3b82f6;
		cursor: pointer;
		font-size: 1rem;
		margin-right: 1rem;
		padding: 0.5rem;
		border-radius: 0.375rem;
		transition: background-color 0.2s;
	}

	.back-button:hover {
		background-color: #f3f4f6;
	}

	.settings-header h1 {
		margin: 0;
		font-size: 2rem;
		font-weight: 700;
		color: #111827;
	}

	.settings-content {
		display: flex;
		flex-direction: column;
		gap: 2rem;
	}

	.setting-group {
		border: 1px solid #e5e7eb;
		border-radius: 0.5rem;
		padding: 1.5rem;
		background: #f9fafb;
	}

	.setting-group h2 {
		margin: 0 0 1rem 0;
		font-size: 1.25rem;
		font-weight: 600;
		color: #374151;
	}

	.setting-item {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0.75rem 0;
		border-bottom: 1px solid #e5e7eb;
	}

	.setting-item:last-child {
		border-bottom: none;
	}

	.setting-item label {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		color: #374151;
		cursor: pointer;
	}

	.setting-item select {
		padding: 0.5rem;
		border: 1px solid #d1d5db;
		border-radius: 0.375rem;
		background: white;
		color: #374151;
		font-size: 0.875rem;
	}

	.setting-item input[type="checkbox"] {
		width: 1rem;
		height: 1rem;
		color: #3b82f6;
	}

	.setting-actions {
		display: flex;
		gap: 1rem;
		justify-content: flex-end;
		padding-top: 1rem;
		border-top: 1px solid #e5e7eb;
	}

	.save-button {
		background-color: #3b82f6;
		color: white;
		border: none;
		padding: 0.75rem 1.5rem;
		border-radius: 0.375rem;
		cursor: pointer;
		font-weight: 500;
		transition: background-color 0.2s;
	}

	.save-button:hover {
		background-color: #2563eb;
	}

	.reset-button {
		background-color: #ef4444;
		color: white;
		border: none;
		padding: 0.75rem 1.5rem;
		border-radius: 0.375rem;
		cursor: pointer;
		font-weight: 500;
		transition: background-color 0.2s;
	}

	.reset-button:hover {
		background-color: #dc2626;
	}

	@media (max-width: 640px) {
		.settings-container {
			padding: 1rem;
		}

		.settings-header {
			margin-bottom: 1rem;
		}

		.settings-header h1 {
			font-size: 1.5rem;
		}

		.setting-group {
			padding: 1rem;
		}

		.setting-actions {
			flex-direction: column;
		}

		.save-button,
		.reset-button {
			width: 100%;
		}
	}
</style>
