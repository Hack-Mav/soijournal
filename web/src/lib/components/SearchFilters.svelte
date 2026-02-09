<script lang="ts">
  export let filters: {
    query: string;
    mood: string;
    dateFrom: string;
    dateTo: string;
  } = {
    query: '',
    mood: '',
    dateFrom: '',
    dateTo: ''
  };

  export let onFiltersChange: (filters: any) => void = () => {};

  const predefinedMoods = [
    'happy', 'sad', 'angry', 'anxious', 'calm', 
    'excited', 'tired', 'grateful', 'stressed', 'confident'
  ];

  function updateFilter(key: string, value: string) {
    filters = { ...filters, [key]: value };
    onFiltersChange(filters);
  }

  function clearFilters() {
    filters = {
      query: '',
      mood: '',
      dateFrom: '',
      dateTo: ''
    };
    onFiltersChange(filters);
  }
</script>

<div class="search-filters">
  <div class="filter-group">
    <label for="mood-filter">Mood</label>
    <select 
      id="mood-filter"
      bind:value={filters.mood}
      on:change={() => updateFilter('mood', filters.mood)}
    >
      <option value="">All moods</option>
      {#each predefinedMoods as mood}
        <option value={mood}>{mood}</option>
      {/each}
    </select>
  </div>

  <div class="filter-group">
    <label for="date-from">From</label>
    <input 
      type="date" 
      id="date-from"
      bind:value={filters.dateFrom}
      on:change={() => updateFilter('dateFrom', filters.dateFrom)}
    />
  </div>

  <div class="filter-group">
    <label for="date-to">To</label>
    <input 
      type="date" 
      id="date-to"
      bind:value={filters.dateTo}
      on:change={() => updateFilter('dateTo', filters.dateTo)}
    />
  </div>

  <button class="clear-btn" on:click={clearFilters}>
    Clear Filters
  </button>
</div>

<style>
  .search-filters {
    display: flex;
    gap: 1rem;
    flex-wrap: wrap;
    padding: 1rem;
    background: #f9fafb;
    border-radius: 0.5rem;
    border: 1px solid #e5e7eb;
  }

  .filter-group {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .filter-group label {
    font-size: 0.875rem;
    font-weight: 500;
    color: #374151;
  }

  .filter-group select,
  .filter-group input {
    padding: 0.5rem;
    border: 1px solid #d1d5db;
    border-radius: 0.375rem;
    font-size: 0.875rem;
  }

  .clear-btn {
    padding: 0.5rem 1rem;
    background: #ef4444;
    color: white;
    border: none;
    border-radius: 0.375rem;
    font-size: 0.875rem;
    cursor: pointer;
    align-self: flex-end;
  }

  .clear-btn:hover {
    background: #dc2626;
  }

  @media (max-width: 640px) {
    .search-filters {
      flex-direction: column;
    }

    .clear-btn {
      align-self: stretch;
    }
  }
</style>
