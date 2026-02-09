<script>
  import { pwaStore } from '$lib/pwa';
  import { onMount } from 'svelte';

  let showInstallPrompt = false;
  let isInstallable = false;
  let isInstalled = false;
  let isIOS = false;
  let showIOSInstructions = false;

  onMount(() => {
    pwaStore.init();
    
    return pwaStore.subscribe(state => {
      isInstallable = state.isInstallable;
      isInstalled = state.isInstalled;
      isIOS = state.isIOS;
      
      // Show prompt after a delay if installable
      if (state.isInstallable && !state.isInstalled) {
        setTimeout(() => {
          showInstallPrompt = true;
        }, 5000);
      }
    });
  });

  async function handleInstall() {
    const success = await pwaStore.install();
    if (success) {
      showInstallPrompt = false;
    }
  }

  function dismissPrompt() {
    showInstallPrompt = false;
    // Don't show again for this session
    sessionStorage.setItem('pwa-prompt-dismissed', 'true');
  }

  function showIOSInstallGuide() {
    showIOSInstructions = true;
  }
</script>

{#if showInstallPrompt && !isInstalled && !sessionStorage.getItem('pwa-prompt-dismissed')}
  <div class="fixed bottom-4 left-4 right-4 md:left-auto md:right-4 md:w-96 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 p-4 z-50 transition-all duration-300 transform">
    <div class="flex items-start space-x-3">
      <div class="flex-shrink-0">
        <svg class="w-6 h-6 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z"></path>
        </svg>
      </div>
      <div class="flex-1">
        <h3 class="text-sm font-medium text-gray-900 dark:text-white">
          Install SolJournal
        </h3>
        <p class="text-sm text-gray-600 dark:text-gray-300 mt-1">
          {#if isIOS}
            Add SolJournal to your home screen for quick access.
          {:else}
            Install our app for the best experience with offline support.
          {/if}
        </p>
        <div class="flex space-x-2 mt-3">
          {#if isIOS}
            <button
              onclick={showIOSInstallGuide}
              class="flex-1 bg-blue-600 text-white px-3 py-2 rounded text-sm font-medium hover:bg-blue-700 transition-colors"
            >
              Learn How
            </button>
          {:else}
            <button
              onclick={handleInstall}
              class="flex-1 bg-blue-600 text-white px-3 py-2 rounded text-sm font-medium hover:bg-blue-700 transition-colors"
            >
              Install
            </button>
          {/if}
          <button
            onclick={dismissPrompt}
            class="px-3 py-2 text-sm text-gray-600 dark:text-gray-300 hover:text-gray-800 dark:hover:text-white transition-colors"
          >
            Not now
          </button>
        </div>
      </div>
      <button
        onclick={dismissPrompt}
        aria-label="Dismiss prompt"
        class="flex-shrink-0 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
      >
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
        </svg>
      </button>
    </div>
  </div>
{/if}

<!-- iOS Installation Instructions Modal -->
{#if showIOSInstructions}
  <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
    <div class="bg-white dark:bg-gray-800 rounded-lg max-w-md w-full p-6">
      <h3 class="text-lg font-semibold text-gray-900 dark:text-white mb-4">
        Install on iOS
      </h3>
      <div class="space-y-3">
        <div class="flex items-start space-x-3">
          <div class="flex-shrink-0 w-6 h-6 bg-blue-100 dark:bg-blue-900 rounded-full flex items-center justify-center">
            <span class="text-xs font-medium text-blue-600 dark:text-blue-300">1</span>
          </div>
          <p class="text-sm text-gray-700 dark:text-gray-300">
            Tap the <span class="font-medium">Share</span> button 
            <svg class="inline w-4 h-4 mx-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m9.032 4.026a9.001 9.001 0 01-7.432 0m9.032-4.026A9.001 9.001 0 0112 3c-4.474 0-8.268 3.12-9.032 7.326m0 4.026A9.001 9.001 0 0012 21c4.474 0 8.268-3.12 9.032-7.326"></path>
            </svg>
            in Safari
          </p>
        </div>
        <div class="flex items-start space-x-3">
          <div class="flex-shrink-0 w-6 h-6 bg-blue-100 dark:bg-blue-900 rounded-full flex items-center justify-center">
            <span class="text-xs font-medium text-blue-600 dark:text-blue-300">2</span>
          </div>
          <p class="text-sm text-gray-700 dark:text-gray-300">
            Scroll down and tap <span class="font-medium">"Add to Home Screen"</span>
          </p>
        </div>
        <div class="flex items-start space-x-3">
          <div class="flex-shrink-0 w-6 h-6 bg-blue-100 dark:bg-blue-900 rounded-full flex items-center justify-center">
            <span class="text-xs font-medium text-blue-600 dark:text-blue-300">3</span>
          </div>
          <p class="text-sm text-gray-700 dark:text-gray-300">
            Tap <span class="font-medium">"Add"</span> to confirm
          </p>
        </div>
      </div>
      <button
        onclick={() => showIOSInstructions = false}
        class="mt-6 w-full bg-blue-600 text-white px-4 py-2 rounded font-medium hover:bg-blue-700 transition-colors"
      >
        Got it
      </button>
    </div>
  </div>
{/if}
