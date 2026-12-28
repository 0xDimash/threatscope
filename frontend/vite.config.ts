import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

const CHANGELOG_FILE = fileURLToPath(new URL('../CHANGELOG.md', import.meta.url));

/**
 * `import changelog from 'virtual:changelog'` gives the text of the repo-root CHANGELOG.md, so the
 * Settings dialog and the version number come from the same file people edit. When the file is not
 * reachable (the dev container mounts only `frontend/`) the module is an empty string and the app
 * falls back to the version in package.json.
 */
function changelog(): Plugin {
  const id = 'virtual:changelog';
  const resolved = `\0${id}`;
  return {
    name: 'threatscope-changelog',
    resolveId: (source) => (source === id ? resolved : null),
    load(source) {
      if (source !== resolved) return null;
      if (!existsSync(CHANGELOG_FILE)) return 'export default "";';
      this.addWatchFile(CHANGELOG_FILE);
      return `export default ${JSON.stringify(readFileSync(CHANGELOG_FILE, 'utf8'))};`;
    },
  };
}

// Vite 5.4.12+ rejects unknown Host headers, which blocks Cloudflare quick tunnels.
// Keep the allow-list to the tunnel domain rather than disabling the check.
export default defineConfig({
  plugins: [changelog()],
  build: {
    rollupOptions: {
      output: {
        // Keep Three in one lazy chunk shared by the Room and Building routes, never the shell entry.
        manualChunks(id) {
          if (/[\\/]node_modules[\\/]three[\\/]/.test(id)) return 'three';
          return undefined;
        },
      },
    },
  },
  server: {
    // listen on the LAN so a phone on the same Wi-Fi can open the app;
    // the API base mirrors the page host, so <lan-ip>:5173 talks to <lan-ip>:8000
    host: true,
    allowedHosts: ['.trycloudflare.com'],
  },
});
