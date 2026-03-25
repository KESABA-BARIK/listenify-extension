// Listenify content script
// Injects a floating button on arXiv and PDF pages

const FRONTEND_URL = 'https://listenify-frontend.vercel.app';

// ── Detect if this page is worth injecting on ────────────────
function isEligiblePage() {
  const url = window.location.href;
  // arXiv abstract or PDF
  if (url.includes('arxiv.org/abs/') || url.includes('arxiv.org/pdf/')) return true;
  // Direct PDF
  if (url.endsWith('.pdf') || document.contentType === 'application/pdf') return true;
  return false;
}

if (!isEligiblePage()) {
  // Not a relevant page — do nothing
} else {
  injectUI();
}

// ── Build and inject the UI ──────────────────────────────────
function injectUI() {
  if (document.getElementById('listenify-root')) return;

  const root = document.createElement('div');
  root.id = 'listenify-root';

  // Progress card (hidden initially)
  root.innerHTML = `
    <div id="listenify-card">
      <div class="lfy-dismiss" id="lfy-dismiss-card" title="Dismiss">✕</div>
      <div class="lfy-card-label">Listenify</div>
      <div class="lfy-card-status" id="lfy-status-text">Starting…</div>
      <div class="lfy-progress-track">
        <div class="lfy-progress-fill" id="lfy-progress" style="width: 8%"></div>
      </div>
      <div class="lfy-card-hint" id="lfy-hint">Usually takes 1–3 minutes.</div>
    </div>

    <button id="listenify-btn" title="Convert this paper to a podcast">
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M2.5 2.5L11.5 7L2.5 11.5V2.5Z" fill="currentColor"/>
      </svg>
      Listen as Podcast
    </button>
  `;

  document.body.appendChild(root);

  // Wire up events
  document.getElementById('listenify-btn').addEventListener('click', handleClick);
  document.getElementById('lfy-dismiss-card').addEventListener('click', () => {
    document.getElementById('listenify-card').classList.remove('visible');
  });

  // Listen for status updates from background script
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === 'status_update') updateCard(msg);
    if (msg.type === 'ready')         onReady(msg.jobId);
    if (msg.type === 'error')         onError(msg.message);
  });

  // Restore state if this page already has a running job
  chrome.storage.local.get('activeJob', ({ activeJob }) => {
    if (activeJob && activeJob.url === window.location.href) {
      if (activeJob.status === 'processing') {
        setGenerating();
        showCard('Generating podcast…', 55, 'Hang tight — usually 1–3 min.');
      }
    }
  });
}

// ── Button click ─────────────────────────────────────────────
function handleClick() {
  const btn = document.getElementById('listenify-btn');
  if (btn.classList.contains('generating')) return;
  if (btn.classList.contains('ready')) {
    // Already done — open the result page
    chrome.storage.local.get('activeJob', ({ activeJob }) => {
      if (activeJob?.jobId) {
        chrome.runtime.sendMessage({ action: 'openResult', jobId: activeJob.jobId });
      }
    });
    return;
  }

  setGenerating();
  showCard('Uploading page…', 10, 'Extracting content from the page.');

  chrome.runtime.sendMessage({
    action: 'startPodcast',
    url: window.location.href,
  });
}

// ── UI state helpers ─────────────────────────────────────────
function setGenerating() {
  const btn = document.getElementById('listenify-btn');
  btn.classList.add('generating');
  btn.innerHTML = `<div class="lfy-spinner"></div> Generating…`;
}

function setReady() {
  const btn = document.getElementById('listenify-btn');
  btn.classList.remove('generating');
  btn.classList.add('ready');
  btn.innerHTML = `
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
      <path d="M2 7L5.5 10.5L12 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
    Open Podcast`;
}

function setError() {
  const btn = document.getElementById('listenify-btn');
  btn.classList.remove('generating');
  btn.classList.add('error');
  btn.innerHTML = `
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
      <circle cx="7" cy="7" r="5.5" stroke="currentColor" strokeWidth="1.2"/>
      <path d="M7 4.5v3M7 9v.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"/>
    </svg>
    Failed — Try again`;
  // Reset to default on click
  btn.onclick = () => {
    btn.classList.remove('error');
    btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M2.5 2.5L11.5 7L2.5 11.5V2.5Z" fill="currentColor"/></svg> Listen as Podcast`;
    btn.onclick = null;
    btn.addEventListener('click', handleClick);
  };
}

function showCard(status, progress, hint) {
  const card = document.getElementById('listenify-card');
  document.getElementById('lfy-status-text').textContent = status;
  document.getElementById('lfy-progress').style.width = `${progress}%`;
  document.getElementById('lfy-hint').textContent = hint;
  card.classList.add('visible');
}

function updateCard(msg) {
  if (!document.getElementById('listenify-card')) return;
  showCard(msg.status, msg.progress, msg.hint || '');
}

function onReady(jobId) {
  setReady();
  showCard('Your podcast is ready!', 100, 'Click the button to open it.');
  document.getElementById('listenify-btn').onclick = () => {
    chrome.runtime.sendMessage({ action: 'openResult', jobId });
  };
}

function onError(message) {
  setError();
  showCard('Generation failed', 0, message || 'Something went wrong. Try again.');
}
