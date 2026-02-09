<script lang="ts">
	import { onMount } from 'svelte';
	import { db } from '$lib/database';
	import type { JournalEntry } from '$lib/types';
	import EntryEditor from './EntryEditor.svelte';

	export let onEntrySelect: (entry: JournalEntry) => void = () => {};
	export let onNewEntry: () => void = () => {};

	let entries: JournalEntry[] = [];
	let isLoading = false;
	let hasMore = true;
	let error: string | null = null;
	let selectedEntry: JournalEntry | null = null;
	let showEditor = false;
	let page = 0;
	const pageSize = 20;
	let loadingTriggerElement: HTMLDivElement;
	let groupedEntries: Array<{date: string, entries: JournalEntry[]}> = [];

	async function loadMoreEntries() {
    if (isLoading || !hasMore) return;
    try {
        isLoading = true;
        error = null;
        const allEntries = await db.getAllEntries();
        const startIndex = page * pageSize;
        const endIndex = startIndex + pageSize;
        const newEntries = allEntries.slice(startIndex, endIndex);
        if (newEntries.length === 0) {
            hasMore = false;
        } else {
            entries = [...entries, ...newEntries];
            page++;
        }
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
				entries = entries.filter(e => e.id !== entry.id);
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
	}

	function parseDate(dateString: string): Date | null {
		const date = new Date(dateString);
		return Number.isNaN(date.getTime()) ? null : date;
	}

	function formatDate(dateString: string): string {
		const date = parseDate(dateString);
		if (!date) return 'Unknown date';
		return date.toLocaleDateString('en-US', {
			year: 'numeric',
			month: 'long',
			day: 'numeric'
		});
	}

	function formatTime(dateString: string): string {
		const date = parseDate(dateString);
		if (!date) return '';
		return date.toLocaleTimeString('en-US', {
			hour: '2-digit',
			minute: '2-digit'
		});
	}

	function getPreview(content: string, maxLength: number = 150): string {
		if (content.length <= maxLength) return content;
		return content.substring(0, maxLength).trim() + '...';
	}

	function getGroupedEntries() {
		const groups: { [date: string]: JournalEntry[] } = {};
		
		entries.forEach((entry, index) => {
			const dateKey = entry.createdAt ? formatDate(entry.createdAt) : 'Unknown date';
			
			if (!groups[dateKey]) {
				groups[dateKey] = [];
			}
			groups[dateKey].push(entry);
		});
		
		const result = Object.entries(groups)
			.map(([date, dateEntries]) => ({
				date,
				entries: [...dateEntries].sort((a, b) => {
					const aTime = a.createdAt ? (parseDate(a.createdAt)?.getTime() ?? 0) : 0;
					const bTime = b.createdAt ? (parseDate(b.createdAt)?.getTime() ?? 0) : 0;
					return bTime - aTime;
				})
			}))
			.sort((a, b) => {
				if (a.date === 'Unknown date' && b.date !== 'Unknown date') return 1;
				if (b.date === 'Unknown date' && a.date !== 'Unknown date') return -1;
				const aTime = a.entries[0]?.createdAt ? (parseDate(a.entries[0].createdAt)?.getTime() ?? 0) : 0;
				const bTime = b.entries[0]?.createdAt ? (parseDate(b.entries[0].createdAt)?.getTime() ?? 0) : 0;
				return bTime - aTime;
			});
		
		return result;
	}

	onMount(() => {
		// Add localStorage debug
		(window as any).checkLocalStorage = () => {
			console.log('=== LocalStorage Debug ===');
			const dbData = localStorage.getItem('soljournal_db');
			console.log('Database in localStorage:', dbData ? 'EXISTS' : 'MISSING');
			console.log('Database data length:', dbData?.length || 0);
			
			// Check entry keys
			const keys = Object.keys(localStorage).filter(k => k.startsWith('soljournal_entry_key'));
			console.log('Entry keys found:', keys.length);
			console.log('Entry key names:', keys);
			
			// Check master and database keys
			console.log('Master key exists:', !!localStorage.getItem('soljournal_master_key'));
			console.log('Database key exists:', !!localStorage.getItem('soljournal_database_key'));
		};
		
		// Add database clear function
		(window as any).clearAllData = async () => {
			console.log('Clearing all data...');
			await db.clearAllData();
			console.log('Data cleared. Please refresh the page.');
		};
		
		// Add debug function to check TimelineView state
		(window as any).checkTimelineState = () => {
			console.log('=== TimelineView State Debug ===');
			console.log('entries.length:', entries.length);
			console.log('entries:', entries);
			console.log('isLoading:', isLoading);
			console.log('hasMore:', hasMore);
			console.log('page:', page);
			console.log('groupedEntries:', groupedEntries);
			// Also trigger getGroupedEntries to see its debug output
			console.log('Manually calling getGroupedEntries():');
			const manualResult = getGroupedEntries();
			console.log('Manual getGroupedEntries result:', manualResult);
		};
		
		// Run localStorage check automatically
		(window as any).checkLocalStorage();
		
		loadMoreEntries();

		// Set up intersection observer for infinite scroll
		const observer = new IntersectionObserver(
			(entries) => {
				const target = entries[0];
				if (target.isIntersecting && hasMore && !isLoading) {
					loadMoreEntries();
				}
			},
			{
				root: null,
				rootMargin: '100px',
				threshold: 0.1
			}
		);

		// Start observing the loading trigger element
		if (loadingTriggerElement) {
			observer.observe(loadingTriggerElement);
		}

		return () => {
			observer.disconnect();
		};
	});

	$: if (entries) {
		groupedEntries = getGroupedEntries();
	} else {
		groupedEntries = [];
	}
</script>

<div class="timeline-container">
	<div class="timeline-header">
		<h1>Timeline</h1>
		<button class="btn btn-primary" on:click={createNewEntry}>
			New Entry
		</button>
	</div>

	{#if error}
		<div class="error-message">
			{error}
		</div>
	{/if}

	{#if entries.length === 0 && !isLoading}
		<div class="empty-state">
			<h3>No entries yet</h3>
			<p>Start your journaling journey by creating your first entry.</p>
			<button class="btn btn-primary" on:click={createNewEntry}>
				Create First Entry
			</button>
		</div>
	{:else}
		<div class="timeline">
			{#each groupedEntries as group (group.date)}
				<div class="timeline-group">
					<div class="timeline-date-header">
						<h3>{group.date}</h3>
					</div>
					
					<div class="timeline-entries">
						{#each group.entries as entry (entry.id)}
							<div class="timeline-entry">
								<div class="timeline-marker"></div>
								<div class="entry-card" on:click={() => editEntry(entry)} on:keydown={(e) => e.key === 'Enter' && editEntry(entry)} role="button" tabindex="0">
									<div class="entry-header">
										<div class="entry-time">
											{formatTime(entry.createdAt)}
										</div>
										{#if entry.mood}
											<div class="entry-mood">
												{entry.mood}
											</div>
										{/if}
										<button 
											class="btn-delete" 
											on:click|stopPropagation={() => deleteEntry(entry)}
											aria-label="Delete entry"
										>
											×
										</button>
									</div>
									
									<div class="entry-content">
										{getPreview(entry.content_encrypted)}
									</div>
									
									<div class="entry-footer">
										<div class="entry-status">
											{entry.updatedAt !== entry.createdAt ? 'Updated' : 'Created'}
										</div>
									</div>
								</div>
							</div>
						{/each}
					</div>
				</div>
			{/each}
		</div>

		{#if hasMore}
			<div class="loading-trigger" bind:this={loadingTriggerElement}>
				{#if isLoading}
					<div class="loading">
						Loading more entries...
					</div>
				{:else}
					<div class="load-more-hint">
						Scroll to load more
					</div>
				{/if}
			</div>
		{/if}
	{/if}

	{#if showEditor}
		<div class="editor-overlay" on:click={closeEditor} on:keydown={(e) => e.key === 'Escape' && closeEditor()} role="dialog" tabindex="0" aria-modal="true" aria-labelledby="editor-title">
			<div class="editor-modal" role="document">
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
	.timeline-container {
		max-width: 800px;
		margin: 0 auto;
		padding: 2rem;
	}

	.timeline-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 2rem;
		padding-bottom: 1rem;
		border-bottom: 1px solid #e5e7eb;
	}

	.timeline-header h1 {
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

	.timeline {
		position: relative;
	}

	.timeline::before {
		content: '';
		position: absolute;
		left: 20px;
		top: 0;
		bottom: 0;
		width: 2px;
		background-color: #e5e7eb;
	}

	.timeline-group {
		margin-bottom: 2rem;
	}

	.timeline-date-header {
		display: flex;
		align-items: center;
		margin-bottom: 1rem;
		padding-left: 60px;
	}

	.timeline-date-header h3 {
		margin: 0;
		font-size: 1.125rem;
		font-weight: 600;
		color: #374151;
		white-space: nowrap;
	}

	.timeline-entries {
		position: relative;
	}

	.timeline-entry {
		display: flex;
		align-items: flex-start;
		margin-bottom: 1.5rem;
		position: relative;
	}

	.timeline-marker {
		width: 12px;
		height: 12px;
		border-radius: 50%;
		background-color: #3b82f6;
		border: 2px solid white;
		box-shadow: 0 0 0 2px #3b82f6;
		margin-right: 1.5rem;
		margin-left: 14px;
		flex-shrink: 0;
		position: relative;
		z-index: 1;
	}

	.entry-card {
		background: white;
		border: 1px solid #e5e7eb;
		border-radius: 0.75rem;
		padding: 1.25rem;
		cursor: pointer;
		transition: all 0.2s;
		flex: 1;
		max-width: calc(100% - 60px);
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
		margin-bottom: 0.75rem;
	}

	.entry-time {
		font-weight: 600;
		color: #111827;
		font-size: 0.875rem;
	}

	.entry-mood {
		background-color: #f3f4f6;
		color: #374151;
		padding: 0.25rem 0.75rem;
		border-radius: 1rem;
		font-size: 0.75rem;
		font-weight: 500;
	}

	.btn-delete {
		width: 1.75rem;
		height: 1.75rem;
		border-radius: 50%;
		border: none;
		background-color: #fee2e2;
		color: #991b1b;
		cursor: pointer;
		font-size: 1rem;
		font-weight: bold;
		display: flex;
		align-items: center;
		justify-content: center;
		transition: all 0.2s;
		margin-left: 0.5rem;
	}

	.btn-delete:hover {
		background-color: #fecaca;
		transform: scale(1.1);
	}

	.entry-content {
		color: #374151;
		line-height: 1.5;
		margin-bottom: 0.75rem;
		font-size: 0.875rem;
		white-space: pre-wrap;
	}

	.entry-footer {
		display: flex;
		justify-content: flex-end;
	}

	.entry-status {
		font-size: 0.75rem;
		color: #6b7280;
		font-style: italic;
	}

	.loading-trigger {
		text-align: center;
		padding: 2rem;
	}

	.loading {
		color: #6b7280;
		font-style: italic;
	}

	.load-more-hint {
		color: #9ca3af;
		font-size: 0.875rem;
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
		.timeline-container {
			padding: 1rem;
		}

		.timeline-header {
			flex-direction: column;
			align-items: flex-start;
			gap: 1rem;
		}

		.timeline::before {
			left: 15px;
		}

		.timeline-date-header {
			padding-left: 45px;
		}

		.timeline-marker {
			margin-left: 9px;
			margin-right: 1rem;
		}

		.entry-card {
			max-width: calc(100% - 45px);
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
