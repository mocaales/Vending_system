import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  envDir: "..",
  server: { port: 5173 },
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: ["./src/setupTests.ts"],
    // Mora biti večji od asyncUtilTimeout (5 s) v setupTests.ts, sicer test pade pred findBy.
    testTimeout: 15000,
  },
});
