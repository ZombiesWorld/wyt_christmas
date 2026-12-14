import { TARGET_NAME } from '../config/yuting.js';

const QUICK_WISHES = [
  `愿双子座的${TARGET_NAME}永远自由热烈、闪闪发光 ♊`,
  `愿${TARGET_NAME}天天开心，永远被宠爱 ✨`,
  '想和你一起看遍世间所有的浪漫日落 🌅',
  '愿我们的故事细水长流、甜甜蜜蜜 ♥',
];

export class LanternModal {
  constructor(options = {}) {
    this.onLaunch = options.onLaunch || (() => null);
    this.getLanterns = options.getLanterns || (() => []);

    this.modalEl = document.getElementById('lantern-modal');
    this.inputEl = document.getElementById('input-lantern-wish');
    this.authorEl = document.getElementById('input-lantern-author');
    this.chipsEl = document.getElementById('lantern-quick-chips');
    this.listEl = document.getElementById('lantern-sky-list');
    this.btnLaunch = document.getElementById('btn-lantern-launch');
    this.btnClose = document.getElementById('btn-lantern-close');

    this._bindEvents();
  }

  _bindEvents() {
    this.btnClose?.addEventListener('click', () => this.close());
    this.modalEl?.addEventListener('click', (e) => {
      if (e.target === this.modalEl) this.close();
    });
    this.btnLaunch?.addEventListener('click', () => this._submit());
    this.inputEl?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this._submit();
      }
    });

    if (this.chipsEl) {
      this.chipsEl.innerHTML = '';
      for (const text of QUICK_WISHES) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'lantern-chip';
        chip.textContent = text;
        chip.addEventListener('click', () => {
          if (this.inputEl) {
            this.inputEl.value = text;
            this.inputEl.focus();
          }
        });
        this.chipsEl.appendChild(chip);
      }
    }
  }

  _submit() {
    const text = (this.inputEl?.value || '').trim();
    if (!text) {
      this.inputEl?.focus();
      return;
    }
    const author = (this.authorEl?.value || '').trim() || TARGET_NAME;
    const launched = this.onLaunch(text, author);
    if (launched) {
      if (this.inputEl) this.inputEl.value = '';
      this.close();
    }
  }

  isOpen() {
    return Boolean(this.modalEl && !this.modalEl.classList.contains('hidden'));
  }

  open() {
    if (!this.modalEl) return;
    this._renderSkyList();
    this.modalEl.classList.remove('hidden');
    this.inputEl?.focus();
  }

  close() {
    this.modalEl?.classList.add('hidden');
  }

  _renderSkyList() {
    if (!this.listEl) return;
    const items = this.getLanterns();
    this.listEl.innerHTML = '';
    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'photo-empty';
      empty.textContent = '写下第一条心愿，点燃属于你们的星河孔明灯吧 🏮';
      this.listEl.appendChild(empty);
      return;
    }
    for (const item of [...items].reverse()) {
      const row = document.createElement('div');
      row.className = 'lantern-list-row';
      const txt = document.createElement('span');
      txt.className = 'lantern-list-text';
      txt.textContent = `🏮 ${item.text}`;
      const by = document.createElement('span');
      by.className = 'lantern-list-author';
      by.textContent = `— ${item.author}`;
      row.append(txt, by);
      this.listEl.appendChild(row);
    }
  }
}
