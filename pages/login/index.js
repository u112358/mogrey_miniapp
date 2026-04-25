// 登录页：管理员账号 + 密码 → /api/admin/login → 拿 token → 跳 dashboard
const { loginAPI } = require('../../utils/api')

Page({
  data: {
    username: '',
    password: '',
    loading: false,
  },

  onUsernameInput(e) { this.setData({ username: e.detail.value }) },
  onPasswordInput(e) { this.setData({ password: e.detail.value }) },

  async handleLogin() {
    if (this.data.loading) return
    const { username, password } = this.data
    if (!username || !password) {
      wx.showToast({ title: '请输入账号和密码', icon: 'none' })
      return
    }
    this.setData({ loading: true })
    try {
      const res = await loginAPI({ username, password })
      wx.setStorageSync('token', res.token)
      wx.showToast({ title: '登录成功', icon: 'success' })
      setTimeout(() => {
        wx.redirectTo({ url: '/pages/dashboard/index' })
      }, 280)
    } catch (err) {
      const msg = (err && (err.msg || err.errMsg || err.detail || err.message)) || '登录失败'
      wx.showModal({ title: '登录失败', content: String(msg), showCancel: false })
    } finally {
      this.setData({ loading: false })
    }
  },
})
