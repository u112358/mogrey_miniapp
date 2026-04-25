const { changePasswordAPI } = require('../../utils/api')

Page({
  data: {
    form: { old_password: '', new_password: '' },
    saving: false,
  },
  onInput(e) {
    const k = e.currentTarget.dataset.k
    this.setData({ [`form.${k}`]: e.detail.value })
  },
  async submit() {
    if (this.data.saving) return
    const { old_password, new_password } = this.data.form
    if (!old_password || !new_password) {
      wx.showToast({ title: '请填写完整', icon: 'none' })
      return
    }
    this.setData({ saving: true })
    try {
      await changePasswordAPI(this.data.form)
      wx.showToast({ title: '密码已更新', icon: 'success' })
      setTimeout(() => wx.navigateBack(), 500)
    } catch (_e) {} finally {
      this.setData({ saving: false })
    }
  },
})
