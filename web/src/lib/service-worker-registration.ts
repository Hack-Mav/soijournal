export interface ServiceWorkerRegistrationOptions {
  scope?: string;
  updateInterval?: number;
}

export class ServiceWorkerManager {
  private registration: ServiceWorkerRegistration | null = null;
  private updateInterval: number | null = null;
  private updateCallbacks: Array<(registration: ServiceWorkerRegistration) => void> = [];

  constructor(private options: ServiceWorkerRegistrationOptions = {}) {}

  async register(): Promise<boolean> {
    if (!('serviceWorker' in navigator)) {
      console.warn('Service Worker not supported');
      return false;
    }

    try {
      // Always use the static service worker file
      const swPath = '/service-worker.js';
      
      this.registration = await navigator.serviceWorker.register(swPath, {
        scope: this.options.scope || '/'
      });

      console.log('Service Worker registered successfully:', this.registration.scope);

      // Setup update detection
      this.setupUpdateDetection();
      
      // Setup periodic update checks
      if (this.options.updateInterval) {
        this.startPeriodicUpdates(this.options.updateInterval);
      }

      return true;
    } catch (error) {
      console.error('Service Worker registration failed:', error);
      return false;
    }
  }

  private setupUpdateDetection(): void {
    if (!this.registration) return;

    // Listen for updates
    this.registration.addEventListener('updatefound', () => {
      const newWorker = this.registration!.installing;
      
      if (newWorker) {
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            // New version available
            this.notifyUpdate(this.registration!);
          }
        });
      }
    });

    // Listen for controller changes (new SW activated)
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      console.log('Service worker controller changed, reloading page');
      // Prevent infinite reload by adding a check
      if (!sessionStorage.getItem('sw-reloading')) {
        sessionStorage.setItem('sw-reloading', 'true');
        window.location.reload();
      } else {
        console.warn('Prevented infinite reload loop');
        sessionStorage.removeItem('sw-reloading');
      }
    });
  }

  private notifyUpdate(registration: ServiceWorkerRegistration): void {
    this.updateCallbacks.forEach(callback => callback(registration));
  }

  onUpdate(callback: (registration: ServiceWorkerRegistration) => void): void {
    this.updateCallbacks.push(callback);
  }

  private startPeriodicUpdates(interval: number): void {
    this.updateInterval = window.setInterval(async () => {
      if (this.registration) {
        await this.registration.update();
      }
    }, interval);
  }

  async unregister(): Promise<boolean> {
    if (this.registration) {
      const success = await this.registration.unregister();
      if (success) {
        console.log('Service Worker unregistered successfully');
      }
      
      if (this.updateInterval) {
        clearInterval(this.updateInterval);
        this.updateInterval = null;
      }
      
      this.registration = null;
      return success;
    }
    
    return true;
  }

  async skipWaiting(): Promise<void> {
    if (this.registration && this.registration.waiting) {
      this.registration.waiting.postMessage({ type: 'SKIP_WAITING' });
    }
  }

  async forceRefresh(): Promise<void> {
    if (this.registration) {
      await this.registration.update();
    }
  }

  getRegistration(): ServiceWorkerRegistration | null {
    return this.registration;
  }

  isControllerActive(): boolean {
    return !!navigator.serviceWorker.controller;
  }
}

// Create singleton instance
export const swManager = new ServiceWorkerManager({
  updateInterval: 60 * 60 * 1000 // Check every hour
});
