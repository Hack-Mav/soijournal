import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	// Consult https://kit.svelte.dev/docs/integrations#preprocessors
	// for more information about preprocessors
	preprocess: vitePreprocess(),

	kit: {
		// adapter-static creates a static build suitable for PWA deployment
		adapter: adapter({
			pages: 'build',
			assets: 'build',
			fallback: 'index.html',
			precompress: false,
			strict: false
		}),
		
		// Enable PWA features
		paths: {
			base: process.env.NODE_ENV === 'production' ? '/soljournal' : ''
		},
		
		// Completely disable SSR
		version: {
			pollInterval: 5000
		}
	}
};

export default config;
