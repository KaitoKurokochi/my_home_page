// ── Config ────────────────────────────────────────────────────────────────────
// Depends on: ../shared/github-client.js (getToken, esc), ../shared/notes-api.js
// (GITHUB_API, parseTitleParts, buildTitle, updateIssue, changeIssueTitleOptimistically, fetchRecentNotes),
// ../shared/note-labels.js (guessLabel, isBookLabel, isVideoLabel, templates),
// ../shared/sync-api.js (pullSync, pushSync)

// ── Tab navigation ────────────────────────────────────────────────────────────

const TAB_NAMES = ['form', 'notes', 'report'];
let currentTabIndex = 0;
let notesLoaded   = false;
let notesLoading  = false;
let reportLoaded  = false;

function switchTab(name) {
  const idx = TAB_NAMES.indexOf(name);
  if (idx === -1) return;

  const panels = document.querySelectorAll('.panel');
  panels.forEach((p, i) => {
    p.classList.remove('active', 'prev');
    if (i === idx) p.classList.add('active');
    else if (i < idx) p.classList.add('prev');
  });

  document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
  currentTabIndex = idx;

  if (name === 'notes'  && !notesLoaded && !notesLoading) { loadNotes(); }
  if (name === 'report' && !reportLoaded) { reportLoaded = true; loadReport(); }
}

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

// ── Swipe navigation ──────────────────────────────────────────────────────────

(function () {
  let startX = 0;

  document.addEventListener('touchstart', e => {
    startX = e.touches[0].clientX;
  }, { passive: true });

  document.addEventListener('touchend', e => {
    const dx = e.changedTouches[0].clientX - startX;
    if (Math.abs(dx) < 50) return;
    const next = dx < 0
      ? Math.min(currentTabIndex + 1, TAB_NAMES.length - 1)
      : Math.max(currentTabIndex - 1, 0);
    if (next !== currentTabIndex) switchTab(TAB_NAMES[next]);
  }, { passive: true });
})();

// ── Mention state ─────────────────────────────────────────────────────────────

let currentMention = null;

// ── Label-specific templates (../shared/note-labels.js) ──────────────────────

function updateNoteTemplate() {
  const textarea = document.getElementById('note-input');
  if (textarea) applyNoteTemplate(textarea, selectedLabel, selectedRoles);
}

// ── Project row (../shared/project-buttons.js) ───────────────────────────────

function renderProjectRow() {
  const row = document.getElementById('project-row');
  const textarea = document.getElementById('note-input');
  if (!row || !textarea) return;
  // No refocus: focusing the textarea would pop up the phone keyboard over the buttons.
  renderProjectButtons(row, textarea, selectedLabel, {
    buttonClass: 'project-pill', refocus: false,
    isCurrentLabel: label => label === selectedLabel, onPick: renderDueRow,
  });
}

// Also used by location.js, which may run before the form exists.
function selectLabelPill(name) {
  selectedLabel = name;
  const labelRow = document.getElementById('label-row');
  if (!labelRow) {
    console.debug('[mobile-note] selectLabelPill: label-row not found, selectedLabel set to', name);
    return;
  }
  labelRow.querySelectorAll('.label-pill').forEach(p => {
    p.classList.toggle('selected', p.textContent.trim() === name);
  });
  renderProjectRow();
  updateNoteTemplate();
  renderMediaRow();
}

function setMention(item) {
  currentMention = item;
  window.labelTouchedByUser = true;
  renderMentionBadge();
  // sourceLabel > departmentKey > section name (departmentKey maps report department to its label)
  const labelCandidate = item.sourceLabel || item.departmentKey || item.section;
  const matched = guessLabel(labelCandidate);
  if (matched) {
    selectLabelPill(matched);
  }
}

function renderMentionBadge() {
  const badge = document.getElementById('mention-badge');
  if (!badge) return;
  if (currentMention) {
    const displaySec = currentMention.sourceLabel || currentMention.section;
    const sec = displaySec ? ` · ${displaySec}` : '';
    badge.classList.remove('hidden');
    badge.querySelector('.mention-badge-text').textContent = `@ ${currentMention.title}`;
    badge.querySelector('.mention-badge-section').textContent = sec;
  } else {
    badge.classList.add('hidden');
  }
}

// ── Token setup ───────────────────────────────────────────────────────────────

window.addEventListener('github-unauthorized', renderTokenSetup);

function renderTokenSetup() {
  const c = document.getElementById('form-container');
  c.innerHTML = `
    <div class="token-setup">
      <p>GitHub トークンが未設定か期限切れ（401）です。Personal Access Token (fine-grained PAT) を入力してください。<br>トークンはこのブラウザのlocalStorageにのみ保存されます。</p>
      <input type="password" id="token-input" class="token-input" placeholder="ghp_xxxxxxxxxxxx" />
      <button class="submit-btn" id="token-save">保存</button>
    </div>
  `;
  document.getElementById('token-save').addEventListener('click', () => {
    const val = document.getElementById('token-input').value.trim();
    if (!val) return;
    localStorage.setItem('NOTE_TOKEN', val);
    init();
  });
}

// ── Form ──────────────────────────────────────────────────────────────────────

let selectedLabel = null;
const selectedRoles = new Set();

// Genre / rating buttons (books, video_content; ../shared/media-buttons.js). No refocus, as the
// project row: the phone keyboard would cover the buttons.
function renderMediaRow() {
  const container = document.getElementById('media-row');
  const textarea = document.getElementById('note-input');
  if (!container || !textarea) return;
  renderMediaButtons(container, textarea, selectedLabel, selectedRoles, {
    rowClass: 'media-button-row', buttonClass: 'due-pill', refocus: false,
  });
}

// Due quick buttons (Todo only)
function renderDueRow() {
  const container = document.getElementById('due-row');
  const textarea = document.getElementById('note-input');
  if (!container || !textarea) return;
  renderDueButtons(container, textarea, {
    visible: selectedRoles.has('Todo'), buttonClass: 'due-pill', refocus: false,
  });
}

function renderForm() {
  const c = document.getElementById('form-container');
  const labels = getLabels();
  const roles  = getRoles();

  if (!selectedLabel && labels.length) {
    // Use location-based default if available (set by location.js), else fall back to first label
    const locDefault = window.defaultLabelForZone;
    selectedLabel = (locDefault && labels.includes(locDefault)) ? locDefault : labels[0];
  }

  c.innerHTML = `
    <form class="note-form" id="note-form" autocomplete="off">

      <div>
        <p class="section-title">Label</p>
        <div class="label-row" id="label-row"></div>
        <div class="project-row hidden" id="project-row"></div>
      </div>

      <div>
        <p class="section-title">Role</p>
        <div class="role-row" id="role-row"></div>
        <div class="due-row hidden" id="due-row"></div>
        <div class="media-row hidden" id="media-row"></div>
      </div>

      <div id="mention-badge" class="mention-badge hidden">
        <span class="mention-badge-text"></span><span class="mention-badge-section"></span>
        <button type="button" class="mention-clear">✕</button>
      </div>

      <textarea id="note-input" class="note-textarea" placeholder="Write a note, task, or idea" rows="5"></textarea>

      <button type="submit" class="submit-btn">Save</button>
      <p id="form-status" class="form-status"></p>

    </form>
  `;

  const labelRow = document.getElementById('label-row');

  function addLabelPill(l) {
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'label-pill' + (l === selectedLabel ? ' selected' : '');
    pill.textContent = l;
    pill.dataset.label = l;
    pill.addEventListener('click', () => {
      window.labelTouchedByUser = true;
      selectLabelPill(l);
    });
    labelRow.appendChild(pill);
  }

  labels.forEach(l => addLabelPill(l));

  const roleRow = document.getElementById('role-row');
  roles.forEach(({ key, icon }) => {
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'role-pill' + (selectedRoles.has(key) ? ' selected' : '');
    pill.textContent = icon;
    pill.dataset.label = key;
    pill.addEventListener('click', () => {
      if (selectedRoles.has(key)) {
        selectedRoles.delete(key);
        pill.classList.remove('selected');
      } else {
        selectedRoles.clear();
        roleRow.querySelectorAll('.role-pill').forEach(p => p.classList.remove('selected'));
        selectedRoles.add(key);
        pill.classList.add('selected');
      }
      renderDueRow();
      updateNoteTemplate();
      renderMediaRow();
    });
    roleRow.appendChild(pill);
  });

  renderProjectRow();
  updateNoteTemplate();
  renderDueRow();
  renderMediaRow();
  document.getElementById('note-input').addEventListener('input', () => {
    renderDueRow();
    renderMediaRow();
  });

  document.getElementById('mention-badge').querySelector('.mention-clear').addEventListener('click', () => {
    currentMention = null;
    renderMentionBadge();
  });

  renderMentionBadge();

  document.getElementById('note-form').addEventListener('submit', async e => {
    e.preventDefault();
    const text = document.getElementById('note-input').value.trim();
    if (!selectedLabel) {
      showFormError('Please select a label.');
      return;
    }
    if (!text && !selectedRoles.has('Done')) return;

    const btn = document.querySelector('.submit-btn');
    clearFormError();
    showSaveButtonSaving(btn);

    const refLine  = currentMention ? (() => {
      // Strip both "(#NNN)" and "(#NNN, label_key)" suffixes from the title.
      // No label/section suffix here (unlike the mention badge) — agent-scripts'
      // github_issues.py matches this line against the original status.md text
      // verbatim when there's no issue number to key off of, so anything appended
      // here would break that match (see status.md/history.md 2026-09-30).
      const cleanTitle = currentMention.title.replace(/\s*\(#\d+(?:,\s*[^)]+)?\)$/, '');
      const num = currentMention.number != null ? `#${currentMention.number} ` : '';
      return `ref: ${num}${cleanTitle}\n\n`;
    })() : '';
    const body  = refLine + text;
    const title = buildTitle(selectedLabel, [...selectedRoles]);

    try {
      const res = await fetchGithubApi(GITHUB_API, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${getToken()}`,
          'Accept': 'application/vnd.github+json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ title, body, labels: ['note'] }),
      });
      if (res.status === 401) {  // fetchGithubApi() already showed the token setup
        resetSaveButton(btn);
        return;
      }
      if (!res.ok) throw new Error(`${res.status}`);

      // Roles stay selected (as on desktop) so several Todos can be written in a row.
      document.getElementById('note-input').value = '';
      currentMention = null;
      renderMentionBadge();
      renderDueRow();
      showSaveButtonSaved(btn);
      notesLoaded = false;
    } catch (err) {
      resetSaveButton(btn);
      showFormError(`Error: ${err.message}`);
    }
  });
}

let formErrorTimer = null;
const FORM_ERROR_MS = 6000;

function showFormError(message) {
  const status = document.getElementById('form-status');
  if (!status) return;
  clearTimeout(formErrorTimer);
  status.textContent = message;
  status.title = message;
  formErrorTimer = setTimeout(clearFormError, FORM_ERROR_MS);
}

function clearFormError() {
  clearTimeout(formErrorTimer);
  const status = document.getElementById('form-status');
  if (!status) return;
  status.textContent = '';
  status.title = '';
}

// ── Notes list ────────────────────────────────────────────────────────────────

// esc() (HTML-escape only) comes from ../shared/github-client.js; this adds the
// newline→<br> conversion needed when rendering an issue body as HTML.
function esc2(str) {
  return esc(str).replace(/\n/g, '<br>');
}


let _dropdown = null;
function closeDropdown() { if (_dropdown) { _dropdown.remove(); _dropdown = null; } }
document.addEventListener('click', closeDropdown);

function showDropdown(anchor, options, onSelect) {
  closeDropdown();
  const rect = anchor.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'edit-dropdown';
  const top = rect.bottom + 6;
  el.style.top  = `${Math.min(top, window.innerHeight - 200)}px`;
  el.style.left = `${Math.max(8, rect.left)}px`;
  el.addEventListener('click', e => e.stopPropagation());
  options.forEach(({ label, value }) => {
    const row = document.createElement('div');
    row.className = 'edit-dropdown-item';
    row.textContent = label;
    row.addEventListener('click', () => { closeDropdown(); onSelect(value); });
    el.appendChild(row);
  });
  document.body.appendChild(el);
  _dropdown = el;
}

function buildNoteItem(issue) {
  const date = new Date(issue.created_at).toLocaleDateString('ja-JP', {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  });
  const { label, roles } = parseTitleParts(issue.title);
  const roleIconMap = Object.fromEntries(getRoles().map(({ key, icon }) => [key, icon]));

  const item = document.createElement('div');
  item.className = 'note-item';

  function replaceWith(newTitle) {
    item.replaceWith(buildNoteItem({ ...issue, title: newTitle }));
  }

  const tagsDiv = document.createElement('div');
  tagsDiv.className = 'note-item-tags';

  if (label) {
    const tag = document.createElement('span');
    tag.className = 'note-item-tag';
    tag.textContent = label;
    tag.addEventListener('click', e => {
      e.stopPropagation();
      const opts = getLabels().filter(l => departmentKeyForLabel(l) !== departmentKeyForLabel(label)).map(l => ({ label: l, value: l }));
      showDropdown(tag, opts, newLabel => {
        const t = buildTitle(newLabel, roles);
        changeIssueTitleOptimistically(issue, t, replaceWith);
      });
    });
    tagsDiv.appendChild(tag);
  }

  roles.forEach(roleKey => {
    const span = document.createElement('span');
    span.className = 'note-item-role';
    span.textContent = roleIconMap[roleKey] ?? roleKey;
    span.title = roleKey;
    span.addEventListener('click', e => {
      e.stopPropagation();
      const t = buildTitle(label, roles.filter(r => r !== roleKey));
      changeIssueTitleOptimistically(issue, t, replaceWith);
    });
    tagsDiv.appendChild(span);
  });

  if (roles.length === 0) {
    const addRoleBtn = document.createElement('button');
    addRoleBtn.className = 'note-item-add-role';
    addRoleBtn.textContent = '+';
    addRoleBtn.title = 'ロールを追加';
    addRoleBtn.addEventListener('click', e => {
      e.stopPropagation();
      const options = getRoles().map(({ key, icon }) => ({ label: `${icon} ${key}`, value: key }));
      showDropdown(addRoleBtn, options, roleKey => {
        const t = buildTitle(label, [roleKey]);
        changeIssueTitleOptimistically(issue, t, replaceWith);
      });
    });
    tagsDiv.appendChild(addRoleBtn);
  }

  const mentionBtn = document.createElement('button');
  mentionBtn.className = 'note-item-mention-btn';
  mentionBtn.textContent = '@';
  mentionBtn.title = 'このノートをメンション';
  mentionBtn.addEventListener('click', e => {
    e.stopPropagation();
    const bodyLines = (issue.body || '').split('\n').filter(l => l.trim());
    const displayText = bodyLines[0] || issue.title;
    setMention({ title: displayText, section: label, number: issue.number });
    switchTab('form');
  });
  tagsDiv.appendChild(mentionBtn);

  item.appendChild(tagsDiv);

  const body = document.createElement('p');
  body.className = 'note-item-body';
  body.innerHTML = esc2(issue.body || issue.title);
  item.appendChild(body);

  const dateSpan = document.createElement('span');
  dateSpan.className = 'note-item-date';
  dateSpan.textContent = date;
  item.appendChild(dateSpan);

  return item;
}

const NOTES_CACHE_KEY = 'mobile_notes_cache';

function renderNoteItems(c, issues) {
  c.innerHTML = '';
  if (!issues.length) { c.innerHTML = '<p class="placeholder">No notes yet</p>'; return; }
  issues.forEach(issue => c.appendChild(buildNoteItem(issue)));
}

async function loadNotes() {
  notesLoading = true;
  const c = document.getElementById('notes-container');

  let hasCached = false;
  try {
    const cached = JSON.parse(localStorage.getItem(NOTES_CACHE_KEY));
    if (cached && cached.items) {
      renderNoteItems(c, cached.items);
      hasCached = true;
    }
  } catch (_) {}

  if (!hasCached) c.innerHTML = '<p class="placeholder">Loading...</p>';

  try {
    const issues = await fetchRecentNotes();
    localStorage.setItem(NOTES_CACHE_KEY, JSON.stringify({ ts: Date.now(), items: issues }));
    renderNoteItems(c, issues);
    notesLoaded  = true;
    notesLoading = false;
  } catch (err) {
    notesLoading = false;
    if (!hasCached) c.innerHTML = `<p class="error-msg">読み込み失敗: ${err.message}</p>`;
  }
}

// ── Notes refresh button ──────────────────────────────────────────────────────

document.getElementById('notes-refresh-btn').addEventListener('click', () => {
  if (notesLoading) return;
  const btn = document.getElementById('notes-refresh-btn');
  btn.classList.add('spinning');
  notesLoaded = false;
  loadNotes().finally(() => btn.classList.remove('spinning'));
});

// ── Init ──────────────────────────────────────────────────────────────────────

async function init() {
  if (!getToken()) { renderTokenSetup(); return; }
  pullSync();
  await fetchDepartmentLabels();
  prefetchAllDepartmentProjectNames(knownDepartmentKeys());
  renderForm();
  loadNotes();
  reportLoaded = true;
  loadReport();
}

init();
