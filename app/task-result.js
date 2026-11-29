'use strict';

const taskResultRetries = 3;
const taskPollInterval = 2000;
const taskResultStyles = /* i18n-keys */ {
  success: ['Successful', 'green'],
  warning: ['With warnings', 'amber'],
  error: ['Error', 'error'],
  unknown: ['Result unknown', ''],
  running: ['In progress', 'amber'],
};

// The task list puts the exit status in "status". The detail endpoint reports
// the lifecycle there and supplies a separate "exitstatus" once available.
function taskOutcome(task) {
  const stopped = task.status === 'stopped';
  const result = stopped ? task.exitstatus : task.status;
  if (!stopped && !task.endtime && (!result || /^running$/i.test(result))) return 'running';
  if (!result || /^(?:unknown|unexpected status|running)$/i.test(result)) return 'unknown';
  if (result === 'OK') return 'success';
  if (/^WARNINGS:\s*\d+/i.test(result)) return 'warning';
  return 'error';
}

function taskLogResult(task, tr) {
  const [label] = taskResultStyles[taskOutcome(task)];
  return task.exitstatus && task.exitstatus !== 'OK' ? tr(label) + ' · ' + task.exitstatus : tr(label);
}

if (typeof module !== 'undefined') module.exports = { taskOutcome, taskResultRetries, taskPollInterval };
