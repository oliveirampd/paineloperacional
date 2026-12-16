import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { defineConfig, loadEnv } from "vite";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { nitro } from "nitro/vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ command, mode }) => {
  // Only public VITE_ values enter the browser bundle. Keep existing deployment defaults.
  const defaults = JSON.parse(readFileSync(new URL("./wrangler.jsonc", import.meta.url), "utf8")).vars;
  const publicEnv = { ...defaults, ...loadEnv(mode, process.cwd(), "VITE_"), ...process.env };
  return {
  define: Object.fromEntries(Object.entries(publicEnv)
    .filter(([key, value]) => key.startsWith("VITE_") && typeof value === "string")
    .map(([key, value]) => [`import.meta.env.${key}`, JSON.stringify(value)])),
  css: { transformer: "lightningcss" },
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime", "@tanstack/react-query", "@tanstack/query-core"],
  },
  plugins: [
    tailwindcss(),
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    tanstackStart({
      server: { entry: "server" },
      importProtection: {
        behavior: "error",
        client: { files: ["**/server/**"], specifiers: ["server-only"] },
      },
    }),
    ...(command === "build" ? [nitro({ preset: "cloudflare-module" })] : []),
    react(),
  ],
  server: { host: "::", port: 8080 },
  optimizeDeps: {
    include: ["react", "react-dom", "react-dom/client", "react/jsx-runtime", "react/jsx-dev-runtime"],
  },
  ...(command === "build" && mode === "development" ? {
    environments: { client: { define: { "process.env.NODE_ENV": JSON.stringify("development") } } },
  } : {}),
  ssr: { external: ["cloudflare:workers"] },
  build: { rolldownOptions: { external: ["cloudflare:workers"] } },
  };
});
