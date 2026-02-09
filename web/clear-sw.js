// Script to clear service worker and caches
// Run this in browser console or add to a temporary page

(async function clearServiceWorker() {
  console.log('Clearing service worker and caches...');
  
  try {
    // Unregister all service workers
    const registrations = await navigator.serviceWorker.getRegistrations();
    for (let registration of registrations) {
      console.log('Unregistering service worker:', registration.scope);
      await registration.unregister();
    }
    
    // Clear all caches
    const cacheNames = await caches.keys();
    for (let cacheName of cacheNames) {
      console.log('Deleting cache:', cacheName);
      await caches.delete(cacheName);
    }
    
    console.log('Service worker and caches cleared successfully!');
    console.log('Please refresh the page to continue.');
    
    // Clear session storage to prevent reload loop prevention
    sessionStorage.removeItem('sw-reloading');
    
  } catch (error) {
    console.error('Error clearing service worker:', error);
  }
})();
