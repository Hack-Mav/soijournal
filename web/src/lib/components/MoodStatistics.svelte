<script lang="ts">
  export let moods: any[] = [];
  
  $: moodCounts = calculateMoodCounts(moods);
  
  function calculateMoodCounts(moodList: any[]) {
    const counts: Record<string, number> = {};
    moodList.forEach(mood => {
      counts[mood.mood] = (counts[mood.mood] || 0) + 1;
    });
    return counts;
  }
</script>

<div class="mood-stats">
  <h3>Mood Statistics</h3>
  <div class="stats-grid">
    {#each Object.entries(moodCounts) as [mood, count]}
      <div class="stat-item">
        <span class="mood-name">{mood}</span>
        <span class="mood-count">{count}</span>
      </div>
    {/each}
  </div>
</div>

<style>
  .mood-stats {
    padding: 1rem;
    background: white;
    border-radius: 0.5rem;
    border: 1px solid #e5e7eb;
  }
  
  .stats-grid {
    display: grid;
    gap: 0.5rem;
    margin-top: 1rem;
  }
  
  .stat-item {
    display: flex;
    justify-content: space-between;
    padding: 0.5rem;
    background: #f9fafb;
    border-radius: 0.25rem;
  }
  
  .mood-name {
    font-weight: 500;
    text-transform: capitalize;
  }
  
  .mood-count {
    color: #6b7280;
  }
</style>
