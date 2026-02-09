import { writable } from 'svelte/store';

export interface KeyboardShortcut {
  key: string;
  modifiers?: ('ctrl' | 'alt' | 'shift' | 'meta')[];
  action: () => void;
  description: string;
  category: 'navigation' | 'editing' | 'search' | 'general';
  enabled?: boolean;
}

export interface NavigationState {
  focusedElement: HTMLElement | null;
  focusableElements: HTMLElement[];
  currentIndex: number;
  isKeyboardUser: boolean;
  shortcuts: Map<string, KeyboardShortcut>;
}

function createKeyboardNavigation() {
  const { subscribe, set, update } = writable<NavigationState>({
    focusedElement: null,
    focusableElements: [],
    currentIndex: -1,
    isKeyboardUser: false,
    shortcuts: new Map()
  });

  let shortcuts: KeyboardShortcut[] = [];

  // Default keyboard shortcuts
  const defaultShortcuts: KeyboardShortcut[] = [
    // Navigation shortcuts
    {
      key: 'g',
      modifiers: ['shift'],
      action: () => navigateTo('/'),
      description: 'Go to Journal',
      category: 'navigation'
    },
    {
      key: 'm',
      modifiers: ['shift'],
      action: () => navigateTo('/moods'),
      description: 'Go to Moods',
      category: 'navigation'
    },
    {
      key: 's',
      modifiers: ['shift'],
      action: () => navigateTo('/search'),
      description: 'Go to Search',
      category: 'navigation'
    },
    {
      key: ',',
      modifiers: ['shift'],
      action: () => navigateTo('/settings'),
      description: 'Go to Settings',
      category: 'navigation'
    },
    
    // Editing shortcuts
    {
      key: 'n',
      modifiers: ['ctrl'],
      action: () => createNewEntry(),
      description: 'New Entry',
      category: 'editing'
    },
    {
      key: 's',
      modifiers: ['ctrl'],
      action: () => saveCurrentEntry(),
      description: 'Save Entry',
      category: 'editing'
    },
    {
      key: 'b',
      modifiers: ['ctrl'],
      action: () => toggleBold(),
      description: 'Bold Text',
      category: 'editing'
    },
    {
      key: 'i',
      modifiers: ['ctrl'],
      action: () => toggleItalic(),
      description: 'Italic Text',
      category: 'editing'
    },
    
    // Search shortcuts
    {
      key: '/',
      action: () => focusSearch(),
      description: 'Focus Search',
      category: 'search'
    },
    {
      key: 'Escape',
      action: () => clearSearch(),
      description: 'Clear Search',
      category: 'search'
    },
    
    // General shortcuts
    {
      key: 'h',
      modifiers: ['shift'],
      action: () => toggleHelp(),
      description: 'Show Keyboard Shortcuts',
      category: 'general'
    },
    {
      key: 'k',
      modifiers: ['meta'],
      action: () => showCommandPalette(),
      description: 'Command Palette',
      category: 'general'
    },
    {
      key: 'd',
      modifiers: ['meta'],
      action: () => toggleDarkMode(),
      description: 'Toggle Dark Mode',
      category: 'general'
    }
  ];

  // Initialize keyboard navigation
  const init = () => {
    shortcuts = [...defaultShortcuts];
    setupEventListeners();
    updateFocusableElements();
  };

  // Setup event listeners
  const setupEventListeners = () => {
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);
  };

  // Handle keyboard events
  const handleKeyDown = (event: KeyboardEvent) => {
    // Mark user as keyboard user
    update(state => ({ ...state, isKeyboardUser: true }));

    // Find matching shortcut
    const matchingShortcut = findMatchingShortcut(event);
    
    if (matchingShortcut && matchingShortcut.enabled !== false) {
      event.preventDefault();
      matchingShortcut.action();
      return;
    }

    // Handle tab navigation
    if (event.key === 'Tab') {
      handleTabNavigation(event);
    }

    // Handle arrow key navigation
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
      handleArrowNavigation(event);
    }

    // Handle escape key
    if (event.key === 'Escape') {
      handleEscapeKey(event);
    }
  };

  // Handle mouse events (for keyboard user detection)
  const handleMouseDown = () => {
    update(state => ({ ...state, isKeyboardUser: false }));
  };

  // Handle focus events
  const handleFocusIn = (event: FocusEvent) => {
    update(state => ({
      ...state,
      focusedElement: event.target as HTMLElement
    }));
  };

  const handleFocusOut = (event: FocusEvent) => {
    update(state => ({
      ...state,
      focusedElement: null
    }));
  };

  // Find matching keyboard shortcut
  const findMatchingShortcut = (event: KeyboardEvent): KeyboardShortcut | null => {
    return shortcuts.find(shortcut => {
      // Skip shortcuts with undefined or invalid keys
      if (!shortcut || typeof shortcut.key !== 'string' || shortcut.key.trim() === '') {
        return false;
      }
      
      if (shortcut.key.toLowerCase() !== event.key.toLowerCase()) {
        return false;
      }

      if (shortcut.modifiers) {
        const hasCtrl = shortcut.modifiers.includes('ctrl') === event.ctrlKey;
        const hasAlt = shortcut.modifiers.includes('alt') === event.altKey;
        const hasShift = shortcut.modifiers.includes('shift') === event.shiftKey;
        const hasMeta = shortcut.modifiers.includes('meta') === event.metaKey;

        return hasCtrl && hasAlt && hasShift && hasMeta;
      }

      return !event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey;
    }) || null;
  };

  // Handle tab navigation
  const handleTabNavigation = (event: KeyboardEvent) => {
    const focusableElements = getFocusableElements();
    const currentIndex = focusableElements.indexOf(document.activeElement as HTMLElement);
    
    let nextIndex;
    if (event.shiftKey) {
      nextIndex = currentIndex <= 0 ? focusableElements.length - 1 : currentIndex - 1;
    } else {
      nextIndex = currentIndex >= focusableElements.length - 1 ? 0 : currentIndex + 1;
    }

    event.preventDefault();
    focusableElements[nextIndex]?.focus();
    
    update(state => ({
      ...state,
      focusableElements,
      currentIndex: nextIndex
    }));
  };

  // Handle arrow key navigation
  const handleArrowNavigation = (event: KeyboardEvent) => {
    const activeElement = document.activeElement as HTMLElement;
    
    // Check if we're in a list or grid
    const container = activeElement?.closest('[role="list"], [role="grid"], .navigation-list');
    if (container) {
      const items = Array.from(container.querySelectorAll('[role="listitem"], [role="gridcell"], .navigation-item')) as HTMLElement[];
      const currentIndex = items.indexOf(activeElement);
      
      let nextIndex = currentIndex;
      
      switch (event.key) {
        case 'ArrowDown':
        case 'ArrowRight':
          nextIndex = Math.min(currentIndex + 1, items.length - 1);
          break;
        case 'ArrowUp':
        case 'ArrowLeft':
          nextIndex = Math.max(currentIndex - 1, 0);
          break;
      }
      
      if (nextIndex !== currentIndex) {
        event.preventDefault();
        items[nextIndex]?.focus();
      }
    }
  };

  // Handle escape key
  const handleEscapeKey = (event: KeyboardEvent) => {
    // Close modals, dropdowns, etc.
    const modal = document.querySelector('.modal[open], .modal:not([hidden])');
    if (modal) {
      (modal as HTMLElement).dispatchEvent(new Event('close'));
      return;
    }

    const dropdown = document.querySelector('.dropdown.show, .dropdown[aria-expanded="true"]');
    if (dropdown) {
      (dropdown as HTMLElement).dispatchEvent(new Event('close'));
      return;
    }

    // Clear search
    const searchInput = document.querySelector('input[type="search"]') as HTMLInputElement;
    if (searchInput && searchInput.value) {
      searchInput.value = '';
      searchInput.dispatchEvent(new Event('input'));
      return;
    }
  };

  // Get focusable elements
  const getFocusableElements = (): HTMLElement[] => {
    const selector = [
      'a[href]',
      'button:not([disabled])',
      'input:not([disabled])',
      'select:not([disabled])',
      'textarea:not([disabled])',
      '[tabindex]:not([tabindex="-1"])',
      '[contenteditable="true"]'
    ].join(', ');

    return Array.from(document.querySelectorAll(selector)) as HTMLElement[];
  };

  // Update focusable elements list
  const updateFocusableElements = () => {
    const elements = getFocusableElements();
    update(state => ({
      ...state,
      focusableElements: elements
    }));
  };

  // Navigation functions
  const navigateTo = (path: string) => {
    window.location.href = path;
  };

  const createNewEntry = () => {
    // Dispatch custom event for new entry creation
    document.dispatchEvent(new CustomEvent('create-new-entry'));
  };

  const saveCurrentEntry = () => {
    // Dispatch custom event for save
    document.dispatchEvent(new CustomEvent('save-entry'));
  };

  const toggleBold = () => {
    document.execCommand('bold');
  };

  const toggleItalic = () => {
    document.execCommand('italic');
  };

  const focusSearch = () => {
    const searchInput = document.querySelector('input[type="search"]') as HTMLInputElement;
    searchInput?.focus();
  };

  const clearSearch = () => {
    const searchInput = document.querySelector('input[type="search"]') as HTMLInputElement;
    if (searchInput) {
      searchInput.value = '';
      searchInput.dispatchEvent(new Event('input'));
    }
  };

  const toggleHelp = () => {
    // Dispatch custom event to show help
    document.dispatchEvent(new CustomEvent('toggle-keyboard-help'));
  };

  const showCommandPalette = () => {
    // Dispatch custom event to show command palette
    document.dispatchEvent(new CustomEvent('show-command-palette'));
  };

  const toggleDarkMode = () => {
    document.documentElement.classList.toggle('dark');
  };

  // Add custom shortcut
  const addShortcut = (shortcut: KeyboardShortcut) => {
    // Validate shortcut before adding
    if (!shortcut || typeof shortcut.key !== 'string' || shortcut.key.trim() === '') {
      console.warn('Invalid shortcut: key is required and must be a non-empty string', shortcut);
      return;
    }
    
    shortcuts.push(shortcut);
    update(state => {
      const newShortcuts = new Map(state.shortcuts);
      newShortcuts.set(shortcut.key + (shortcut.modifiers?.join('-') || ''), shortcut);
      return { ...state, shortcuts: newShortcuts };
    });
  };

  // Remove shortcut
  const removeShortcut = (key: string, modifiers?: string[]) => {
    shortcuts = shortcuts.filter(s => 
      !(s.key === key && JSON.stringify(s.modifiers) === JSON.stringify(modifiers))
    );
    
    update(state => {
      const newShortcuts = new Map(state.shortcuts);
      newShortcuts.delete(key + (modifiers?.join('-') || ''));
      return { ...state, shortcuts: newShortcuts };
    });
  };

  // Get shortcuts by category
  const getShortcutsByCategory = (category: KeyboardShortcut['category']) => {
    return shortcuts.filter(s => s.category === category);
  };

  // Get all shortcuts
  const getAllShortcuts = () => {
    return shortcuts;
  };

  // Focus first focusable element
  const focusFirstElement = () => {
    const elements = getFocusableElements();
    if (elements.length > 0) {
      elements[0].focus();
      update(state => ({
        ...state,
        currentIndex: 0,
        focusableElements: elements
      }));
    }
  };

  // Focus last focusable element
  const focusLastElement = () => {
    const elements = getFocusableElements();
    if (elements.length > 0) {
      elements[elements.length - 1].focus();
      update(state => ({
        ...state,
        currentIndex: elements.length - 1,
        focusableElements: elements
      }));
    }
  };

  return {
    subscribe,
    init,
    addShortcut,
    removeShortcut,
    getShortcutsByCategory,
    getAllShortcuts,
    updateFocusableElements,
    focusFirstElement,
    focusLastElement
  };
}

export const keyboardNavigation = createKeyboardNavigation();
