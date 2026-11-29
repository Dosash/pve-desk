const { taskOutcome, taskResultRetries, taskPollInterval } = require('./task-result.js');

const notifications = /* i18n-keys */ {
  success: { title: 'Operation completed', iconType: 'info' },
  warning: { title: 'Operation completed with warnings', iconType: 'warning' },
  error: { title: 'Operation failed', iconType: 'error' },
  unknown: { title: 'Result unknown', iconType: 'info' },
};

function taskNotification(result, mode) {
  if (mode === 'off' || (mode === 'errors' && result !== 'error')) return null;
  return notifications[result];
}

// Only watch tasks submitted by this instance while the same account is signed in.
/** @param {(error: Error) => void} [onReadError] */
function createTaskMonitor(readStatus, completed, onReadError = () => {}) {
  const pending = new Map();
  function track(task) {
    if (typeof task.upid !== 'string' || !task.upid.startsWith('UPID:' + task.node + ':') || pending.has(task.upid)) return;
    const watch = { delay: taskPollInterval, stopped: false, retriesLeft: taskResultRetries };
    pending.set(task.upid, watch);
    async function poll() {
      let status;
      try {
        status = await readStatus(task);
        watch.delay = taskPollInterval;
      } catch (error) {
        if (pending.get(task.upid) !== watch) return;
        onReadError(error);
        if ([401, 403, 404].includes(error.status)) {
          pending.delete(task.upid);
          return;
        }
        watch.delay = Math.min(watch.delay * 2, 30000);
      }
      if (pending.get(task.upid) !== watch) return;
      if (status?.status === 'stopped') watch.stopped = true;
      if (watch.stopped && (status?.exitstatus || watch.retriesLeft === 0)) {
        pending.delete(task.upid);
        completed(task, status?.status === 'stopped' ? taskOutcome(status) : 'unknown');
      } else {
        if (watch.stopped) watch.retriesLeft--;
        watch.timer = setTimeout(poll, watch.delay);
      }
    }
    watch.timer = setTimeout(poll, watch.delay);
  }
  function clear() {
    for (const watch of pending.values()) clearTimeout(watch.timer);
    pending.clear();
  }
  return { track, clear };
}

// Windows identifies a balloon click by its notification-area icon. Give concurrent
// messages separate icons so each click identifies its own task, also in portable mode.
/** @param {(error: Error) => void} [onError] */
function createTaskBalloons(makeTray, openLog, onError = () => {}) {
  const visible = new Set();
  function show(task, options) {
    let balloon;
    try {
      balloon = makeTray();
    } catch (error) {
      onError(error);
      return;
    }
    const close = () => {
      if (!visible.delete(close)) return;
      clearTimeout(expiry);
      balloon.destroy();
    };
    const click = () => {
      if (!visible.has(close)) return;
      close();
      openLog(task);
    };
    // The shell can suppress a balloon altogether during quiet time.
    const expiry = setTimeout(close, 15 * 60 * 1000);
    visible.add(close);
    balloon.once('balloon-click', click);
    balloon.once('click', click);
    balloon.once('balloon-closed', close);
    try {
      balloon.setToolTip(options.title);
      balloon.displayBalloon({ ...options, respectQuietTime: true });
    } catch (error) {
      close();
      onError(error);
    }
  }
  return { show, clear() { for (const close of visible) close(); } };
}

module.exports = { createTaskMonitor, createTaskBalloons, taskNotification };
