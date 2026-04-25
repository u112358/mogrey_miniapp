// 后端 admin API 包装层（与 mogrey_web 的 src/api/admin.js 一一对应）
const { request } = require('./request')

// 鉴权
const loginAPI = (data) => request({ url: '/login', method: 'POST', data })
const changePasswordAPI = (data) => request({ url: '/change_password', method: 'POST', data })

// 客户
const getCustomersAPI = () => request({ url: '/customers', method: 'GET' })
const addCustomerAPI = (data) => request({ url: '/customers', method: 'POST', data })
const updateCustomerAPI = (customerId, data) => request({ url: `/customers/${customerId}`, method: 'PUT', data })
const deleteCustomerAPI = (customerId) => request({ url: `/customers/${customerId}`, method: 'DELETE' })

// 授权（license）
const getLicensesAPI = () => request({ url: '/licenses', method: 'GET' })
const addLicenseAPI = (data) => request({ url: '/licenses', method: 'POST', data })
const updateLicenseAPI = (dongleId, data) => request({ url: `/licenses/${dongleId}`, method: 'PUT', data })
const deleteLicenseAPI = (dongleId) => request({ url: `/licenses/${dongleId}`, method: 'DELETE' })

// 检测日志
const getLogsAPI = () => request({ url: '/logs', method: 'GET' })
const getLogDetailAPI = (logId) => request({ url: `/logs/${logId}`, method: 'GET' })
const getInspectionCountAPI = () => request({ url: '/inspection_count', method: 'GET' })

// 异常拦截
const getAbnormalLogsAPI = () => request({ url: '/abnormal_logs', method: 'GET' })

// 版本管理
const getCurrentVersionsAPI = () => request({ url: '/versions/current', method: 'GET' })
const getVersionReleasesAPI = (channel = 'desktop') => request({
  url: `/versions/releases?channel=${encodeURIComponent(channel)}`, method: 'GET',
})
const publishVersionAPI = (data) => request({ url: '/versions/releases', method: 'POST', data })
const updateVersionAPI = (releaseId, data) => request({ url: `/versions/releases/${releaseId}`, method: 'PUT', data })
const deleteVersionAPI = (releaseId) => request({ url: `/versions/releases/${releaseId}`, method: 'DELETE' })
const rollbackVersionAPI = (data) => request({ url: '/versions/rollback', method: 'POST', data })

module.exports = {
  loginAPI, changePasswordAPI,
  getCustomersAPI, addCustomerAPI, updateCustomerAPI, deleteCustomerAPI,
  getLicensesAPI, addLicenseAPI, updateLicenseAPI, deleteLicenseAPI,
  getLogsAPI, getLogDetailAPI, getInspectionCountAPI,
  getAbnormalLogsAPI,
  getCurrentVersionsAPI, getVersionReleasesAPI, publishVersionAPI,
  updateVersionAPI, deleteVersionAPI, rollbackVersionAPI,
}
