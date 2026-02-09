<script lang="ts">
	import { onMount } from 'svelte';
	import { db } from '$lib/database';
	import type { JournalEntry } from '$lib/types';
	import EntryEditor from './EntryEditor.svelte';

	export let entryId: string;
	export let onClose: () => void = () => {};

	let entry: JournalEntry | null = null;
	let isLoading = true;
	let error: string | null = null;
	let showEditor = false;

	async function loadEntry() {
		try {
			isLoading = true;
			error = null;
			entry = await db.getEntry(entryId);
			
			if (!entry) {
				error = 'Entry not found';
			}
		} catch (err) {
			console.error('Failed to load entry:', err);
			error = 'Failed to load entry';
		} finally {
			isLoading = false;
		}
	}

	async function deleteEntry() {
		if (!entry) return;
		
		if (confirm('Are you sure you want to delete this entry? This action cannot be undone.')) {
			try {
				await db.deleteEntry(entry.id);
				onClose();
			} catch (err) {
				console.error('Failed to delete entry:', err);
				error = 'Failed to delete entry';
				setTimeout(() => error = null, 3000);
			}
		}
	}

	function editEntry() {
		showEditor = true;
	}

	function closeEditor() {
		showEditor = false;
		loadEntry(); // Reload the entry after editing
	}

	function formatDate(dateString: string): string {
		const date = new Date(dateString);
		return date.toLocaleDateString('en-US', {
			weekday: 'long',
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

	function formatDateTime(dateString: string): string {
		const date = new Date(dateString);
		return date.toLocaleString('en-US', {
			weekday: 'long',
			year: 'numeric',
			month: 'long',
			day: 'numeric',
			hour: '2-digit',
			minute: '2-digit'
		});
	}

	onMount(() => {
		loadEntry();
	});
</script>

<div class="entry-detail-overlay" on:click={onClose} on:keydown={(e) => e.key === 'Escape' && onClose()} role="dialog" tabindex="0" aria-modal="true" aria-labelledby="entry-title">
	<div class="entry-detail-modal" role="document">
		{#if isLoading}
			<div class="loading">
				Loading entry...
			</div>
		{:else if error}
			<div class="error-state">
				<h3>Error</h3>
				<p>{error}</p>
				<button class="btn btn-primary" on:click={onClose}>
					Close
				</button>
			</div>
		{:else if entry}
			<div class="entry-detail">
				<div class="entry-detail-header">
					<div class="entry-detail-meta">
						<h1 id="entry-title">Journal Entry</h1>
						<div class="entry-date-time">
							<div class="entry-date">
								{formatDate(entry.createdAt)}
							</div>
							<div class="entry-time">
								{formatTime(entry.createdAt)}
							</div>
						</div>
						{#if entry.mood}
							<div class="entry-mood">
								<span class="mood-label">Mood:</span>
								<span class="mood-value">{entry.mood}</span>
							</div>
						{/if}
					</div>
					
					<div class="entry-detail-actions">
						<button class="btn btn-secondary" on:click={editEntry}>
							Edit
						</button>
						<button class="btn btn-danger" on:click={deleteEntry}>
							Delete
						</button>
						<button class="btn btn-ghost" on:click={onClose}>
							Close
						</button>
					</div>
				</div>

				<div class="entry-detail-content">
					<div class="content-text">
						{entry.content_encrypted}
					</div>
				</div>

				{#if entry.updatedAt !== entry.createdAt}
					<div class="entry-detail-footer">
						<div class="updated-info">
							Last updated: {formatDateTime(entry.updatedAt)}
						</div>
					</div>
				{/if}
			</div>
		{/if}
	</div>

	{#if showEditor && entry}
		<div class="editor-overlay" on:click={closeEditor} on:keydown={(e) => e.key === 'Escape' && closeEditor()} role="dialog" tabindex="0" aria-modal="true" aria-labelledby="editor-title">
			<div class="editor-modal" role="document">
				<h2 id="editor-title" class="sr-only">Edit Entry</h2>
				<EntryEditor 
					entry={entry}
					onSave={closeEditor}
					onCancel={closeEditor}
				/>
			</div>
		</div>
	{/if}
</div>

<style>
	.entry-detail-overlay {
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

	.entry-detail-modal {
		background: white;
		border-radius: 1rem;
		max-width: 900px;
		max-height: 90vh;
		overflow-y: auto;
		width: 100%;
		box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04);
	}

	.loading {
		text-align: center;
		padding: 4rem 2rem;
		color: #6b7280;
		font-style: italic;
	}

	.error-state {
		text-align: center;
		padding: 4rem 2rem;
		color: #6b7280;
	}

	.error-state h3 {
		margin: 0 0 1rem 0;
		font-size: 1.5rem;
		color: #dc2626;
	}

	.error-state p {
		margin: 0 0 2rem 0;
		font-size: 1rem;
	}

	.entry-detail {
		padding: 2rem;
	}

	.entry-detail-header {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		margin-bottom: 2rem;
		padding-bottom: 1.5rem;
		border-bottom: 1px solid #e5e7eb;
	}

	.entry-detail-meta h1 {
		margin: 0 0 1rem 0;
		font-size: 1.875rem;
		font-weight: 700;
		color: #111827;
	}

	.entry-date-time {
		margin-bottom: 1rem;
	}

	.entry-date {
		font-size: 1.125rem;
		font-weight: 600;
		color: #374151;
		margin-bottom: 0.25rem;
	}

	.entry-time {
		font-size: 0.875rem;
		color: #6b7280;
	}

	.entry-mood {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	.mood-label {
		font-size: 0.875rem;
		font-weight: 500;
		color: #6b7280;
	}

	.mood-value {
		background-color: #f3f4f6;
		color: #374151;
		padding: 0.25rem 0.75rem;
		border-radius: 1rem;
		font-size: 0.875rem;
		font-weight: 500;
	}

	.entry-detail-actions {
		display: flex;
		gap: 0.75rem;
		align-items: center;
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

	.btn-secondary {
		background-color: #6b7280;
		color: white;
	}

	.btn-secondary:hover {
		background-color: #4b5563;
	}

	.btn-danger {
		background-color: #dc2626;
		color: white;
	}

	.btn-danger:hover {
		background-color: #b91c1c;
	}

	.btn-ghost {
		background-color: transparent;
		color: #6b7280;
		border: 1px solid #e5e7eb;
	}

	.btn-ghost:hover {
		background-color: #f9fafb;
		color: #374151;
		border-color: #d1d5db;
	}

	.entry-detail-content {
		margin-bottom: 2rem;
	}

	.content-text {
		line-height: 1.7;
		color: #374151;
		font-size: 1rem;
		white-space: pre-wrap;
		word-wrap: break-word;
	}

	.entry-detail-footer {
		padding-top: 1rem;
		border-top: 1px solid #f3f4f6;
	}

	.updated-info {
		font-size: 0.875rem;
		color: #6b7280;
		font-style: italic;
	}

	.editor-overlay {
		position: fixed;
		top: 0;
		left: 0;
		right: 0;
		bottom: 0;
		background-color: rgba(0, 0, 0, 0.7);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 1100;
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

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}

	@media (max-width: 640px) {
		.entry-detail-overlay {
			padding: 1rem;
		}

		.entry-detail-modal {
			max-height: 95vh;
		}

		.entry-detail {
			padding: 1.5rem;
		}

		.entry-detail-header {
			flex-direction: column;
			align-items: flex-start;
			gap: 1.5rem;
		}

		.entry-detail-actions {
			width: 100%;
			justify-content: flex-end;
		}

		.entry-detail-meta h1 {
			font-size: 1.5rem;
		}

		.btn {
			padding: 0.625rem 1.25rem;
			font-size: 0.8125rem;
		}

		.editor-overlay {
			padding: 1rem;
		}
	}
</style>
