const i18n = (key, substitutions) => browser.i18n.getMessage(key, substitutions) || key;

const translatePage = () => {
  document.querySelectorAll('[data-i18n]').forEach(el => {
    el.textContent = i18n(el.dataset.i18n);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    el.placeholder = i18n(el.dataset.i18nPlaceholder);
  });
};

const Options = {
  injections: [],
  currentEditId: null,

  async init() {
    translatePage();
    await this.loadInjections();
    this.bindEvents();
    this.render();
  },

  async loadInjections() {
    const result = await browser.storage.local.get('injections');
    this.injections = result.injections || [];
  },

  async saveInjections() {
    await browser.storage.local.set({ injections: this.injections });
    this.showNotification(i18n('changesSaved'));
  },

  generateId() {
    return 'inj_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  },

  bindEvents() {
    document.getElementById('add-injection-btn').addEventListener('click', () => this.openModal());
    document.getElementById('add-first-btn').addEventListener('click', () => this.openModal());
    document.getElementById('cancel-btn').addEventListener('click', () => this.closeModal());
    document.getElementById('modal-overlay').addEventListener('click', (e) => {
      if (e.target.id === 'modal-overlay') this.closeModal();
    });

    document.getElementById('injection-form').addEventListener('submit', (e) => {
      e.preventDefault();
      this.saveInjection();
    });

    document.querySelectorAll('.code-source-toggle button').forEach(btn => {
      btn.addEventListener('click', () => this.toggleCodeSource(btn.dataset.source));
    });

    document.getElementById('export-btn').addEventListener('click', () => this.exportInjections());
    document.getElementById('import-file').addEventListener('change', (e) => this.importInjections(e));

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.closeModal();
    });
  },

  toggleCodeSource(source) {
    document.querySelectorAll('.code-source-toggle button').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.source === source);
    });
    document.getElementById('code-source-code').classList.toggle('hidden', source !== 'code');
    document.getElementById('code-source-url').classList.toggle('hidden', source !== 'url');
  },

  openModal(injectionId = null) {
    this.currentEditId = injectionId;
    const modal = document.getElementById('modal-overlay');
    const title = document.getElementById('modal-title');

    if (injectionId) {
      const injection = this.injections.find(i => i.id === injectionId);
      if (injection) {
        title.textContent = i18n('editInjection');
        this.fillForm(injection);
      }
    } else {
      title.textContent = i18n('newInjection');
      this.resetForm();
    }

    modal.classList.add('active');
    document.getElementById('injection-name').focus();
  },

  closeModal() {
    document.getElementById('modal-overlay').classList.remove('active');
    this.currentEditId = null;
    this.resetForm();
  },

  resetForm() {
    document.getElementById('injection-form').reset();
    document.getElementById('injection-id').value = '';
    document.getElementById('injection-autorun').checked = true;
    document.getElementById('injection-enabled').checked = true;
    document.getElementById('injection-all-frames').checked = false;
    this.toggleCodeSource('code');
  },

  fillForm(injection) {
    document.getElementById('injection-id').value = injection.id;
    document.getElementById('injection-name').value = injection.name || '';
    document.getElementById('injection-description').value = injection.description || '';
    document.getElementById('injection-type').value = injection.type || 'js';
    document.getElementById('injection-url-filter').value = injection.urlFilter || '';
    document.getElementById('injection-autorun').checked = injection.autorun !== false;
    document.getElementById('injection-all-frames').checked = injection.allFrames === true;
    document.getElementById('injection-enabled').checked = injection.enabled !== false;
    document.getElementById('injection-code').value = injection.code || '';
    document.getElementById('injection-url').value = injection.sourceUrl || '';

    this.toggleCodeSource(injection.sourceType === 'url' ? 'url' : 'code');
  },

  saveInjection() {
    const sourceType = document.querySelector('.code-source-toggle button.active').dataset.source;

    const injection = {
      id: this.currentEditId || this.generateId(),
      name: document.getElementById('injection-name').value.trim(),
      description: document.getElementById('injection-description').value.trim(),
      type: document.getElementById('injection-type').value,
      urlFilter: document.getElementById('injection-url-filter').value.trim(),
      autorun: document.getElementById('injection-autorun').checked,
      allFrames: document.getElementById('injection-all-frames').checked,
      enabled: document.getElementById('injection-enabled').checked,
      sourceType: sourceType,
      code: sourceType === 'code' ? document.getElementById('injection-code').value : '',
      sourceUrl: sourceType === 'url' ? document.getElementById('injection-url').value.trim() : '',
      updatedAt: Date.now()
    };

    if (this.currentEditId) {
      const index = this.injections.findIndex(i => i.id === this.currentEditId);
      if (index !== -1) {
        injection.createdAt = this.injections[index].createdAt;
        this.injections[index] = injection;
      }
    } else {
      injection.createdAt = Date.now();
      this.injections.push(injection);
    }

    this.saveInjections();
    this.closeModal();
    this.render();
  },

  deleteInjection(id) {
    if (confirm(i18n('confirmDelete'))) {
      this.injections = this.injections.filter(i => i.id !== id);
      this.saveInjections();
      this.render();
    }
  },

  toggleInjectionBody(card) {
    const body = card.querySelector('.injection-body');
    body.classList.toggle('active');
  },

  render() {
    const container = document.getElementById('injections-container');
    const emptyState = document.getElementById('empty-state');
    const template = document.getElementById('injection-card-template');

    container.textContent = '';

    if (this.injections.length === 0) {
      emptyState.classList.remove('hidden');
      return;
    }

    emptyState.classList.add('hidden');

    this.injections.forEach(injection => {
      const card = template.content.cloneNode(true);
      const cardEl = card.querySelector('.injection-card');

      cardEl.dataset.id = injection.id;
      cardEl.querySelector('.card-name').textContent = injection.name;
      cardEl.querySelector('.card-description').textContent = injection.description || '';

      const typeBadge = cardEl.querySelector('.card-type');
      typeBadge.textContent = injection.type.toUpperCase();
      typeBadge.classList.add(injection.type === 'js' ? 'badge-js' : 'badge-css');

      const autorunBadge = cardEl.querySelector('.card-autorun');
      autorunBadge.classList.toggle('hidden', !injection.autorun);

      const disabledBadge = cardEl.querySelector('.card-disabled');
      disabledBadge.classList.toggle('hidden', injection.enabled !== false);

      cardEl.querySelector('.card-url-filter').textContent = injection.urlFilter;

      const codeDisplay = injection.sourceType === 'url'
        ? `/* URL: ${injection.sourceUrl} */`
        : (injection.code || i18n('noCode'));
      cardEl.querySelector('.card-code').textContent = codeDisplay;

      // Translate template elements
      cardEl.querySelectorAll('[data-i18n]').forEach(el => {
        el.textContent = i18n(el.dataset.i18n);
      });

      const header = cardEl.querySelector('.injection-header');
      header.addEventListener('click', (e) => {
        if (!e.target.closest('.injection-actions')) {
          this.toggleInjectionBody(cardEl);
        }
      });

      cardEl.querySelector('.edit-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        this.openModal(injection.id);
      });

      cardEl.querySelector('.delete-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        this.deleteInjection(injection.id);
      });

      container.appendChild(card);
    });

    this.initDragAndDrop();
  },

  initDragAndDrop() {
    const container = document.getElementById('injections-container');
    const cards = container.querySelectorAll('.injection-card');

    cards.forEach(card => {
      const handle = card.querySelector('.drag-handle');

      handle.addEventListener('mousedown', () => {
        card.draggable = true;
      });

      card.addEventListener('dragstart', (e) => {
        card.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', card.dataset.id);
      });

      card.addEventListener('dragend', () => {
        card.classList.remove('dragging');
        card.draggable = false;
        this.updateOrder();
      });

      card.addEventListener('dragover', (e) => {
        e.preventDefault();
        const dragging = container.querySelector('.dragging');
        if (dragging && dragging !== card) {
          const rect = card.getBoundingClientRect();
          const midY = rect.top + rect.height / 2;
          if (e.clientY < midY) {
            container.insertBefore(dragging, card);
          } else {
            container.insertBefore(dragging, card.nextSibling);
          }
        }
      });
    });
  },

  updateOrder() {
    const container = document.getElementById('injections-container');
    const cards = container.querySelectorAll('.injection-card');
    const newOrder = [];

    cards.forEach(card => {
      const injection = this.injections.find(i => i.id === card.dataset.id);
      if (injection) newOrder.push(injection);
    });

    this.injections = newOrder;
    this.saveInjections();
  },

  exportInjections() {
    const data = JSON.stringify(this.injections, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = `inject-code-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();

    URL.revokeObjectURL(url);
    this.showNotification(i18n('exportComplete'));
  },

  async importInjections(event) {
    const file = event.target.files[0];
    if (!file) return;

    try {
      const text = await file.text();
      const imported = JSON.parse(text);

      if (!Array.isArray(imported)) {
        throw new Error(i18n('invalidFormat'));
      }

      imported.forEach(inj => {
        if (!inj.id) inj.id = this.generateId();
        inj.id = this.generateId();
      });

      this.injections = [...this.injections, ...imported];
      await this.saveInjections();
      this.render();
      this.showNotification(i18n('importedCount', [imported.length.toString()]));
    } catch (error) {
      this.showNotification(i18n('importError') + error.message, true);
    }

    event.target.value = '';
  },

  showNotification(message, isError = false) {
    const notification = document.getElementById('notification');
    notification.textContent = message;
    notification.classList.toggle('error', isError);
    notification.classList.add('show');

    setTimeout(() => {
      notification.classList.remove('show');
    }, 3000);
  }
};

document.addEventListener('DOMContentLoaded', () => Options.init());
