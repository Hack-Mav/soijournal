<script lang="ts">
	import { createEventDispatcher } from 'svelte';
	import DatePicker from './DatePicker.svelte';
	import BackupIntegration from './BackupIntegration.svelte';

	export let currentView: 'timeline' | 'calendar' | 'search' = 'timeline';
	export let selectedDate: Date = new Date();

	const dispatch = createEventDispatcher();

	function navigateToView(view: 'timeline' | 'calendar' | 'search') {
		currentView = view;
		dispatch('viewChange', { view });
	}

	function handleDateSelect(event: CustomEvent<{ date: Date }>) {
		selectedDate = event.detail.date;
		dispatch('dateSelected', { date: selectedDate });
	}

	function createNewEntry() {
		dispatch('newEntry');
	}
</script>

<nav class="navigation">
	<div class="nav-header">
		<h1 class="nav-title">SolJournal</h1>
		<button class="btn-new-entry" on:click={createNewEntry} aria-label="Create new entry">
			+
		</button>
	</div>

	<div class="nav-tabs">
		<button 
			class="nav-tab"
			class:active={currentView === 'timeline'}
			on:click={() => navigateToView('timeline')}
			aria-pressed={currentView === 'timeline'}
		>
			Timeline
		</button>
		<button 
			class="nav-tab"
			class:active={currentView === 'calendar'}
			on:click={() => navigateToView('calendar')}
			aria-pressed={currentView === 'calendar'}
		>
			Calendar
		</button>
		<button 
			class="nav-tab"
			class:active={currentView === 'search'}
			on:click={() => navigateToView('search')}
			aria-pressed={currentView === 'search'}
		>
			Search
		</button>
	</div>

	{#if currentView === 'calendar'}
		<div class="nav-calendar">
			<DatePicker {selectedDate} on:dateSelected={handleDateSelect} />
		</div>
	{/if}

	<!-- Backup Integration -->
	<div class="nav-backup">
		<BackupIntegration />
	</div>
</nav>

<style>
	.navigation {
		background: white;
		border-bottom: 1px solid #e5e7eb;
		position: sticky;
		top: 0;
		z-index: 100;
		box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.1);
	}

	.nav-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 1rem 2rem;
		border-bottom: 1px solid #f3f4f6;
	}

	.nav-title {
		margin: 0;
		font-size: 1.5rem;
		font-weight: 700;
		color: #111827;
	}

	.btn-new-entry {
		width: 3rem;
		height: 3rem;
		border-radius: 50%;
		border: none;
		background-color: #3b82f6;
		color: white;
		cursor: pointer;
		font-size: 1.5rem;
		font-weight: bold;
		display: flex;
		align-items: center;
		justify-content: center;
		transition: all 0.2s;
		box-shadow: 0 4px 6px -1px rgba(59, 130, 246, 0.3);
	}

	.btn-new-entry:hover {
		background-color: #2563eb;
		transform: scale(1.05);
		box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.4);
	}

	.nav-tabs {
		display: flex;
		padding: 0 2rem;
		border-bottom: 1px solid #f3f4f6;
	}

	.nav-tab {
		padding: 1rem 1.5rem;
		border: none;
		background: transparent;
		color: #6b7280;
		cursor: pointer;
		font-size: 0.875rem;
		font-weight: 500;
		border-bottom: 2px solid transparent;
		transition: all 0.2s;
		position: relative;
	}

	.nav-tab:hover {
		color: #374151;
		background-color: #f9fafb;
	}

	.nav-tab.active {
		color: #3b82f6;
		border-bottom-color: #3b82f6;
	}

	.nav-tab:focus {
		outline: none;
		box-shadow: inset 0 -2px 0 0 rgba(59, 130, 246, 0.3);
	}

	.nav-calendar {
		padding: 1.5rem 2rem;
		border-bottom: 1px solid #f3f4f6;
		display: flex;
		justify-content: center;
	}

	.nav-backup {
		padding: 1rem 2rem;
		border-bottom: 1px solid #f3f4f6;
		background: #f9fafb;
	}

	@media (max-width: 640px) {
		.nav-header {
			padding: 1rem 1.5rem;
		}

		.nav-title {
			font-size: 1.25rem;
		}

		.btn-new-entry {
			width: 2.5rem;
			height: 2.5rem;
			font-size: 1.25rem;
		}

		.nav-tabs {
			padding: 0 1.5rem;
		}

		.nav-tab {
			padding: 0.875rem 1rem;
			font-size: 0.8125rem;
		}

		.nav-calendar {
			padding: 1rem 1.5rem;
		}

		.nav-backup {
			padding: 0.75rem 1.5rem;
		}
	}

	@media (max-width: 480px) {
		.nav-tabs {
			padding: 0 1rem;
		}

		.nav-tab {
			padding: 0.75rem 0.75rem;
			font-size: 0.75rem;
		}

		.nav-calendar {
			padding: 1rem;
		}
	}
</style>
