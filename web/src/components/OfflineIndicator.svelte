<script>
  import { offlineManager } from '$lib/offline-manager';
  import { onMount } from 'svelte';

  let isOnline = false;
  let isOffline = false;
  let syncQueue = 0;
  let connectionType = '';
  let lastSync = null;
  let showSyncStatus = false;

  onMount(() => {
    offlineManager.init();
    
    return offlineManager.subscribe(state => {
      isOnline = state.isOnline;
      isOffline = state.isOffline;
      syncQueue = state.syncQueue;
      connectionType = state.connectionType;
      lastSync = state.lastSync;
    });
  });

  function getConnectionIcon() {
    if (isOffline) return 'wifi-off';
    if (connectionType === 'slow-2g' || connectionType === '2g') return 'wifi-low';
    if (connectionType === '3g') return 'wifi-medium';
    return 'wifi';
  }

  function getConnectionColor() {
    if (isOffline) return 'text-red-500';
    if (connectionType === 'slow-2g' || connectionType === '2g') return 'text-orange-500';
    if (connectionType === '3g') return 'text-yellow-500';
    return 'text-green-500';
  }

  /**
   * @param {Date | null} date
   * @returns {string}
   */
  function formatLastSync(date) {
    if (!date) return 'Never';
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const minutes = Math.floor(diff / 60000);
    
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.floor(hours / 24)}d ago`;
  }

  async function forceSync() {
    await offlineManager.processSyncQueue();
  }
</script>

<!-- Offline Status Bar -->
{#if isOffline}
  <div class="fixed top-0 left-0 right-0 bg-red-500 text-white px-4 py-2 z-40 flex items-center justify-between">
    <div class="flex items-center space-x-2">
      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M18.364 5.636l-3.536 3.536m0 5.656l3.536 3.536M9.172 9.172L5.636 5.636m3.536 9.192L5.636 18.364M12 2.25a9.75 9.75 0 109.75 9.75 9.75 9.75 0 00-9.75-9.75z"></path>
      </svg>
      <span class="text-sm font-medium">You're offline</span>
    </div>
    {#if syncQueue > 0}
      <span class="text-xs bg-white/20 px-2 py-1 rounded">
        {syncQueue} pending sync{syncQueue === 1 ? '' : 's'}
      </span>
    {/if}
  </div>
{/if}

<!-- Connection Status Indicator -->
<div class="fixed bottom-4 right-4 z-30">
  <div class="flex items-center space-x-2 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 px-3 py-2">
    <div class="flex items-center space-x-2">
      <svg class={`w-4 h-4 ${getConnectionColor()}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
        {#if isOffline}
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M18.364 5.636l-3.536 3.536m0 5.656l3.536 3.536M9.172 9.172L5.636 5.636m3.536 9.192L5.636 18.364M12 2.25a9.75 9.75 0 109.75 9.75 9.75 9.75 0 00-9.75-9.75z"></path>
        {:else}
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.111 16.404a5.5 5.5 0 017.778 0M12 20h.01m-7.08-7.071c3.904-3.905 10.236-3.905 14.141 0M1.394 9.393c5.857-5.857 15.355-5.857 21.213 0"></path>
        {/if}
      </svg>
      <span class="text-xs text-gray-600 dark:text-gray-300">
        {isOffline ? 'Offline' : connectionType || 'Online'}
      </span>
    </div>
    
    {#if syncQueue > 0}
      <button
        onclick={() => showSyncStatus = !showSyncStatus}
        class="relative text-xs bg-blue-100 dark:bg-blue-900 text-blue-600 dark:text-blue-300 px-2 py-1 rounded hover:bg-blue-200 dark:hover:bg-blue-800 transition-colors"
      >
        Sync ({syncQueue})
      </button>
    {/if}
  </div>
</div>

<!-- Sync Status Panel -->
{#if showSyncStatus}
  <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4" role="dialog" tabindex="0" aria-modal="true" aria-labelledby="sync-status-title" onclick={() => showSyncStatus = false} onkeydown={(e) => e.key === 'Escape' && (showSyncStatus = false)}>
    <div class="bg-white dark:bg-gray-800 rounded-lg max-w-sm w-full p-4">
      <h3 id="sync-status-title" class="text-lg font-semibold text-gray-900 dark:text-white mb-4">
        Sync Status
      </h3>
      
      <div class="space-y-3">
        <div class="flex justify-between items-center">
          <span class="text-sm text-gray-600 dark:text-gray-300">Status</span>
          <span class={`text-sm font-medium ${isOnline ? 'text-green-600' : 'text-red-600'}`}>
            {isOnline ? 'Online' : 'Offline'}
          </span>
        </div>
        
        <div class="flex justify-between items-center">
          <span class="text-sm text-gray-600 dark:text-gray-300">Connection</span>
          <span class="text-sm font-medium text-gray-900 dark:text-white">
            {connectionType || 'Unknown'}
          </span>
        </div>
        
        <div class="flex justify-between items-center">
          <span class="text-sm text-gray-600 dark:text-gray-300">Pending items</span>
          <span class="text-sm font-medium text-gray-900 dark:text-white">
            {syncQueue}
          </span>
        </div>
        
        <div class="flex justify-between items-center">
          <span class="text-sm text-gray-600 dark:text-gray-300">Last sync</span>
          <span class="text-sm font-medium text-gray-900 dark:text-white">
            {formatLastSync(lastSync)}
          </span>
        </div>
      </div>
      
      <div class="flex space-x-2 mt-4">
        {#if isOnline && syncQueue > 0}
          <button
            onclick={forceSync}
            class="flex-1 bg-blue-600 text-white px-3 py-2 rounded text-sm font-medium hover:bg-blue-700 transition-colors"
          >
            Sync Now
          </button>
        {/if}
        <button
          onclick={() => showSyncStatus = false}
          class="flex-1 bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-white px-3 py-2 rounded text-sm font-medium hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
        >
          Close
        </button>
      </div>
    </div>
  </div>
{/if}
