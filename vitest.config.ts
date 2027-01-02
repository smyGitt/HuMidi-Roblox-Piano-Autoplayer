import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    exclude: ["node_modules/**", "dist/**", "site/**", "src-tauri/**"],
    setupFiles: ["./src/test/setup.ts"],
    css: { include: [/App.css/, /online-midi\.css/, /drawers\.css/] },
  },
});
