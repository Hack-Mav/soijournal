<script lang="ts">
  export let selectedMood: string | null = null;
  export let onMoodSelect: (mood: string) => void = () => {};

  const predefinedMoods = [
    { name: 'happy', emoji: '😊', color: 'bg-yellow-100 border-yellow-300 text-yellow-800' },
    { name: 'sad', emoji: '😢', color: 'bg-blue-100 border-blue-300 text-blue-800' },
    { name: 'angry', emoji: '😠', color: 'bg-red-100 border-red-300 text-red-800' },
    { name: 'anxious', emoji: '😰', color: 'bg-purple-100 border-purple-300 text-purple-800' },
    { name: 'calm', emoji: '😌', color: 'bg-green-100 border-green-300 text-green-800' },
    { name: 'excited', emoji: '🤗', color: 'bg-pink-100 border-pink-300 text-pink-800' },
    { name: 'tired', emoji: '😴', color: 'bg-gray-100 border-gray-300 text-gray-800' },
    { name: 'grateful', emoji: '🙏', color: 'bg-amber-100 border-amber-300 text-amber-800' },
    { name: 'stressed', emoji: '😣', color: 'bg-orange-100 border-orange-300 text-orange-800' },
    { name: 'confident', emoji: '💪', color: 'bg-indigo-100 border-indigo-300 text-indigo-800' }
  ];

  function selectMood(mood: string) {
    selectedMood = mood;
    onMoodSelect(mood);
  }
</script>

<div class="mood-selector">
  <h3 class="text-lg font-semibold mb-4 text-gray-800">How are you feeling?</h3>
  <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
    {#each predefinedMoods as mood (mood.name)}
      <button
        class="mood-button {selectedMood === mood.name ? 'ring-2 ring-blue-500 ring-offset-2' : ''}"
        class:border-2={selectedMood === mood.name}
        on:click={() => selectMood(mood.name)}
        on:keydown={(e) => e.key === 'Enter' && selectMood(mood.name)}
        role="radio"
        aria-checked={selectedMood === mood.name}
        aria-label={`Select ${mood.name} mood`}
      >
        <div class="mood-emoji">{mood.emoji}</div>
        <div class="mood-name capitalize">{mood.name}</div>
      </button>
    {/each}
  </div>
</div>

<style>
  .mood-selector {
    padding: 1.5rem;
    background: white;
    border-radius: 0.75rem;
    border: 1px solid #e5e7eb;
    box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.1);
  }

  .mood-button {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 1rem;
    border: 2px solid #e5e7eb;
    border-radius: 0.5rem;
    background: white;
    cursor: pointer;
    transition: all 0.2s ease;
    min-height: 80px;
    justify-content: center;
  }

  .mood-button:hover {
    border-color: #d1d5db;
    transform: translateY(-2px);
    box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
  }

  .mood-button:focus {
    outline: none;
    border-color: #3b82f6;
    box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
  }

  .mood-emoji {
    font-size: 1.5rem;
    margin-bottom: 0.25rem;
  }

  .mood-name {
    font-size: 0.75rem;
    font-weight: 500;
    color: #374151;
  }

  @media (max-width: 640px) {
    .mood-selector {
      padding: 1rem;
    }

    .mood-button {
      padding: 0.75rem;
      min-height: 70px;
    }

    .mood-emoji {
      font-size: 1.25rem;
    }
  }
</style>
