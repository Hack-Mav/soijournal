<script>
  import { keyboardNavigation } from '$lib/keyboard-navigation';
  import { onMount } from 'svelte';

  let showHelp = false;
  let shortcuts = [];

  function toggleHelp() {
    showHelp = !showHelp;
  }

  onMount(() => {
    keyboardNavigation.init();
    
    // Listen for toggle help event
    const handleToggleHelp = () => {
      toggleHelp();
    };
    
    document.addEventListener('toggle-keyboard-help', handleToggleHelp);
    
    // Get all shortcuts
    shortcuts = keyboardNavigation.getAllShortcuts();
    
    return () => {
      document.removeEventListener('toggle-keyboard-help', handleToggleHelp);
    };
  });

  function closeHelp() {
    showHelp = false;
  }

  /**
   * @param {any} shortcut
   * @returns {string}
   */
  function getShortcutDisplay(shortcut) {
    const parts = [];
    if (shortcut.modifiers) {
      if (shortcut.modifiers.includes('ctrl')) parts.push('Ctrl');
      if (shortcut.modifiers.includes('alt')) parts.push('Alt');
      if (shortcut.modifiers.includes('shift')) parts.push('Shift');
      if (shortcut.modifiers.includes('meta')) parts.push('Cmd');
    }
    parts.push(shortcut.key.toUpperCase());
    return parts.join(' + ');
  }

  /**
   * @param {any} category
   * @returns {string}
   */
  function getCategoryTitle(category) {
    const titles = {
      navigation: 'Navigation',
      editing: 'Editing',
      search: 'Search',
      general: 'General'
    };
    return titles[category] || category;
  }

  // Group shortcuts by category - memoize to prevent unnecessary recalculations
  $: groupedShortcuts = shortcuts.reduce((acc, shortcut) => {
    if (!acc[shortcut.category]) {
      acc[shortcut.category] = [];
    }
    acc[shortcut.category].push(shortcut);
    return acc;
  }, {});
</script>

<!-- Keyboard Shortcuts Help Modal -->
{#if showHelp}
  <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4" role="dialog" tabindex="0" aria-modal="true" aria-labelledby="help-title" onclick={closeHelp} onkeydown={(e) => e.key === 'Escape' && closeHelp()}>
    <div class="bg-white dark:bg-gray-800 rounded-lg max-w-2xl w-full max-h-[80vh] overflow-hidden flex flex-col">
      <!-- Header -->
      <div class="flex items-center justify-between p-6 border-b border-gray-200 dark:border-gray-700">
        <h2 id="help-title" class="text-xl font-semibold text-gray-900 dark:text-white">
          Keyboard Shortcuts
        </h2>
        <button
          onclick={closeHelp}
          class="p-2 rounded-lg text-gray-600 hover:text-gray-900 hover:bg-gray-100 dark:text-gray-400 dark:hover:text-white dark:hover:bg-gray-700 transition-colors"
          aria-label="Close help"
        >
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
          </svg>
        </button>
      </div>

      <!-- Content -->
      <div class="flex-1 overflow-y-auto p-6">
        <div class="space-y-6">
          {#each Object.entries(groupedShortcuts) as [category, categoryShortcuts]}
            <div>
              <h3 class="text-lg font-medium text-gray-900 dark:text-white mb-3">
                {getCategoryTitle(category)}
              </h3>
              <div class="space-y-2">
                {#each categoryShortcuts as shortcut}
                  <div class="flex items-center justify-between py-2 px-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700">
                    <span class="text-sm text-gray-700 dark:text-gray-300">
                      {shortcut.description}
                    </span>
                    <kbd class="px-2 py-1 text-xs font-mono text-gray-600 bg-gray-100 border border-gray-300 rounded dark:bg-gray-700 dark:text-gray-300 dark:border-gray-600">
                      {getShortcutDisplay(shortcut)}
                    </kbd>
                  </div>
                {/each}
              </div>
            </div>
          {/each}
        </div>

        <!-- Tips -->
        <div class="mt-6 p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
          <h4 class="text-sm font-medium text-blue-900 dark:text-blue-300 mb-2">
            Tips
          </h4>
          <ul class="text-sm text-blue-800 dark:text-blue-200 space-y-1">
            <li>• Use Tab to navigate between focusable elements</li>
            <li>• Use Shift+Tab to navigate backwards</li>
            <li>• Use arrow keys to navigate in lists and grids</li>
            <li>• Press Escape to close modals or clear search</li>
            <li>• Press ? or Shift+H to show this help</li>
          </ul>
        </div>
      </div>

      <!-- Footer -->
      <div class="p-4 border-t border-gray-200 dark:border-gray-700">
        <button
          onclick={closeHelp}
          class="w-full btn btn-primary"
        >
          Got it
        </button>
      </div>
    </div>
  </div>
{/if}

<!-- Floating help button -->
<button
  onclick={() => showHelp = true}
  class="fixed bottom-20 right-4 z-30 p-3 bg-gray-800 dark:bg-gray-700 text-white rounded-full shadow-lg hover:bg-gray-700 dark:hover:bg-gray-600 transition-colors"
  aria-label="Show keyboard shortcuts"
>
  <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>
</svg>
</button>
