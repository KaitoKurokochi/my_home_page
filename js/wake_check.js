// ── Wake-up check (top bar, right of the calendar) ───────────────────────────
// "Wake up at 6" for today, plus the current streak. Dates checked live in vault's
// my_home_page/runtime/wake_log.json as {"dates": ["YYYY-MM-DD", ...]} (sorted, unique).
// Depends on: shared/github-client.js (githubFetch, updateJsonFile, getToken, localDateString)

const WAKE_LOG_FILE = 'my_home_page/runtime/wake_log.json';

function previousDateString(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return localDateString(new Date(y, m - 1, d - 1));
}

// Consecutive checked days ending today, or ending yesterday while today is not checked yet
// (so the streak doesn't read 0 every morning before the check).
function wakeStreak(dates, todayStr) {
  const checked = new Set(dates);
  let day = checked.has(todayStr) ? todayStr : previousDateString(todayStr);
  let count = 0;
  while (checked.has(day)) {
    count++;
    day = previousDateString(day);
  }
  return count;
}

function withDateChecked(dates, dateStr, checked) {
  const rest = dates.filter(d => d !== dateStr);
  return (checked ? [...rest, dateStr] : rest).sort();
}

function renderWakeCheck(button, dates, todayStr) {
  const checked = dates.includes(todayStr);
  const streak = wakeStreak(dates, todayStr);
  button.classList.toggle('checked', checked);
  button.setAttribute('aria-pressed', String(checked));
  // Two-line label keeps the button narrow enough for the 360px right column.
  button.innerHTML = `
    <span class="wake-check-main">
      <span class="wake-check-box">${checked ? '☑' : '☐'}</span>
      <span class="wake-check-label">Wake up<br>at 6</span>
    </span>
    ${streak > 0 ? `<span class="wake-check-streak">${streak}日連続</span>` : ''}`;
}

async function initWakeCheck() {
  const button = document.getElementById('wake-check');
  if (!button || !getToken()) return;

  const todayStr = localDateString();
  let dates = [];
  try {
    dates = JSON.parse(await githubFetch(WAKE_LOG_FILE)).dates || [];
  } catch (e) {
    if (e.status !== 404) { button.title = `読み込めませんでした: ${e.message}`; return; }
  }
  renderWakeCheck(button, dates, todayStr);
  button.classList.remove('hidden');

  button.addEventListener('click', async () => {
    if (button.disabled) return;
    const before = dates;
    const checked = !before.includes(todayStr);
    dates = withDateChecked(before, todayStr, checked);
    renderWakeCheck(button, dates, todayStr);
    button.disabled = true;
    try {
      await updateJsonFile(WAKE_LOG_FILE, (existing) => ({
        dates: withDateChecked(existing.dates || [], todayStr, checked),
      }), `wake: ${todayStr} ${checked ? 'yes' : 'no'}`);
      button.title = '';
    } catch (e) {
      dates = before;
      renderWakeCheck(button, dates, todayStr);
      button.title = `保存できませんでした: ${e.message}`;
    } finally {
      button.disabled = false;
    }
  });
}

initWakeCheck();
