/// <reference types="./types/service-worker.d.ts" />

// Cast self to ServiceWorkerGlobalScope to fix TypeScript issues
const selfAsServiceWorker = self as unknown as ServiceWorkerGlobalScope;

const CACHE_NAME = 'soljournal-v2';
const STATIC_CACHE = 'soljournal-static-v2';
const DYNAMIC_CACHE = 'soljournal-dynamic-v2';
const API_CACHE = 'soljournal-api-v2';
const MEDIA_CACHE = 'soljournal-media-v2';

// Assets to cache for offline functionality
const STATIC_ASSETS = [
  '/',
  '/manifest.json',
  '/favicon.png',
  // Add other static assets as needed
];

// Install event - cache static assets
selfAsServiceWorker.addEventListener('install', (event: ExtendableEvent) => {
  console.log('Service Worker: Installing...');
  
  event.waitUntil(
    caches.open(STATIC_CACHE)
      .then((cache) => {
        console.log('Service Worker: Caching static assets');
        return cache.addAll(STATIC_ASSETS);
      })
      .then(() => {
        console.log('Service Worker: Static assets cached');
        return selfAsServiceWorker.skipWaiting();
      })
  );
});

// Activate event - clean up old caches
selfAsServiceWorker.addEventListener('activate', (event: ExtendableEvent) => {
  console.log('Service Worker: Activating...');
  
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames.map((cacheName) => {
            if (cacheName !== STATIC_CACHE && cacheName !== DYNAMIC_CACHE) {
              console.log('Service Worker: Deleting old cache:', cacheName);
              return caches.delete(cacheName);
            }
          })
        );
      })
      .then(() => {
        console.log('Service Worker: Activated');
        return selfAsServiceWorker.clients.claim();
      })
  );
});

// Enhanced fetch event with intelligent caching strategies
selfAsServiceWorker.addEventListener('fetch', (event: FetchEvent) => {
  const request = event.request;
  const url = new URL(request.url);
  
  // Handle different request types with appropriate strategies
  if (request.method === 'GET' && url.origin === selfAsServiceWorker.location.origin) {
    event.respondWith(handleGetRequest(request));
  } else if (request.method === 'POST' || request.method === 'PUT' || request.method === 'DELETE') {
    event.respondWith(handlePostRequest(request));
  }
});

async function handleGetRequest(request: Request): Promise<Response> {
  const url = new URL(request.url);
  
  // Strategy 1: Cache First for static assets
  if (isStaticAsset(url.pathname)) {
    return await cacheFirst(request, STATIC_CACHE);
  }
  
  // Strategy 2: Network First for API calls
  if (isApiCall(url.pathname)) {
    return await networkFirst(request, API_CACHE);
  }
  
  // Strategy 3: Stale While Revalidate for dynamic content
  if (isDynamicContent(url.pathname)) {
    return await staleWhileRevalidate(request, DYNAMIC_CACHE);
  }
  
  // Strategy 4: Cache First with network fallback for media
  if (isMediaAsset(url.pathname)) {
    return await cacheFirst(request, MEDIA_CACHE);
  }
  
  // Default: Network First with cache fallback
  return await networkFirst(request, DYNAMIC_CACHE);
}

async function handlePostRequest(request: Request): Promise<Response> {
  try {
    // Try network first
    const response = await fetch(request);
    
    // If successful, register for background sync
    if (response.ok) {
      await registerBackgroundSync();
    }
    
    return response;
  } catch (error) {
    // Network failed - queue for background sync
    await queueRequestForSync(request);
    
    return new Response('Request queued for sync when online', {
      status: 202,
      statusText: 'Accepted'
    });
  }
}

// Cache strategies
async function cacheFirst(request: Request, cacheName: string): Promise<Response> {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  
  if (cached) {
    return cached;
  }
  
  try {
    const response = await fetch(request);
    if (response.ok) {
      cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    throw new Error('Network request failed and no cache available');
  }
}

async function networkFirst(request: Request, cacheName: string): Promise<Response> {
  const cache = await caches.open(cacheName);
  
  try {
    const response = await fetch(request);
    if (response.ok) {
      cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    const cached = await cache.match(request);
    if (cached) {
      return cached;
    }
    throw error;
  }
}

async function staleWhileRevalidate(request: Request, cacheName: string): Promise<Response> {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  
  // Always try to fetch in background
  const fetchPromise = fetch(request).then(response => {
    if (response.ok) {
      cache.put(request, response.clone());
    }
    return response;
  });
  
  // Return cached version immediately if available
  if (cached) {
    return cached;
  }
  
  // Otherwise wait for network
  return await fetchPromise;
}

// Helper functions
function isStaticAsset(pathname: string): boolean {
  return /\.(css|js|png|jpg|jpeg|gif|svg|ico|woff|woff2|ttf|eot)$/.test(pathname);
}

function isApiCall(pathname: string): boolean {
  return pathname.startsWith('/api/');
}

function isDynamicContent(pathname: string): boolean {
  return pathname.startsWith('/routes/') || pathname === '/';
}

function isMediaAsset(pathname: string): boolean {
  return /\.(mp4|webm|ogg|mp3|wav|flac)$/.test(pathname);
}

async function registerBackgroundSync(): Promise<void> {
  const registration = selfAsServiceWorker.registration as any;
  if ('sync' in registration) {
    try {
      await registration.sync.register('background-sync-journal');
    } catch (error) {
      console.log('Background sync registration failed:', error);
    }
  }
}

async function queueRequestForSync(request: Request): Promise<void> {
  const requestData = {
    url: request.url,
    method: request.method,
    headers: Object.fromEntries(request.headers.entries()),
    body: await request.text(),
    timestamp: Date.now()
  };
  
  // Store in IndexedDB for later sync
  const db = await openOfflineDB();
  const tx = db.transaction(['pending-requests'], 'readwrite');
  const store = tx.objectStore('pending-requests');
  await store.add(requestData);
}

async function openOfflineDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('soljournal-offline-v2', 2);
    
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    
    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains('pending-requests')) {
        db.createObjectStore('pending-requests', { keyPath: 'id', autoIncrement: true });
      }
    };
  });
}

// Background sync for offline actions
selfAsServiceWorker.addEventListener('sync', (event: SyncEvent) => {
  console.log('Service Worker: Background sync triggered:', event.tag);
  
  if (event.tag === 'background-sync-journal') {
    event.waitUntil(syncJournalData());
  }
});

// Push notifications
selfAsServiceWorker.addEventListener('push', (event: PushEvent) => {
  console.log('Service Worker: Push notification received');
  
  const options = {
    body: event.data ? event.data.text() : 'New journal reminder',
    icon: '/favicon.png',
    badge: '/favicon.png',
    vibrate: [100, 50, 100],
    data: {
      dateOfArrival: Date.now(),
      primaryKey: 1
    },
    actions: [
      {
        action: 'explore',
        title: 'Open Journal',
        icon: '/favicon.png'
      },
      {
        action: 'close',
        title: 'Close',
        icon: '/favicon.png'
      }
    ]
  };
  
  event.waitUntil(
    selfAsServiceWorker.registration.showNotification('SolJournal', options)
  );
});

// Notification click handler
selfAsServiceWorker.addEventListener('notificationclick', (event: NotificationEvent) => {
  console.log('Service Worker: Notification click received');
  
  event.notification.close();
  
  if (event.action === 'explore') {
    event.waitUntil(
      selfAsServiceWorker.clients.openWindow('/')
    );
  }
});

// Sync journal data when back online
async function syncJournalData(): Promise<void> {
  console.log('Service Worker: Syncing journal data...');
  
  try {
    // Get all pending actions from IndexedDB
    const pendingActions = await getPendingActions();
    
    // Process each pending action
    for (const action of pendingActions) {
      try {
        await processPendingAction(action);
        await removePendingAction(action.id);
      } catch (error) {
        console.error('Service Worker: Failed to process action:', error);
      }
    }
    
    console.log('Service Worker: Journal data synced successfully');
  } catch (error) {
    console.error('Service Worker: Sync failed:', error);
  }
}

// IndexedDB helpers for offline queue
async function getPendingActions(): Promise<any[]> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('soljournal-offline', 1);
    
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction(['pending-actions'], 'readonly');
      const store = transaction.objectStore('pending-actions');
      const getAllRequest = store.getAll();
      
      getAllRequest.onerror = () => reject(getAllRequest.error);
      getAllRequest.onsuccess = () => resolve(getAllRequest.result || []);
    };
    
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('pending-actions')) {
        db.createObjectStore('pending-actions', { keyPath: 'id' });
      }
    };
  });
}

async function removePendingAction(actionId: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('soljournal-offline', 1);
    
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction(['pending-actions'], 'readwrite');
      const store = transaction.objectStore('pending-actions');
      const deleteRequest = store.delete(actionId);
      
      deleteRequest.onerror = () => reject(deleteRequest.error);
      deleteRequest.onsuccess = () => resolve();
    };
  });
}

async function processPendingAction(action: any): Promise<void> {
  // Process the pending action based on its type
  switch (action.type) {
    case 'create-entry':
    case 'update-entry':
    case 'delete-entry':
    case 'create-mood':
      // These would be processed when the app comes back online
      console.log('Service Worker: Processing action:', action.type);
      break;
    default:
      console.warn('Service Worker: Unknown action type:', action.type);
  }
}

// Message handling for communication with the app
selfAsServiceWorker.addEventListener('message', (event: ExtendableMessageEvent) => {
  console.log('Service Worker: Message received:', event.data);
  
  if (event.data && event.data.type === 'SKIP_WAITING') {
    selfAsServiceWorker.skipWaiting();
  }
  
  if (event.data && event.data.type === 'CACHE_UPDATED') {
    // Notify all clients about cache update
    event.waitUntil(
      selfAsServiceWorker.clients.matchAll().then((clientList: Client[]) => {
        return Promise.all(
          clientList.map((client: Client) => {
            return client.postMessage({
              type: 'CACHE_UPDATED',
              url: event.data.url
            });
          })
        );
      })
    );
  }
});

// Periodic background sync (if supported)
selfAsServiceWorker.addEventListener('periodicsync', (event: PeriodicSyncEvent) => {
  console.log('Service Worker: Periodic sync triggered:', event.tag);
  
  if (event.tag === 'periodic-sync-journal') {
    event.waitUntil(syncJournalData());
  }
});

// Cleanup old dynamic cache periodically
selfAsServiceWorker.addEventListener('message', (event: ExtendableMessageEvent) => {
  if (event.data && event.data.type === 'CLEANUP_CACHE') {
    event.waitUntil(
      caches.open(DYNAMIC_CACHE)
        .then((cache) => {
          return cache.keys().then((requests) => {
            return Promise.all(
              requests.map((request) => {
                // Remove old entries (older than 7 days)
                const url = new URL(request.url);
                const searchParams = new URLSearchParams(url.search);
                const timestamp = searchParams.get('t');
                
                if (timestamp) {
                  const age = Date.now() - parseInt(timestamp);
                  const sevenDays = 7 * 24 * 60 * 60 * 1000;
                  
                  if (age > sevenDays) {
                    return cache.delete(request);
                  }
                }
                
                return Promise.resolve();
              })
            );
          });
        })
    );
  }
});

console.log('Service Worker: Loaded');
