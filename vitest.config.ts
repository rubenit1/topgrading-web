import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  // Igual que Next: sin esto esbuild compila JSX al runtime clásico y sólo renderizan los
  // componentes que importan React a mano. Los que no lo hacen —la mayoría, porque en Next no hace
  // falta— explotaban con "React is not defined" al probarlos, así que quedaban sin cobertura.
  esbuild: { jsx: 'automatic' },
  test: {
    environment: 'node',
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './'),
    },
  },
});
