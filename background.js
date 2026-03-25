// Listenify background service worker

const BACKEND_URL = 'https://listenify-api.onrender.com';
const FRONTEND_URL = 'https://listenify-frontend.vercel.app';

// ── Message router ───────────────────────────────────────────
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === 'startPodcast') {
    startPodcast(msg.url, sender.tab?.id);
  }
  if (msg.action === 'openResult') {
    chrome.tabs.create({ url: `${FRONTEND_URL}/job/${msg.jobId}` });
  }
  return true;
});

// ── Start podcast generation ─────────────────────────────────
async function startPodcast(url, tabId) {
  try {
    // Load settings from storage (set by popup)
    const settings = await getSettings();

    const form = new FormData();
    form.append('url', url);
    form.append('length',     settings.length);
    form.append('language',   settings.language);
    form.append('difficulty', settings.difficulty);
    form.append('debate',     String(settings.debate));

    notifyTab(tabId, {
      type: 'status_update',
      status: 'Uploading to Listenify…',
      progress: 12,
      hint: 'Sending the page to the server.',
    });

    const res = await fetch(`${BACKEND_URL}/upload-url`, {
      method: 'POST',
      body: form,
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Server error ${res.status}: ${err}`);
    }

    const data = await res.json();
    const jobId = data.job_id;
    if (!jobId) throw new Error('No job ID returned from server.');

    // Save active job to storage so content script can restore state on reload
    await chrome.storage.local.set({
      activeJob: { jobId, url, status: 'processing', tabId },
    });

    notifyTab(tabId, {
      type: 'status_update',
      status: 'Generating your podcast…',
      progress: 30,
      hint: 'Writing script and synthesising audio. Usually 1–3 min.',
    });

    // Start polling
    pollJob(jobId, tabId);

  } catch (err) {
    console.error('[Listenify] startPodcast error:', err);
    notifyTab(tabId, { type: 'error', message: err.message });
  }
}

// ── Poll job status ──────────────────────────────────────────
async function pollJob(jobId, tabId) {
  let attempts = 0;
  const maxAttempts = 600; // 60 min max

  const interval = setInterval(async () => {
    attempts++;

    if (attempts > maxAttempts) {
      clearInterval(interval);
      notifyTab(tabId, {
        type: 'error',
        message: 'Generation timed out after 60 minutes. Please try again.',
      });
      return;
    }

    try {
      const res = await fetch(`${BACKEND_URL}/status/${jobId}`);
      if (!res.ok) return; // transient error — keep polling

      const job = await res.json();

      if (job.status === 'processing') {
        // Simulate progress: starts at 30%, creeps to 90% over time
        const progress = Math.min(90, 30 + Math.floor((attempts / maxAttempts) * 60));
        notifyTab(tabId, {
          type: 'status_update',
          status: 'Generating your podcast…',
          progress,
          hint: getProgressHint(attempts),
        });
      }

      if (job.status === 'ready') {
        clearInterval(interval);
        await chrome.storage.local.set({
          activeJob: { jobId, status: 'ready' },
        });
        notifyTab(tabId, { type: 'ready', jobId });

        // Also show a Chrome notification
        chrome.notifications?.create(`listenify-${jobId}`, {
          type: 'basic',
          iconUrl: 'icons/icon-128.png',
          title: 'Podcast ready!',
          message: 'Your Listenify episode is ready to play.',
        });
      }

      if (job.status === 'failed') {
        clearInterval(interval);
        await chrome.storage.local.remove('activeJob');
        notifyTab(tabId, {
          type: 'error',
          message: job.error || 'Generation failed on the server.',
        });
      }

    } catch (err) {
      console.error('[Listenify] poll error:', err);
      // Don't clear interval — transient network error, keep trying
    }

  }, 6000); // poll every 6 seconds
}

// ── Helpers ──────────────────────────────────────────────────
function notifyTab(tabId, message) {
  if (!tabId) return;
  chrome.tabs.sendMessage(tabId, message).catch(() => {
    // Tab may have navigated away — ignore
  });
}

function getProgressHint(attempts) {
  if (attempts < 5)  return 'Summarising the content…';
  if (attempts < 12) return 'Writing the podcast script…';
  if (attempts < 25) return 'Synthesising audio — almost there…';
  return 'Finishing up…';
}

async function getSettings() {
  const defaults = {
    length:     'standard',
    language:   'english',
    difficulty: 'intermediate',
    debate:     false,
  };
  const stored = await chrome.storage.local.get('settings');
  return { ...defaults, ...(stored.settings || {}) };
}
