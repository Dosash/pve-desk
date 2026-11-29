// @ts-check
const { contextBridge, ipcRenderer } = require('electron');
/** @param {string} name */
const invoke =
  (name) =>
  (...args) =>
    ipcRenderer.invoke(name, ...args);
contextBridge.exposeInMainWorld('desk', {
  getLanguage: invoke('getLanguage'),
  setLanguage: invoke('setLanguage'),
  connection: invoke('connection'),
  copyDiagnostics: invoke('copyDiagnostics'),
  checkForUpdate: invoke('checkForUpdate'),
  openRepository: invoke('openRepository'),
  openLatestRelease: invoke('openLatestRelease'),
  openCloudTips: invoke('openCloudTips'),
  addServer: invoke('addServer'),
  editServer: invoke('editServer'),
  removeServer: invoke('removeServer'),
  selectServer: invoke('selectServer'),
  setCloseAction: invoke('setCloseAction'),
  setTaskNotifications: invoke('setTaskNotifications'),
  onSessionEnded: (ended) => { ipcRenderer.on('session-ended', () => ended()); },
  onTaskNotification: (open) => { ipcRenderer.on('open-task-log', (_event, node, upid) => open(node, upid)); },
  login: invoke('login'),
  completeTotp: invoke('completeTotp'),
  cancelLogin: invoke('cancelLogin'),
  logout: invoke('logout'),
  snapshot: invoke('snapshot'),
  cancelDialogReads: invoke('cancelDialogReads'),
  guestStatus: invoke('guestStatus'),
  setGuestFavorite: invoke('setGuestFavorite'),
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
  vmConsole: invoke('vmConsole'),
  power: invoke('power'),
  task: invoke('task'),
  web: invoke('web'),
});
