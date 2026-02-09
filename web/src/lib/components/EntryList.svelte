<script lang="ts">
	import type { JournalEntry } from '$lib/types';

	export let entries: JournalEntry[] = [];
	export let onEntrySelect: (entry: JournalEntry) => void;
	export let onNewEntry: () => void;

	function formatDate(dateString: string): string {
		return new Date(dateString).toLocaleDateString('en-US', {
			year: 'numeric',
			month: 'short',
			day: 'numeric',
			hour: '2-digit',
			minute: '2-digit'
		});
	}

	function truncateContent(content: string, maxLength: number = 150): string {
		if (content.length <= maxLength) return content;
		return content.substring(0, maxLength) + '...';
	}
</script>

<div class="entry-list">
	<div class="header">
		<h2>Journal Entries</h2>
		<button class="new-entry-btn" on:click={onNewEntry}>
			+ New Entry
		</button>
	</div>

	{#if entries.length === 0}
		<div class="empty-state">
			<p>No entries yet. Start writing your first journal entry!</p>
		</div>
	{:else}
		<div class="entries">
			{#each entries as entry (entry.id)}
				<div 
					class="entry-card" 
					role="button" 
					tabindex="0"
					on:click={() => onEntrySelect(entry)}
					on:keydown={(e) => {
						if (e.key === 'Enter' || e.key === ' ') {
							e.preventDefault();
							onEntrySelect(entry);
						}
					}}
				>
					<div class="entry-header">
						<span class="entry-date">{formatDate(entry.createdAt)}</span>
						{#if entry.mood}
							<span class="entry-mood">{entry.mood}</span>
						{/if}
					</div>
					<div class="entry-content">
						<p>{truncateContent(entry.content_encrypted)}</p>
					</div>
				</div>
			{/each}
		</div>
	{/if}
</div>

<style>
	.entry-list {
		max-width: 800px;
		margin: 0 auto;
		padding: 2rem;
	}

	.header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 2rem;
	}

	.header h2 {
		margin: 0;
		color: #1f2937;
		font-size: 1.5rem;
		font-weight: 600;
	}

	.new-entry-btn {
		background-color: #3b82f6;
		color: white;
		border: none;
		padding: 0.5rem 1rem;
		border-radius: 0.375rem;
		cursor: pointer;
		font-size: 0.875rem;
		font-weight: 500;
		transition: background-color 0.2s;
	}

	.new-entry-btn:hover {
		background-color: #2563eb;
	}

	.empty-state {
		text-align: center;
		padding: 3rem 1rem;
		color: #6b7280;
	}

	.entries {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	.entry-card {
		background-color: white;
		border: 1px solid #e5e7eb;
		border-radius: 0.5rem;
		padding: 1rem;
		cursor: pointer;
		transition: all 0.2s;
	}

	.entry-card:focus {
		outline: 2px solid #3b82f6;
		outline-offset: 2px;
	}

	.entry-card:hover {
		border-color: #d1d5db;
		box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.1);
	}

	.entry-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 0.5rem;
	}

	.entry-date {
		font-size: 0.875rem;
		color: #6b7280;
	}

	.entry-mood {
		background-color: #f3f4f6;
		color: #374151;
		padding: 0.25rem 0.5rem;
		border-radius: 0.25rem;
		font-size: 0.75rem;
		font-weight: 500;
	}

	.entry-content {
		margin-bottom: 0.5rem;
	}

	.entry-content p {
		margin: 0;
		color: #1f2937;
		line-height: 1.5;
	}
</style>
