// 客户管理表单页：add | edit
const { addCustomerAPI, updateCustomerAPI } = require('../../utils/api')

Page({
  data: {
    formType: 'add',
    form: { id: null, company_name: '', contact_person: '', operator_name: '', phone: '', address: '', remark: '' },
    saving: false,
  },

  onLoad(query) {
    const formType = query.type || 'add'
    this.setData({ formType })
    // 接收 dashboard 通过 navigateTo events 传过来的初值（编辑模式用）
    const eventChannel = this.getOpenerEventChannel && this.getOpenerEventChannel()
    if (eventChannel && typeof eventChannel.on === 'function') {
      eventChannel.on('setData', (data) => {
        if (data && data.form) {
          this.setData({ form: { ...this.data.form, ...data.form } })
        }
      })
    }
    wx.setNavigationBarTitle({ title: formType === 'edit' ? '编辑客户' : '新增客户' })
  },

  onInput(e) {
    const k = e.currentTarget.dataset.k
    this.setData({ [`form.${k}`]: e.detail.value })
  },

  async submit() {
    if (this.data.saving) return
    if (!this.data.form.company_name) {
      wx.showToast({ title: '公司名称必填', icon: 'none' })
      return
    }
    this.setData({ saving: true })
    try {
      if (this.data.formType === 'add') await addCustomerAPI(this.data.form)
      else await updateCustomerAPI(this.data.form.id, this.data.form)
      // 给 dashboard 留一个 "需要刷新" 的 flag —— dashboard onShow 时检查
      wx.setStorageSync('needRefreshDashboard', true)
      wx.showToast({ title: '已保存', icon: 'success' })
      setTimeout(() => wx.navigateBack(), 500)
    } catch (_e) {
      // request.js 已统一 toast，无需重复
    } finally {
      this.setData({ saving: false })
    }
  },
})
