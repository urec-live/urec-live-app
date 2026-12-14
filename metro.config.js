const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
// Expo SQLite's web worker loads the WASM asset when opening guest storage.
if (!config.resolver.assetExts.includes("wasm")) config.resolver.assetExts.push("wasm");
module.exports = config;
