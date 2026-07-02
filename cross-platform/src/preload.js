const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("scconvert", {
  openMarkdown: () => ipcRenderer.invoke("scconvert:open-markdown"),
  runtime: "electron",
  savePdf: (source) => ipcRenderer.invoke("scconvert:save-pdf", { source }),
});
