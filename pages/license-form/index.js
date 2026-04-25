// 授权管理表单页：add | edit
const { getCustomersAPI, addLicenseAPI, updateLicenseAPI } = require('../../utils/api')

const STATE_LABELS = ['活跃', '禁用']
const STATE_CHOICES = ['active', 'inactive']

Page({
  data: {
    formType: 'add',
    form: {
      dongle_id: '', customer_id: '', machine_alias: '', hwid: '',
      expire_date: '', offline_allowed: true, offline_hours: 24, status: 'active',
    },
    customers: [],
    saving: false,
    stateLabels: STATE_LABELS,
    selectedCustomerName: '请选择客户',
  },

  async onLoad(query) {
    this.setData({ formType: query.type || 'add' })
    wx.setNavigationBarTitle({ title: query.type === 'edit' ? '编辑授权' : '新增授权' })

    // 接收 dashboard 传过来的 form 初值（编辑模式）
    const eventChannel = this.getOpenerEventChannel && this.getOpenerEventChannel()
    if (eventChannel && typeof eventChannel.on === 'function') {
      eventChannel.on('setData', (data) => {
        if (data && data.form) {
          const merged = { ...this.data.form, ...data.form }
          this.setData({ form: merged }, () => this._refreshCustomerName())
        }
      })
    }

    try {
      const customers = (await getCustomersAPI()) || []
      this.setData({ customers }, () => this._refreshCustomerName())
    } catch (_e) {}
  },

  _refreshCustomerName() {
    const c = this.data.customers.find((x) => x.id === this.data.form.customer_id)
    this.setData({ selectedCustomerName: c ? c.company_name : '请选择客户' })
  },

  onInput(e) {
    const k = e.currentTarget.dataset.k
    this.setData({ [`form.${k}`]: e.detail.value })
  },

  onCustomerChange(e) {
    const picked = this.data.customers[Number(e.detail.value)]
    if (picked) {
      this.setData({ 'form.customer_id': picked.id, selectedCustomerName: picked.company_name })
    }
  },

  onExpireChange(e) {
    this.setData({ 'form.expire_date': e.detail.value })
  },

  onOfflineToggle(e) {
    this.setData({ 'form.offline_allowed': e.detail.value })
  },

  onStateChange(e) {
    this.setData({ 'form.status': STATE_CHOICES[Number(e.detail.value)] || 'active' })
  },

  async submit() {
    if (this.data.saving) return
    const f = this.data.form
    const payload = {
      ...f,
      offline_hours: Number(f.offline_hours || 0),
      offline_allowed: f.offline_allowed ? 1 : 0,
    }
    if (!payload.dongle_id || !payload.customer_id || !payload.expire_date) {
      wx.showToast({ title: '请完整填写必填项', icon: 'none' })
      return
    }
    this.setData({ saving: true })
    try {
      if (this.data.formType === 'add') await addLicenseAPI(payload)
      else await updateLicenseAPI(payload.dongle_id, payload)
      wx.setStorageSync('needRefreshDashboard', true)
      wx.showToast({ title: '已保存', icon: 'success' })
      setTimeout(() => wx.navigateBack(), 500)
    } catch (_e) {} finally {
      this.setData({ saving: false })
    }
  },
})
