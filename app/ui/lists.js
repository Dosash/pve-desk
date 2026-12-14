'use strict';

// Each page keeps its own controls across samples and navigation, until sign-out.
function listState(page = state.page) {
  return state.lists[page] ??= { query: '', filter: 'all', status: 'all', pinned: false, sort: 'vmid', descending: false };
}

function listControls({ items, title, placeholder, searchText, group, filters, actions = '', options = '', matches = () => true }) {
  const view = listState();
  const term = view.query.trim().toLowerCase();
  const candidates = items.filter(item => matches(item) && (!term || searchText(item).toLowerCase().includes(term)));
  const choices = [['all', tr('All'), () => true], ...filters];
  const selected = choices.find(([key]) => key === view.filter);
  const rows = candidates.filter(selected[2]);
  const active = view.query || view.filter !== 'all' || view.status !== 'all' || view.pinned;
  const count = active ? tr('{used} of {total}', { used: rows.length, total: items.length }) : items.length;
  const segments = choices.map(([key, label, match]) => {
    const n = candidates.filter(match).length;
    return `<button type="button" data-filter="${key}" aria-pressed="${view.filter === key}">${esc(label)}
      <span class="count${n ? ' has-items' : ''}">${n}</span></button>`;
  }).join('');
  const controls = `<div class="filters">
    <div class="title-count"><h2 id="list-title">${esc(title)}</h2><span role="status" class="count">${esc(count)}</span>
      ${active ? btn('reset-list', tr('Reset filters'), 'rotate-cw', 'plain', `title="${esc(tr('Reset filters'))}"`) : ''}</div>
    <div class="guest-tools"><label class="search">${icon('search', 16)}
      <input id="search" type="search" autocomplete="off" spellcheck="false" aria-keyshortcuts="Control+f" placeholder="${esc(placeholder)}" aria-label="${esc(placeholder)}" value="${esc(view.query)}">
      <kbd aria-hidden="true">Ctrl+F</kbd></label>${actions}</div>
    </div><div class="list-filters"><div class="segments" role="group" aria-label="${esc(group)}">${segments}</div>${options}</div>`;
  return { rows, controls };
}

function noMatches() {
  return empty(tr('No results. Try another search or filter.'));
}

function guestSearchText(g) {
  return [guestName(g), g.vmid, guestType(g), g.tags].join(' ');
}

function sortedGuests(rows, { sort, descending }) {
  const names = sort === 'name' ? new Intl.Collator(i18n.language, { numeric: true, sensitivity: 'base' }) : null;
  return rows.sort((a, b) => {
    let order;
    if (names) order = names.compare(guestName(a), guestName(b));
    else {
      // A missing measurement belongs at the bottom in both directions. Zero is a real sample.
      const left = finite(a[sort]), right = finite(b[sort]);
      if (left !== right) return left ? -1 : 1;
      order = left ? a[sort] - b[sort] : 0;
    }
    return (descending ? -order : order) || a.vmid - b.vmid;
  });
}

function guestRows(list, headingId = 'page-title') {
  if (!list.length) return guests().length ? noMatches() : empty(tr('This node has no virtual machines or containers yet.'));
  function header(key, label) {
    if (headingId !== 'page-title') return `<th scope="col">${esc(label)}</th>`;
    const { sort, descending } = listState();
    const active = key === sort;
    const direction = descending ? 'descending' : 'ascending';
    const arrow = !active ? 'arrow-up-down' : descending ? 'arrow-down' : 'arrow-up';
    return `<th scope="col"${active ? ` aria-sort="${direction}"` : ''}><button type="button" data-sort="${key}">${esc(label)}${icon(arrow, 13)}</button></th>`;
  }
  function load(value, ratio, kind) {
    return `<div class="guest-load ${kind}"><span class="compact-label" aria-hidden="true">${kind.toUpperCase()}</span>${esc(value)}${finite(ratio) ? bar(ratio) : ''}</div>`;
  }
  return `<div class="table-scroll"><table class="guest-list" aria-labelledby="${headingId}"><thead><tr>
    ${header('name', tr('Resource name'))}${header('vmid', 'ID')}<th scope="col">${tr('Type')}</th><th scope="col">${tr('Status')}</th>
    ${header('cpu', 'CPU')}${header('mem', tr('Memory'))}</tr></thead><tbody>
    ${list.map(g => `<tr data-guest="${esc(g.id)}">
      <td><div class="guest-name-cell">${favoriteButton(g)}<button class="resource-name" data-guest="${esc(g.id)}">
        <span class="mini-tile ${g.type === 'lxc' ? 'blue' : 'violet'}">${icon(g.type === 'lxc' ? 'box' : 'monitor', 16)}</span>
        <span>${esc(guestName(g))}${g.tags ? `<small>${esc(String(g.tags).split(';').join(' · '))}</small>` : ''}</span></button></div></td>
      <td class="mono">${esc(g.vmid)}</td><td><span class="tag">${g.template ? tr('Template ·') + ' ' : ''}${guestType(g)}</span></td>
      <td>${pill(g.status)}</td><td>${load(fmtPct(cpuPct(g.cpu)), cpuPct(g.cpu), 'cpu')}</td>
      <td><div class="row-end">${load(bytes(g.mem), pct(g.mem, g.maxmem), 'ram')}${icon('chevron-right', 14)}</div></td>
    </tr>`).join('')}</tbody></table></div>`;
}

function guestPage() {
  const view = listState();
  const statusOptions = [['all', tr('All states')], ['running', tr('Running')], ['stopped', tr('Stopped')],
    ['paused', tr('Paused')], ['unknown', tr('Unknown')]];
  const options = `<div class="guest-options"><select id="guest-status" aria-label="${esc(tr('Status'))}">
    ${statusOptions.map(([key, label]) => selectOption(key, label, view.status === key)).join('')}</select>
    ${btn('only-pinned', tr('Pinned only'), 'star', '', `aria-pressed="${view.pinned}"`)}</div>`;
  const { rows, controls } = listControls({
    items: guests(), title: tr('Node guests'), placeholder: tr('Name, ID or tag'), searchText: guestSearchText,
    group: tr('Resource type'), options,
    filters: [['lxc', tr('Containers'), g => g.type === 'lxc'], ['qemu', 'VM', g => g.type === 'qemu']],
    matches: g => {
      const status = g.status === 'suspended' ? 'paused' : g.status || 'unknown';
      return (view.status === 'all' || status === view.status) && (!view.pinned || state.data.favorites?.includes(g.id));
    },
    actions: btn('new-container', tr('Create container'), 'box', 'primary',
      state.data.node.status === 'online' && !state.offline ? '' : 'disabled'),
  });
  return `<section class="card guest-card">${controls}<div id="guest-results">${guestRows(sortedGuests(rows, view))}</div></section>`;
}

document.addEventListener('keydown', e => {
  if (dialog.open || e.isComposing || e.altKey || e.shiftKey || e.metaKey) return;
  if (e.ctrlKey && e.code === 'KeyF') {
    const input = $('#search');
    if (!input) return;
    e.preventDefault();
    input.focus();
    input.select();
  }
});

document.addEventListener('input', e => {
  if (e.target.id !== 'search') return;
  listState().query = e.target.value;
  paint();
});

document.addEventListener('change', e => {
  if (e.target.id !== 'guest-status') return;
  listState().status = e.target.value;
  paint();
});

document.addEventListener('click', e => {
  const control = e.target.closest('[data-filter],[data-sort],[data-act=reset-list],[data-act=only-pinned]');
  if (!control) return;
  const { filter, sort, act } = control.dataset;
  const view = listState();
  if (filter) view.filter = filter;
  if (sort) {
    view.descending = sort === view.sort ? !view.descending : ['cpu', 'mem'].includes(sort);
    view.sort = sort;
  }
  if (act === 'only-pinned') view.pinned = !view.pinned;
  if (act === 'reset-list') Object.assign(view, { query: '', filter: 'all', status: 'all', pinned: false });
  paint();
  if (act === 'reset-list') $('#search').focus();
});
