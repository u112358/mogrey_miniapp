// 版本管理表单页：add | edit
const { publishVersionAPI, updateVersionAPI } = require('../../utils/api')

Page({
  data: {
    formType: 'add',
    editingId: null,
    form: { version: '', min_supported_version: '', download_url: '', changelog: '' },
    forceUpdate: false,
    saving: false,
    _lastAutoUrl: '',
  },

  onLoad(query) {
    this.setData({ formType: query.type || 'add' })
    wx.setNavigationBarTitle({ title: query.type === 'edit' ? '编辑版本' : '发布新版本' })

    const eventChannel = this.getOpenerEventChannel && this.getOpenerEventChannel()
    if (eventChannel && typeof eventChannel.on === 'function') {
      eventChannel.on('setData', (data) => {
        const next = {}
        if (data && data.form) next.form = { ...this.data.form, ...data.form }
        if (data && data.forceUpdate != null) next.forceUpdate = !!data.forceUpdate
        if (data && data.editingId != null) next.editingId = data.editingId
        this.setData(next)
      })
    }
  },

  onInput(e) {
    const k = e.currentTarget.dataset.k
    this.setData({ [`form.${k}`]: e.detail.value })
  },

  onChangelogInput(e) {
    this.setData({ 'form.changelog': e.detail.value })
  },

  onVersionInput(e) {
    const ver = e.detail.value
    const next = { 'form.version': ver }
    // add 模式：版本号变化时自动联动 download_url（用户没手填则自动填默认路径）
    if (this.data.formType === 'add' && ver) {
      const autoUrl = `/static/releases/${ver}/mogrey_desktop_${ver}.exe`
      if (!this.data.form.download_url || this.data.form.download_url === this.data._lastAutoUrl) {
        next['form.download_url'] = autoUrl
        next._lastAutoUrl = autoUrl
      }
    }
    this.setData(next)
  },

  onForceUpdateToggle(e) {
    this.setData({ forceUpdate: e.detail.value })
  },

  async submit() {
    if (this.data.saving) return
    const f = this.data.form
    if (!f.version || !f.min_supported_version) {
      wx.showToast({ title: '版本号与最小版本必填', icon: 'none' })
      return
    }
    this.setData({ saving: true })
    const payload = { ...f, force_update: this.data.forceUpdate ? 1 : 0 }
    try {
      if (this.data.formType === 'add') await publishVersionAPI(payload)
      else await updateVersionAPI(this.data.editingId, payload)
      wx.setStorageSync('needRefreshDashboard', true)
      wx.showToast({ title: '已保存', icon: 'success' })
      setTimeout(() => wx.navigateBack(), 500)
    } catch (_e) {} finally {
      this.setData({ saving: false })
    }
  },
})
