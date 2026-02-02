let activeTimers = {}; 
let urlPatternTimers = {};

chrome.runtime.onStartup.addListener(async () => {
  const data = await chrome.storage.local.get(null);
  if (data.globalSettings?.persist !== false) {
    Object.entries(data).forEach(([key, config]) => {
      if (key.startsWith('config_') && config.active) {
        if (config.scope === 'current') startTabRefresh(config);
        else startUrlPatternRefresh(config);
      }
    });
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'start') {
    if (message.scope === 'current') startTabRefresh(message);
    else startUrlPatternRefresh(message);
    sendResponse({ success: true });
  } else if (message.action === 'stop') {
    stopTabRefresh(message.tabId);
    stopUrlPatternRefresh(message.tabId);
    sendResponse({ success: true });
  }
  return true;
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command === "toggle-refresh") {
    const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
    const key = `config_${tab.id}`;
    const res = await chrome.storage.local.get(key);
    if (res[key]?.active) {
      stopTabRefresh(tab.id);
      chrome.storage.local.remove(key);
    } else {
      const config = { action: 'start', tabId: tab.id, interval: 30, intervalValue: 30, timeUnit: 'seconds', scope: 'current', active: true };
      chrome.storage.local.set({ [key]: config });
      startTabRefresh(config);
    }
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  stopTabRefresh(tabId);
  stopUrlPatternRefresh(tabId);
  chrome.storage.local.remove(`config_${tabId}`);
});

function startTabRefresh(config) {
  stopTabRefresh(config.tabId);
  activeTimers[config.tabId] = setInterval(() => {
    chrome.tabs.get(config.tabId, (tab) => {
      if (chrome.runtime.lastError || !tab) {
        stopTabRefresh(config.tabId);
        chrome.storage.local.remove(`config_${config.tabId}`);
      } else {
        chrome.tabs.reload(config.tabId);
      }
    });
  }, config.interval * 1000);
}

function stopTabRefresh(tabId) {
  if (activeTimers[tabId]) {
    clearInterval(activeTimers[tabId]);
    delete activeTimers[tabId];
  }
}

function startUrlPatternRefresh(config) {
  const key = `url_${config.tabId}`;
  stopUrlPatternRefresh(config.tabId);
  urlPatternTimers[key] = setInterval(() => {
    chrome.tabs.query({}, (tabs) => {
      tabs.forEach(tab => {
        if (tab.url && tab.url.includes(config.urlPattern)) {
          chrome.tabs.reload(tab.id);
        }
      });
    });
  }, config.interval * 1000);
}

function stopUrlPatternRefresh(tabId) {
  const key = `url_${tabId}`;
  if (urlPatternTimers[key]) {
    clearInterval(urlPatternTimers[key]);
    delete urlPatternTimers[key];
  }
}