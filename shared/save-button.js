// The Save button itself shows the save state, so no status text has to fit
// beside it and the form never reflows (#914). Errors still go to a status line.

const SAVE_BUTTON_LABEL = 'Save';
const SAVED_LABEL_MS = 2000;

function showSaveButtonSaving(btn) {
  clearTimeout(btn._saveResetTimer);
  btn.disabled = true;
  btn.textContent = 'Saving...';
}

// Re-enabled right away; only the label lingers. A new save clears the pending reset.
function showSaveButtonSaved(btn) {
  btn.disabled = false;
  btn.textContent = 'Saved';
  btn._saveResetTimer = setTimeout(() => resetSaveButton(btn), SAVED_LABEL_MS);
}

function resetSaveButton(btn) {
  clearTimeout(btn._saveResetTimer);
  btn.disabled = false;
  btn.textContent = SAVE_BUTTON_LABEL;
}
