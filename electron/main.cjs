const { app, BrowserWindow, session, shell } = require("electron");
const path = require("node:path");

const APP_URL = path.join(app.getAppPath(), "apps", "owner", "dist", "index.html");
let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1024,
    minHeight: 700,
    show: true,
    title: "TR System — Nakshatra Profiles",
    webPreferences: {
      partition: "persist:tr-system",
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://") || url.startsWith("http://")) shell.openExternal(url);
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (url.startsWith("file://")) return;
    if (url.startsWith("https://") && url.includes("firebase")) return;
    event.preventDefault();
    if (url.startsWith("https://") || url.startsWith("http://")) shell.openExternal(url);
  });

  mainWindow.loadFile(APP_URL);
  mainWindow.on("closed", () => { mainWindow = null; });
}

app.whenReady().then(() => {
  const ses = session.fromPartition("persist:tr-system");
  ses.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(["notifications", "geolocation"].includes(permission));
  });
  ses.setPermissionCheckHandler((_webContents, permission) => {
    return ["notifications", "geolocation"].includes(permission);
  });

  // Start TR System automatically when this Windows account signs in.
  if (process.platform === "win32") {
    app.setLoginItemSettings({ openAtLogin: true, openAsHidden: false });
  }

  createWindow();
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
