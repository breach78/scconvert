const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("scconvert", {
  chooseObsidianVault: () => ipcRenderer.invoke("scconvert:choose-obsidian-vault"),
  installObsidianPlugin: (vaultPath) => ipcRenderer.invoke("scconvert:install-obsidian-plugin", { vaultPath }),
  openMarkdown: () => ipcRenderer.invoke("scconvert:open-markdown"),
  previewPdf: (source, options) => ipcRenderer.invoke("scconvert:preview-pdf", { source, ...options }),
  runtime: "electron",
  savePdf: (source, options) => ipcRenderer.invoke("scconvert:save-pdf", { source, ...options }),
});
