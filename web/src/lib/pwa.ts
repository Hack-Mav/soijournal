import { writable } from 'svelte/store';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

export interface PWAInstallState {
  isInstallable: boolean;
  isInstalled: boolean;
  installPrompt: BeforeInstallPromptEvent | null;
  isIOS: boolean;
  isStandalone: boolean;
}

function createPWAStore() {
  const { subscribe, set, update } = writable<PWAInstallState>({
    isInstallable: false,
    isInstalled: false,
    installPrompt: null,
    isIOS: false,
    isStandalone: false
  });

  // Check if already installed
  const checkInstalled = () => {
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches;
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    const navigatorStandalone = ('standalone' in window.navigator) && (window.navigator as any).standalone;
    
    update(state => ({
      ...state,
      isInstalled: isStandalone || navigatorStandalone,
      isIOS,
      isStandalone
    }));
  };

  // Listen for beforeinstallprompt event
  const handleBeforeInstallPrompt = (e: Event) => {
    e.preventDefault();
    const promptEvent = e as BeforeInstallPromptEvent;
    
    update(state => ({
      ...state,
      isInstallable: true,
      installPrompt: promptEvent
    }));
  };

  // Listen for appinstalled event
  const handleAppInstalled = () => {
    update(state => ({
      ...state,
      isInstallable: false,
      isInstalled: true,
      installPrompt: null
    }));
  };

  // Install the PWA
  const install = async (): Promise<boolean> => {
    let currentState: PWAInstallState;
    const unsubscribe = subscribe(state => {
      currentState = state;
    });
    
    if (!currentState?.installPrompt) {
      unsubscribe();
      return false;
    }

    try {
      await currentState.installPrompt.prompt();
      const choiceResult = await currentState.installPrompt.userChoice;
      
      if (choiceResult.outcome === 'accepted') {
        update(state => ({
          ...state,
          isInstallable: false,
          isInstalled: true,
          installPrompt: null
        }));
        unsubscribe();
        return true;
      }
      
      unsubscribe();
      return false;
    } catch (error) {
      console.error('PWA installation failed:', error);
      unsubscribe();
      return false;
    }
  };

  // Show iOS installation instructions
  const getIOSInstallInstructions = () => {
    return {
      step1: 'Tap the Share button',
      step2: 'Scroll down and tap "Add to Home Screen"',
      step3: 'Tap "Add" to confirm'
    };
  };

  // Initialize PWA detection
  const init = () => {
    checkInstalled();
    
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    
    // Check display mode changes
    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    mediaQuery.addEventListener('change', checkInstalled);
  };

  return {
    subscribe,
    install,
    getIOSInstallInstructions,
    init,
    checkInstalled
  };
}

export const pwaStore = createPWAStore();
