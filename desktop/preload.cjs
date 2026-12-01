const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("cinemateDesktop", Object.freeze({
  isDesktop: true,
  platform: process.platform
}));
