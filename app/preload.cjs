const { contextBridge, ipcRenderer } = require('electron');
const invoke =
  (name) =>
  (...args) =>
    ipcRenderer.invoke(name, ...args);
contextBridge.exposeInMainWorld('desk', {
  getLanguage: invoke('getLanguage'),
  setLanguage: invoke('setLanguage'),
  connection: invoke('connection'),
  checkForUpdate: invoke('checkForUpdate'),
  openRepository: invoke('openRepository'),
  openLatestRelease: invoke('openLatestRelease'),
  openCloudTips: invoke('openCloudTips'),
  addServer: invoke('addServer'),
  editServer: invoke('editServer'),
  removeServer: invoke('removeServer'),
  selectServer: invoke('selectServer'),
  setCloseAction: invoke('setCloseAction'),
  login: invoke('login'),
  logout: invoke('logout'),
  snapshot: invoke('snapshot'),
  guestStatus: invoke('guestStatus'),
  latestVmBackup: invoke('latestVmBackup'),
  vmBackupAttempt: invoke('vmBackupAttempt'),
  containerConfig: invoke('containerConfig'),
  containerInterfaces: invoke('containerInterfaces'),
  containerCreateOptions: invoke('containerCreateOptions'),
  containerTemplateCatalog: invoke('containerTemplateCatalog'),
  downloadContainerTemplate: invoke('downloadContainerTemplate'),
  createContainer: invoke('createContainer'),
  saveContainerNote: invoke('saveContainerNote'),
  containerConsole: invoke('containerConsole'),
  power: invoke('power'),
  task: invoke('task'),
  web: invoke('web'),
});
