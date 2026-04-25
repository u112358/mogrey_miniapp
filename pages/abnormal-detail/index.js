// 异常拦截详情页：列表传 item，详情解析 footprint JSON
Page({
  data: {
    item: null,
    fp: {},
    footprintJson: '-',
  },

  onLoad() {
    const eventChannel = this.getOpenerEventChannel && this.getOpenerEventChannel()
    if (!eventChannel || typeof eventChannel.on !== 'function') return
    eventChannel.on('setData', (data) => {
      if (!data || !data.item) return
      const item = data.item
      let fp = {}
      let footprintJson = '-'
      if (item.footprint) {
        try {
          const obj = JSON.parse(item.footprint)
          fp = obj
          footprintJson = JSON.stringify(obj, null, 2)
        } catch (_e) {
          footprintJson = String(item.footprint)
        }
      }
      this.setData({ item, fp, footprintJson })
    })
  },
})
