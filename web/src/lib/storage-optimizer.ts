import { writable } from 'svelte/store';

export interface StorageInfo {
  totalSpace: number;
  usedSpace: number;
  availableSpace: number;
  quota: number;
  usage: number;
}

export interface StorageConfig {
  maxCacheSize: number;
  cleanupThreshold: number;
  compressionEnabled: boolean;
  encryptionEnabled: boolean;
  storageType: 'indexedDB' | 'localStorage' | 'sessionStorage';
}

function createStorageOptimizer() {
  const { subscribe, set, update } = writable<StorageConfig>({
    maxCacheSize: 50 * 1024 * 1024, // 50MB default
    cleanupThreshold: 0.8, // 80% usage triggers cleanup
    compressionEnabled: true,
    encryptionEnabled: false,
    storageType: 'indexedDB'
  });

  // Detect browser capabilities
  const detectBrowserCapabilities = () => {
    const capabilities = {
      indexedDB: 'indexedDB' in window,
      localStorage: 'localStorage' in window,
      sessionStorage: 'sessionStorage' in window,
      compression: 'CompressionStream' in window,
      encryption: 'crypto' in window && 'subtle' in window.crypto,
      storageEstimate: 'storage' in navigator && 'estimate' in navigator.storage,
      fileSystemAccess: 'showSaveFilePicker' in window,
      webAssembly: 'WebAssembly' in window
    };

    // Optimize configuration based on capabilities
    const config: Partial<StorageConfig> = {};
    
    if (!capabilities.indexedDB) {
      config.storageType = 'localStorage';
    }
    
    if (!capabilities.compression) {
      config.compressionEnabled = false;
    }
    
    // Adjust cache size based on browser
    const userAgent = navigator.userAgent;
    if (userAgent.includes('Firefox')) {
      config.maxCacheSize = 100 * 1024 * 1024; // Firefox allows more
    } else if (userAgent.includes('Safari')) {
      config.maxCacheSize = 25 * 1024 * 1024; // Safari is more restrictive
    }

    update(current => ({ ...current, ...config }));
    
    return capabilities;
  };

  // Get storage usage information
  const getStorageInfo = async (): Promise<StorageInfo | null> => {
    if (!('storage' in navigator && 'estimate' in navigator.storage)) {
      return null;
    }

    try {
      const estimate = await navigator.storage.estimate();
      return {
        totalSpace: estimate.quota || 0,
        usedSpace: estimate.usage || 0,
        availableSpace: (estimate.quota || 0) - (estimate.usage || 0),
        quota: estimate.quota || 0,
        usage: estimate.usage || 0
      };
    } catch (error) {
      console.error('Failed to get storage info:', error);
      return null;
    }
  };

  // Compress data if compression is available
  const compressData = async (data: string): Promise<string> => {
    const currentState = await new Promise<StorageConfig>((resolve) => {
      subscribe(state => {
        resolve(state);
      })();
    });
    
    if (!currentState.compressionEnabled || !('CompressionStream' in window)) {
      return data;
    }

    try {
      const stream = new CompressionStream('gzip');
      const writer = stream.writable.getWriter();
      const reader = stream.readable.getReader();
      
      writer.write(new TextEncoder().encode(data));
      writer.close();
      
      const chunks: Uint8Array[] = [];
      let done = false;
      
      while (!done) {
        const { value, done: readerDone } = await reader.read();
        done = readerDone;
        if (value) chunks.push(value);
      }
      
      const compressed = new Uint8Array(chunks.reduce((acc, chunk) => acc + chunk.length, 0));
      let offset = 0;
      for (const chunk of chunks) {
        compressed.set(chunk, offset);
        offset += chunk.length;
      }
      
      return btoa(String.fromCharCode(...compressed));
    } catch (error) {
      console.warn('Compression failed, using original data:', error);
      return data;
    }
  };

  // Decompress data
  const decompressData = async (compressedData: string): Promise<string> => {
    const currentState = await new Promise<StorageConfig>((resolve) => {
      subscribe(state => {
        resolve(state);
      })();
    });
    
    if (!currentState.compressionEnabled || !('DecompressionStream' in window)) {
      return compressedData;
    }

    try {
      const compressed = Uint8Array.from(atob(compressedData), c => c.charCodeAt(0));
      const stream = new DecompressionStream('gzip');
      const writer = stream.writable.getWriter();
      const reader = stream.readable.getReader();
      
      writer.write(compressed);
      writer.close();
      
      const chunks: Uint8Array[] = [];
      let done = false;
      
      while (!done) {
        const { value, done: readerDone } = await reader.read();
        done = readerDone;
        if (value) chunks.push(value);
      }
      
      const decompressed = new Uint8Array(chunks.reduce((acc, chunk) => acc + chunk.length, 0));
      let offset = 0;
      for (const chunk of chunks) {
        decompressed.set(chunk, offset);
        offset += chunk.length;
      }
      
      return new TextDecoder().decode(decompressed);
    } catch (error) {
      console.warn('Decompression failed, returning original data:', error);
      return compressedData;
    }
  };

  // Store data with optimization
  const storeData = async (key: string, data: any): Promise<void> => {
    const currentState = await new Promise<StorageConfig>((resolve) => {
      subscribe(state => {
        resolve(state);
      })();
    });
    
    const serializedData = JSON.stringify(data);
    const processedData = currentState.compressionEnabled 
      ? await compressData(serializedData) 
      : serializedData;
    
    const item = {
      data: processedData,
      compressed: currentState.compressionEnabled,
      timestamp: Date.now(),
      size: processedData.length
    };

    switch (currentState.storageType) {
      case 'indexedDB':
        await storeInIndexedDB(key, item);
        break;
      case 'localStorage':
        storeInLocalStorage(key, item);
        break;
      case 'sessionStorage':
        storeInSessionStorage(key, item);
        break;
    }

    // Check if cleanup is needed
    await checkAndCleanup();
  };

  // Retrieve data with optimization
  const retrieveData = async (key: string): Promise<any | null> => {
    const currentState = await new Promise<StorageConfig>((resolve) => {
      subscribe(state => {
        resolve(state);
      })();
    });
    
    let item: any;
    
    switch (currentState.storageType) {
      case 'indexedDB':
        item = await retrieveFromIndexedDB(key);
        break;
      case 'localStorage':
        item = retrieveFromLocalStorage(key);
        break;
      case 'sessionStorage':
        item = retrieveFromSessionStorage(key);
        break;
    }
    
    if (!item) return null;
    
    const dataString = item.compressed 
      ? await decompressData(item.data) 
      : item.data;
    
    try {
      return JSON.parse(dataString);
    } catch (error) {
      console.error('Failed to parse stored data:', error);
      return null;
    }
  };

  // IndexedDB operations
  const storeInIndexedDB = async (key: string, item: any): Promise<void> => {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('soljournal-storage-v1', 1);
      
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const transaction = db.transaction(['storage'], 'readwrite');
        const store = transaction.objectStore('storage');
        store.put({ key, ...item });
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
      };
      
      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains('storage')) {
          db.createObjectStore('storage', { keyPath: 'key' });
        }
      };
    });
  };

  const retrieveFromIndexedDB = async (key: string): Promise<any | null> => {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('soljournal-storage-v1', 1);
      
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const transaction = db.transaction(['storage'], 'readonly');
        const store = transaction.objectStore('storage');
        const getRequest = store.get(key);
        
        getRequest.onsuccess = () => resolve(getRequest.result || null);
        getRequest.onerror = () => reject(getRequest.error);
      };
      
      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains('storage')) {
          db.createObjectStore('storage', { keyPath: 'key' });
        }
      };
    });
  };

  // LocalStorage operations
  const storeInLocalStorage = (key: string, item: any): void => {
    try {
      localStorage.setItem(`soljournal_${key}`, JSON.stringify(item));
    } catch (error) {
      console.error('LocalStorage write failed:', error);
      throw error;
    }
  };

  const retrieveFromLocalStorage = (key: string): any | null => {
    try {
      const item = localStorage.getItem(`soljournal_${key}`);
      return item ? JSON.parse(item) : null;
    } catch (error) {
      console.error('LocalStorage read failed:', error);
      return null;
    }
  };

  // SessionStorage operations
  const storeInSessionStorage = (key: string, item: any): void => {
    try {
      sessionStorage.setItem(`soljournal_${key}`, JSON.stringify(item));
    } catch (error) {
      console.error('SessionStorage write failed:', error);
      throw error;
    }
  };

  const retrieveFromSessionStorage = (key: string): any | null => {
    try {
      const item = sessionStorage.getItem(`soljournal_${key}`);
      return item ? JSON.parse(item) : null;
    } catch (error) {
      console.error('SessionStorage read failed:', error);
      return null;
    }
  };

  // Check storage usage and cleanup if needed
  const checkAndCleanup = async (): Promise<void> => {
    const storageInfo = await getStorageInfo();
    if (!storageInfo) return;
    
    const currentState = await new Promise<StorageConfig>((resolve) => {
      subscribe(state => {
        resolve(state);
      })();
    });
    
    const usageRatio = storageInfo.usedSpace / storageInfo.totalSpace;
    
    if (usageRatio > currentState.cleanupThreshold) {
      await performCleanup();
    }
  };

  // Perform cleanup of old or large items
  const performCleanup = async (): Promise<void> => {
    console.log('Performing storage cleanup...');
    
    const currentState = await new Promise<StorageConfig>((resolve) => {
      subscribe(state => {
        resolve(state);
      })();
    });
    
    if (currentState.storageType === 'indexedDB') {
      await cleanupIndexedDB();
    } else {
      cleanupLocalStorage();
    }
  };

  const cleanupIndexedDB = async (): Promise<void> => {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('soljournal-storage-v1', 1);
      
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const transaction = db.transaction(['storage'], 'readwrite');
        const store = transaction.objectStore('storage');
        const index = store.index('timestamp');
        
        const cutoffTime = Date.now() - (7 * 24 * 60 * 60 * 1000); // 7 days ago
        const range = IDBKeyRange.upperBound(cutoffTime);
        
        const deleteRequest = index.openCursor(range);
        deleteRequest.onsuccess = (event) => {
          const cursor = (event.target as IDBRequest).result;
          if (cursor) {
            cursor.delete();
            cursor.continue();
          }
        };
        
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
      };
    });
  };

  const cleanupLocalStorage = (): void => {
    const keys = Object.keys(localStorage).filter(key => key.startsWith('soljournal_'));
    const cutoffTime = Date.now() - (7 * 24 * 60 * 60 * 1000); // 7 days ago
    
    keys.forEach(key => {
      try {
        const item = JSON.parse(localStorage.getItem(key) || '{}');
        if (item.timestamp && item.timestamp < cutoffTime) {
          localStorage.removeItem(key);
        }
      } catch (error) {
        // Remove corrupted items
        localStorage.removeItem(key);
      }
    });
  };

  // Initialize the storage optimizer
  const init = () => {
    detectBrowserCapabilities();
  };

  return {
    subscribe,
    init,
    storeData,
    retrieveData,
    getStorageInfo,
    compressData,
    decompressData,
    performCleanup
  };
}

export const storageOptimizer = createStorageOptimizer();
