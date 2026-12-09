import { app, BrowserWindow } from 'electron';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function createWindow() {
  const iconPath = path.join(__dirname, 'dist/favicon.ico');
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    title: 'OptiView - Camera FOV Simulator',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    },
    ...(fs.existsSync(iconPath) ? { icon: iconPath } : {})
  });

  // 开发环境加载本地服务，生产环境加载打包后的 index.html
  if (process.env.NODE_ENV === 'development') {
    win.loadURL('http://localhost:5173');
  } else {
    win.loadFile(path.join(__dirname, 'dist/index.html'));
  }
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
