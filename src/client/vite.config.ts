import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { viteStaticCopy } from "vite-plugin-static-copy";

const cesiumBuild = path.resolve(
  __dirname,
  "node_modules/cesium/Build/Cesium"
);

export default defineConfig({
  plugins: [
    react(),
    viteStaticCopy({
      targets: [
        { src: path.join(cesiumBuild, "Workers"), dest: "cesium" },
        { src: path.join(cesiumBuild, "ThirdParty"), dest: "cesium" },
        { src: path.join(cesiumBuild, "Assets"), dest: "cesium" },
        { src: path.join(cesiumBuild, "Widgets"), dest: "cesium" },
      ],
    }),
  ],
  envDir: path.resolve(__dirname, "../.."),
  server: {
    host: '0.0.0.0',
    port: 5173,
    fs: {
      allow: [path.resolve(__dirname), cesiumBuild],
    },
  },
  define: {
    CESIUM_BASE_URL: JSON.stringify("/cesium"),
  },
});
