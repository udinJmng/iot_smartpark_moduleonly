import { contextBridge } from 'electron'

contextBridge.exposeInMainWorld('electronEnv', {
  isElectron: true,
  platform: process.platform
})
