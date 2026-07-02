const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("scconvert", {
  runtime: "electron",
});
