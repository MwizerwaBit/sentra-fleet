import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// VITE_API_URL: the API base, e.g. https://sentra-api.<you>.workers.dev  (empty = same origin / dev proxy)
export default defineConfig({
  plugins: [react()],
  server: { proxy: { "/api": "http://localhost:8787" } },
  build: { chunkSizeWarningLimit: 1500 },
});
