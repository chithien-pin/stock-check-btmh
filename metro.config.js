// Learn more https://docs.expo.dev/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// expo-sqlite trên web chạy bằng WebAssembly. App chỉ dùng API async của SQLite nên
// không cần header COOP/COEP (SharedArrayBuffer chỉ cần cho API sync).
config.resolver.assetExts.push('wasm');

module.exports = config;
