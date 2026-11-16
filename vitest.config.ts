import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./scripts/test-setup.ts"],
    include: ["packages/**/*.test.ts", "apps/**/*.test.{ts,tsx}"],
    restoreMocks: true,
  },
});
