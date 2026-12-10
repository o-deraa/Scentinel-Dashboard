import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      // Backend runs on 8010 locally; 8000 is taken on the dev machine.
      // ws: true so the telemetry websocket is proxied too.
      "/api": { target: "http://127.0.0.1:8010", ws: true },
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test-setup.ts"],
    // Playwright specs live in e2e/; vitest must not try to run them.
    exclude: ["e2e/**", "node_modules/**", "dist/**"],
  },
});
