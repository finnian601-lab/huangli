const content = require('../../utils/engine/content.js');

Page({
  data: {
    a: null,      // 黄历
    dress: null,  // 穿衣
    inWindow: true,
  },

  onLoad() {
    this.build();
  },
  onShow() {
    if (!this.data.a || this.data.a.dateKey !== content.dateKeyOf(new Date())) this.build();
    if (this._stopDayWatch) this._stopDayWatch();
    this._stopDayWatch = content.watchDay(() => this.build());
  },
  onHide() { if (this._stopDayWatch) this._stopDayWatch(); },
  onUnload() { if (this._stopDayWatch) this._stopDayWatch(); },
  build() {
    const dateKey = content.dateKeyOf(new Date());
    const day = content.getDay(dateKey);
    // gradeKey：给穿衣五档一个 ASCII 类名键（吉→g1 … 不宜→g5）
    const dress = day.dress.map(function (d, i) {
      return Object.assign({}, d, { gradeKey: 'g' + (i + 1) });
    });
    this.setData({
      a: day.almanac,
      dress,
      inWindow: day.almanac.inWindow,
    });
  },

  onShareAppMessage() {
    const a = this.data.a;
    return {
      title: a.month + '月' + a.day + '日黄历 · 宜忌吉时穿衣指南',
      path: '/pages/index/index',
    };
  },
});
