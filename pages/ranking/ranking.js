const content = require('../../utils/engine/content.js');
const zodiac = require('../../utils/engine/zodiac.js');

Page({
  data: {
    dateKey: '',
    dateLine: '',
    chongLine: '',
    groups: [],
    expanded: {},   // branch -> bool
    hasZodiac: false,
    myBranch: -1,
    inWindow: true,
  },

  onLoad() {
    this.build();
  },

  onShow() {
    if (this.data.dateKey !== content.dateKeyOf(new Date())) this.build();
    if (this._stopDayWatch) this._stopDayWatch();
    this._stopDayWatch = content.watchDay(() => this.build());
  },
  onHide() { if (this._stopDayWatch) this._stopDayWatch(); },
  onUnload() { if (this._stopDayWatch) this._stopDayWatch(); },

  build() {
    const dateKey = content.dateKeyOf(new Date());
    const day = content.getDay(dateKey);
    const a = day.almanac;
    const myBranch = wx.getStorageSync('myZodiac');
    const hasZodiac = Number.isInteger(myBranch) && myBranch >= 0 && myBranch < 12;

    const expanded = {};
    if (hasZodiac) expanded[myBranch] = true;

    this.setData({
      dateKey,
      dateLine: a.month + '月' + a.day + '日 · ' + a.dayGz + '日',
      chongLine: a.inWindow ? '冲' + a.chong + ' 煞' + a.sha + ' · 五行属' + a.dayWuxing : '五行属' + a.dayWuxing,
      groups: day.groups.map(function (g) {
        return { key: g.key, name: g.name, items: g.items };
      }),
      expanded,
      hasZodiac,
      myBranch: hasZodiac ? myBranch : -1,
      inWindow: a.inWindow,
    });
  },

  onToggle(e) {
    const branch = e.currentTarget.dataset.branch;
    const key = 'expanded.' + branch;
    this.setData({ [key]: !this.data.expanded[branch] });
  },

  goAlmanac() {
    wx.navigateTo({ url: '/pages/almanac/almanac' });
  },

  onShareAppMessage() {
    return { title: '今日十二生肖运势', path: '/pages/index/index' };
  },
});
