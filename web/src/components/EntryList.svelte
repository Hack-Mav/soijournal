<script lang="ts">
	import { onMount } from 'svelte';
	import { db } from '$lib/database';
	import type { JournalEntry } from '$lib/types';
	import EntryEditor from './EntryEditor.svelte';

	export let entries: JournalEntry[] = [];
	export let onEntrySelect: (entry: JournalEntry) => void = () => {};
	export let onNewEntry: () => void = () => {};

	let selectedEntry: JournalEntry | null = null;
	let showEditor = false;
	let isLoading = true;
	let error: string | null = null;

	async function loadEntries() {
		try {
			isLoading = true;
			error = null;
			entries = await db.getAllEntries();
		} catch (err) {
			console.error('Failed to load entries:', err);
			error = 'Failed to load entries';
		} finally {
			isLoading = false;
		}
	}

	async function deleteEntry(entry: JournalEntry) {
		if (confirm('Are you sure you want to delete this entry? This action cannot be undone.')) {
			try {
				await db.deleteEntry(entry.id);
				await loadEntries(); // Refresh the list
				if (selectedEntry?.id === entry.id) {
					closeEditor();
				}
			} catch (err) {
				console.error('Failed to delete entry:', err);
				error = 'Failed to delete entry';
				setTimeout(() => error = null, 3000);
			}
		}
	}

	function editEntry(entry: JournalEntry) {
		selectedEntry = entry;
		showEditor = true;
		onEntrySelect(entry);
	}

	function createNewEntry() {
		selectedEntry = null;
		showEditor = true;
		onNewEntry();
	}

	function closeEditor() {
		showEditor = false;
		selectedEntry = null;
		loadEntries(); // Refresh list when closing editor
	}

	function formatDate(dateString: string): string {
		const date = new Date(dateString);
		return date.toLocaleDateString('en-US', {
			year: 'numeric',
			month: 'long',
			day: 'numeric'
		});
	}

	function formatTime(dateString: string): string {
		const date = new Date(dateString);
		return date.toLocaleTimeString('en-US', {
			hour: '2-digit',
			minute: '2-digit'
		});
	}

	function getPreview(content: string, maxLength: number = 150): string {
		if (content.length <= maxLength) return content;
		return content.substring(0, maxLength).trim() + '...';
	}

	onMount(() => {
		loadEntries();
	});
</script>

<div class="entry-list-container">
	<div class="entry-list-header">
		<h1>Journal Entries</h1>
		<button class="btn btn-primary" on:click={createNewEntry}>
			New Entry
		</button>
	</div>

	{#if error}
		<div class="error-message">
			{error}
		</div>
	{/if}

	{#if isLoading}
		<div class="loading">
			Loading entries...
		</div>
	{:else if entries.length === 0}
		<div class="empty-state">
			<h3>No entries yet</h3>
			<p>Start your journaling journey by creating your first entry.</p>
			<button class="btn btn-primary" on:click={createNewEntry}>
				Create First Entry
			</button>
		</div>
	{:else}
		<div class="entries-grid">
			{#each entries as entry (entry.id)}
				<div class="entry-card" on:click={() => editEntry(entry)} on:keydown={(e) => e.key === 'Enter' && editEntry(entry)} role="button" tabindex="0">
					<div class="entry-header">
						<div class="entry-date">
							<div class="date">{formatDate(entry.createdAt)}</div>
							<div class="time">{formatTime(entry.createdAt)}</div>
						</div>
						{#if entry.mood}
							<div class="entry-mood">
								{entry.mood}
							</div>
						{/if}
					</div>
					
					<div class="entry-content">
						{getPreview(entry.content)}
					</div>
					
					<div class="entry-footer">
						<div class="entry-status">
							{entry.updatedAt !== entry.createdAt ? 'Updated' : 'Created'}
						</div>
						<button 
							class="btn-delete" 
							on:click|stopPropagation={() => deleteEntry(entry)}
							aria-label="Delete entry"
						>
							×
						</button>
					</div>
				</div>
			{/each}
		</div>
	{/if}

	{#if showEditor}
		<div class="editor-overlay" on:click={closeEditor} on:keydown={(e) => e.key === 'Escape' && closeEditor()} role="dialog" tabindex="0" aria-modal="true" aria-labelledby="editor-title">
			<div class="editor-modal" on:click|stopPropagation>
				<h2 id="editor-title" class="sr-only">{selectedEntry ? 'Edit Entry' : 'New Entry'}</h2>
				<EntryEditor 
					entry={selectedEntry}
					onSave={closeEditor}
					onCancel={closeEditor}
				/>
			</div>
		</div>
	{/if}
</div>

<style>
	.entry-list-container {
		max-width: 1200px;
		margin: 0 auto;
		padding: 2rem;
	}

	.entry-list-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 2rem;
		padding-bottom: 1rem;
		border-bottom: 1px solid #e5e7eb;
	}

	.entry-list-header h1 {
		margin: 0;
		font-size: 2rem;
		font-weight: 700;
		color: #111827;
	}

	.btn {
		padding: 0.75rem 1.5rem;
		border-radius: 0.5rem;
		font-size: 0.875rem;
		font-weight: 600;
		cursor: pointer;
		border: none;
		transition: all 0.2s;
		text-decoration: none;
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}

	.btn-primary {
		background-color: #3b82f6;
		color: white;
	}

	.btn-primary:hover {
		background-color: #2563eb;
	}

	.error-message {
		background-color: #fee2e2;
		color: #991b1b;
		padding: 1rem;
		border-radius: 0.5rem;
		margin-bottom: 1rem;
		font-weight: 500;
	}

	.loading {
		text-align: center;
		padding: 2rem;
		color: #6b7280;
		font-style: italic;
	}

	.empty-state {
		text-align: center;
		padding: 4rem 2rem;
		color: #6b7280;
	}

	.empty-state h3 {
		margin: 0 0 1rem 0;
		font-size: 1.5rem;
		color: #374151;
	}

	.empty-state p {
		margin: 0 0 2rem 0;
		font-size: 1rem;
	}

	.entries-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(350px, 1fr));
		gap: 1.5rem;
	}

	.entry-card {
		background: white;
		border: 1px solid #e5e7eb;
		border-radius: 0.75rem;
		padding: 1.5rem;
		cursor: pointer;
		transition: all 0.2s;
		position: relative;
	}

	.entry-card:hover {
		border-color: #d1d5db;
		box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);
		transform: translateY(-1px);
	}

	.entry-card:focus {
		outline: none;
		border-color: #3b82f6;
		box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
	}

	.entry-header {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		margin-bottom: 1rem;
	}

	.entry-date .date {
		font-weight: 600;
		color: #111827;
		font-size: 0.875rem;
	}

	.entry-date .time {
		font-size: 0.75rem;
		color: #6b7280;
		margin-top: 0.25rem;
	}

	.entry-mood {
		background-color: #f3f4f6;
		color: #374151;
		padding: 0.25rem 0.75rem;
		border-radius: 1rem;
		font-size: 0.75rem;
		font-weight: 500;
	}

	.entry-content {
		color: #374151;
		line-height: 1.5;
		margin-bottom: 1rem;
		font-size: 0.875rem;
		white-space: pre-wrap;
	}

	.entry-footer {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}

	.entry-status {
		font-size: 0.75rem;
		color: #6b7280;
		font-style: italic;
	}

	.btn-delete {
		width: 2rem;
		height: 2rem;
		border-radius: 50%;
		border: none;
		background-color: #fee2e2;
		color: #991b1b;
		cursor: pointer;
		font-size: 1.25rem;
		font-weight: bold;
		display: flex;
		align-items: center;
		justify-content: center;
		transition: all 0.2s;
	}

	.btn-delete:hover {
		background-color: #fecaca;
		transform: scale(1.1);
	}

	.editor-overlay {
		position: fixed;
		top: 0;
		left: 0;
		right: 0;
		bottom: 0;
		background-color: rgba(0, 0, 0, 0.5);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 1000;
		padding: 2rem;
	}

	.editor-modal {
		background: white;
		border-radius: 1rem;
		max-width: 900px;
		max-height: 90vh;
		overflow-y: auto;
		width: 100%;
		box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04);
	}

	@media (max-width: 640px) {
		.entry-list-container {
			padding: 1rem;
		}

		.entry-list-header {
			flex-direction: column;
			align-items: flex-start;
			gap: 1rem;
		}

		.entries-grid {
			grid-template-columns: 1fr;
			gap: 1rem;
		}

		.entry-card {
			padding: 1rem;
		}

		.editor-overlay {
			padding: 1rem;
		}

		.editor-modal {
			max-height: 95vh;
		}
	}
</style>
