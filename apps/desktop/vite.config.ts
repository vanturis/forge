import path from "node:path";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { protocolHash } from "../../scripts/protocol-hash.mjs";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      // the pixel pictures of the website (components/ui/pixel-scene.tsx); plain canvas code without any dependency
      "@scenes": path.resolve(import.meta.dirname, "../../services/stats/src/components/landing"),
    },
  },
  // compared with the running sidecar after an update (lib/app-install.ts)
  define: { __FORGE_PROTOCOL__: JSON.stringify(protocolHash()) },
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: "127.0.0.1",
  },
  build: {
    target: "es2022",
    sourcemap: false,
    chunkSizeWarningLimit: 1500,
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test-setup.ts"],
  },
});
