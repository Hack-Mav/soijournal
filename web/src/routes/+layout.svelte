<script>
  import '../app.css';
  import { onMount } from 'svelte';
  import { browser } from '$app/environment';
  import { db } from '$lib/database';
  import { swManager } from '$lib/service-worker-registration';
  import { storageOptimizer } from '$lib/storage-optimizer';
  import { keyboardNavigation } from '$lib/keyboard-navigation';
  
  let mounted = false;
  let ResponsiveLayout = null;
  let PWAInstallPrompt = null;
  let OfflineIndicator = null;
  let KeyboardShortcutsHelp = null;

  // Only initialize in browser environment
  onMount(async () => {
    if (!browser) return;
    
    mounted = true;
    
    // Dynamically import components to prevent SSR
    const [responsiveLayout, pwaInstallPrompt, offlineIndicator, keyboardShortcutsHelp] = await Promise.all([
      import('../components/ResponsiveLayout.svelte'),
      import('../components/PWAInstallPrompt.svelte'),
      import('../components/OfflineIndicator.svelte'),
      import('../components/KeyboardShortcutsHelp.svelte')
    ]);
    
    ResponsiveLayout = responsiveLayout.default;
    PWAInstallPrompt = pwaInstallPrompt.default;
    OfflineIndicator = offlineIndicator.default;
    KeyboardShortcutsHelp = keyboardShortcutsHelp.default;
    
    try {
      console.log('Initializing database...');
      await db.initialize();
      console.log('Database initialized');
      
      console.log('Registering service worker...');
      await swManager.register();
      console.log('Service worker registered');
      
      console.log('Initializing storage optimizer...');
      storageOptimizer.init();
      console.log('Storage optimizer initialized');
      
      console.log('Initializing keyboard navigation...');
      keyboardNavigation.init();
      console.log('Keyboard navigation initialized');
    } catch (error) {
      console.error('Failed to initialize app:', error);
      // Prevent reload loop by not throwing the error
      // Just log it and continue with the app in degraded mode
    }
  });
</script>

{#if mounted && ResponsiveLayout}
  <ResponsiveLayout>
    <slot />
    <PWAInstallPrompt />
    <OfflineIndicator />
    <KeyboardShortcutsHelp />
  </ResponsiveLayout>
{:else}
  <!-- Loading state -->
  <div class="min-h-screen flex items-center justify-center">
    <div class="text-gray-600">Loading...</div>
  </div>
{/if}

<style>
  :global(body) {
    margin: 0;
    padding: 0;
  }
</style>
