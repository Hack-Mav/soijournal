<script lang="ts">
  import { onMount } from 'svelte';
  import { PasskeyService, type PasskeyCredential } from '$lib/passkey';
  
  let isLoading = false;
  let isRegistering = false;
  let registeredPasskeys: PasskeyCredential[] = [];
  let username = '';
  let displayName = '';
  let error = '';
  let success = '';

  onMount(async () => {
    await loadRegisteredPasskeys();
  });

  async function loadRegisteredPasskeys() {
    isLoading = true;
    error = '';
    
    try {
      registeredPasskeys = await PasskeyService.getRegisteredPasskeys();
    } catch (e) {
      error = `Error loading passkeys: ${e}`;
    } finally {
      isLoading = false;
    }
  }

  async function registerPasskey() {
    if (!username.trim() || !displayName.trim()) {
      error = 'Please fill in all fields';
      return;
    }

    isRegistering = true;
    error = '';
    success = '';

    try {
      const credential = await PasskeyService.registerPasskey({
        username: username.trim(),
        displayName: displayName.trim(),
      });

      registeredPasskeys.push(credential);
      
      // Clear form
      username = '';
      displayName = '';
      success = 'Passkey registered successfully!';
    } catch (e) {
      error = `Failed to register passkey: ${e}`;
    } finally {
      isRegistering = false;
    }
  }

  async function authenticateWithPasskey() {
    error = '';
    success = '';

    try {
      const result = await PasskeyService.authenticateWithPasskey();
      success = 'Authentication successful!';
      
      // Dispatch event for parent components
      window.dispatchEvent(new CustomEvent('passkey-authenticated', { 
        detail: result 
      }));
    } catch (e) {
      error = `Authentication failed: ${e}`;
    }
  }

  async function deletePasskey(passkey: PasskeyCredential) {
    if (!confirm(`Are you sure you want to delete the passkey for "${passkey.displayName}"?`)) {
      return;
    }

    try {
      await PasskeyService.deletePasskey(passkey.id);
      registeredPasskeys = registeredPasskeys.filter(p => p.id !== passkey.id);
      success = 'Passkey deleted successfully!';
    } catch (e) {
      error = `Failed to delete passkey: ${e}`;
    }
  }

  function formatDate(date: Date): string {
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(date);
  }
</script>

<div class="passkey-setup">
  <div class="bg-white rounded-lg shadow-md p-6 mb-6">
    <h2 class="text-xl font-semibold mb-4">Register New Passkey</h2>
    
    {#if error}
      <div class="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
        {error}
      </div>
    {/if}
    
    {#if success}
      <div class="bg-green-100 border border-green-400 text-green-700 px-4 py-3 rounded mb-4">
        {success}
      </div>
    {/if}

    <form on:submit|preventDefault={registerPasskey} class="space-y-4">
      <div>
        <label for="username" class="block text-sm font-medium text-gray-700 mb-1">
          Username
        </label>
        <input
          id="username"
          type="text"
          bind:value={username}
          placeholder="Enter your username"
          class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          required
        />
      </div>
      
      <div>
        <label for="displayName" class="block text-sm font-medium text-gray-700 mb-1">
          Display Name
        </label>
        <input
          id="displayName"
          type="text"
          bind:value={displayName}
          placeholder="Enter your display name"
          class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          required
        />
      </div>
      
      <button
        type="submit"
        disabled={isRegistering}
        class="w-full bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
      >
        {#if isRegistering}
          <span class="flex items-center justify-center">
            <svg class="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            Registering...
          </span>
        {:else}
          Register Passkey
        {/if}
      </button>
    </form>
  </div>

  <div class="bg-white rounded-lg shadow-md p-6">
    <div class="flex justify-between items-center mb-4">
      <h2 class="text-xl font-semibold">Registered Passkeys</h2>
      {#if registeredPasskeys.length > 0}
        <button
          on:click={authenticateWithPasskey}
          class="bg-green-600 text-white py-1 px-3 rounded-md hover:bg-green-700 transition-colors text-sm"
        >
          Test Authentication
        </button>
      {/if}
    </div>

    {#if isLoading}
      <div class="flex justify-center py-8">
        <svg class="animate-spin h-8 w-8 text-blue-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
        </svg>
      </div>
    {:else if registeredPasskeys.length === 0}
      <div class="text-center py-8 text-gray-500">
        <svg class="mx-auto h-12 w-12 text-gray-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z"></path>
        </svg>
        <p>No passkeys registered yet.</p>
        <p class="text-sm">Create your first passkey above.</p>
      </div>
    {:else}
      <div class="space-y-3">
        {#each registeredPasskeys as passkey (passkey.id)}
          <div class="border border-gray-200 rounded-lg p-4 hover:bg-gray-50 transition-colors">
            <div class="flex items-center justify-between">
              <div class="flex items-center space-x-3">
                <div class="flex-shrink-0">
                  <svg class="h-8 w-8 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 11c0 3.517-1.009 6.799-2.753 9.571m-3.44-2.04l.054-.09A13.916 13.916 0 008 11a4 4 0 118 0c0 1.017-.07 2.019-.203 3m-2.118 6.844A21.88 21.88 0 0015.171 17m3.839 1.132c.645-2.266.99-4.659.99-7.132A8 8 0 008 4.07M3 15.364c.64-1.319 1-2.8 1-4.364 0-1.457.39-2.823 1.07-4"></path>
                  </svg>
                </div>
                <div>
                  <h3 class="font-medium text-gray-900">{passkey.displayName}</h3>
                  <p class="text-sm text-gray-500">
                    Username: {passkey.username}<br>
                    Created: {formatDate(passkey.createdAt)}
                  </p>
                </div>
              </div>
              <button
                on:click={() => deletePasskey(passkey)}
                class="text-red-600 hover:text-red-800 p-2 rounded-md hover:bg-red-50 transition-colors"
                title="Delete passkey"
              >
                <svg class="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
                </svg>
              </button>
            </div>
          </div>
        {/each}
      </div>
    {/if}
  </div>
</div>

<style>
  .passkey-setup {
    max-width: 800px;
    margin: 0 auto;
    padding: 1rem;
  }
</style>
