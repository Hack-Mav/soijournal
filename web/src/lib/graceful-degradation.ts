/**
 * Graceful degradation utilities for handling failures
 */

import { ErrorHandler, SafeOperation } from './validation';
import { errorBoundaryManager } from './error-boundaries';

export interface FallbackConfig {
  enableOfflineMode: boolean;
  enableReducedFunctionality: boolean;
  enableCachedData: boolean;
  maxRetryAttempts: number;
  retryDelay: number;
  fallbackTimeout: number;
}

export interface ServiceStatus {
  available: boolean;
  degraded: boolean;
  lastCheck: string;
  errorCount: number;
  consecutiveFailures: number;
  fallbackActive: boolean;
}

export class GracefulDegradationManager {
  private static instance: GracefulDegradationManager;
  private serviceStatuses = new Map<string, ServiceStatus>();
  private fallbackConfigs = new Map<string, FallbackConfig>();
  private fallbackHandlers = new Map<string, () => void>();
  private recoveryHandlers = new Map<string, () => Promise<void>>();

  static getInstance(): GracefulDegradationManager {
    if (!GracefulDegradationManager.instance) {
      GracefulDegradationManager.instance = new GracefulDegradationManager();
    }
    return GracefulDegradationManager.instance;
  }

  /**
   * Register a service with graceful degradation
   */
  registerService(
    serviceName: string,
    config: Partial<FallbackConfig> = {},
    fallbackHandler?: () => void,
    recoveryHandler?: () => Promise<void>
  ): void {
    const defaultConfig: FallbackConfig = {
      enableOfflineMode: true,
      enableReducedFunctionality: true,
      enableCachedData: true,
      maxRetryAttempts: 3,
      retryDelay: 1000,
      fallbackTimeout: 5000,
      ...config
    };

    this.fallbackConfigs.set(serviceName, defaultConfig);
    this.fallbackHandlers.set(serviceName, fallbackHandler || (() => {}));
    this.recoveryHandlers.set(serviceName, recoveryHandler || (async () => {}));

    this.serviceStatuses.set(serviceName, {
      available: true,
      degraded: false,
      lastCheck: new Date().toISOString(),
      errorCount: 0,
      consecutiveFailures: 0,
      fallbackActive: false
    });
  }

  /**
   * Execute operation with graceful degradation
   */
  async executeWithFallback<T>(
    serviceName: string,
    operation: () => Promise<T>,
    fallback?: () => Promise<T>
  ): Promise<T | null> {
    const status = this.getServiceStatus(serviceName);
    const config = this.getFallbackConfig(serviceName);

    if (!status.available && status.fallbackActive) {
      // Service is in fallback mode
      if (fallback) {
        try {
          const result = await fallback();
          await this.logRecovery(serviceName, 'Fallback operation succeeded');
          return result;
        } catch (fallbackError) {
          await this.logFailure(serviceName, fallbackError, 'Fallback operation failed');
          return null;
        }
      }
      return null;
    }

    try {
      const result = await SafeOperation.withRetry(
        operation,
        config.maxRetryAttempts,
        config.retryDelay,
        serviceName
      );

      // Service succeeded, update status
      await this.markServiceSuccess(serviceName);
      return result;
    } catch (error) {
      await this.handleServiceFailure(serviceName, error);
      
      // Try fallback if available
      if (fallback && config.enableReducedFunctionality) {
        try {
          const result = await fallback();
          await this.logRecovery(serviceName, 'Fallback operation succeeded after primary failure');
          return result;
        } catch (fallbackError) {
          await this.logFailure(serviceName, fallbackError, 'Fallback operation failed');
        }
      }

      return null;
    }
  }

  /**
   * Handle service failure
   */
  private async handleServiceFailure(serviceName: string, error: unknown): Promise<void> {
    const status = this.serviceStatuses.get(serviceName);
    const config = this.fallbackConfigs.get(serviceName);

    if (!status || !config) return;

    status.errorCount++;
    status.consecutiveFailures++;
    status.lastCheck = new Date().toISOString();

    // Report error
    errorBoundaryManager.reportError(error, {
      component: serviceName,
      operation: 'serviceFailure',
      severity: status.consecutiveFailures > 3 ? 'high' : 'medium'
    });

    // Check if we should activate fallback mode
    if (status.consecutiveFailures >= config.maxRetryAttempts) {
      await this.activateFallbackMode(serviceName);
    }
  }

  /**
   * Mark service as successful
   */
  private async markServiceSuccess(serviceName: string): Promise<void> {
    const status = this.serviceStatuses.get(serviceName);
    if (!status) return;

    status.consecutiveFailures = 0;
    status.lastCheck = new Date().toISOString();

    // If service was in fallback mode, try to recover
    if (status.fallbackActive) {
      await this.attemptRecovery(serviceName);
    }
  }

  /**
   * Activate fallback mode for a service
   */
  private async activateFallbackMode(serviceName: string): Promise<void> {
    const status = this.serviceStatuses.get(serviceName);
    const fallbackHandler = this.fallbackHandlers.get(serviceName);

    if (!status) return;

    status.available = false;
    status.degraded = true;
    status.fallbackActive = true;

    console.warn(`Service ${serviceName} entering fallback mode due to consecutive failures`);

    if (fallbackHandler) {
      try {
        fallbackHandler();
      } catch (handlerError) {
        console.error(`Fallback handler failed for ${serviceName}:`, handlerError);
      }
    }

    // Notify user about degraded service
    this.notifyUserOfDegradedService(serviceName);
  }

  /**
   * Attempt to recover from fallback mode
   */
  private async attemptRecovery(serviceName: string): Promise<void> {
    const status = this.serviceStatuses.get(serviceName);
    const recoveryHandler = this.recoveryHandlers.get(serviceName);

    if (!status || !recoveryHandler) return;

    try {
      await recoveryHandler();
      
      // Recovery succeeded
      status.available = true;
      status.degraded = false;
      status.fallbackActive = false;
      status.consecutiveFailures = 0;

      console.log(`Service ${serviceName} recovered from fallback mode`);
      this.notifyUserOfServiceRecovery(serviceName);
    } catch (recoveryError) {
      console.warn(`Recovery failed for ${serviceName}:`, recoveryError);
      status.lastCheck = new Date().toISOString();
    }
  }

  /**
   * Get service status
   */
  getServiceStatus(serviceName: string): ServiceStatus {
    return this.serviceStatuses.get(serviceName) || {
      available: false,
      degraded: false,
      lastCheck: new Date().toISOString(),
      errorCount: 0,
      consecutiveFailures: 0,
      fallbackActive: false
    };
  }

  /**
   * Get all service statuses
   */
  getAllServiceStatuses(): Record<string, ServiceStatus> {
    const result: Record<string, ServiceStatus> = {};
    for (const [name, status] of this.serviceStatuses) {
      result[name] = { ...status };
    }
    return result;
  }

  /**
   * Manually trigger recovery for a service
   */
  async triggerRecovery(serviceName: string): Promise<boolean> {
    const status = this.serviceStatuses.get(serviceName);
    if (!status || !status.fallbackActive) {
      return false;
    }

    await this.attemptRecovery(serviceName);
    return status.available;
  }

  /**
   * Reset service status
   */
  resetServiceStatus(serviceName: string): void {
    const status = this.serviceStatuses.get(serviceName);
    if (status) {
      status.available = true;
      status.degraded = false;
      status.errorCount = 0;
      status.consecutiveFailures = 0;
      status.fallbackActive = false;
      status.lastCheck = new Date().toISOString();
    }
  }

  private getFallbackConfig(serviceName: string): FallbackConfig {
    return this.fallbackConfigs.get(serviceName) || {
      enableOfflineMode: true,
      enableReducedFunctionality: true,
      enableCachedData: true,
      maxRetryAttempts: 3,
      retryDelay: 1000,
      fallbackTimeout: 5000
    };
  }

  private async logFailure(serviceName: string, error: unknown, context: string): Promise<void> {
    errorBoundaryManager.reportError(error, {
      component: serviceName,
      operation: context,
      severity: 'medium'
    });
  }

  private async logRecovery(serviceName: string, message: string): Promise<void> {
    console.info(`[${serviceName}] Recovery: ${message}`);
  }

  private notifyUserOfDegradedService(serviceName: string): void {
    // This could be integrated with a notification system
    console.warn(`Service ${serviceName} is running in degraded mode`);
    
    // Store notification for UI to display
    const notifications = JSON.parse(localStorage.getItem('soljournal_notifications') || '[]');
    notifications.push({
      id: crypto.randomUUID(),
      type: 'warning',
      message: `${serviceName} is running in reduced functionality mode`,
      timestamp: new Date().toISOString(),
      read: false
    });
    localStorage.setItem('soljournal_notifications', JSON.stringify(notifications));
  }

  private notifyUserOfServiceRecovery(serviceName: string): void {
    console.log(`Service ${serviceName} has recovered`);
    
    // Store notification for UI to display
    const notifications = JSON.parse(localStorage.getItem('soljournal_notifications') || '[]');
    notifications.push({
      id: crypto.randomUUID(),
      type: 'success',
      message: `${serviceName} service has been restored`,
      timestamp: new Date().toISOString(),
      read: false
    });
    localStorage.setItem('soljournal_notifications', JSON.stringify(notifications));
  }
}

/**
 * Offline mode manager
 */
export class OfflineModeManager {
  private static instance: OfflineModeManager;
  private isOnline = navigator.onLine;
  private offlineQueue: Array<() => Promise<void>> = [];
  private syncInProgress = false;

  static getInstance(): OfflineModeManager {
    if (!OfflineModeManager.instance) {
      OfflineModeManager.instance = new OfflineModeManager();
    }
    return OfflineModeManager.instance;
  }

  constructor() {
    // Monitor online/offline status
    window.addEventListener('online', this.handleOnline.bind(this));
    window.addEventListener('offline', this.handleOffline.bind(this));
  }

  /**
   * Check if currently online
   */
  isConnected(): boolean {
    return this.isOnline;
  }

  /**
   * Queue operation for when online
   */
  queueOperation(operation: () => Promise<void>): void {
    if (this.isOnline) {
      operation().catch(error => {
        console.error('Queued operation failed:', error);
      });
    } else {
      this.offlineQueue.push(operation);
    }
  }

  /**
   * Execute operation with offline support
   */
  async executeWithOfflineSupport<T>(
    onlineOperation: () => Promise<T>,
    offlineOperation?: () => Promise<T>
  ): Promise<T | null> {
    if (this.isOnline) {
      try {
        return await onlineOperation();
      } catch (error) {
        if (offlineOperation) {
          return await offlineOperation();
        }
        throw error;
      }
    } else if (offlineOperation) {
      return await offlineOperation();
    } else {
      throw new Error('Operation not available offline');
    }
  }

  /**
   * Process queued operations when coming online
   */
  private async processQueue(): Promise<void> {
    if (this.syncInProgress || this.offlineQueue.length === 0) {
      return;
    }

    this.syncInProgress = true;
    console.log(`Processing ${this.offlineQueue.length} queued operations`);

    const operations = [...this.offlineQueue];
    this.offlineQueue = [];

    for (const operation of operations) {
      try {
        await operation();
      } catch (error) {
        console.error('Failed to process queued operation:', error);
        // Re-queue failed operations
        this.offlineQueue.push(operation);
      }
    }

    this.syncInProgress = false;
    console.log('Queue processing completed');
  }

  private handleOnline(): void {
    this.isOnline = true;
    console.log('Connection restored');
    this.processQueue();
  }

  private handleOffline(): void {
    this.isOnline = false;
    console.log('Connection lost - entering offline mode');
  }

  /**
   * Get queue status
   */
  getQueueStatus(): { size: number; syncInProgress: boolean } {
    return {
      size: this.offlineQueue.length,
      syncInProgress: this.syncInProgress
    };
  }
}

/**
 * Cache manager for graceful degradation
 */
export class CacheManager {
  private static instance: CacheManager;
  private cache = new Map<string, { data: any; timestamp: number; ttl: number }>();

  static getInstance(): CacheManager {
    if (!CacheManager.instance) {
      CacheManager.instance = new CacheManager();
    }
    return CacheManager.instance;
  }

  /**
   * Store data in cache with TTL
   */
  set(key: string, data: any, ttlMs: number = 300000): void { // 5 minutes default
    this.cache.set(key, {
      data,
      timestamp: Date.now(),
      ttl: ttlMs
    });

    // Also persist to localStorage for offline access
    try {
      localStorage.setItem(`cache_${key}`, JSON.stringify({
        data,
        timestamp: Date.now(),
        ttl: ttlMs
      }));
    } catch (error) {
      console.warn('Failed to cache to localStorage:', error);
    }
  }

  /**
   * Get data from cache
   */
  get<T>(key: string): T | null {
    // Check memory cache first
    const cached = this.cache.get(key);
    if (cached && Date.now() - cached.timestamp < cached.ttl) {
      return cached.data as T;
    }

    // Check localStorage cache
    try {
      const stored = localStorage.getItem(`cache_${key}`);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Date.now() - parsed.timestamp < parsed.ttl) {
          // Restore to memory cache
          this.cache.set(key, parsed);
          return parsed.data as T;
        } else {
          // Remove expired cache
          localStorage.removeItem(`cache_${key}`);
        }
      }
    } catch (error) {
      console.warn('Failed to read from cache:', error);
    }

    return null;
  }

  /**
   * Clear cache
   */
  clear(key?: string): void {
    if (key) {
      this.cache.delete(key);
      localStorage.removeItem(`cache_${key}`);
    } else {
      this.cache.clear();
      // Clear all cache items from localStorage
      Object.keys(localStorage).forEach(k => {
        if (k.startsWith('cache_')) {
          localStorage.removeItem(k);
        }
      });
    }
  }

  /**
   * Clean up expired cache entries
   */
  cleanup(): void {
    const now = Date.now();
    
    // Clean memory cache
    for (const [key, cached] of this.cache.entries()) {
      if (now - cached.timestamp >= cached.ttl) {
        this.cache.delete(key);
      }
    }

    // Clean localStorage cache
    Object.keys(localStorage).forEach(k => {
      if (k.startsWith('cache_')) {
        try {
          const parsed = JSON.parse(localStorage.getItem(k) || '{}');
          if (now - parsed.timestamp >= parsed.ttl) {
            localStorage.removeItem(k);
          }
        } catch {
          localStorage.removeItem(k);
        }
      }
    });
  }
}

// Export singleton instances
export const gracefulDegradationManager = GracefulDegradationManager.getInstance();
export const offlineModeManager = OfflineModeManager.getInstance();
export const cacheManager = CacheManager.getInstance();
