import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const coopCoep = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    headers: coopCoep,
    port: 5173,
  },
  preview: {
    headers: coopCoep,
    port: 4173,
  },
  optimizeDeps: {
    exclude: ["@zama-fhe/sdk", "@zama-fhe/react-sdk"],
  },
});
