// 入口：生肖仅存本机，无任何登录/授权。
// 云端预留：注册小程序并开通云开发后，在下方 onLaunch 里拉取当日内容
// 并调用 content.setCloudDaily(data) 即可让手写文案覆盖模板文案（详见 tools/import-day.md）。
const content = require('./utils/engine/content.js');

App({
  onLaunch() {
    // 预留示例：
    // wx.cloud.init({ env: 'your-env-id' });
    // const db = wx.cloud.database();
    // db.collection('daily').get().then(res => {
    //   const map = {};
    //   res.data.forEach(doc => { map[doc.date] = doc; });
    //   content.setCloudDaily(map);
    // });
  },
  globalData: {},
});
