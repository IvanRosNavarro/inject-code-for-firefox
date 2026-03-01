const InjectCode = {
  async getInjections() {
    const result = await browser.storage.local.get('injections');
    return result.injections || [];
  },

  async saveInjections(injections) {
    await browser.storage.local.set({ injections });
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

  async getMatchingInjections(url) {
    const injections = await this.getInjections();
    return injections.filter(inj =>
      inj.enabled &&
      inj.autorun &&
      this.matchesUrlPattern(url, inj.urlFilter)
    );
  },

  async injectCode(tabId, injection, frameId = 0) {
    try {
      if (injection.sourceType === 'url' && injection.sourceUrl) {
        if (injection.type === 'js') {
          await browser.tabs.executeScript(tabId, {
            file: null,
            code: `
              (function() {
                const script = document.createElement('script');
                script.src = '${injection.sourceUrl}';
                document.head.appendChild(script);
              })();
            `,
            frameId: frameId,
            runAt: 'document_end'
          });
        } else {
          await browser.tabs.executeScript(tabId, {
            code: `
              (function() {
                const link = document.createElement('link');
                link.rel = 'stylesheet';
                link.href = '${injection.sourceUrl}';
                document.head.appendChild(link);
              })();
            `,
            frameId: frameId,
            runAt: 'document_end'
          });
        }
      } else if (injection.code) {
        if (injection.type === 'js') {
          await browser.tabs.executeScript(tabId, {
            code: injection.code,
            frameId: frameId,
            runAt: 'document_end'
          });
        } else {
          await browser.tabs.insertCSS(tabId, {
            code: injection.code,
            frameId: frameId,
            runAt: 'document_end'
          });
        }
      }
      console.log(`Injected ${injection.type.toUpperCase()}: ${injection.name}`);
      return true;
    } catch (error) {
      console.error(`Error injecting ${injection.name}:`, error);
      return false;
    }
  },

  async handleNavigation(details) {
    if (details.frameId !== 0) return;

    const injections = await this.getMatchingInjections(details.url);

    for (const injection of injections) {
      if (injection.allFrames) {
        try {
          const frames = await browser.webNavigation.getAllFrames({ tabId: details.tabId });
          for (const frame of frames) {
            await this.injectCode(details.tabId, injection, frame.frameId);
          }
        } catch (e) {
          await this.injectCode(details.tabId, injection, 0);
        }
      } else {
        await this.injectCode(details.tabId, injection, 0);
      }
    }
  },

  async runInjection(tabId, injectionId) {
    const injections = await this.getInjections();
    const injection = injections.find(i => i.id === injectionId);

    if (injection) {
      return await this.injectCode(tabId, injection);
    }
    return false;
  },

  async runAllMatchingInjections(tabId, url) {
    const injections = await this.getInjections();
    const matching = injections.filter(inj =>
      inj.enabled &&
      this.matchesUrlPattern(url, inj.urlFilter)
    );

    const results = [];
    for (const injection of matching) {
      const result = await this.injectCode(tabId, injection);
      results.push({ injection, success: result });
    }
    return results;
  }
};

browser.webNavigation.onCompleted.addListener((details) => {
  InjectCode.handleNavigation(details);
});

browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'getInjections') {
    InjectCode.getInjections().then(sendResponse);
    return true;
  }

  if (message.action === 'getMatchingInjections') {
    InjectCode.getMatchingInjections(message.url).then(sendResponse);
    return true;
  }

  if (message.action === 'runInjection') {
    InjectCode.runInjection(message.tabId, message.injectionId).then(sendResponse);
    return true;
  }

  if (message.action === 'runAllMatching') {
    InjectCode.runAllMatchingInjections(message.tabId, message.url).then(sendResponse);
    return true;
  }

  if (message.action === 'saveInjections') {
    InjectCode.saveInjections(message.injections).then(sendResponse);
    return true;
  }
});

console.log('Inject Code extension loaded');
