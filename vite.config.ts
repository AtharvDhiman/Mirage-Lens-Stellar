import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
export default defineConfig({
  base: '/Mirage-Lens-Stellar/',
  plugins: [react()],
  server: {
    fs: { deny: ['.env', '.env.*', '**/.git/**', '**/.local/**', '**/*.secret', '**/*.{crt,pem}'] },
  },
  build: { chunkSizeWarningLimit: 2000 },
  test: { include: ['tests/**/*.test.ts'] },
})
