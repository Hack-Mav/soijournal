<script lang="ts">
	import { onMount } from 'svelte';
	import { database } from '$lib/database';
	import type { MoodEntry } from '$lib/types';
	import MoodSelector from '$lib/components/MoodSelector.svelte';
	import MoodStatistics from '$lib/components/MoodStatistics.svelte';
	import MoodCalendar from '$lib/components/MoodCalendar.svelte';

	let moods: MoodEntry[] = [];
	let loading = true;
	let error: string | null = null;
	let selectedMood: string | null = null;

	onMount(async () => {
		try {
			moods = await database.getAllMoods();
		} catch (err) {
			error = err instanceof Error ? err.message : 'Failed to load moods';
		} finally {
			loading = false;
		}
	});

	async function handleMoodSelect(mood: string) {
		try {
			const today = new Date().toISOString().split('T')[0];
			const existingMood = moods.find(m => m.date === today);
			
			if (existingMood) {
				// Update existing mood
				await database.updateMoodEntry(existingMood.id, { mood });
			} else {
				// Create new mood entry
				await database.createMoodEntry({
					date: today,
					mood: mood
				});
			}
			
			// Refresh moods list
			moods = await database.getAllMoods();
		} catch (err) {
			error = err instanceof Error ? err.message : 'Failed to save mood';
		}
	}
</script>

<div class="container mx-auto p-4">
	<h1 class="text-2xl font-bold mb-6">Moods</h1>
	
	{#if loading}
		<div class="text-center py-8">Loading moods...</div>
	{:else if error}
		<div class="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded">
			{error}
		</div>
	{:else}
		<div class="space-y-6">
			<!-- Mood Selection -->
			<MoodSelector bind:selectedMood onMoodSelect={handleMoodSelect} />
			
			<!-- Mood Statistics -->
			<MoodStatistics {moods} />
			
			<!-- Mood Calendar -->
			<MoodCalendar {moods} />
			
			<!-- Recent Moods List -->
			<div class="bg-white p-4 rounded-lg shadow border">
				<h2 class="text-lg font-semibold mb-4">Recent Moods</h2>
				<div class="space-y-3">
					{#each moods.slice(0, 10) as mood (mood.id)}
						<div class="flex justify-between items-center p-3 bg-gray-50 rounded">
							<div>
								<p class="text-lg font-medium capitalize">{mood.mood}</p>
								<p class="text-sm text-gray-600">{new Date(mood.date).toLocaleDateString()}</p>
							</div>
						</div>
					{/each}
					{#if moods.length === 0}
						<div class="text-center py-8 text-gray-500">
							No moods recorded yet.
						</div>
					{:else if moods.length > 10}
						<div class="text-center pt-2">
							<button class="text-blue-600 hover:text-blue-800 text-sm">
								View all {moods.length} moods
							</button>
						</div>
					{/if}
				</div>
			</div>
		</div>
	{/if}
</div>
