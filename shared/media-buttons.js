// Genre / rating buttons for books and video_content notes. A click fills the template's
// "ジャンル: " / "評価: " line (shared/note-labels.js), which agent-scripts' lib/media_log_sync.py
// reads as is; clicking the selected one again clears it. Rating only on the "done" template
// (any role but Todo, as noteTemplateFor()).
// Depends on: departments-api.js (departmentGenres), note-labels.js (isMediaLabel).

const MEDIA_RATINGS = ['excellent', 'great', 'good', 'fine'];

function templateFieldPattern(key) {
  return new RegExp(`^(${key}\\s*[:：])[ \\t]*(.*)$`, 'm');
}

// null when the textarea has no "key:" line.
function templateFieldValue(text, key) {
  const m = text.match(templateFieldPattern(key));
  return m ? m[2].trim() : null;
}

// Rewrites the "key:" line, or appends one if the user deleted it.
function setTemplateField(text, key, value) {
  const pattern = templateFieldPattern(key);
  if (pattern.test(text)) return text.replace(pattern, (_, head) => `${head} ${value}`);
  return `${text.replace(/\n*$/, '\n')}${key}: ${value}\n`;
}

function mediaButtonGroups(label, roles) {
  const genres = isMediaLabel(label) ? departmentGenres(departmentKeyForLabel(label)) : [];
  if (!genres.length) return [];
  return roles.has('Todo') ? [['ジャンル', genres]] : [['ジャンル', genres], ['評価', MEDIA_RATINGS]];
}

// Re-renders itself on click so the selected button follows the textarea; callers also
// re-render on label/role changes and on input.
function renderMediaButtons(container, textarea, label, roles, { rowClass, buttonClass, refocus }) {
  const groups = mediaButtonGroups(label, roles);
  container.innerHTML = '';
  container.classList.toggle('hidden', groups.length === 0);

  groups.forEach(([key, values]) => {
    const row = document.createElement('div');
    row.className = rowClass;
    const current = templateFieldValue(textarea.value, key);
    values.forEach((value) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = buttonClass + (value === current ? ' selected' : '');
      btn.textContent = value;
      btn.addEventListener('click', () => {
        textarea.value = setTemplateField(textarea.value, key, value === current ? '' : value);
        if (refocus) textarea.focus();
        renderMediaButtons(container, textarea, label, roles, { rowClass, buttonClass, refocus });
      });
      row.appendChild(btn);
    });
    container.appendChild(row);
  });
}
