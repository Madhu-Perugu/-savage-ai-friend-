import esbuild from "esbuild";

await Promise.all([
  esbuild.build({
    entryPoints: ["electron/main.ts"],
    bundle: true,
    platform: "node",
    target: "node22",
    format: "cjs",
    outfile: "dist-electron/main.cjs",
    external: ["electron", "electron-updater", "vite"],
    sourcemap: false,
  }),
  esbuild.build({
    entryPoints: ["electron/preload.ts"],
    bundle: true,
    platform: "node",
    target: "node22",
    format: "cjs",
    outfile: "dist-electron/preload.cjs",
    external: ["electron"],
    sourcemap: false,
  }),
]);

console.log("Built Electron main and preload bundles into dist-electron/.");
