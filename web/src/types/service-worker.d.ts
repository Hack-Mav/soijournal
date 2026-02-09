declare global {
  interface ExtendableEvent {
    waitUntil(promise: Promise<any>): void;
  }

  interface FetchEvent extends ExtendableEvent {
    request: Request;
    respondWith(response: Promise<Response> | Response): void;
  }

  interface ExtendableMessageEvent extends ExtendableEvent {
    data: any;
    ports: MessagePort[];
    source: Client;
  }

  interface SyncEvent extends ExtendableEvent {
    tag: string;
    lastChance: boolean;
  }

  interface PushEvent extends ExtendableEvent {
    data: PushMessageData;
  }

  interface NotificationEvent extends ExtendableEvent {
    notification: Notification;
    action: string;
  }

  interface PeriodicSyncEvent extends ExtendableEvent {
    tag: string;
  }

  interface PushMessageData {
    json(): any;
    text(): string;
    blob(): Blob;
    arrayBuffer(): ArrayBuffer;
  }

  interface ServiceWorkerGlobalScope {
    skipWaiting(): Promise<void>;
    clients: ClientList & { claim(): Promise<void> };
    registration: ServiceWorkerRegistration;
    location: Location;
    addEventListener(type: 'install', listener: (event: ExtendableEvent) => void): void;
    addEventListener(type: 'activate', listener: (event: ExtendableEvent) => void): void;
    addEventListener(type: 'fetch', listener: (event: FetchEvent) => void): void;
    addEventListener(type: 'sync', listener: (event: SyncEvent) => void): void;
    addEventListener(type: 'push', listener: (event: PushEvent) => void): void;
    addEventListener(type: 'notificationclick', listener: (event: NotificationEvent) => void): void;
    addEventListener(type: 'periodicsync', listener: (event: PeriodicSyncEvent) => void): void;
    addEventListener(type: 'message', listener: (event: ExtendableMessageEvent) => void): void;
  }

  interface ClientList {
    matchAll(options?: ClientQueryOptions): Promise<Client[]>;
    openWindow(url: string): Promise<WindowClient>;
    claim(): Promise<void>; // Added claim method
  }

  interface Client {
    url: string;
    id: string;
    frameType: FrameType;
    postMessage(message: any, transfer?: Transferable[]): void;
    focus(): Promise<WindowClient>;
    navigate(url: string): Promise<WindowClient>;
  }

  interface WindowClient extends Client {
    focused: boolean;
    visibilityState: DocumentVisibilityState;
  }

  interface ClientQueryOptions {
    includeUncontrolled?: boolean;
    type?: ClientType;
  }

  type ClientType = 'window' | 'worker' | 'sharedworker' | 'all';
  type FrameType = 'top-level' | 'nested' | 'none';
  type DocumentVisibilityState = 'visible' | 'hidden';

  interface ServiceWorkerRegistration {
    showNotification(title: string, options?: NotificationOptions): Promise<void>;
  }

  interface NotificationOptions {
    body?: string;
    icon?: string;
    badge?: string;
    vibrate?: number[];
    data?: any;
    actions?: NotificationAction[];
    silent?: boolean;
    requireInteraction?: boolean;
    timestamp?: number;
  }

  interface NotificationAction {
    action: string;
    title: string;
    icon?: string;
  }
}

export {};
