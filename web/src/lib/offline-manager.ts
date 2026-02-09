import { writable } from 'svelte/store';

export interface OfflineState {
  isOnline: boolean;
  isOffline: boolean;
  syncQueue: number;
  lastSync: Date | null;
  connectionType: string;
}

export interface SyncItem {
  id: string;
  type: 'create' | 'update' | 'delete';
  data: any;
  timestamp: number;
  retries: number;
}

function createOfflineManager() {
  const { subscribe, set, update } = writable<OfflineState>({
    isOnline: navigator.onLine,
    isOffline: !navigator.onLine,
    syncQueue: 0,
    lastSync: null,
    connectionType: 'unknown'
  });

  let syncQueue: SyncItem[] = [];
  let db: IDBDatabase | null = null;

  // Initialize offline capabilities
  const init = async () => {
    await initDB();
    setupEventListeners();
    updateConnectionInfo();
    loadSyncQueue();
  };

  // Initialize IndexedDB for offline storage
  const initDB = async (): Promise<void> => {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('soljournal-offline-v3', 1);
      
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        db = request.result;
        resolve();
      };
      
      request.onupgradeneeded = (event) => {
        const database = (event.target as IDBOpenDBRequest).result;
        
        if (!database.objectStoreNames.contains('sync-queue')) {
          database.createObjectStore('sync-queue', { keyPath: 'id' });
        }
        
        if (!database.objectStoreNames.contains('offline-cache')) {
          const cacheStore = database.createObjectStore('offline-cache', { keyPath: 'url' });
          cacheStore.createIndex('timestamp', 'timestamp', { unique: false });
        }
      };
    });
  };

  // Setup network event listeners
  const setupEventListeners = () => {
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    
    if ('connection' in navigator) {
      const connection = (navigator as any).connection;
      connection.addEventListener('change', updateConnectionInfo);
    }
  };

  // Handle online event
  const handleOnline = async () => {
    update(state => ({
      ...state,
      isOnline: true,
      isOffline: false
    }));
    
    // Attempt to sync queued items
    await processSyncQueue();
  };

  // Handle offline event
  const handleOffline = () => {
    update(state => ({
      ...state,
      isOnline: false,
      isOffline: true
    }));
  };

  // Update connection information
  const updateConnectionInfo = () => {
    if ('connection' in navigator) {
      const connection = (navigator as any).connection;
      update(state => ({
        ...state,
        connectionType: connection.effectiveType || 'unknown'
      }));
    }
  };

  // Load sync queue from IndexedDB
  const loadSyncQueue = async () => {
    if (!db) return;
    
    try {
      const transaction = db.transaction(['sync-queue'], 'readonly');
      const store = transaction.objectStore('sync-queue');
      const request = store.getAll();
      
      request.onsuccess = () => {
        syncQueue = request.result || [];
        update(state => ({
          ...state,
          syncQueue: syncQueue.length
        }));
      };
    } catch (error) {
      console.error('Failed to load sync queue:', error);
    }
  };

  // Add item to sync queue
  const queueForSync = async (type: 'create' | 'update' | 'delete', data: any): Promise<string> => {
    if (!db) throw new Error('Database not initialized');
    
    const item: SyncItem = {
      id: `sync_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      type,
      data,
      timestamp: Date.now(),
      retries: 0
    };
    
    syncQueue.push(item);
    
    try {
      const transaction = db.transaction(['sync-queue'], 'readwrite');
      const store = transaction.objectStore('sync-queue');
      await store.add(item);
      
      update(state => ({
        ...state,
        syncQueue: syncQueue.length
      }));
      
      // If online, try to sync immediately
      if (navigator.onLine) {
        await processSyncQueue();
      }
      
      return item.id;
    } catch (error) {
      console.error('Failed to queue item for sync:', error);
      throw error;
    }
  };

  // Process sync queue
  const processSyncQueue = async (): Promise<void> => {
    if (!navigator.onLine || syncQueue.length === 0) return;
    
    const itemsToSync = [...syncQueue];
    const successfulIds: string[] = [];
    
    for (const item of itemsToSync) {
      try {
        await syncItem(item);
        successfulIds.push(item.id);
      } catch (error) {
        console.error('Failed to sync item:', error);
        item.retries++;
        
        // Remove item after too many retries
        if (item.retries > 3) {
          successfulIds.push(item.id);
          console.warn('Item removed from sync queue after max retries:', item.id);
        }
      }
    }
    
    // Remove successful items from queue
    if (successfulIds.length > 0) {
      await removeFromQueue(successfulIds);
      syncQueue = syncQueue.filter(item => !successfulIds.includes(item.id));
      
      update(state => ({
        ...state,
        syncQueue: syncQueue.length,
        lastSync: new Date()
      }));
    }
  };

  // Sync individual item
  const syncItem = async (item: SyncItem): Promise<void> => {
    // This would integrate with your actual API endpoints
    const url = '/api/sync';
    
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(item)
    });
    
    if (!response.ok) {
      throw new Error(`Sync failed: ${response.statusText}`);
    }
  };

  // Remove items from sync queue
  const removeFromQueue = async (ids: string[]): Promise<void> => {
    if (!db) return;
    
    try {
      const transaction = db.transaction(['sync-queue'], 'readwrite');
      const store = transaction.objectStore('sync-queue');
      
      for (const id of ids) {
        await store.delete(id);
      }
    } catch (error) {
      console.error('Failed to remove items from sync queue:', error);
    }
  };

  // Cache data for offline use
  const cacheData = async (url: string, data: any): Promise<void> => {
    if (!db) return;
    
    try {
      const transaction = db.transaction(['offline-cache'], 'readwrite');
      const store = transaction.objectStore('offline-cache');
      
      await store.put({
        url,
        data,
        timestamp: Date.now()
      });
    } catch (error) {
      console.error('Failed to cache data:', error);
    }
  };

  // Get cached data
  const getCachedData = async (url: string): Promise<any | null> => {
    if (!db) return null;
    
    try {
      const transaction = db.transaction(['offline-cache'], 'readonly');
      const store = transaction.objectStore('offline-cache');
      const request = store.get(url);
      
      return new Promise((resolve) => {
        request.onsuccess = () => {
          const result = request.result;
          if (result) {
            // Check if cache is stale (older than 1 hour)
            const age = Date.now() - result.timestamp;
            if (age < 3600000) { // 1 hour
              resolve(result.data);
            } else {
              resolve(null);
            }
          } else {
            resolve(null);
          }
        };
        request.onerror = () => resolve(null);
      });
    } catch (error) {
      console.error('Failed to get cached data:', error);
      return null;
    }
  };

  // Clear old cache data
  const clearOldCache = async (): Promise<void> => {
    if (!db) return;
    
    try {
      const transaction = db.transaction(['offline-cache'], 'readwrite');
      const store = transaction.objectStore('offline-cache');
      const index = store.index('timestamp');
      const cutoffTime = Date.now() - (7 * 24 * 60 * 60 * 1000); // 7 days ago
      
      const request = index.openCursor(IDBKeyRange.upperBound(cutoffTime));
      
      request.onsuccess = (event) => {
        const cursor = (event.target as IDBRequest).result;
        if (cursor) {
          cursor.delete();
          cursor.continue();
        }
      };
    } catch (error) {
      console.error('Failed to clear old cache:', error);
    }
  };

  return {
    subscribe,
    init,
    queueForSync,
    cacheData,
    getCachedData,
    clearOldCache,
    processSyncQueue
  };
}

export const offlineManager = createOfflineManager();
