<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import SearchView from '$lib/components/SearchView.svelte';

	function goBack() {
		goto('/');
	}
</script>

<svelte:head>
	<title>Search - SolJournal</title>
	<meta name="description" content="Search your journal entries" />
</svelte:head>

<div class="search-container">
	<div class="search-header">
		<button class="back-button" on:click={goBack} aria-label="Go back">
			← Back
		</button>
		<h1>Search Entries</h1>
	</div>

	<main class="search-content">
		<SearchView onClose={() => goto('/')} />
	</main>
</div>

<style>
	.search-container {
		max-width: 1200px;
		margin: 0 auto;
		padding: 2rem;
		background: white;
		min-height: 100vh;
	}

	.search-header {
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

	.search-header h1 {
		margin: 0;
		font-size: 2rem;
		font-weight: 700;
		color: #111827;
	}

	.search-content {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	@media (max-width: 640px) {
		.search-container {
			padding: 1rem;
		}

		.search-header {
			margin-bottom: 1rem;
		}

		.search-header h1 {
			font-size: 1.5rem;
		}
	}
</style>
