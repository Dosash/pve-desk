// Only watch tasks submitted by this instance while the same account is signed in.
function createTaskMonitor(readStatus, completed) {
  const pending = new Map();
  function track(task) {
    if (typeof task.upid !== 'string' || !task.upid.startsWith('UPID:' + task.node + ':') || pending.has(task.upid)) return;
    const watch = { delay: 2000 };
    pending.set(task.upid, watch);
    async function poll() {
      let status;
      try {
        status = await readStatus(task);
        watch.delay = 2000;
      } catch (error) {
        if (pending.get(task.upid) !== watch) return;
        if ([401, 403, 404].includes(error.status)) {
          pending.delete(task.upid);
          return;
        }
        watch.delay = Math.min(watch.delay * 2, 30000);
      }
      if (pending.get(task.upid) !== watch) return;
      if (status?.status === 'stopped' && status.exitstatus) {
        pending.delete(task.upid);
        completed(task, status.exitstatus === 'OK');
      } else {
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
function createTaskBalloons(makeTray, openLog) {
  const visible = new Set();
  function show(task, options) {
    const balloon = makeTray();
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
    } catch {
      close();
    }
  }
  return { show, clear() { for (const close of visible) close(); } };
}

module.exports = { createTaskMonitor, createTaskBalloons };
