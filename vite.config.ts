// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

// GitHub Pages serves a project site from https://<owner>.github.io/<repo>/ and only serves
// static files, so asset URLs, the router's base path, and a build-time render of "/" all have
// to line up. The deploy workflow always sets GH_PAGES_BASE ("/" for a user site, "/<repo>/"
// for a project site); leaving it unset keeps Lovable's own build exactly as it is today.
const pagesBaseRaw = process.env["GH_PAGES_BASE"];
const isPagesBuild = pagesBaseRaw !== undefined;
const pagesBase = pagesBaseRaw?.trim() || "/";
const pagesBasepath = pagesBase === "/" ? "" : pagesBase.replace(/\/+$/, "");

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
    ...(isPagesBuild
      ? {
          ...(pagesBasepath ? { router: { basepath: pagesBasepath } } : {}),
          pages: [{ path: "/" }],
          prerender: { enabled: true, autoStaticPathsDiscovery: false },
        }
      : {}),
  },
  // Outside Lovable, nitro would write to .output/; pin the folder the Pages workflow uploads.
  ...(isPagesBuild
    ? {
        vite: { base: pagesBase },
        nitro: {
          output: { dir: "dist", publicDir: "dist/client", serverDir: "dist/server" },
        },
      }
    : {}),
});
