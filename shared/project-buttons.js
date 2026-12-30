// Project buttons (#855; mobile #915): the selected department's active projects. A click puts
// "Name: " at the head of the note. It is only a hint for agent-scripts' Todo distribution,
// which still decides the subsection. Depends on: departments-api.js, status-report-data.js.

// Every prefix a button has offered (any label), so a pick after switching labels still swaps.
const shownProjectPrefixes = new Set();

// "Yakyu-Gakkai (野球学会)" -> "Yakyu-Gakkai: " (the trailing parenthetical is only a gloss).
function projectPrefix(name) {
  return name.replace(/\s*[（(][^（()）]*[)）]\s*$/, '') + ': ';
}

// isCurrentLabel(label) drops a slow fetch for a label the user has since switched away from.
async function renderProjectButtons(container, textarea, label, { buttonClass, refocus, isCurrentLabel, onPick }) {
  const key = label ? departmentKeyForLabel(label) : null;
  // Cleared before the await so the previous label's buttons never linger while a fetch is
  // pending; a cached fetch resumes before the next paint, so this does not flicker.
  container.innerHTML = '';
  container.classList.add('hidden');
  // books/video_content's status.md subsections are genres, offered by media-buttons.js instead.
  const subsectionProjects = key && !isMediaLabel(label) ? await fetchDepartmentProjectNames(key) : [];
  if (!isCurrentLabel(label)) return;
  const extras = key ? departmentExtraProjectButtons(key) : [];
  const projects = [...new Set([...subsectionProjects, ...extras])];

  container.innerHTML = '';
  container.classList.toggle('hidden', projects.length === 0);
  projects.forEach(name => shownProjectPrefixes.add(projectPrefix(name)));
  projects.forEach((name) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = buttonClass;
    btn.textContent = name;
    btn.addEventListener('click', () => {
      setProjectPrefix(textarea, name, refocus);
      if (onPick) onPick();
    });
    container.appendChild(btn);
  });
}

// Only a prefix of a shown button is replaced, so ordinary text like "Note: …" is never eaten.
function setProjectPrefix(textarea, name, refocus) {
  const current = [...shownProjectPrefixes].find(p => textarea.value.startsWith(p));
  const rest = current ? textarea.value.slice(current.length) : textarea.value;
  textarea.value = projectPrefix(name) + rest;
  if (refocus) {
    textarea.focus();
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
  }
}
