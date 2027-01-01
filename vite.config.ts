import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// GitHub Pages serves a project site under /<repository>/.
export default defineConfig({
  base: "/fault-line/",
  // The commit this build came from, shown on the page and checked on the live site.
  define: { __COMMIT__: JSON.stringify(process.env.COMMIT ?? "local") },
  plugins: [react(), tailwindcss()],
});
