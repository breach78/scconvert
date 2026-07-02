const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("scconvert", {
  openMarkdown: () => ipcRenderer.invoke("scconvert:open-markdown"),
  previewPdf: (source, options) => ipcRenderer.invoke("scconvert:preview-pdf", { source, ...options }),
  runtime: "electron",
  savePdf: (source, options) => ipcRenderer.invoke("scconvert:save-pdf", { source, ...options }),
});
