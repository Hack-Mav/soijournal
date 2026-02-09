<script lang="ts">
	import { onMount } from 'svelte';
	import { debounce } from 'lodash-es';
	import { db } from '$lib/database';
	import type { JournalEntry } from '$lib/types';
	import EntryDetail from './EntryDetail.svelte';
	import SearchFilters from './SearchFilters.svelte';

	export let onClose: () => void = () => {};

	let searchQuery = '';
	let searchResults: JournalEntry[] = [];
	let isLoading = false;
	let error: string | null = null;
	let selectedEntryId: string | null = null;

	let filters = {
		query: '',
		mood: '',
		dateFrom: '',
		dateTo: ''
	};

	async function performSearch(searchFilters: typeof filters) {
		if (!searchFilters.query.trim() && !searchFilters.mood && !searchFilters.dateFrom && !searchFilters.dateTo) {
			searchResults = [];
			return;
		}

		try {
			isLoading = true;
			error = null;

			const allEntries = await db.getAllEntries();
			
			// Apply filters
			let filteredResults = allEntries.filter(entry => {
				// Text search
				if (searchFilters.query.trim()) {
					const queryLower = searchFilters.query.toLowerCase();
					if (!entry.content_encrypted.toLowerCase().includes(queryLower)) {
						return false;
					}
				}
				
				// Mood filter
				if (searchFilters.mood && entry.mood !== searchFilters.mood) {
					return false;
				}
				
				// Date range filter
				if (searchFilters.dateFrom || searchFilters.dateTo) {
					const entryDate = new Date(entry.createdAt).toISOString().split('T')[0];
					if (searchFilters.dateFrom && entryDate < searchFilters.dateFrom) {
						return false;
					}
					if (searchFilters.dateTo && entryDate > searchFilters.dateTo) {
						return false;
					}
				}
				
				return true;
			});
			
			searchResults = filteredResults;

		} catch (err) {
			console.error('Search failed:', err);
			error = 'Search failed';
			searchResults = [];
		} finally {
			isLoading = false;
		}
	}

	function handleFiltersChange(newFilters: typeof filters) {
		filters = newFilters;
		performSearch(filters);
	}

	function clearSearch() {
		searchQuery = '';
		filters = {
			query: '',
			mood: '',
			dateFrom: '',
			dateTo: ''
		};
		searchResults = [];
	}

	function handleSearchInput(event: Event) {
		const target = event.target as HTMLInputElement;
		searchQuery = target.value;
		filters.query = searchQuery;
		performSearch(filters);
	}

	function selectEntry(entry: JournalEntry) {
		selectedEntryId = entry.id;
	}

	function closeEntryDetail() {
		selectedEntryId = null;
	}

	function formatDate(dateString: string): string {
		const date = new Date(dateString);
		return date.toLocaleDateString('en-US', {
			year: 'numeric',
			month: 'short',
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

	function getPreview(content: string, query: string, maxLength: number = 150): string {
		if (content.length <= maxLength) return content;
		
		const queryLower = query.toLowerCase();
		const contentLower = content.toLowerCase();
		const queryIndex = contentLower.indexOf(queryLower);
		
		if (queryIndex === -1) {
			return content.substring(0, maxLength).trim() + '...';
		}
		
		// Try to show context around the match
		const start = Math.max(0, queryIndex - 50);
		const end = Math.min(content.length, queryIndex + query.length + 50);
		
		let preview = content.substring(start, end);
		if (start > 0) preview = '...' + preview;
		if (end < content.length) preview = preview + '...';
		
		return preview;
	}

	function highlightMatch(text: string, query: string): string {
		if (!query.trim()) return text;
		
		const regex = new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
		return text.replace(regex, '<mark>$1</mark>');
	}

	onMount(() => {
		// Focus search input when component mounts
		const searchInput = document.getElementById('search-input') as HTMLInputElement;
		if (searchInput) {
			searchInput.focus();
		}
	});
</script>

<div class="search-overlay" on:click={onClose} on:keydown={(e) => e.key === 'Escape' && onClose()} role="dialog" tabindex="0" aria-modal="true" aria-labelledby="search-title">
	<div class="search-modal" role="document">
		<div class="search-header">
			<h1 id="search-title">Search Journal</h1>
			<button class="btn-close" on:click={onClose} aria-label="Close search">
				×
			</button>
		</div>

		<div class="search-input-container">
			<div class="search-input-wrapper">
				<input
					id="search-input"
					type="text"
					placeholder="Search entries..."
					value={searchQuery}
					on:input={handleSearchInput}
					on:keydown={(e) => e.key === 'Escape' && onClose()}
					class="search-input"
					autocomplete="off"
				/>
				{#if searchQuery}
					<button class="btn-clear" on:click={clearSearch} aria-label="Clear search">
						×
					</button>
				{/if}
			</div>
		</div>

		<!-- Advanced Search Filters -->
		<SearchFilters bind:filters onFiltersChange={handleFiltersChange} />

		{#if error}
			<div class="error-message">
				{error}
			</div>
		{/if}

		<div class="search-results">
			{#if isLoading}
				<div class="loading">
					Searching...
				</div>
			{:else if filters.query && searchResults.length === 0}
				<div class="no-results">
					<p>No entries found for "{filters.query}"</p>
				</div>
			{:else if searchResults.length > 0}
				<div class="results-header">
					<p class="results-count">
						{searchResults.length} {searchResults.length === 1 ? 'entry' : 'entries'} found
					</p>
				</div>
				
				<div class="results-list">
					{#each searchResults as entry (entry.id)}
						<div class="result-item" on:click={() => selectEntry(entry)} on:keydown={(e) => e.key === 'Enter' && selectEntry(entry)} role="button" tabindex="0">
							<div class="result-header">
								<div class="result-date">
									<div class="date">{formatDate(entry.createdAt)}</div>
									<div class="time">{formatTime(entry.createdAt)}</div>
								</div>
								{#if entry.mood}
									<div class="result-mood">
										{entry.mood}
									</div>
								{/if}
							</div>
							
							<div class="result-content">
								{@html highlightMatch(getPreview(entry.content_encrypted, filters.query), filters.query)}
							</div>
							
							<div class="result-footer">
								<div class="result-status">
									{entry.updatedAt !== entry.createdAt ? 'Updated' : 'Created'}
								</div>
							</div>
						</div>
					{/each}
				</div>
			{:else if !filters.query}
				<div class="search-prompt">
					<p>Enter a search term to find entries</p>
					<div class="search-tips">
						<h3>Search Tips:</h3>
						<ul>
							<li>Search by content text</li>
							<li>Search by mood (e.g., "happy", "sad")</li>
							<li>Search is case-insensitive</li>
						</ul>
					</div>
				</div>
			{/if}
		</div>
	</div>

	{#if selectedEntryId}
		<EntryDetail entryId={selectedEntryId} onClose={closeEntryDetail} />
	{/if}
</div>

<style>
	.search-overlay {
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

	.search-modal {
		background: white;
		border-radius: 1rem;
		max-width: 800px;
		max-height: 90vh;
		overflow-y: auto;
		width: 100%;
		box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04);
	}

	.search-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 1.5rem 2rem 1rem;
		border-bottom: 1px solid #e5e7eb;
	}

	.search-header h1 {
		margin: 0;
		font-size: 1.5rem;
		font-weight: 700;
		color: #111827;
	}

	.btn-close {
		width: 2.5rem;
		height: 2.5rem;
		border: none;
		background: transparent;
		border-radius: 0.5rem;
		cursor: pointer;
		font-size: 1.5rem;
		color: #6b7280;
		display: flex;
		align-items: center;
		justify-content: center;
		transition: all 0.2s;
	}

	.btn-close:hover {
		background-color: #f3f4f6;
		color: #374151;
	}

	.search-input-container {
		padding: 1rem 2rem;
		border-bottom: 1px solid #e5e7eb;
	}

	.search-input-wrapper {
		position: relative;
	}

	.search-input {
		width: 100%;
		padding: 0.75rem 3rem 0.75rem 1rem;
		border: 2px solid #e5e7eb;
		border-radius: 0.75rem;
		font-size: 1rem;
		outline: none;
		transition: all 0.2s;
	}

	.search-input:focus {
		border-color: #3b82f6;
		box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
	}

	.btn-clear {
		position: absolute;
		right: 0.75rem;
		top: 50%;
		transform: translateY(-50%);
		width: 1.5rem;
		height: 1.5rem;
		border: none;
		background: #e5e7eb;
		border-radius: 50%;
		cursor: pointer;
		font-size: 0.875rem;
		color: #6b7280;
		display: flex;
		align-items: center;
		justify-content: center;
		transition: all 0.2s;
	}

	.btn-clear:hover {
		background: #d1d5db;
		color: #374151;
	}

	.search-results {
		padding: 1rem 2rem 2rem;
	}

	.loading {
		text-align: center;
		padding: 2rem;
		color: #6b7280;
		font-style: italic;
	}

	.no-results {
		text-align: center;
		padding: 2rem;
		color: #6b7280;
	}

	.results-header {
		margin-bottom: 1rem;
	}

	.results-count {
		font-size: 0.875rem;
		color: #6b7280;
		margin: 0;
	}

	.results-list {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	.result-item {
		background: white;
		border: 1px solid #e5e7eb;
		border-radius: 0.75rem;
		padding: 1.25rem;
		cursor: pointer;
		transition: all 0.2s;
	}

	.result-item:hover {
		border-color: #d1d5db;
		box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);
		transform: translateY(-1px);
	}

	.result-item:focus {
		outline: none;
		border-color: #3b82f6;
		box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
	}

	.result-header {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		margin-bottom: 0.75rem;
	}

	.result-date .date {
		font-weight: 600;
		color: #111827;
		font-size: 0.875rem;
	}

	.result-date .time {
		font-size: 0.75rem;
		color: #6b7280;
		margin-top: 0.25rem;
	}

	.result-mood {
		background-color: #f3f4f6;
		color: #374151;
		padding: 0.25rem 0.75rem;
		border-radius: 1rem;
		font-size: 0.75rem;
		font-weight: 500;
	}

	.result-content {
		color: #374151;
		line-height: 1.5;
		margin-bottom: 0.75rem;
		font-size: 0.875rem;
		white-space: pre-wrap;
	}

	.result-content :global(mark) {
		background-color: #fef3c7;
		color: #92400e;
		padding: 0.125rem 0.25rem;
		border-radius: 0.25rem;
		font-weight: 600;
	}

	.result-footer {
		display: flex;
		justify-content: flex-end;
	}

	.result-status {
		font-size: 0.75rem;
		color: #6b7280;
		font-style: italic;
	}

	.search-prompt {
		text-align: center;
		padding: 3rem 2rem;
		color: #6b7280;
	}

	.search-prompt p {
		margin: 0 0 2rem 0;
		font-size: 1rem;
	}

	.search-tips {
		text-align: left;
		max-width: 400px;
		margin: 0 auto;
	}

	.search-tips h3 {
		margin: 0 0 1rem 0;
		font-size: 1rem;
		font-weight: 600;
		color: #374151;
	}

	.search-tips ul {
		margin: 0;
		padding-left: 1.5rem;
	}

	.search-tips li {
		margin-bottom: 0.5rem;
		font-size: 0.875rem;
	}

	.error-message {
		background-color: #fee2e2;
		color: #991b1b;
		padding: 1rem;
		border-radius: 0.5rem;
		margin: 0 2rem 1rem;
		font-weight: 500;
	}

	@media (max-width: 640px) {
		.search-overlay {
			padding: 1rem;
		}

		.search-modal {
			max-height: 95vh;
		}

		.search-header {
			padding: 1rem 1.5rem 0.75rem;
		}

		.search-header h1 {
			font-size: 1.25rem;
		}

		.search-input-container {
			padding: 0.75rem 1.5rem;
		}

		.search-results {
			padding: 0.75rem 1.5rem 1.5rem;
		}

		.result-item {
			padding: 1rem;
		}
	}
</style>
