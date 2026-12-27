// ── Shared sync: roles ↔ vault's my_home_page/runtime/sync.json ──────────────
// Used by both note.js/sync.js (desktop) and app.js/sync.js (mobile).
// Depends on: shared/github-client.js (GITHUB_OWNER, NOTES_REPO, getToken)
//
// Only roles are synced. Reads/writes the 'note_roles' localStorage key (NOTE_ROLES_KEY) directly,
// not through each side's getRoles() (whose defaults intentionally differ), so it behaves the same
// on either page.
//
// pushSync() fetches the current file, merges roles into it (preserving unrelated fields like
// "groups") and PUTs, without sha when the file doesn't exist yet, retrying once on 409 (stale sha).
//
// All failures are silent: sync is best-effort and never blocks the UI.

const NOTE_ROLES_KEY = 'note_roles';

const SYNC_FILE    = 'my_home_page/runtime/sync.json';
const SYNC_API     = `https://api.github.com/repos/${GITHUB_OWNER}/${NOTES_REPO}/contents/${SYNC_FILE}`;
const SYNC_SHA_KEY = 'mypage_sync_sha';

function _syncHeaders() {
  return {
    'Authorization': `Bearer ${getToken()}`,
    'Accept': 'application/vnd.github+json',
    'Content-Type': 'application/json',
  };
}

// Pull remote → localStorage, then re-render whichever UI this page has (desktop's renderRoleBar
// or mobile's renderForm).
async function pullSync() {
  if (!getToken()) return;
  try {
    const res = await fetchGithubApi(SYNC_API, { headers: _syncHeaders() });
    if (!res.ok) return;
    const data = await res.json();
    const content = JSON.parse(decodeURIComponent(escape(atob(data.content.replace(/\n/g, '')))));
    localStorage.setItem(SYNC_SHA_KEY, data.sha);
    if (content.roles  !== undefined) localStorage.setItem(NOTE_ROLES_KEY,  JSON.stringify(content.roles));
    if (typeof renderRoleBar  === 'function' && document.getElementById('note-role-bar'))  renderRoleBar();
    if (typeof renderForm     === 'function' && document.getElementById('form-container')) renderForm();
  } catch (_) { /* silent */ }
}

// Push localStorage → remote.
async function pushSync() {
  if (!getToken()) return;
  const rolesRaw = localStorage.getItem(NOTE_ROLES_KEY);
  try {
    const sha = await updateJsonFile(SYNC_FILE, (existing) => {
      const payload = { ...existing };
      if (rolesRaw !== null) payload.roles = JSON.parse(rolesRaw);
      return payload;
    }, 'sync');
    localStorage.setItem(SYNC_SHA_KEY, sha);
  } catch (_) { /* silent */ }
}
