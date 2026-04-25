// 检测日志详情页：列表带轻字段进来 + 异步拉 /logs/{id} 补齐重字段
const { getApiOrigin } = require('../../utils/request')
const { getLogDetailAPI } = require('../../utils/api')

const prettyJson = (text) => {
  if (!text) return '-'
  try { return JSON.stringify(JSON.parse(text), null, 2) } catch (_e) { return String(text) }
}

const computeView = (log) => {
  if (!log) return {}
  const total = log.defect_total
  let verdictText = log.verdict || '-'
  if (total === 0 || total === '0') verdictText = 'PASS'
  else if (total > 0) verdictText = 'NG'
  const verdictClass = verdictText === 'PASS' ? 'ok' : verdictText === 'NG' ? 'danger' : 'gray'
  const toUrl = (raw) => {
    if (!raw) return ''
    if (raw.startsWith('data:image') || raw.startsWith('http')) return raw
    return `${getApiOrigin()}${raw}`
  }
  return {
    verdictText,
    verdictClass,
    thumbUrl: toUrl(log.thumbnail_path || log.thumbnail_base64),
    diffUrl: toUrl(log.diff_path || log.diff_base64),
    durationText: log.duration_ms != null ? (log.duration_ms / 1000).toFixed(2) + ' s' : '-',
    paramsPretty: prettyJson(log.parameters),
    footprintPretty: prettyJson(log.footprint),
    sessionShort: (log.session_id || '').slice(0, 16) || '-',
  }
}

Page({
  data: {
    log: null,
    verdictText: '-', verdictClass: 'gray',
    thumbUrl: '', diffUrl: '',
    durationText: '-',
    paramsPretty: '-', footprintPretty: '-',
    sessionShort: '-',
  },

  onLoad() {
    const eventChannel = this.getOpenerEventChannel && this.getOpenerEventChannel()
    if (!eventChannel || typeof eventChannel.on !== 'function') return
    eventChannel.on('setData', async (data) => {
      if (!data || !data.log) return
      const initial = data.log
      this.setData({ log: initial, ...computeView(initial) })
      const id = initial.id
      if (!id) return
      try {
        const detail = await getLogDetailAPI(id)
        if (detail) {
          const merged = { ...initial, ...detail }
          this.setData({ log: merged, ...computeView(merged) })
        }
      } catch (_e) {
        // 拉详情失败时仍展示列表带过来的轻字段，不阻塞用户
      }
    })
  },

  preview(e) {
    const url = e.currentTarget.dataset.url
    if (url) wx.previewImage({ urls: [url], current: 0 })
  },
})
