const calendar = require('./calendar');
// Poll at most once a minute, and schedule precisely at the next UTC+8 midnight.
// Visibility/onShow handlers also refresh after suspension. Timer owns no visible text.
function watchDay(onChange, options) {
  options = options || {};
  const now = options.now || function () { return new Date(); };
  const schedule = options.setTimeout || setTimeout;
  const cancel = options.clearTimeout || clearTimeout;
  let current = calendar.dateKeyOf(now());
  let timer = null, stopped = false;
  function tick() {
    if (stopped) return;
    const date = now();
    const key = calendar.dateKeyOf(date);
    if (key !== current) { current = key; onChange(key); }
    if (stopped) return;
    const shifted = date.getTime() + 8 * 3600000;
    const remainder = ((shifted % 86400000) + 86400000) % 86400000;
    const delay = Math.min(60000, 86400000 - remainder + 20);
    timer = schedule(tick, delay);
    if (timer && typeof timer.unref === 'function') timer.unref();
  }
  tick();
  return function () { stopped = true; if (timer !== null) cancel(timer); };
}
module.exports = { watchDay };
