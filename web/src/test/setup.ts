// Test setup for Vitest
// Note: This will work once npm dependencies are installed

import { vi } from 'vitest';

// Mock Web APIs that aren't available in test environment
Object.defineProperty(global, 'crypto', {
	value: {
		randomUUID: () => 'test-uuid-' + Math.random().toString(36).substr(2, 9),
		getRandomValues: (arr: Uint8Array) => {
			for (let i = 0; i < arr.length; i++) {
				arr[i] = Math.floor(Math.random() * 256);
			}
			return arr;
		}
	},
	writable: true
});

// Mock IndexedDB
const mockDB = {
	transaction: vi.fn(() => ({
		objectStore: vi.fn(() => ({
			add: vi.fn(),
			get: vi.fn(),
			put: vi.fn(),
			delete: vi.fn(),
			getAll: vi.fn()
		}))
	}))
};

global.indexedDB = {
	open: vi.fn(() => ({
		onerror: vi.fn(),
		onsuccess: vi.fn(),
		result: mockDB
	}))
} as any;

// Mock localStorage
const localStorageMock = {
	getItem: vi.fn(),
	setItem: vi.fn(),
	removeItem: vi.fn(),
	clear: vi.fn(),
	length: 0,
	key: vi.fn()
};

Object.defineProperty(window, 'localStorage', {
	value: localStorageMock
});

// Mock fetch
Object.defineProperty(global, 'fetch', {
	value: vi.fn(),
	writable: true
});

// Mock Web Crypto API for encryption tests
Object.defineProperty(global.crypto, 'subtle', {
	value: {
		encrypt: vi.fn(),
		decrypt: vi.fn(),
		digest: vi.fn(),
		generateKey: vi.fn(),
		deriveKey: vi.fn(),
		importKey: vi.fn(),
		exportKey: vi.fn()
	},
	writable: true
});

// Mock SQL.js
vi.mock('sql.js', () => ({
	default: vi.fn(() => ({
		Database: vi.fn(() => ({
			run: vi.fn(),
			prepare: vi.fn(() => ({
				run: vi.fn(),
				get: vi.fn(),
				all: vi.fn(),
				free: vi.fn()
			})),
			export: vi.fn(() => new ArrayBuffer(0)),
			close: vi.fn()
		}))
	}))
}));
