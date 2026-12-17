import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { nodePolyfills } from "vite-plugin-node-polyfills";

export default defineConfig({
  plugins: [
    react(),
    // GramJS a besoin de Buffer, process, etc. dans le navigateur
    nodePolyfills({
      globals: { Buffer: true, global: true, process: true },
    }),
  ],
  build: {
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        // On sépare les grosses bibliothèques : le navigateur les met en cache séparément
        // et l'écran de connexion s'affiche sans attendre tout le reste.
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          if (id.includes("/react/") || id.includes("/react-dom/") || id.includes("/scheduler/")) return "react";
          if (id.includes("/telegram/")) return "telegram";
          return undefined;
        },
      },
    },
  },
});
