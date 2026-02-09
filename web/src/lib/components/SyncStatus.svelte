<script>
	import { onMount } from 'svelte';
	import { getSyncEngine } from '$lib/sync';
	import { WebRTCManager } from '$lib/p2p/webrtc_manager';
	import { DeviceDiscovery } from '$lib/p2p/device_discovery';
	import { SyncQueue } from '$lib/p2p/sync_queue';
	import { SecureTransmission } from '$lib/p2p/secure_transmission';

	export let className = '';

	let syncEngine = getSyncEngine();
	let webrtcManager;
	let deviceDiscovery;
	let syncQueue;
	let secureTransmission;
	
	let syncState = {
		isConnected: false,
		isSyncing: false,
		pendingOperations: 0,
		conflictedOperations: 0
	};
	let peers = [];
	let discoveredDevices = [];
	let syncStats = {
		totalOperations: 0,
		uniqueDevices: 0,
		averageOperationsPerDevice: 0,
		syncAge: 0
	};
	let queueStats = {
		totalItems: 0,
		processingItems: 0,
		failedItems: 0,
		successRate: 1,
		averageRetryCount: 0,
		oldestItemAge: 0
	};
	let transmissionStats = {
		totalKeys: 0,
		activeKeyId: '',
		peerCount: 0,
		expiredKeys: 0
	};
	let showAdvanced = false;

	onMount(async () => {
		await syncEngine.initialize();
		
		// Initialize P2P components
		const deviceId = syncEngine.getDeviceId();
		webrtcManager = WebRTCManager.getInstance(deviceId);
		deviceDiscovery = DeviceDiscovery.getInstance(webrtcManager);
		secureTransmission = SecureTransmission.getInstance();
		syncQueue = SyncQueue.getInstance(webrtcManager, secureTransmission);
		
		// Start device discovery
		deviceDiscovery.startDiscovery();
		
		// Set up event listeners
		syncEngine.on('state:updated', (state) => {
			syncState = state;
		});

		// P2P event listeners
		webrtcManager.on('peer:connected', () => updateStats());
		webrtcManager.on('peer:disconnected', () => updateStats());
		deviceDiscovery.on('device:discovered', () => updateStats());
		syncQueue.on('item:enqueued', () => updateStats());
		syncQueue.on('item:dequeued', () => updateStats());

		// Update state periodically
		const updateInterval = setInterval(() => {
			updateStats();
		}, 1000);

		return () => clearInterval(updateInterval);
	});

	function updateStats() {
		syncState = syncEngine.getSyncState();
		peers = syncEngine.getPeers();
		syncStats = syncEngine.getSyncStatistics();
		discoveredDevices = deviceDiscovery.getDiscoveredDevices();
		queueStats = syncQueue.getStats();
		transmissionStats = secureTransmission.getTransmissionStats();
	}

	async function syncWithPeer(peerId) {
		try {
			await syncEngine.syncWithPeer(peerId);
		} catch (error) {
			console.error('Sync failed:', error);
		}
	}

	async function connectToDevice(deviceId) {
		try {
			const signalData = await deviceDiscovery.connectToDevice(deviceId);
			console.log('Connection initiated with signal data:', signalData);
		} catch (error) {
			console.error('Connection failed:', error);
		}
	}

	async function retryFailedItems() {
		try {
			const retriedCount = syncQueue.retryFailedItems();
			console.log(`Retried ${retriedCount} failed items`);
		} catch (error) {
			console.error('Retry failed:', error);
		}
	}

	function getConnectionStatusColor(): string {
		const connectedPeers = webrtcManager.getConnectedPeers().length;
		if (connectedPeers > 0) return 'text-green-600';
		if (discoveredDevices.length > 0) return 'text-yellow-600';
		return 'text-gray-600';
	}

	function getConnectionStatusText(): string {
		const connectedPeers = webrtcManager.getConnectedPeers().length;
		if (connectedPeers > 0) return `${connectedPeers} connected`;
		if (discoveredDevices.length > 0) return `${discoveredDevices.length} discovered`;
		return 'No devices found';
	}

	function formatSyncAge(age: number): string {
		if (age === 0) return 'Never';
		const minutes = Math.floor(age / (1000 * 60));
		const hours = Math.floor(minutes / 60);
		const days = Math.floor(hours / 24);

		if (days > 0) return `${days} day${days > 1 ? 's' : ''} ago`;
		if (hours > 0) return `${hours} hour${hours > 1 ? 's' : ''} ago`;
		return `${minutes} minute${minutes > 1 ? 's' : ''} ago`;
	}

	function getSyncStatusColor(): string {
		if (syncState.isSyncing) return 'text-yellow-600';
		if (syncState.conflictedOperations > 0) return 'text-red-600';
		if (syncState.pendingOperations > 0) return 'text-orange-600';
		if (syncState.isConnected) return 'text-green-600';
		return 'text-gray-600';
	}

	function getSyncStatusText(): string {
		if (syncState.isSyncing) return 'Syncing...';
		if (syncState.conflictedOperations > 0) return `${syncState.conflictedOperations} conflicts`;
		if (syncState.pendingOperations > 0) return `${syncState.pendingOperations} pending`;
		if (syncState.isConnected) return 'Connected';
		return 'Offline';
	}
</script>

<div class={className}>
	<div class="bg-white rounded-lg shadow-md p-4">
		<h3 class="text-lg font-semibold mb-4">Sync Status</h3>
		
		<!-- P2P Connection Status -->
		<div class="flex items-center justify-between mb-4">
			<span class="text-sm font-medium">P2P Connection:</span>
			<span class={`text-sm font-semibold ${getConnectionStatusColor()}`}>
				{getConnectionStatusText()}
			</span>
		</div>

		<!-- Sync Status -->
		<div class="flex items-center justify-between mb-4">
			<span class="text-sm font-medium">Sync Status:</span>
			<span class={`text-sm font-semibold ${getSyncStatusColor()}`}>
				{getSyncStatusText()}
			</span>
		</div>

		<!-- Device Info -->
		<div class="mb-4">
			<span class="text-sm font-medium">Device ID:</span>
			<span class="text-xs text-gray-600 ml-2 font-mono">
				{syncEngine.getDeviceId()}
			</span>
		</div>

		<!-- P2P Statistics -->
		<div class="grid grid-cols-3 gap-2 mb-4">
			<div class="text-center">
				<div class="text-lg font-bold text-blue-600">{webrtcManager.getConnectedPeers().length}</div>
				<div class="text-xs text-gray-600">Connected</div>
			</div>
			<div class="text-center">
				<div class="text-lg font-bold text-green-600">{discoveredDevices.length}</div>
				<div class="text-xs text-gray-600">Discovered</div>
			</div>
			<div class="text-center">
				<div class="text-lg font-bold text-orange-600">{queueStats.totalItems}</div>
				<div class="text-xs text-gray-600">Queued</div>
			</div>
		</div>

		<!-- Sync Statistics -->
		<div class="grid grid-cols-2 gap-4 mb-4">
			<div class="text-center">
				<div class="text-2xl font-bold text-blue-600">{syncStats.totalOperations}</div>
				<div class="text-xs text-gray-600">Total Operations</div>
			</div>
			<div class="text-center">
				<div class="text-2xl font-bold text-green-600">{syncStats.uniqueDevices}</div>
				<div class="text-xs text-gray-600">Sync Devices</div>
			</div>
		</div>

		<!-- Last Sync -->
		<div class="mb-4">
			<span class="text-sm font-medium">Last Sync:</span>
			<span class="text-sm text-gray-600 ml-2">
				{formatSyncAge(syncStats.syncAge)}
			</span>
		</div>

		<!-- Discovered Devices -->
		{#if discoveredDevices.length > 0}
			<div class="mb-4">
				<h4 class="text-sm font-semibold mb-2">Discovered Devices:</h4>
				<div class="space-y-2 max-h-32 overflow-y-auto">
					{#each discoveredDevices as device}
						<div class="flex items-center justify-between p-2 bg-gray-50 rounded">
							<div>
								<span class="text-sm font-medium">{device.name}</span>
								<span class="text-xs text-gray-500 ml-2 font-mono">
									{device.id.slice(0, 8)}...
								</span>
								<div class={`w-2 h-2 rounded-full inline-block ml-2 ${device.isOnline ? 'bg-green-500' : 'bg-gray-400'}`}></div>
							</div>
							<button
								onclick={() => connectToDevice(device.id)}
								disabled={webrtcManager.getConnectionStatus(device.id) === 'connected'}
								class="px-2 py-1 text-xs bg-blue-500 text-white rounded hover:bg-blue-600 disabled:bg-gray-300 disabled:cursor-not-allowed"
							>
								{webrtcManager.getConnectionStatus(device.id) === 'connected' ? 'Connected' : 'Connect'}
							</button>
						</div>
					{/each}
				</div>
			</div>
		{/if}

		<!-- Connected Peers -->
		{#if peers.length > 0}
			<div class="mb-4">
				<h4 class="text-sm font-semibold mb-2">Sync Peers:</h4>
				<div class="space-y-2">
					{#each peers as peer}
						<div class="flex items-center justify-between p-2 bg-gray-50 rounded">
							<div>
								<span class="text-sm font-medium">{peer.name}</span>
								<span class="text-xs text-gray-500 ml-2 font-mono">
									{peer.id.slice(0, 8)}...
								</span>
							</div>
							<div class="flex items-center space-x-2">
								<div class={`w-2 h-2 rounded-full ${peer.isConnected ? 'bg-green-500' : 'bg-gray-400'}`}></div>
								<button
									onclick={() => syncWithPeer(peer.id)}
									disabled={!peer.isConnected || syncState.isSyncing}
									class="px-2 py-1 text-xs bg-blue-500 text-white rounded hover:bg-blue-600 disabled:bg-gray-300 disabled:cursor-not-allowed"
								>
									{syncState.isSyncing ? 'Syncing...' : 'Sync'}
								</button>
							</div>
						</div>
					{/each}
				</div>
			</div>
		{/if}

		<!-- Advanced Toggle -->
		<button
			onclick={() => showAdvanced = !showAdvanced}
			class="w-full px-3 py-2 text-sm bg-gray-100 text-gray-700 rounded hover:bg-gray-200 mb-4"
		>
			{showAdvanced ? 'Hide' : 'Show'} Advanced
		</button>

		<!-- Advanced Information -->
		{#if showAdvanced}
			<div class="border-t pt-4 space-y-3">
				<!-- Queue Status -->
				<div class="bg-gray-50 p-3 rounded">
					<h5 class="text-sm font-semibold mb-2">Sync Queue</h5>
					<div class="grid grid-cols-2 gap-2 text-xs">
						<div>Processing: {queueStats.processingItems}</div>
						<div>Failed: {queueStats.failedItems}</div>
						<div>Success Rate: {(queueStats.successRate * 100).toFixed(1)}%</div>
						<div>Avg Retries: {queueStats.averageRetryCount.toFixed(1)}</div>
					</div>
					{#if queueStats.failedItems > 0}
						<button
							onclick={retryFailedItems}
							class="mt-2 px-2 py-1 text-xs bg-orange-500 text-white rounded hover:bg-orange-600"
						>
							Retry Failed
						</button>
					{/if}
				</div>

				<!-- Encryption Status -->
				<div class="bg-gray-50 p-3 rounded">
					<h5 class="text-sm font-semibold mb-2">Encryption</h5>
					<div class="grid grid-cols-2 gap-2 text-xs">
						<div>Active Keys: {transmissionStats.totalKeys}</div>
						<div>Peer Keys: {transmissionStats.peerCount}</div>
						<div>Expired Keys: {transmissionStats.expiredKeys}</div>
						<div>Key ID: {transmissionStats.activeKeyId.slice(0, 8)}...</div>
					</div>
				</div>
			</div>
		{/if}

		<!-- Actions -->
		<div class="flex space-x-2">
			<button
				onclick={() => syncEngine.clearSyncData()}
				class="px-3 py-1 text-sm bg-red-500 text-white rounded hover:bg-red-600"
			>
				Clear Sync Data
			</button>
			<button
				onclick={() => console.log(syncEngine.exportSyncData())}
				class="px-3 py-1 text-sm bg-gray-500 text-white rounded hover:bg-gray-600"
			>
				Export Data
			</button>
		</div>
	</div>
</div>
