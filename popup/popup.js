// Popup settings — loads from storage, saves on change

const defaults = {
  length:     'standard',
  language:   'english',
  difficulty: 'intermediate',
  debate:     false,
};

let settings = { ...defaults };

// ── Load saved settings ──────────────────────────────────────
chrome.storage.local.get('settings', ({ settings: saved }) => {
  if (saved) settings = { ...defaults, ...saved };
  applyToUI();
});

// ── Apply settings to UI elements ────────────────────────────
function applyToUI() {
  // Length segment
  document.querySelectorAll('#length-seg .seg-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.value === settings.length);
  });

  // Difficulty segment
  document.querySelectorAll('#difficulty-seg .seg-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.value === settings.difficulty);
  });

  // Language
  document.getElementById('language-select').value = settings.language;

  // Debate toggle
  const track = document.getElementById('debate-track');
  const label = document.getElementById('debate-label');
  track.classList.toggle('on', settings.debate);
  label.textContent = settings.debate ? 'Host challenges expert' : 'Collaborative tone';
}

// ── Save and show badge ──────────────────────────────────────
function save() {
  chrome.storage.local.set({ settings });
  const badge = document.getElementById('saved-badge');
  badge.classList.add('show');
  setTimeout(() => badge.classList.remove('show'), 1500);
}

// ── Wire up segment buttons ──────────────────────────────────
document.querySelectorAll('#length-seg .seg-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    settings.length = btn.dataset.value;
    document.querySelectorAll('#length-seg .seg-btn').forEach(b =>
      b.classList.toggle('active', b === btn)
    );
    save();
  });
});

document.querySelectorAll('#difficulty-seg .seg-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    settings.difficulty = btn.dataset.value;
    document.querySelectorAll('#difficulty-seg .seg-btn').forEach(b =>
      b.classList.toggle('active', b === btn)
    );
    save();
  });
});

// ── Language select ──────────────────────────────────────────
document.getElementById('language-select').addEventListener('change', (e) => {
  settings.language = e.target.value;
  save();
});

// ── Debate toggle ────────────────────────────────────────────
document.getElementById('debate-toggle').addEventListener('click', () => {
  settings.debate = !settings.debate;
  const track = document.getElementById('debate-track');
  const label = document.getElementById('debate-label');
  track.classList.toggle('on', settings.debate);
  label.textContent = settings.debate ? 'Host challenges expert' : 'Collaborative tone';
  save();
});
