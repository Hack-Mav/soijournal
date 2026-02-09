<script lang="ts">
  export let moods: any[] = [];
  
  function getDaysInMonth() {
    return Array.from({length: 30}, (_, i) => i + 1);
  }
  
  function getMoodForDay(day: number) {
    const today = new Date();
    const year = today.getFullYear();
    const month = today.getMonth();
    const dateStr = new Date(year, month, day).toISOString().split('T')[0];
    return moods.find(mood => mood.date === dateStr);
  }
</script>

<div class="mood-calendar">
  <h3>Mood Calendar</h3>
  <div class="calendar-grid">
    {#each getDaysInMonth() as day}
      <div class="calendar-day">
        <span class="day-number">{day}</span>
        {#if getMoodForDay(day)}
          <div class="mood-indicator" title={getMoodForDay(day).mood}>
            {getMoodForDay(day).mood}
          </div>
        {/if}
      </div>
    {/each}
  </div>
</div>

<style>
  .mood-calendar {
    padding: 1rem;
    background: white;
    border-radius: 0.5rem;
    border: 1px solid #e5e7eb;
  }
  
  .calendar-grid {
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    gap: 0.25rem;
    margin-top: 1rem;
  }
  
  .calendar-day {
    aspect-ratio: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 1px solid #e5e7eb;
    border-radius: 0.25rem;
    font-size: 0.75rem;
  }
  
  .day-number {
    color: #6b7280;
  }
  
  .mood-indicator {
    font-size: 0.6rem;
    background: #e5e7eb;
    padding: 0.1rem 0.2rem;
    border-radius: 0.125rem;
    margin-top: 0.1rem;
    text-transform: capitalize;
    color: #374151;
  }
</style>
