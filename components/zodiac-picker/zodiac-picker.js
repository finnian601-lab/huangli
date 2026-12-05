const ZODIAC = require('../../utils/engine/zodiac.js');

Component({
  properties: {
    show: { type: Boolean, value: false },
    current: { type: Number, value: -1 },
  },
  data: {
    cells: [],
  },
  lifetimes: {
    attached() {
      const cells = [];
      for (let b = 0; b < 12; b++) {
        cells.push({
          branch: b,
          zodiac: ZODIAC.ZODIAC[b],
          emoji: ZODIAC.EMOJI[b],
          zhi: ZODIAC.ZHI[b],
        });
      }
      this.setData({ cells });
    },
  },
  methods: {
    onPick(e) {
      const branch = e.currentTarget.dataset.branch;
      this.triggerEvent('select', { branch });
    },
    onClose() {
      this.triggerEvent('close');
    },
    noop() {},
  },
});
