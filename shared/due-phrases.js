// ── Due quick phrases ─────────────────────────────────────────────────────────
// Natural-language deadline prefixes for Todo notes. agent-scripts'
// github_issues.py resolves them against the issue's creation date and turns
// them into a (due: ...) tag, so no date is computed here.

const DUE_PHRASES = [
  { label: '今日まで', phrase: '今日までに' },
  { label: '明日まで', phrase: '明日までに' },
  { label: '今週中',   phrase: '今週中に' },
  { label: '来週まで', phrase: '来週までに' },
];

function findLeadingDuePhrase(text) {
  const hit = DUE_PHRASES.find(({ phrase }) => text.startsWith(phrase));
  return hit ? hit.phrase : null;
}

// Replaces any leading due phrase with `phrase`; removes it if it is already the one there.
function toggleLeadingDuePhrase(text, phrase) {
  const current = findLeadingDuePhrase(text);
  const rest = current ? text.slice(current.length) : text;
  return current === phrase ? rest : phrase + rest;
}

// Fills `container` with one button per DUE_PHRASES entry, or hides it when
// !visible. Clicking re-renders, so the selected button follows the textarea.
function renderDueButtons(container, textarea, { visible, buttonClass, refocus }) {
  container.innerHTML = '';
  container.classList.toggle('hidden', !visible);
  if (!visible) return;

  const current = findLeadingDuePhrase(textarea.value);
  DUE_PHRASES.forEach(({ label, phrase }) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = buttonClass + (phrase === current ? ' selected' : '');
    btn.textContent = label;
    btn.addEventListener('click', () => {
      textarea.value = toggleLeadingDuePhrase(textarea.value, phrase);
      if (refocus) textarea.focus();
      renderDueButtons(container, textarea, { visible, buttonClass, refocus });
    });
    container.appendChild(btn);
  });
}
