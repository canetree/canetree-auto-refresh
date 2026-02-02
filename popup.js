const intervalInput = document.getElementById('interval');
const timeUnitSelect = document.getElementById('timeUnit');
const scopeSelect = document.getElementById('scope');
const urlContainer = document.getElementById('urlContainer');
const urlPatternInput = document.getElementById('urlPattern');
const startBtn = document.getElementById('start');
const stopBtn = document.getElementById('stop');
const statusDiv = document.getElementById('status');
const activeListDiv = document.getElementById('activeList');
const persistCheck = document.getElementById('persist');
const exportBtn = document.getElementById('export');
const importBtn = document.getElementById('import');

let currentTab = null;

function updateStatus(active, config) {
  if (active && config) {
    const unit = config.timeUnit === 'minutes' ? 'min' : 'sec';
    const scopeText = config.scope === 'url' ? `URL: ${config.urlPattern}` : 'This Tab';
    statusDiv.textContent = `Active: ${config.intervalValue}${unit} - ${scopeText}`;
    statusDiv.className = 'active';
  } else {
    statusDiv.textContent = 'Not Refreshing';
    statusDiv.className = 'inactive';
  }
}

function loadActiveRefreshes() {
  chrome.storage.local.get(null, (items) => {
    const configs = Object.entries(items)
      .filter(([key]) => key.startsWith('config_'))
      .map(([key, value]) => ({ key, ...value }));
    
    if (configs.length === 0) {
      activeListDiv.innerHTML = '';
      return;
    }
    
    let html = '<div style="font-weight:bold; margin-bottom:5px; color:#2D7271;">Active Refreshes</div>';
    configs.forEach(config => {
      const unit = config.timeUnit === 'minutes' ? 'min' : 'sec';
      const scopeText = config.scope === 'url' ? `URL: ${config.urlPattern}` : `Tab ${config.tabId}`;
      html += `<div style="padding:4px; margin:2px 0; background:white; border-left:3px solid #2D7271; font-size:11px;">${config.intervalValue}${unit} - ${scopeText}</div>`;
    });
    activeListDiv.innerHTML = html;
  });
}

scopeSelect.addEventListener('change', () => {
  urlContainer.style.display = scopeSelect.value === 'url' ? 'block' : 'none';
});

persistCheck.addEventListener('change', () => {
  chrome.storage.local.set({ globalSettings: { persist: persistCheck.checked } });
});

startBtn.addEventListener('click', async () => {
  const intervalValue = parseInt(intervalInput.value);
  if (!intervalValue || intervalValue < 1) return;
  
  const intervalSeconds = timeUnitSelect.value === 'minutes' ? intervalValue * 60 : intervalValue;
  const config = {
    action: 'start',
    tabId: currentTab.id,
    interval: intervalSeconds,
    intervalValue: intervalValue,
    timeUnit: timeUnitSelect.value,
    scope: scopeSelect.value,
    urlPattern: urlPatternInput.value.trim(),
    active: true
  };
  
  await chrome.storage.local.set({ [`config_${currentTab.id}`]: config });
  chrome.runtime.sendMessage(config, () => {
    updateStatus(true, config);
    loadActiveRefreshes();
  });
});

stopBtn.addEventListener('click', async () => {
  await chrome.storage.local.remove(`config_${currentTab.id}`);
  chrome.runtime.sendMessage({ action: 'stop', tabId: currentTab.id }, () => {
    updateStatus(false);
    loadActiveRefreshes();
  });
});

exportBtn.addEventListener('click', () => {
  chrome.storage.local.get(null, (data) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'canetree_refresh_settings.json'; a.click();
  });
});

importBtn.addEventListener('click', () => {
  const input = document.createElement('input');
  input.type = 'file';
  input.onchange = e => {
    const reader = new FileReader();
    reader.onload = async (ev) => {
      await chrome.storage.local.clear();
      await chrome.storage.local.set(JSON.parse(ev.target.result));
      chrome.runtime.reload();
    };
    reader.readAsText(e.target.files[0]);
  };
  input.click();
});

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  currentTab = tab;
  chrome.storage.local.get(null, (data) => {
    persistCheck.checked = data.globalSettings?.persist ?? true;
    const config = data[`config_${tab.id}`];
    if (config?.active) {
      intervalInput.value = config.intervalValue;
      timeUnitSelect.value = config.timeUnit;
      scopeSelect.value = config.scope;
      if (config.scope === 'url') {
        urlContainer.style.display = 'block';
        urlPatternInput.value = config.urlPattern;
      }
      updateStatus(true, config);
    } else {
      updateStatus(false);
    }
    loadActiveRefreshes();
  });
}

init();