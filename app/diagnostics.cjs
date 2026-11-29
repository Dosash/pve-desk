'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { getSystemErrorMap } = require('node:util');

const maxLogBytes = 128 * 1024;
const events = new Set([
  'startup', 'portable-profile', 'restore-session', 'renew-session', 'clear-session',
  'window-close', 'renderer-gone', 'close-consoles', 'task-poll', 'task-result', 'task-notification',
  'uncaught-exception', 'unhandled-rejection',
]);
const reasons = new Set([
  ...Array.from(getSystemErrorMap().values(), ([name]) => name),
  'MODULE_NOT_FOUND', 'ERR_INVALID_ARG_TYPE', 'ERR_INVALID_ARG_VALUE',
  'Error', 'TypeError', 'ReferenceError', 'SyntaxError', 'RangeError', 'URIError', 'AggregateError',
  'failed', 'unknown', 'abnormal-exit', 'killed', 'crashed', 'oom',
  'launch-failed', 'integrity-failure', 'memory-eviction',
]);

// Messages, stack traces and remote exit statuses may contain credentials, paths or hostnames.
// Keep only a known error code/class and, when available, the first frame in a loaded app module.
function errorReason(error) {
  for (const item of [error?.cause, error]) {
    if (reasons.has(item?.code)) return item.code;
    if (Number.isInteger(item?.status) && item.status >= 400 && item.status <= 599) return 'HTTP ' + item.status;
  }
  if (reasons.has(error)) return error;
  return reasons.has(error?.name) ? error.name : 'Error';
}

function appFrame(error) {
  if (typeof error?.stack !== 'string') return '';
  for (const frame of error.stack.split('\n')) {
    if (!frame.trimStart().startsWith('at ')) continue;
    const offset = frame.lastIndexOf(__dirname + path.sep);
    if (offset < 0) continue;
    const candidate = frame.slice(offset + __dirname.length + 1).replace(/\)$/, '');
    if (validFrame(candidate)) return candidate;
  }
  return '';
}

function validFrame(frame) {
  const match = /^([a-z-]+\.(?:cjs|js)):[1-9]\d{0,4}:[1-9]\d{0,4}$/.exec(frame);
  return match && Object.hasOwn(require.cache, path.join(__dirname, match[1]));
}

function validLine(line) {
  const [time, event, reason, frame, ...extra] = line.split('\t');
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(time)
    && events.has(event) && (reasons.has(reason) || /^HTTP [45]\d\d$/.test(reason))
    && (frame === undefined || validFrame(frame)) && !extra.length;
}

function createDiagnostics(profile) {
  function logPath() {
    return path.join(profile(), 'diagnostics.log');
  }
  function record(event, error) {
    if (!events.has(event)) return;
    try {
      const line = [new Date().toISOString(), event, errorReason(error), appFrame(error)].filter(Boolean).join('\t') + '\n';
      const file = logPath();
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const size = fs.statSync(file, { throwIfNoEntry: false })?.size || 0;
      if (size + Buffer.byteLength(line) > maxLogBytes) fs.renameSync(file, file + '.1');
      fs.appendFileSync(file, line, { mode: 0o600 });
    } catch {
      // A read-only or full profile must not break the error handler or prevent a fatal exit.
    }
  }
  function report(version) {
    const file = logPath();
    const lines = [`PVE Desk ${version} | ${process.platform} ${process.arch} | Electron ${process.versions.electron || '-'}`];
    for (const part of [file + '.1', file]) {
      const stat = fs.statSync(part, { throwIfNoEntry: false });
      if (!stat?.isFile() || stat.size > maxLogBytes) continue;
      for (const line of fs.readFileSync(part, 'utf8').split('\n')) {
        if (validLine(line)) lines.push(line);
      }
    }
    return lines.join('\n');
  }
  return { record, report };
}

function installFatalHandlers(diagnostics, exit) {
  function fatal(event, error) {
    try {
      diagnostics.record(event, error);
    } finally {
      exit(1);
    }
  }
  const exception = error => fatal('uncaught-exception', error);
  const rejection = error => fatal('unhandled-rejection', error);
  process.prependListener('uncaughtException', exception);
  process.prependListener('unhandledRejection', rejection);
  return () => {
    process.off('uncaughtException', exception);
    process.off('unhandledRejection', rejection);
  };
}

module.exports = { createDiagnostics, installFatalHandlers, maxLogBytes };
