// Dashboard 主页：从 uni-app Vue 3 setup 移植到原生小程序
const {
  getLogsAPI,
  getAbnormalLogsAPI,
  getCustomersAPI,
  getLicensesAPI,
  deleteLicenseAPI,
  deleteCustomerAPI,
  getCurrentVersionsAPI,
  getVersionReleasesAPI,
  deleteVersionAPI,
  rollbackVersionAPI,
  getInspectionCountAPI,
} = require('../../utils/api')

// 千分位格式化（miniapp 模板里不能直接 toLocaleString）
const formatThousands = (n) => {
  const s = String(Math.round(n || 0))
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

// ============ 静态选项 ============
const LICENSE_STATUS_OPTIONS = [
  { label: '全部状态', value: 'all' },
  { label: '活跃', value: 'active' },
  { label: '禁用', value: 'inactive' },
]
const VERDICT_OPTIONS = [
  { label: '全部', value: 'all' },
  { label: 'PASS', value: 'PASS' },
  { label: 'NG', value: 'NG' },
]
const RANGE_OPTIONS = [
  { label: '7D', value: 7 },
  { label: '30D', value: 30 },
  { label: '90D', value: 90 },
  { label: '全部', value: 0 },
]

// ============ 工具函数 ============
const localDateString = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const shortTime = (t) => {
  if (!t) return '-'
  const s = String(t)
  if (s.length >= 16) return s.slice(5, 16)
  return s
}

const shortFootprint = (raw) => {
  if (!raw) return '-'
  try {
    const o = JSON.parse(raw)
    return `${o.hostname || '-'} · ${o.ip_address || '-'} · ${o.os_user || '-'}`
  } catch (_e) {
    return String(raw).slice(0, 60)
  }
}

const summarizeDefects = (item) => {
  if (!item) return '—'
  if (item.defect_total != null) {
    if (item.defect_total === 0) return '无缺陷'
    const parts = []
    if (item.defect_extra) parts.push(`多墨 ${item.defect_extra}`)
    if (item.defect_missing) parts.push(`漏印 ${item.defect_missing}`)
    return `共 ${item.defect_total}  (${parts.join(' / ') || '-'})`
  }
  return item.defects_detail || '—'
}

const hasDefects = (detail) => typeof detail === 'string' && /[1-9]\d*处/.test(detail)

const verdictLabel = (item) => {
  if (!item) return '—'
  if (item.verdict === 'PASS') return 'PASS'
  if (item.verdict === 'NG') return 'NG'
  return hasDefects(item.defects_detail) ? 'NG' : (item.defects_detail ? 'PASS' : '—')
}

const verdictClass = (item) => {
  const l = verdictLabel(item)
  if (l === 'PASS') return 'ok'
  if (l === 'NG') return 'danger'
  return 'gray'
}

const daysToExpire = (dateStr) => {
  if (!dateStr) return 9999
  const now = new Date()
  const end = new Date(dateStr)
  if (Number.isNaN(end.getTime())) return 9999
  return Math.ceil((end.getTime() - now.getTime()) / (24 * 3600 * 1000))
}

const statusText = (status) => {
  const s = status || 'active'
  if (s === 'inactive') return '禁用'
  return '活跃'
}

const statusClassFn = (item) => {
  const s = item.status || 'active'
  if (s === 'inactive') return 'danger'
  if (daysToExpire(item.expire_date) < 0) return 'danger'
  if (daysToExpire(item.expire_date) <= 30) return 'warn'
  return 'ok'
}

Page({
  data: {
    // 主题
    theme: 'dark',

    // tabs
    currentTab: 'overview',
    licenseSubTab: 'licenses',
    logSubTab: 'detect',

    // 原始数据
    logs: [],
    abnormalLogs: [],
    customers: [],
    licenses: [],
    desktopVersion: null,
    desktopReleases: [],

    // 状态
    refreshing: false,
    refreshText: '下拉刷新数据',

    // 过滤/搜索
    logKeyword: '',
    customerKeyword: '',
    licenseKeyword: '',
    selectedLicenseStatus: 'all',
    selectedLicenseStatusLabel: '全部状态',
    selectedVerdict: 'all',
    selectedVerdictLabel: '全部',
    abnormalReasonFilter: '',

    // 趋势图
    trendDays: 7,

    // 选项 / 标签
    licenseStatusOptions: LICENSE_STATUS_OPTIONS,
    verdictOptions: VERDICT_OPTIONS,
    rangeOptions: RANGE_OPTIONS,

    // 派生：在 setData 时手动算
    stats: { customerCount: 0, licenseCount: 0, activeLicenseCount: 0, expiringSoonCount: 0, todayInspections: 0, todayAbnormal: 0 },
    inspectionTrend: 0,
    inspectionTrendAbs: 0,

    // 累计检测次数：从 /inspection_count 拿真实总数，模板里展示 displayedTotalText（带千分位）
    // displayedTotal 是动画中的当前值，从旧值 cubic ease-out 滚到 totalInspectionCount，
    // 让"+1"刷新看起来像数字继续往上跳，不是每次都从 0 弹。
    totalInspectionCount: 0,
    displayedTotal: 0,
    displayedTotalText: '0',
    expiringLicenses: [],
    abnormalReasonList: [],
    recentLogs: [],
    filteredLogs: [],
    filteredCustomers: [],
    filteredLicenses: [],
    filteredAbnormalLogs: [],
    trendTotal: 0,
  },

  // ============ 生命周期 ============
  onLoad() {
    const theme = wx.getStorageSync('theme') || 'dark'
    this.setData({ theme })
    const token = wx.getStorageSync('token')
    if (!token) {
      wx.reLaunch({ url: '/pages/login/index' })
      return
    }
    this.fetchAllData()
  },

  onShow() {
    // 从子页面（form/detail）返回时刷新
    if (this._needRefresh) {
      this._needRefresh = false
      this.fetchAllData()
    }
  },

  onReady() {
    // 给 canvas 一点时间渲染再画
    setTimeout(() => this.drawTrendChart(), 200)
  },

  onPullDownRefresh() {
    this.fetchAllData()
  },

  // ============ 主题切换 ============
  toggleTheme() {
    const next = this.data.theme === 'dark' ? 'light' : 'dark'
    wx.setStorageSync('theme', next)
    this.setData({ theme: next })
  },

  // ============ Tab 切换 ============
  onDockTap(e) {
    const tab = e.currentTarget.dataset.tab
    if (tab === this.data.currentTab) return
    this.setData({ currentTab: tab })
    wx.pageScrollTo({ scrollTop: 0, duration: 200 })
    if (tab === 'overview') {
      setTimeout(() => this.drawTrendChart(), 80)
    }
  },

  onLicenseSubTap(e) {
    const sub = e.currentTarget.dataset.sub
    this.setData({ licenseSubTab: sub })
  },

  onLogSubTap(e) {
    const sub = e.currentTarget.dataset.sub
    this.setData({ logSubTab: sub })
  },

  onKpiTap(e) {
    const { tab, sub } = e.currentTarget.dataset
    const update = { currentTab: tab }
    if (sub) {
      if (tab === 'licenses') update.licenseSubTab = sub
      else if (tab === 'logs') update.logSubTab = sub
    }
    this.setData(update)
    wx.pageScrollTo({ scrollTop: 0, duration: 200 })
    if (tab === 'overview') setTimeout(() => this.drawTrendChart(), 80)
  },

  scrollToExpiring() {
    this.setData({ currentTab: 'overview' })
    setTimeout(() => {
      wx.pageScrollTo({ selector: '#expiring-section', duration: 300 })
      this.drawTrendChart()
    }, 80)
  },

  goToAbnormalByReason(e) {
    const reason = e.currentTarget.dataset.reason || ''
    this.setData({
      abnormalReasonFilter: reason,
      currentTab: 'logs',
      logSubTab: 'abnormal',
    }, () => {
      this.recomputeFilteredAbnormalLogs()
    })
    wx.pageScrollTo({ scrollTop: 0, duration: 200 })
  },

  clearAbnormalFilter() {
    this.setData({ abnormalReasonFilter: '' }, () => this.recomputeFilteredAbnormalLogs())
  },

  // ============ 输入框（v-model 替代）============
  onLicenseKeywordInput(e) {
    this.setData({ licenseKeyword: e.detail.value }, () => this.recomputeFilteredLicenses())
  },
  onCustomerKeywordInput(e) {
    this.setData({ customerKeyword: e.detail.value }, () => this.recomputeFilteredCustomers())
  },
  onLogKeywordInput(e) {
    this.setData({ logKeyword: e.detail.value }, () => this.recomputeFilteredLogs())
  },

  onLicenseStatusChange(e) {
    const idx = Number(e.detail.value)
    const picked = LICENSE_STATUS_OPTIONS[idx] || LICENSE_STATUS_OPTIONS[0]
    this.setData({
      selectedLicenseStatus: picked.value,
      selectedLicenseStatusLabel: picked.label,
    }, () => this.recomputeFilteredLicenses())
  },

  onVerdictFilterChange(e) {
    const idx = Number(e.detail.value)
    const picked = VERDICT_OPTIONS[idx] || VERDICT_OPTIONS[0]
    this.setData({
      selectedVerdict: picked.value,
      selectedVerdictLabel: picked.label,
    }, () => this.recomputeFilteredLogs())
  },

  onRangeChange(e) {
    const v = Number(e.currentTarget.dataset.value)
    this.setData({ trendDays: v }, () => {
      setTimeout(() => this.drawTrendChart(), 60)
    })
  },

  // ============ 拉取数据 ============
  async fetchAllData() {
    if (this.data.refreshing) return
    this.setData({ refreshing: true })
    try {
      const [logRes, abnormalRes, customerRes, licenseRes, curRes, relRes, cntRes] = await Promise.all([
        getLogsAPI().catch(() => []),
        getAbnormalLogsAPI().catch(() => []),
        getCustomersAPI().catch(() => []),
        getLicensesAPI().catch(() => []),
        getCurrentVersionsAPI().catch(() => null),
        getVersionReleasesAPI('desktop').catch(() => []),
        getInspectionCountAPI().catch(() => null),
      ])
      const logs = Array.isArray(logRes) ? logRes : []
      const abnormalLogs = Array.isArray(abnormalRes) ? abnormalRes : []
      const customers = Array.isArray(customerRes) ? customerRes : []
      const licenses = Array.isArray(licenseRes) ? licenseRes : []
      const desktopVersion = (curRes && curRes.desktop) || null
      const desktopReleases = Array.isArray(relRes) ? relRes : []
      // 后端返回 { code:200, data:{ total:int } }，request 会自动解包到 data 层 → cntRes.total
      const totalInspectionCount = (cntRes && typeof cntRes.total === 'number') ? cntRes.total : 0
      this.setData({ totalInspectionCount })
      this._animateCountTo(totalInspectionCount)

      const refreshedAt = new Date()
      const refreshText = `更新于 ${refreshedAt.toLocaleTimeString()}`

      this.setData({
        logs,
        abnormalLogs,
        customers,
        licenses,
        desktopVersion,
        desktopReleases,
        refreshText,
      }, () => {
        this.recomputeAll()
        if (this.data.currentTab === 'overview') {
          setTimeout(() => this.drawTrendChart(), 80)
        }
      })
    } catch (_e) {
    } finally {
      this.setData({ refreshing: false })
      wx.stopPullDownRefresh()
    }
  },

  // ============ 累计检测次数动画 ============
  // 没有 RAF，用 setInterval ~16ms tick 模拟。cubic ease-out，从 displayedTotal 滚到 target，
  // 让"+1"看起来像数字继续往上跳，而不是每次刷新都从 0 弹。
  _animateCountTo(target) {
    const from = this.data.displayedTotal || 0
    const delta = target - from
    if (delta === 0) return
    if (this._countAnimTimer) {
      clearInterval(this._countAnimTimer)
      this._countAnimTimer = null
    }
    const duration = Math.min(1500, Math.max(600, Math.abs(delta) * 8))
    const start = Date.now()
    this._countAnimTimer = setInterval(() => {
      const t = Math.min(1, (Date.now() - start) / duration)
      const eased = 1 - Math.pow(1 - t, 3)
      const v = Math.round(from + delta * eased)
      this.setData({ displayedTotal: v, displayedTotalText: formatThousands(v) })
      if (t >= 1) {
        clearInterval(this._countAnimTimer)
        this._countAnimTimer = null
        this.setData({ displayedTotal: target, displayedTotalText: formatThousands(target) })
      }
    }, 32)
  },

  onUnload() {
    if (this._countAnimTimer) {
      clearInterval(this._countAnimTimer)
      this._countAnimTimer = null
    }
  },

  // ============ 派生数据计算（替代 computed）============
  recomputeAll() {
    this.recomputeStats()
    this.recomputeExpiring()
    this.recomputeAbnormalReason()
    this.recomputeRecentLogs()
    this.recomputeFilteredLogs()
    this.recomputeFilteredCustomers()
    this.recomputeFilteredLicenses()
    this.recomputeFilteredAbnormalLogs()
  },

  recomputeStats() {
    const { logs, abnormalLogs, licenses, customers } = this.data
    const customerCount = customers.length
    const licenseCount = licenses.length
    const activeLicenseCount = licenses.filter((i) => (i.status || 'active') === 'active').length
    const expiringSoonCount = licenses.filter((i) => {
      const d = daysToExpire(i.expire_date)
      return d >= 0 && d <= 30
    }).length
    const todayStr = localDateString()
    const todayInspections = logs.filter((l) => String(l.report_time || '').startsWith(todayStr)).length
    const todayAbnormal = abnormalLogs.filter((l) => String(l.report_time || '').startsWith(todayStr)).length

    const yd = new Date(Date.now() - 86400000)
    const yStr = `${yd.getFullYear()}-${String(yd.getMonth() + 1).padStart(2, '0')}-${String(yd.getDate()).padStart(2, '0')}`
    const yesterday = logs.filter((l) => String(l.report_time || '').startsWith(yStr)).length
    const inspectionTrend = todayInspections - yesterday

    this.setData({
      stats: { customerCount, licenseCount, activeLicenseCount, expiringSoonCount, todayInspections, todayAbnormal },
      inspectionTrend,
      inspectionTrendAbs: Math.abs(inspectionTrend),
    })
  },

  getCustomerName(customerId) {
    const found = this.data.customers.find((c) => String(c.id) === String(customerId))
    return found ? found.company_name : `客户#${customerId || '-'}`
  },

  recomputeExpiring() {
    const list = (this.data.licenses || [])
      .filter((i) => {
        const d = daysToExpire(i.expire_date)
        return d >= 0 && d <= 30
      })
      .sort((a, b) => daysToExpire(a.expire_date) - daysToExpire(b.expire_date))
      .slice(0, 8)
      .map((i) => ({
        ...i,
        _customerName: this.getCustomerName(i.customer_id),
        _expireDays: daysToExpire(i.expire_date),
      }))
    this.setData({ expiringLicenses: list })
  },

  recomputeAbnormalReason() {
    const counter = {}
    this.data.abnormalLogs.forEach((item) => {
      const reason = item.reason || item.abnormal_reason || '未分类'
      counter[reason] = (counter[reason] || 0) + 1
    })
    const list = Object.keys(counter)
      .map((k) => ({ reason: k, count: counter[k] }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6)
    this.setData({ abnormalReasonList: list })
  },

  recomputeRecentLogs() {
    const recent = (this.data.logs || []).slice(0, 5).map((item, idx) => ({
      ...item,
      _key: item.id || item.session_id || `r${idx}`,
      _shortTime: shortTime(item.report_time),
      _defects: summarizeDefects(item),
      _verdictLabel: verdictLabel(item),
      _verdictClass: verdictClass(item),
    }))
    this.setData({ recentLogs: recent })
  },

  recomputeFilteredLogs() {
    const kw = (this.data.logKeyword || '').trim().toLowerCase()
    const verdict = this.data.selectedVerdict
    const list = (this.data.logs || []).filter((item) => {
      if (verdict !== 'all' && item.verdict !== verdict) return false
      if (!kw) return true
      const text = `${item.dongle_id || ''} ${item.defects_detail || ''} ${item.tpl_file || ''} ${item.scan_file || ''}`.toLowerCase()
      return text.includes(kw)
    }).map((item, idx) => ({
      ...item,
      _key: item.id || item.session_id || `l${idx}`,
      _shortTime: shortTime(item.report_time),
      _defects: summarizeDefects(item),
      _verdictLabel: verdictLabel(item),
      _verdictClass: verdictClass(item),
      _duration: item.duration_ms != null ? ' · ' + (item.duration_ms / 1000).toFixed(1) + 's' : '',
    }))
    this.setData({ filteredLogs: list })
  },

  recomputeFilteredCustomers() {
    const kw = (this.data.customerKeyword || '').trim().toLowerCase()
    const licenses = this.data.licenses || []
    const counts = {}
    licenses.forEach((l) => {
      const k = String(l.customer_id)
      counts[k] = (counts[k] || 0) + 1
    })
    const base = (this.data.customers || []).map((item) => ({
      ...item,
      _licenseCount: counts[String(item.id)] || 0,
    }))
    const list = !kw ? base : base.filter((item) => {
      const text = `${item.company_name || ''} ${item.contact_person || ''} ${item.phone || ''}`.toLowerCase()
      return text.includes(kw)
    })
    this.setData({ filteredCustomers: list })
  },

  recomputeFilteredLicenses() {
    const kw = (this.data.licenseKeyword || '').trim().toLowerCase()
    const status = this.data.selectedLicenseStatus
    const list = (this.data.licenses || []).filter((item) => {
      const match = status === 'all' ? true : (item.status || 'active') === status
      if (!match) return false
      if (!kw) return true
      const customerName = this.getCustomerName(item.customer_id)
      const text = `${item.dongle_id || ''} ${item.machine_alias || ''} ${customerName}`.toLowerCase()
      return text.includes(kw)
    }).map((item) => ({
      ...item,
      _customerName: this.getCustomerName(item.customer_id),
      _statusText: statusText(item.status),
      _statusClass: statusClassFn(item),
    }))
    this.setData({ filteredLicenses: list })
  },

  recomputeFilteredAbnormalLogs() {
    const f = this.data.abnormalReasonFilter
    const src = this.data.abnormalLogs || []
    const filtered = !f ? src : src.filter((l) => (l.reason || '未分类') === f)
    const list = filtered.map((item, idx) => ({
      ...item,
      _key: item.id || `a${idx}`,
      _shortTime: shortTime(item.report_time),
      _footprint: shortFootprint(item.footprint),
    }))
    this.setData({ filteredAbnormalLogs: list })
  },

  // ============ 趋势图绘制 ============
  buildTrendData() {
    const buckets = {}
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const days = this.data.trendDays
    const logs = this.data.logs || []

    if (days > 0) {
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date(today.getTime() - i * 86400000)
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
        buckets[key] = 0
      }
      for (const log of logs) {
        const day = String(log.report_time || '').slice(0, 10)
        if (day in buckets) buckets[day]++
      }
    } else {
      for (const log of logs) {
        const day = String(log.report_time || '').slice(0, 10)
        if (day) buckets[day] = (buckets[day] || 0) + 1
      }
      const keys = Object.keys(buckets).sort()
      if (keys.length > 0) {
        const start = new Date(keys[0])
        const end = today
        for (let d = new Date(start); d <= end; d = new Date(d.getTime() + 86400000)) {
          const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
          if (!(key in buckets)) buckets[key] = 0
        }
      }
    }
    return Object.keys(buckets).sort().map((k) => ({ date: k, count: buckets[k] }))
  },

  drawTrendChart() {
    const data = this.buildTrendData()
    const trendTotal = data.reduce((s, p) => s + p.count, 0)
    this.setData({ trendTotal })

    const ctx = wx.createCanvasContext('trendChart', this)
    if (!ctx) return
    const n = data.length
    if (n === 0) {
      ctx.draw()
      return
    }

    const sys = wx.getSystemInfoSync()
    const rpxToPx = sys.windowWidth / 750
    // page padding 24rpx 左右 + chart-card padding 22rpx 左右 = 46rpx 单边
    const width = sys.windowWidth - 92 * rpxToPx
    const height = 260 * rpxToPx

    const padL = 30 * rpxToPx
    const padR = 16 * rpxToPx
    const padT = 14 * rpxToPx
    const padB = 32 * rpxToPx

    const chartW = width - padL - padR
    const chartH = height - padT - padB

    const maxCount = Math.max(1, ...data.map((d) => d.count))
    const niceMax = Math.ceil(maxCount / 5) * 5 || 5

    // 主题相关颜色
    const isLight = this.data.theme === 'light'
    const gridColor = isLight ? 'rgba(26, 35, 50, 0.12)' : 'rgba(148,163,184,0.18)'
    const labelColor = isLight ? 'rgba(26, 35, 50, 0.6)' : '#94a3b8'

    // 网格
    ctx.setLineWidth(1)
    ctx.setStrokeStyle(gridColor)
    for (let i = 0; i <= 4; i++) {
      const y = padT + (chartH / 4) * i
      ctx.beginPath()
      ctx.moveTo(padL, y)
      ctx.lineTo(padL + chartW, y)
      ctx.stroke()
    }

    // Y 轴刻度
    ctx.setFontSize(10 * rpxToPx)
    ctx.setFillStyle(labelColor)
    ctx.setTextAlign('right')
    ctx.setTextBaseline('middle')
    for (let i = 0; i <= 4; i++) {
      const val = Math.round((niceMax / 4) * (4 - i))
      const y = padT + (chartH / 4) * i
      ctx.fillText(String(val), padL - 8 * rpxToPx, y)
    }

    // 数据点
    const points = data.map((d, i) => {
      const x = padL + (chartW / Math.max(1, n - 1)) * i
      const y = padT + chartH - (d.count / niceMax) * chartH
      return { x, y, count: d.count, date: d.date }
    })

    if (points.length > 1) {
      // 面积填充
      ctx.beginPath()
      ctx.moveTo(points[0].x, padT + chartH)
      points.forEach((p, i) => {
        if (i === 0) ctx.lineTo(p.x, p.y)
        else {
          const prev = points[i - 1]
          const midX = (prev.x + p.x) / 2
          ctx.quadraticCurveTo(midX, prev.y, midX, (prev.y + p.y) / 2)
          ctx.quadraticCurveTo(midX, p.y, p.x, p.y)
        }
      })
      ctx.lineTo(points[points.length - 1].x, padT + chartH)
      ctx.closePath()
      ctx.setFillStyle('rgba(102, 126, 234, 0.22)')
      ctx.fill()

      // 折线
      ctx.beginPath()
      points.forEach((p, i) => {
        if (i === 0) ctx.moveTo(p.x, p.y)
        else {
          const prev = points[i - 1]
          const midX = (prev.x + p.x) / 2
          ctx.quadraticCurveTo(midX, prev.y, midX, (prev.y + p.y) / 2)
          ctx.quadraticCurveTo(midX, p.y, p.x, p.y)
        }
      })
      ctx.setStrokeStyle('#667eea')
      ctx.setLineWidth(2.5 * rpxToPx)
      ctx.stroke()
    }

    // 数据点小圆
    points.forEach((p) => {
      if (p.count > 0) {
        ctx.beginPath()
        ctx.arc(p.x, p.y, 3 * rpxToPx, 0, Math.PI * 2)
        ctx.setFillStyle('#ffffff')
        ctx.fill()
        ctx.setStrokeStyle('#667eea')
        ctx.setLineWidth(2 * rpxToPx)
        ctx.stroke()
      }
    })

    // X 轴标签
    ctx.setFontSize(10 * rpxToPx)
    ctx.setFillStyle(labelColor)
    ctx.setTextAlign('center')
    ctx.setTextBaseline('top')
    const labelStep = Math.ceil(n / 5)
    points.forEach((p, i) => {
      if (i % labelStep === 0 || i === n - 1) {
        const label = p.date.slice(5)
        ctx.fillText(label, p.x, padT + chartH + 8 * rpxToPx)
      }
    })

    ctx.draw()
  },

  // ============ 即将到期点击 → 跳到编辑 ============
  onExpiringTap(e) {
    const dongle = e.currentTarget.dataset.dongle
    const item = this.data.licenses.find((l) => String(l.dongle_id) === String(dongle))
    if (!item) return
    this._navToLicenseForm('edit', item)
  },

  // ============ 最近检测 / 检测日志点击 → 详情 ============
  openRecentLog(e) {
    const idx = Number(e.currentTarget.dataset.index)
    const item = this.data.recentLogs[idx]
    if (!item) return
    this._navToLogDetail(item)
  },

  openLogDetail(e) {
    const idx = Number(e.currentTarget.dataset.index)
    const item = this.data.filteredLogs[idx]
    if (!item) return
    this._navToLogDetail(item)
  },

  _navToLogDetail(item) {
    this._needRefresh = true
    wx.navigateTo({
      url: '/pages/log-detail/index',
      success: (res) => {
        if (res.eventChannel && res.eventChannel.emit) {
          res.eventChannel.emit('setData', { log: item })
        }
      },
    })
  },

  // ============ 安全拦截详情 ============
  openAbnormalDetail(e) {
    const idx = Number(e.currentTarget.dataset.index)
    const item = this.data.filteredAbnormalLogs[idx]
    if (!item) return
    this._needRefresh = true
    wx.navigateTo({
      url: '/pages/abnormal-detail/index',
      success: (res) => {
        if (res.eventChannel && res.eventChannel.emit) {
          res.eventChannel.emit('setData', { item })
        }
      },
    })
  },

  // ============ 授权表单导航 ============
  _navToLicenseForm(type, item) {
    let formData
    if (type === 'add') {
      const dc = this.data.customers[0]
      formData = {
        dongle_id: '', customer_id: dc ? dc.id : '', machine_alias: '',
        hwid: '', expire_date: '', offline_allowed: true, offline_hours: 24, status: 'active',
      }
    } else {
      formData = {
        dongle_id: item.dongle_id,
        customer_id: item.customer_id,
        machine_alias: item.machine_alias || '',
        hwid: item.hwid || '',
        expire_date: item.expire_date || '',
        offline_allowed: !!item.offline_allowed,
        offline_hours: item.offline_hours || 24,
        status: item.status || 'active',
      }
    }
    this._needRefresh = true
    wx.navigateTo({
      url: `/pages/license-form/index?type=${type}`,
      success: (res) => {
        if (res.eventChannel && res.eventChannel.emit) {
          res.eventChannel.emit('setData', { form: formData })
        }
      },
    })
  },

  onEditLicense(e) {
    const dongle = e.currentTarget.dataset.dongle
    const item = this.data.licenses.find((l) => String(l.dongle_id) === String(dongle))
    if (!item) return
    this._navToLicenseForm('edit', item)
  },

  copyDongle(e) {
    const dongle = e.currentTarget.dataset.dongle || ''
    wx.setClipboardData({
      data: String(dongle),
      success: () => wx.showToast({ title: '已复制', icon: 'none' }),
    })
  },

  handleDeleteLicense(e) {
    const dongle = e.currentTarget.dataset.dongle
    const item = this.data.licenses.find((l) => String(l.dongle_id) === String(dongle))
    if (!item) return
    wx.showModal({
      title: '确认删除',
      content: `删除授权 ${item.dongle_id} ？`,
      confirmColor: '#e53e3e',
      success: async (res) => {
        if (!res.confirm) return
        try {
          await deleteLicenseAPI(item.dongle_id)
          wx.showToast({ title: '已删除', icon: 'success' })
          this.fetchAllData()
        } catch (_e) {}
      },
    })
  },

  // ============ 客户表单导航 ============
  _navToCustomerForm(type, item) {
    const formData = type === 'add'
      ? { id: null, company_name: '', contact_person: '', operator_name: '', phone: '', address: '', remark: '' }
      : { ...item }
    this._needRefresh = true
    wx.navigateTo({
      url: `/pages/customer-form/index?type=${type}`,
      success: (res) => {
        if (res.eventChannel && res.eventChannel.emit) {
          res.eventChannel.emit('setData', { form: formData })
        }
      },
    })
  },

  onEditCustomer(e) {
    const id = e.currentTarget.dataset.id
    const item = this.data.customers.find((c) => String(c.id) === String(id))
    if (!item) return
    this._navToCustomerForm('edit', item)
  },

  handleDeleteCustomer(e) {
    const id = e.currentTarget.dataset.id
    const item = this.data.customers.find((c) => String(c.id) === String(id))
    if (!item) return
    wx.showModal({
      title: '确认删除',
      content: `删除客户 ${item.company_name || item.id} ？关联授权将一并删除。`,
      confirmColor: '#e53e3e',
      success: async (res) => {
        if (!res.confirm) return
        try {
          await deleteCustomerAPI(item.id)
          wx.showToast({ title: '已删除', icon: 'success' })
          this.fetchAllData()
        } catch (_e) {}
      },
    })
  },

  onFabTap() {
    if (this.data.licenseSubTab === 'licenses') this._navToLicenseForm('add')
    else this._navToCustomerForm('add')
  },

  // ============ 改密 ============
  openPasswordPanel() {
    this._needRefresh = false
    wx.navigateTo({ url: '/pages/password-form/index' })
  },

  // ============ 退出 ============
  handleLogout() {
    wx.showModal({
      title: '退出登录',
      content: '确定要退出吗？',
      confirmColor: '#e53e3e',
      success: (res) => {
        if (!res.confirm) return
        wx.removeStorageSync('token')
        wx.reLaunch({ url: '/pages/login/index' })
      },
    })
  },

  // ============ 版本管理 ============
  onAddVersion() {
    this._navToVersionForm('add')
  },

  onEditVersion(e) {
    const id = e.currentTarget.dataset.id
    const item = this.data.desktopReleases.find((v) => String(v.id) === String(id))
    if (!item) return
    this._navToVersionForm('edit', item)
  },

  _navToVersionForm(type, item) {
    let formData, forceVal = false, editId = null
    if (type === 'add') {
      const cur = this.data.desktopVersion || {}
      formData = {
        version: '',
        min_supported_version: cur.min_supported_version || cur.version || '',
        download_url: '',
        changelog: '',
      }
    } else {
      formData = {
        version: item.version,
        min_supported_version: item.min_supported_version || '',
        download_url: item.download_url || '',
        changelog: item.changelog || '',
      }
      forceVal = !!item.force_update
      editId = item.id
    }
    this._needRefresh = true
    wx.navigateTo({
      url: `/pages/version-form/index?type=${type}`,
      success: (res) => {
        if (res.eventChannel && res.eventChannel.emit) {
          res.eventChannel.emit('setData', { form: formData, forceUpdate: forceVal, editingId: editId })
        }
      },
    })
  },

  handleRollbackVersion(e) {
    const id = e.currentTarget.dataset.id
    const version = e.currentTarget.dataset.version
    wx.showModal({
      title: '启用此版本',
      content: `将 v${version} 设为当前版本？客户端下次握手会收到它作为最新版。`,
      confirmColor: '#667eea',
      success: async (res) => {
        if (!res.confirm) return
        try {
          await rollbackVersionAPI({ channel: 'desktop', target_release_id: id })
          wx.showToast({ title: '已启用', icon: 'success' })
          this.fetchAllData()
        } catch (_e) {}
      },
    })
  },

  handleDeleteVersion(e) {
    const id = e.currentTarget.dataset.id
    const version = e.currentTarget.dataset.version
    wx.showModal({
      title: '删除版本',
      content: `删除 v${version} 的发布记录？此操作不可恢复。`,
      confirmColor: '#e53e3e',
      success: async (res) => {
        if (!res.confirm) return
        try {
          await deleteVersionAPI(id)
          wx.showToast({ title: '已删除', icon: 'success' })
          this.fetchAllData()
        } catch (_e) {}
      },
    })
  },
})
