const { app, BrowserWindow, ipcMain, Menu } = require('electron');
const path = require('path');
app.setName('Frontier Dominion');
function create() {
  const w = new BrowserWindow({ width: 1600, height: 900, minWidth: 1100, minHeight: 680, backgroundColor: '#060a13', title: 'DnA Industries: Frontier Dominion', icon: path.join(__dirname, 'icon.ico'), autoHideMenuBar: true, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  Menu.setApplicationMenu(null);
  w.once('ready-to-show', () => { w.maximize(); w.show(); });
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.loadFile(path.join(__dirname, 'index.html'));
}
ipcMain.on('dna-quit', () => app.quit());
ipcMain.on('dna-fullscreen', (e, on) => { const w = BrowserWindow.fromWebContents(e.sender); if (w) w.setFullScreen(!!on); });
app.whenReady().then(create);
app.on('window-all-closed', () => app.quit());
