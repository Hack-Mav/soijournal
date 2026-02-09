<script>
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { writable } from 'svelte/store';

  // Removed unused children export - using slot instead

  let isMobileMenuOpen = false;
  let isMobile = false;
  let screenWidth = 0;

  // Breakpoints
  const MOBILE_BREAKPOINT = 768;
  const TABLET_BREAKPOINT = 1024;

  onMount(() => {
    const checkScreenSize = () => {
      screenWidth = window.innerWidth;
      isMobile = screenWidth < MOBILE_BREAKPOINT;
      if (!isMobile) {
        isMobileMenuOpen = false;
      }
    };

    checkScreenSize();
    window.addEventListener('resize', checkScreenSize);
    
    return () => window.removeEventListener('resize', checkScreenSize);
  });

  function toggleMobileMenu() {
    isMobileMenuOpen = !isMobileMenuOpen;
  }

  function closeMobileMenu() {
    isMobileMenuOpen = false;
  }

  // Navigation items
  const navItems = [
    { href: '/', label: 'Journal', icon: 'book' },
    { href: '/moods', label: 'Moods', icon: 'heart' },
    { href: '/search', label: 'Search', icon: 'search' },
    { href: '/settings', label: 'Settings', icon: 'cog' }
  ];

  function getIcon(iconName) {
    const icons = {
      book: '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"></path>',
      heart: '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"></path>',
      search: '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path>',
      cog: '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path>'
    };
    return icons[iconName] || '';
  }

  $: currentPath = $page.url.pathname;
</script>

<!-- Mobile Header -->
{#if isMobile}
<header class="sticky top-0 z-30 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
  <div class="flex items-center justify-between px-4 py-3">
    <div class="flex items-center space-x-3">
    <button
        type="button"
        onclick={toggleMobileMenu}
        onkeydown={(e) => e.key === 'Enter' && toggleMobileMenu()}
        class="p-2 rounded-lg text-gray-600 hover:text-gray-900 hover:bg-gray-100 dark:text-gray-400 dark:hover:text-white dark:hover:bg-gray-700 transition-colors"
        aria-label="Toggle menu"
      >
        <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          {#if isMobileMenuOpen}
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
          {:else}
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16"></path>
          {/if}
        </svg>
      </button>
      <h1 class="text-lg font-semibold text-gray-900 dark:text-white">SolJournal</h1>
    </div>
    
    <div class="flex items-center space-x-2">
      <!-- Search button for mobile -->
      <button
        class="p-2 rounded-lg text-gray-600 hover:text-gray-900 hover:bg-gray-100 dark:text-gray-400 dark:hover:text-white dark:hover:bg-gray-700 transition-colors"
        aria-label="Search"
      >
        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          {@html getIcon('search')}
        </svg>
      </button>
    </div>
  </div>
</header>

<!-- Mobile Navigation Overlay -->
{#if isMobileMenuOpen}
  <div class="fixed inset-0 z-40 bg-black bg-opacity-50" onclick={closeMobileMenu} onkeydown={(e) => e.key === 'Escape' && closeMobileMenu()} role="dialog" aria-modal="true" tabindex="0">
    <div class="absolute left-0 top-0 h-full w-64 bg-white dark:bg-gray-800 shadow-xl" role="navigation" aria-label="Main navigation">
      <div class="p-4 border-b border-gray-200 dark:border-gray-700">
        <h2 class="text-lg font-semibold text-gray-900 dark:text-white">Navigation</h2>
      </div>
      <ul class="py-2">
        {#each navItems as item}
          <li>
            <a
              href={item.href}
              class="flex items-center space-x-3 px-4 py-3 text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700 transition-colors"
              class:bg-gray-100={currentPath === item.href}
              class:dark:bg-gray-700={currentPath === item.href}
              onclick={closeMobileMenu}
            >
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                {@html getIcon(item.icon)}
              </svg>
              <span class="font-medium">{item.label}</span>
            </a>
          </li>
        {/each}
      </ul>
    </div>
  </div>
{/if}
{/if}

<!-- Desktop Sidebar -->
{#if !isMobile}
<aside class="fixed left-0 top-0 h-full w-64 bg-white dark:bg-gray-800 border-r border-gray-200 dark:border-gray-700 z-20 hidden md:block">
  <div class="flex flex-col h-full">
    <!-- Logo -->
    <div class="p-6 border-b border-gray-200 dark:border-gray-700">
      <h1 class="text-xl font-bold text-gray-900 dark:text-white">SolJournal</h1>
      <p class="text-sm text-gray-600 dark:text-gray-400 mt-1">Private Journaling</p>
    </div>
    
    <!-- Navigation -->
    <nav class="flex-1 p-4">
      <ul class="space-y-1">
        {#each navItems as item}
          <li>
            <a
              href={item.href}
              class="flex items-center space-x-3 px-3 py-2 rounded-lg text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700 transition-colors"
              class:bg-gray-100={currentPath === item.href}
              class:dark:bg-gray-700={currentPath === item.href}
            >
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                {@html getIcon(item.icon)}
              </svg>
              <span class="font-medium">{item.label}</span>
            </a>
          </li>
        {/each}
      </ul>
    </nav>
    
    <!-- Footer -->
    <div class="p-4 border-t border-gray-200 dark:border-gray-700">
      <div class="text-xs text-gray-500 dark:text-gray-400">
        <p>Version 1.0.0</p>
        <p class="mt-1">© 2024 SolJournal</p>
      </div>
    </div>
  </div>
</aside>
{/if}

<!-- Main Content Area -->
<main 
  class="{isMobile ? '' : 'md:ml-64'} min-h-screen transition-all duration-200"
>
  <!-- Desktop Header -->
  {#if !isMobile}
  <header class="sticky top-0 z-10 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 hidden md:block">
    <div class="flex items-center justify-between px-6 py-4">
      <div class="flex items-center space-x-4">
        <!-- Breadcrumb or page title -->
        <h2 class="text-lg font-semibold text-gray-900 dark:text-white capitalize">
          {currentPath === '/' ? 'Journal' : currentPath.slice(1)}
        </h2>
      </div>
      
      <div class="flex items-center space-x-3">
        <!-- Search bar for desktop -->
        <div class="relative">
          <input
            type="text"
            placeholder="Search entries..."
            class="w-64 pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent dark:bg-gray-700 dark:border-gray-600 dark:text-white"
          />
          <svg class="absolute left-3 top-2.5 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            {@html getIcon('search')}
          </svg>
        </div>
        
        <!-- Quick actions -->
        <button class="btn btn-primary">
          New Entry
        </button>
      </div>
    </div>
  </header>
  {/if}
  
  <!-- Page content -->
  <div class="{isMobile ? 'p-4' : 'p-6'}">
    <slot></slot>
  </div>
</main>

<style>
  /* Responsive adjustments */
  @media (max-width: 767px) {
    main {
      margin-left: 0 !important;
    }
  }
  
  @media (min-width: 768px) and (max-width: 1023px) {
    aside {
      width: 5rem !important;
    }
    
    aside .text-xs,
    aside span:not(.sr-only),
    aside h1,
    aside p {
      display: none;
    }
    
    main {
      margin-left: 5rem !important;
    }
  }
</style>
