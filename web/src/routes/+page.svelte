<script lang="ts">
	import { onMount } from 'svelte';
	import { db } from '$lib/database';
	import type { JournalEntry } from '$lib/types';
	import TimelineView from '$lib/components/TimelineView.svelte';
	import SearchView from '$lib/components/SearchView.svelte';
	import EntryDetail from '$lib/components/EntryDetail.svelte';
	import EntryEditor from '$lib/components/EntryEditor.svelte';
	import Navigation from '$lib/components/Navigation.svelte';

	let currentView: 'timeline' | 'calendar' | 'search' = 'timeline';
	let selectedDate: Date = new Date();
	let selectedEntryId: string | null = null;
	let showEditor = false;
	let selectedEntry: JournalEntry | null = null;
	let isLoading = true;
	let entries: JournalEntry[] = [];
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

	function handleViewChange(event: CustomEvent<{ view: 'timeline' | 'calendar' | 'search' }>) {
		currentView = event.detail.view;
	}

	function handleDateSelect(event: CustomEvent<{ date: Date }>) {
		selectedDate = event.detail.date;
		// Navigate to timeline filtered by selected date
		currentView = 'timeline';
		// TODO: Implement date filtering in timeline
	}

	function handleNewEntry() {
		selectedEntry = null;
		showEditor = true;
	}

	function handleEntrySelect(entry: JournalEntry) {
		selectedEntryId = entry.id;
	}

	function closeEntryDetail() {
		selectedEntryId = null;
	}

	function closeEditor() {
		showEditor = false;
		selectedEntry = null;
		loadEntries(); // Refresh entries after editing
	}

	onMount(() => {
		loadEntries();
	});
</script>

<svelte:head>
	<title>SolJournal - Private Journaling</title>
	<meta name="description" content="A privacy-first, AI-enhanced, offline-first journaling platform" />
</svelte:head>

<div class="app-container">
	<Navigation 
		{currentView} 
		{selectedDate}
		on:viewChange={handleViewChange}
		on:dateSelected={handleDateSelect}
		on:newEntry={handleNewEntry}
	/>

	<main class="main-content">
		{#if currentView === 'timeline'}
			<TimelineView 
				onEntrySelect={handleEntrySelect}
				onNewEntry={handleNewEntry}
			/>
		{:else if currentView === 'search'}
			<SearchView onClose={() => currentView = 'timeline'} />
		{:else if currentView === 'calendar'}
			<div class="calendar-view">
				<div class="calendar-placeholder">
					<h2>Calendar View</h2>
					<p>Select a date from the navigation above to view entries for that day.</p>
					<p>Calendar view with entry filtering will be implemented in the next phase.</p>
				</div>
			</div>
		{/if}
	</main>

	{#if selectedEntryId}
		<EntryDetail entryId={selectedEntryId} onClose={closeEntryDetail} />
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
	.app-container {
		min-height: 100vh;
		background-color: #f9fafb;
		display: flex;
		flex-direction: column;
	}

	.main-content {
		flex: 1;
		overflow-y: auto;
	}

	.calendar-view {
		max-width: 1200px;
		margin: 0 auto;
		padding: 2rem;
	}

	.calendar-placeholder {
		text-align: center;
		padding: 4rem 2rem;
		background: white;
		border-radius: 1rem;
		border: 1px solid #e5e7eb;
	}

	.calendar-placeholder h2 {
		margin: 0 0 1rem 0;
		font-size: 1.5rem;
		font-weight: 600;
		color: #374151;
	}

	.calendar-placeholder p {
		margin: 0 0 1rem 0;
		color: #6b7280;
		font-size: 1rem;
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
		.calendar-view {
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
