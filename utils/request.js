// HTTP 请求封装：附 token、统一处理 401 / 业务码、Promise 化
// 与 mogrey_web 的 src/utils/request.js 同思路，差别是用 wx.request 而非 axios

const DEFAULT_BASE_URL = 'https://mogrey.bingzhanghu.com/api/admin'
const BASE_URL_KEY = 'api_base_url'

const normalizeBaseUrl = (url) => {
  const clean = (url || '').trim().replace(/\/+$/, '')
  return clean || DEFAULT_BASE_URL
}

const getBaseUrl = () => {
  const saved = wx.getStorageSync(BASE_URL_KEY)
  // 自动修复：缓存里如果是老 IP / http 地址，强制丢弃用新默认域名
  if (saved && /1\.94\.40\.48|http:\/\//.test(saved)) {
    wx.removeStorageSync(BASE_URL_KEY)
    return DEFAULT_BASE_URL
  }
  return normalizeBaseUrl(saved)
}

const getApiOrigin = () => {
  const base = getBaseUrl()
  return base.replace(/\/api\/admin\/?$/i, '')
}

const setBaseUrl = (url) => {
  const normalized = normalizeBaseUrl(url)
  wx.setStorageSync(BASE_URL_KEY, normalized)
  return normalized
}

const clearTokenAndBackToLogin = () => {
  wx.removeStorageSync('token')
  wx.showToast({ title: '登录已失效，请重新登录', icon: 'none' })
  setTimeout(() => {
    wx.reLaunch({ url: '/pages/login/index' })
  }, 300)
}

/**
 * 通用 request：返回 Promise<resolved data>，约定后端 {code, msg, data}
 * @param {{ url:string, method?:'GET'|'POST'|'PUT'|'DELETE', data?:object, header?:object }} options
 */
const request = (options) => {
  const token = wx.getStorageSync('token')
  return new Promise((resolve, reject) => {
    wx.request({
      url: `${getBaseUrl()}${options.url}`,
      method: options.method || 'GET',
      data: options.data || {},
      header: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.header,
      },
      success: (res) => {
        const data = res.data || {}
        const statusCode = Number(res.statusCode || 0)

        // 严格的鉴权失败：HTTP 401 或 业务 code:401
        if (statusCode === 401 || data.code === 401 || data.detail === 'Invalid token') {
          clearTokenAndBackToLogin()
          reject(data)
          return
        }

        if (statusCode >= 400) {
          wx.showToast({ title: data.detail || data.msg || '请求失败', icon: 'none' })
          reject(data)
          return
        }

        if (typeof data.code !== 'undefined' && data.code !== 200) {
          wx.showToast({ title: data.msg || '操作失败', icon: 'none' })
          reject(data)
          return
        }

        resolve(typeof data.data !== 'undefined' ? data.data : data)
      },
      fail: (err) => {
        wx.showToast({ title: '网络连接失败', icon: 'none' })
        reject(err)
      },
    })
  })
}

module.exports = {
  DEFAULT_BASE_URL,
  getBaseUrl,
  getApiOrigin,
  setBaseUrl,
  clearTokenAndBackToLogin,
  request,
}
