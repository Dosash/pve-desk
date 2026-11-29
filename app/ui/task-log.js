'use strict';

const taskNames = /* i18n-keys */ {
  vzstart: 'Start container',
  vzstop: 'Stop container',
  vzshutdown: 'Shut down container',
  vzreboot: 'Reboot container',
  qmstart: 'Start VM',
  qmshutdown: 'Shut down VM',
  qmstop: 'Stop VM',
  qmreboot: 'Reboot VM',
  vzdump: 'Backup',
  aptupdate: 'Update package list',
  vncshell: 'Node console',
  vncproxy: 'VM console',
  vzcreate: 'Create LXC container',
  vzclone: 'Clone container',
  vzmigrate: 'Migrate container',
  vzmount: 'Mount container',
  startall: 'Start guests',
  stopall: 'Shut down guests',
  spiceproxy: 'SPICE console',
  termproxy: 'Terminal',
  download: 'Download file',
  imgcopy: 'Copy image',
};

function taskResultPill(outcome) {
  const [label, color] = taskResultStyles[outcome] || taskResultStyles.unknown;
  return `<span class="pill ${color}"><i></i>${esc(tr(label))}</span>`;
}
function taskPage() {
  const list = state.data.tasks;
  if (state.data.unavailable.includes('tasks')) return empty(tr('Could not load the task log.'));
  const rows = list.map((t) => `<tr data-task="${esc(t.upid)}">
    <td><button data-task="${esc(t.upid)}" class="resource-name">${icon('terminal', 15)} ${esc((Object.hasOwn(taskNames, t.type) ? tr(taskNames[t.type]) : t.type))} ${esc(t.id || '')}</button></td>
    <td>${tr('{date} at {time}', { date: dateOf(t.starttime * 1000), time: timeOf(t.starttime * 1000) })}</td><td class="mono">${esc(t.user)}</td>
    <td><div class="row-end">${taskResultPill(taskOutcome(t))}${icon('chevron-right', 14)}</div></td></tr>`).join('');
  return `<section class="card guest-card"><div class="card-head"><div class="title-count"><h2 id="recent-tasks">${tr('Recent tasks')}</h2><span class="count">${list.length}</span></div></div>
    ${list.length ? `<div class="table-scroll"><table aria-labelledby="recent-tasks"><thead><tr><th scope="col">${tr('Operation')}</th><th scope="col">${tr('Start time')}</th><th scope="col">${tr('User')}</th><th scope="col">${tr('Result')}</th></tr></thead><tbody>${rows}</tbody></table></div>` : empty(tr('No tasks yet.'))}</section>`;
}

function taskDetail(node, upid, next) {
  const head = `<div class="dialog-head"><div class="tile blue">${icon('terminal', 20)}</div>${closeButton()}</div><h2 id="dialog-title" tabindex="-1">${tr('Operation log')}</h2>`;
  let cursor = 0;
  let resultRetries = taskResultRetries;
  return watchDialog(head, async (current) => {
    const { status, log, more } = await call('task', node, upid, cursor);
    if (!current()) return;
    modal(
      head +
        details([
          [tr('Operation'), (Object.hasOwn(taskNames, status.type) ? tr(taskNames[status.type]) : status.type)],
          [tr('Node'), node],
          [tr('Result'), taskLogResult(status, tr)],
        ]) +
        `<pre id="operation-log" aria-label="${esc(tr('Operation output'))}"></pre>` +
        (next && !more && status.status === 'stopped' ? btn('task-next', next.label, 'arrow-right') : ''),
    );
    const box = $('#operation-log');
    if (log.length) {
      const atEnd = box.scrollHeight - box.scrollTop - box.clientHeight <= 3;
      const text = log.map((row) => row.t).join('\n');
      if (!cursor) box.textContent = text;
      else box.append(document.createTextNode('\n' + text));
      cursor += log.length;
      if (atEnd) box.scrollTop = box.scrollHeight;
    } else if (!cursor) box.textContent = tr('The log is empty.');
    const nextButton = $('[data-act=task-next]', dialog);
    if (nextButton) nextButton.onclick = () => next.run(status.exitstatus === 'OK');
    if (more) return 0;
    if (status.status === 'stopped' && !status.exitstatus && resultRetries > 0) {
      resultRetries--;
      return taskPollInterval;
    }
    return status.status === 'running' ? intervalMs : null;
  });
}

function openTaskFromList(el) {
  const upid = el.dataset.task;
  const node = el.dataset.node || state.data.tasks.find((row) => row.upid === upid)?.node;
  if (node) return taskDetail(node, upid);
}

window.desk.onTaskNotification((node, upid) => {
  if (state.username) void taskDetail(node, upid);
});
