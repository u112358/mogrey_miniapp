// 墨规云端 · 指挥中心（小程序）
// app.js —— 全局 App 实例

App({
  onLaunch() {
    this.checkUpdate()
  },

  onShow() {
    // 每次切回前台再检查一次更新（用户长开小程序时也能取到新版）
    this.checkUpdate()
  },

  /** 微信小程序自带的更新机制：发现 ready 后弹框让用户确认重启 */
  checkUpdate() {
    if (typeof wx === 'undefined' || !wx.getUpdateManager) return
    const updateManager = wx.getUpdateManager()
    updateManager.onCheckForUpdate(() => {})
    updateManager.onUpdateReady(() => {
      wx.showModal({
        title: '发现新版本',
        content: '新版本已经准备好，是否立即重启应用更新？',
        confirmText: '立即更新',
        success: (res) => {
          if (res.confirm) updateManager.applyUpdate()
        },
      })
    })
    updateManager.onUpdateFailed(() => {
      // 静默：用户下次启动会再试
    })
  },

  globalData: {
    // 给页面共享的运行时状态（避免 storage 频繁读写）
    currentUser: null,
  },
})
