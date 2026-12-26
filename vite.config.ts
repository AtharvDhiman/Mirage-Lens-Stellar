import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
export default defineConfig({
  base: '/Mirage-Lens-Stellar/',
  plugins: [react()],
  server: {
    fs: { deny: ['.env', '.env.*', '**/.git/**', '**/.local/**', '**/*.secret', '**/*.{crt,pem}'] },
  },
  build: {
    chunkSizeWarningLimit: 2000,
    // Reuse one cached UI runtime across routes instead of a request per shared icon.
    rolldownOptions: {
      output: {
        codeSplitting: {
          includeDependenciesRecursively: false,
          groups: [
            { name: 'ui', test: /node_modules[\\/](?:react|react-dom|scheduler|lucide-react)[\\/]/ },
          ],
        },
      },
    },
  },
  test: { include: ['tests/**/*.test.ts'] },
})
