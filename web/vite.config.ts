import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';
import WorkboxPlugin from 'workbox-webpack-plugin';

export default defineConfig({
	plugins: [sveltekit()],
	define: {
		global: 'globalThis'
	},
	server: {
		fs: {
			allow: ['..']
		}
	},
	build: {
		target: 'esnext'
	},
	optimizeDeps: {
		include: ['sql.js']
	}
});
