const i18n = (key, substitutions) => browser.i18n.getMessage(key, substitutions) || key;

const translatePage = () => {
  document.querySelectorAll('[data-i18n]').forEach(el => {
    el.textContent = i18n(el.dataset.i18n);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    el.placeholder = i18n(el.dataset.i18nPlaceholder);
  });
};

const Popup = {
  currentTab: null,
  injections: [],
  matchingInjections: [],

  async init() {
    translatePage();
    await this.getCurrentTab();
    await this.loadInjections();
    this.bindEvents();
    this.render();
  },

  async getCurrentTab() {
    const tabs = await browser.tabs.query({ active: true, currentWindow: true });
    this.currentTab = tabs[0];
    document.getElementById('current-url-text').textContent = this.currentTab?.url || i18n('notAvailable');
  },

  async loadInjections() {
    const result = await browser.storage.local.get('injections');
    this.injections = result.injections || [];

    if (this.currentTab?.url) {
      this.matchingInjections = this.injections.filter(inj =>
        inj.enabled && this.matchesUrlPattern(this.currentTab.url, inj.urlFilter)
      );
    }
  },

  matchesUrlPattern(url, pattern) {
    if (!pattern || !url) return false;

    const patterns = pattern.split('|').map(p => p.trim()).filter(p => p);

    for (const p of patterns) {
      const regexPattern = p
        .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
        .replace(/\*/g, '.*');

      try {
        const regex = new RegExp(`^${regexPattern}$`, 'i');
        if (regex.test(url)) return true;
      } catch (e) {
        console.error('Invalid pattern:', p, e);
      }
    }
    return false;
  },

  bindEvents() {
    document.getElementById('open-options').addEventListener('click', () => {
      browser.runtime.openOptionsPage();
      window.close();
    });

    document.getElementById('add-quick').addEventListener('click', () => {
      const url = this.currentTab?.url;
      if (url) {
        try {
          const urlObj = new URL(url);
          const pattern = `*://${urlObj.hostname}/*`;
          browser.storage.local.set({ quickAddPattern: pattern });
        } catch (e) {
          console.error('Invalid URL:', e);
        }
      }
      browser.runtime.openOptionsPage();
      window.close();
    });

    document.getElementById('run-all-btn').addEventListener('click', () => this.runAllMatching());
  },

  async runInjection(injectionId) {
    if (!this.currentTab) return;

    try {
      await browser.runtime.sendMessage({
        action: 'runInjection',
        tabId: this.currentTab.id,
        injectionId: injectionId
      });

      const btn = document.querySelector(`[data-injection-id="${injectionId}"] .run-btn`);
      if (btn) {
        btn.textContent = 'OK';
        setTimeout(() => btn.textContent = i18n('run'), 1500);
      }
    } catch (error) {
      console.error('Error running injection:', error);
    }
  },

  async runAllMatching() {
    if (!this.currentTab || this.matchingInjections.length === 0) return;

    const btn = document.getElementById('run-all-btn');
    btn.textContent = i18n('running');
    btn.disabled = true;

    try {
      await browser.runtime.sendMessage({
        action: 'runAllMatching',
        tabId: this.currentTab.id,
        url: this.currentTab.url
      });

      btn.textContent = i18n('executed');
      setTimeout(() => {
        btn.textContent = i18n('runAll');
        btn.disabled = false;
      }, 2000);
    } catch (error) {
      console.error('Error running injections:', error);
      btn.textContent = i18n('error');
      setTimeout(() => {
        btn.textContent = i18n('runAll');
        btn.disabled = false;
      }, 2000);
    }
  },

  async toggleInjection(injectionId, enabled) {
    const injection = this.injections.find(i => i.id === injectionId);
    if (injection) {
      injection.enabled = enabled;
      await browser.storage.local.set({ injections: this.injections });
      await this.loadInjections();
      this.render();
    }
  },

  render() {
    const listContainer = document.getElementById('injection-list');

    if (this.matchingInjections.length === 0) {
      listContainer.textContent = '';
      const noInj = document.createElement('div');
      noInj.className = 'no-injections';
      noInj.textContent = i18n('noInjections');
      listContainer.appendChild(noInj);
      document.getElementById('run-all-btn').disabled = true;
      return;
    }

    document.getElementById('run-all-btn').disabled = false;

    listContainer.textContent = '';

    this.matchingInjections.forEach(inj => {
      const item = document.createElement('div');
      item.className = 'injection-item';
      item.dataset.injectionId = inj.id;

      const info = document.createElement('div');
      info.className = 'injection-info';

      const status = document.createElement('span');
      status.className = `status-indicator ${inj.enabled ? 'status-active' : 'status-inactive'}`;

      const name = document.createElement('span');
      name.className = 'injection-name';
      name.textContent = inj.name;

      const badge = document.createElement('span');
      badge.className = `badge ${inj.type === 'js' ? 'badge-js' : 'badge-css'}`;
      badge.textContent = inj.type.toUpperCase();

      info.append(status, name, badge);

      const controls = document.createElement('div');
      controls.style.cssText = 'display: flex; gap: 8px; align-items: center;';

      const runBtn = document.createElement('button');
      runBtn.className = 'btn btn-run run-btn';
      runBtn.style.cssText = 'padding: 4px 8px; font-size: 11px;';
      runBtn.textContent = i18n('run');

      const toggleLabel = document.createElement('label');
      toggleLabel.className = 'toggle-mini';

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = inj.enabled;
      checkbox.dataset.toggleId = inj.id;

      const slider = document.createElement('span');
      slider.className = 'toggle-mini-slider';

      toggleLabel.append(checkbox, slider);
      controls.append(runBtn, toggleLabel);
      item.append(info, controls);
      listContainer.appendChild(item);
    });

    listContainer.querySelectorAll('.run-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = e.target.closest('.injection-item').dataset.injectionId;
        this.runInjection(id);
      });
    });

    listContainer.querySelectorAll('[data-toggle-id]').forEach(toggle => {
      toggle.addEventListener('change', (e) => {
        this.toggleInjection(e.target.dataset.toggleId, e.target.checked);
      });
    });
  }
};

document.addEventListener('DOMContentLoaded', () => Popup.init());
