<script>
	import { onMount } from 'svelte';
	import { browser } from '$app/environment';
	
	let mounted = false;
	
	onMount(() => {
		mounted = true;
	});
</script>

{#if browser && mounted}
	<slot />
{/if}
