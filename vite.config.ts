/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { federation } from "@module-federation/vite";

// Um build só (npm run build -> dist/):
//  - index.html: o console isolado (demonstração na Vercel e `npm run dev` na porta 8084)
//  - remoteEntry.js: o módulo para o App Shell (Module Federation), conforme o README do repositório estacao-smart
export default defineConfig(({ mode }) => {
  const testando = mode === "test"; // o Vitest roda em modo "test": sem federation nos testes
  return {
  base: "./", // imagens e assets carregam do domínio do módulo
  plugins: [
    react(),
    tailwindcss(),
    ...(testando
      ? []
      : [
          federation({
            name: "smart40", // nome que o App Shell procura em todos os módulos
            filename: "remoteEntry.js",
            exposes: { ".": "./src/ModuleBridge.tsx" },
            dts: false,
            // sem "shared": cada módulo roda com o próprio React, isolado pelo bridge
          }),
        ]),
  ],
  server: {
    port: 8084,
    strictPort: true,
    cors: true,
  },
  preview: { port: 8084, cors: true },
  build: { outDir: "dist", target: "esnext" },
  test: {
    environment: "jsdom",
    globals: true,
    // o gateway e a API MES têm os próprios testes (node --test), rodados dentro das pastas deles
    exclude: ["**/node_modules/**", "gateway/**", "api-mes/**"],
  },
};
});
