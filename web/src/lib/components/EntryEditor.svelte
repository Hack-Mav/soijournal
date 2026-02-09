<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { db } from '$lib/database';
	import type { JournalEntry } from '$lib/types';

	export let entry: JournalEntry | null = null;
	export let onSave: (entry: JournalEntry) => void = () => {};
	export let onCancel: () => void = () => {};

	let content = '';
	let mood = '';
	let isDirty = false;
	let isSaving = false;
	let saveStatus = '';
	let autoSaveInterval: ReturnType<typeof setInterval>;
	let lastSaveTime: Date | null = null;
	let autoSaveEnabled = false;

	// Optimize reactive statements to prevent unnecessary rerenders
	$: if (entry && content !== entry.content_encrypted) {
		content = entry.content_encrypted;
		mood = entry.mood || '';
		isDirty = false;
		lastSaveTime = new Date(entry.updatedAt);
	}

	$: if (entry) {
		isDirty = content !== entry.content_encrypted || mood !== (entry.mood || '');
	} else {
		isDirty = content.length > 0 || mood.length > 0;
	}

	function startAutoSave() {
		autoSaveInterval = setInterval(() => {
			if (isDirty && !isSaving) {
				saveEntry(true);
			}
		}, 3000);
	}

	function stopAutoSave() {
		if (autoSaveInterval) {
			clearInterval(autoSaveInterval);
		}
	}

	function toggleAutoSave() {
		autoSaveEnabled = !autoSaveEnabled;
		if (autoSaveEnabled) {
			startAutoSave();
		} else {
			stopAutoSave();
		}
	}

	async function saveEntry(isAutoSave = false) {
		if (!content.trim()) {
			saveStatus = 'Content cannot be empty';
			setTimeout(() => saveStatus = '', 3000);
			return;
		}

		isSaving = true;
		saveStatus = isAutoSave ? 'Auto-saving...' : 'Saving...';

		try {
			let savedEntry: JournalEntry;

			if (entry) {
				// Update existing entry
				savedEntry = await db.updateEntry(entry.id, {
					content_encrypted: content.trim(),
					mood: mood.trim() || undefined
				});
			} else {
				// Create new entry
				savedEntry = await db.createEntry({
					content_encrypted: content.trim(),
					mood: mood.trim() || undefined
				});
				entry = savedEntry;
			}

			lastSaveTime = new Date();
			isDirty = false;
			saveStatus = isAutoSave ? 'Auto-saved' : 'Saved';
			
			if (!isAutoSave) {
				onSave(savedEntry);
			}

			setTimeout(() => {
				if (saveStatus === 'Auto-saved' || saveStatus === 'Saved') {
					saveStatus = '';
				}
			}, 2000);

		} catch (error) {
			console.error('Failed to save entry:', error);
			saveStatus = 'Failed to save';
			setTimeout(() => saveStatus = '', 3000);
		} finally {
			isSaving = false;
		}
	}

	function handleCancel() {
		if (isDirty) {
			if (confirm('You have unsaved changes. Are you sure you want to cancel?')) {
				onCancel();
			}
		} else {
			onCancel();
		}
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.ctrlKey && event.key === 's') {
			event.preventDefault();
			saveEntry(false);
		}
	}

	onMount(() => {
		if (autoSaveEnabled) {
			startAutoSave();
		}
		document.addEventListener('keydown', handleKeydown);
	});

	onDestroy(() => {
		stopAutoSave();
		document.removeEventListener('keydown', handleKeydown);
	});
</script>

<div class="entry-editor">
	<div class="editor-header">
		<h2>{entry ? 'Edit Entry' : 'New Entry'}</h2>
		<div class="editor-actions">
			{#if saveStatus}
				<span class="save-status {saveStatus === 'Auto-saved' ? 'success' : saveStatus === 'Saved' ? 'success' : saveStatus === 'Failed to save' ? 'error' : 'info'}">
					{saveStatus}
				</span>
			{/if}
			<label class="auto-save-toggle">
				<input
					type="checkbox"
					bind:checked={autoSaveEnabled}
					on:change={toggleAutoSave}
				/>
				<span>Auto-save</span>
			</label>
			<button 
				type="button" 
				class="btn btn-primary" 
				on:click={() => saveEntry(false)}
				disabled={!isDirty || isSaving}
			>
				{isSaving ? 'Saving...' : 'Save'}
			</button>
			<button 
				type="button" 
				class="btn btn-secondary" 
				on:click={handleCancel}
			>
				Cancel
			</button>
		</div>
	</div>

	<div class="editor-form">
		<div class="form-group">
			<label for="mood">Mood (optional)</label>
			<input
				id="mood"
				type="text"
				bind:value={mood}
				placeholder="How are you feeling?"
				class="mood-input"
			/>
		</div>

		<div class="form-group">
			<label for="content">Entry Content</label>
			<textarea
				id="content"
				bind:value={content}
				placeholder="Start writing your journal entry..."
				class="content-textarea"
				rows="15"
			></textarea>
		</div>

		{#if lastSaveTime}
			<div class="last-save">
				Last saved: {lastSaveTime.toLocaleTimeString()}
			</div>
		{/if}
	</div>
</div>

<style>
	.entry-editor {
		max-width: 800px;
		margin: 0 auto;
		padding: 2rem;
	}

	.editor-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 2rem;
		padding-bottom: 1rem;
		border-bottom: 1px solid #e5e7eb;
	}

	.editor-header h2 {
		margin: 0;
		font-size: 1.5rem;
		font-weight: 600;
		color: #111827;
	}

	.editor-actions {
		display: flex;
		align-items: center;
		gap: 1rem;
	}

	.auto-save-toggle {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		font-size: 0.875rem;
		color: #374151;
		cursor: pointer;
	}

	.auto-save-toggle input[type="checkbox"] {
		margin: 0;
	}

	.save-status {
		font-size: 0.875rem;
		padding: 0.25rem 0.75rem;
		border-radius: 0.375rem;
		font-weight: 500;
	}

	.save-status.success {
		background-color: #d1fae5;
		color: #065f46;
	}

	.save-status.error {
		background-color: #fee2e2;
		color: #991b1b;
	}

	.save-status.info {
		background-color: #dbeafe;
		color: #1e40af;
	}

	.btn {
		padding: 0.5rem 1rem;
		border-radius: 0.375rem;
		font-size: 0.875rem;
		font-weight: 500;
		cursor: pointer;
		border: none;
		transition: all 0.2s;
	}

	.btn:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.btn-primary {
		background-color: #3b82f6;
		color: white;
	}

	.btn-primary:hover:not(:disabled) {
		background-color: #2563eb;
	}

	.btn-secondary {
		background-color: #6b7280;
		color: white;
	}

	.btn-secondary:hover {
		background-color: #4b5563;
	}

	.editor-form {
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
	}

	.form-group {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.form-group label {
		font-weight: 500;
		color: #374151;
		font-size: 0.875rem;
	}

	.mood-input {
		padding: 0.75rem;
		border: 1px solid #d1d5db;
		border-radius: 0.375rem;
		font-size: 0.875rem;
		transition: border-color 0.2s;
	}

	.mood-input:focus {
		outline: none;
		border-color: #3b82f6;
		box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
	}

	.content-textarea {
		padding: 1rem;
		border: 1px solid #d1d5db;
		border-radius: 0.375rem;
		font-size: 1rem;
		font-family: inherit;
		line-height: 1.5;
		resize: vertical;
		min-height: 300px;
		transition: border-color 0.2s;
	}

	.content-textarea:focus {
		outline: none;
		border-color: #3b82f6;
		box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
	}

	.last-save {
		font-size: 0.75rem;
		color: #6b7280;
		text-align: right;
		margin-top: -1rem;
	}

	@media (max-width: 640px) {
		.entry-editor {
			padding: 1rem;
		}

		.editor-header {
			flex-direction: column;
			align-items: flex-start;
			gap: 1rem;
		}

		.editor-actions {
			align-self: stretch;
			justify-content: flex-end;
		}
	}
</style>
