import { METEOR_CHARS, TARGET_NAME, WISH_NOTES } from '../config/yuting.js';

const WISH_STORAGE_KEY = 'galaxy_tree_yuting_wishes_v1';
const FLOAT_SYMBOLS = [...METEOR_CHARS, '♥', '✦'];

export class WishNoteOverlay {
  constructor(options = {}) {
    this.onTriggerShower = options.onTriggerShower || (() => {});
    this.onCelebrateComplete = options.onCelebrateComplete || (() => {});
    this.onSound = options.onSound || (() => {});

    this.toastEl = document.getElementById('wish-toast');
    this.toastTagEl = document.getElementById('wish-toast-tag');
    this.toastTextEl = document.getElementById('wish-toast-text');
    this.toastMetaEl = document.getElementById('wish-toast-meta');
    this.badgeBtn = document.getElementById('btn-wish-book');
    this.badgeCountEl = document.getElementById('wish-count');
    this.modalEl = document.getElementById('wish-modal');
    this.modalTitleEl = document.getElementById('wish-modal-title');
    this.modalListEl = document.getElementById('wish-list');
    this.btnModalClose = document.getElementById('btn-wish-close');
    this.btnModalShower = document.getElementById('btn-wish-shower');
    this.floatLayer = document.getElementById('float-char-layer');
    this.chargeRingEl = document.getElementById('charge-ring');
    this.chargeArcEl = document.getElementById('charge-ring-arc');

    this.unlocked = this._loadUnlocked();
    this.nextRepeatIdx = 0;
    this.floatCursor = 0;
    this.toastTimer = 0;

    this._bindEvents();
    this.syncBadge();
  }

  _loadUnlocked() {
    try {
      const raw = localStorage.getItem(WISH_STORAGE_KEY);
      if (!raw) return new Set();
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return new Set();
      return new Set(arr.filter((i) => Number.isInteger(i) && i >= 0 && i < WISH_NOTES.length));
    } catch {
      return new Set();
    }
  }

  _saveUnlocked() {
    try {
      localStorage.setItem(WISH_STORAGE_KEY, JSON.stringify([...this.unlocked].sort((a, b) => a - b)));
    } catch {
      // 忽略无痕模式存储失败
    }
  }

  _bindEvents() {
    this.toastEl?.addEventListener('click', () => this.hideToast());
    this.badgeBtn?.addEventListener('click', () => this.openModal());
    this.btnModalClose?.addEventListener('click', () => this.closeModal());
    this.modalEl?.addEventListener('click', (e) => {
      if (e.target === this.modalEl) this.closeModal();
    });
    this.btnModalShower?.addEventListener('click', () => {
      this.closeModal();
      this.onTriggerShower();
    });
  }

  isModalOpen() {
    return Boolean(this.modalEl && !this.modalEl.classList.contains('hidden'));
  }

  syncBadge() {
    if (this.badgeCountEl) {
      this.badgeCountEl.textContent = `${this.unlocked.size}/${WISH_NOTES.length}`;
    }
    this.badgeBtn?.classList.toggle('is-complete', this.unlocked.size >= WISH_NOTES.length);
  }

  unlockFromMeteor({ char }) {
    let idx = -1;
    for (let i = 0; i < WISH_NOTES.length; i++) {
      if (!this.unlocked.has(i)) {
        idx = i;
        break;
      }
    }
    let newlyUnlocked = false;
    if (idx !== -1) {
      this.unlocked.add(idx);
      this._saveUnlocked();
      newlyUnlocked = true;
    } else {
      idx = this.nextRepeatIdx++ % WISH_NOTES.length;
    }

    this.syncBadge();
    const note = WISH_NOTES[idx];
    const completedNow = newlyUnlocked && this.unlocked.size === WISH_NOTES.length;

    this.showToast({
      tag: `✦ 抓到「${char || TARGET_NAME[0]}」字流星 ✦`,
      text: note,
      meta: completedNow
        ? `全部 ${WISH_NOTES.length} 颗星愿已集齐 ♥ 满天流星雨为你绽放`
        : `已收集星愿 ${this.unlocked.size} / ${WISH_NOTES.length} · 点击气泡可收起`,
      durationMs: completedNow ? 6400 : 5200,
    });

    this.onSound('wish');
    if (completedNow) {
      this.onCelebrateComplete();
    }
    return { index: idx, note, newlyUnlocked, completedNow };
  }

  showToast({ tag, text, meta = '', durationMs = 4600 }) {
    if (!this.toastEl) return;
    clearTimeout(this.toastTimer);
    if (this.toastTagEl) this.toastTagEl.textContent = tag || '';
    if (this.toastTextEl) this.toastTextEl.textContent = text || '';
    if (this.toastMetaEl) {
      this.toastMetaEl.textContent = meta;
      this.toastMetaEl.classList.toggle('hidden', !meta);
    }
    this.toastEl.classList.remove('hidden');
    requestAnimationFrame(() => {
      this.toastEl.classList.add('is-visible');
    });
    this.toastTimer = setTimeout(() => this.hideToast(), durationMs);
  }

  hideToast() {
    if (!this.toastEl) return;
    clearTimeout(this.toastTimer);
    this.toastEl.classList.remove('is-visible');
    setTimeout(() => {
      if (!this.toastEl.classList.contains('is-visible')) {
        this.toastEl.classList.add('hidden');
      }
    }, 360);
  }

  openModal() {
    if (!this.modalEl || !this.modalListEl) return;
    if (this.modalTitleEl) {
      this.modalTitleEl.textContent = `${TARGET_NAME}的星愿收藏册（${this.unlocked.size} / ${WISH_NOTES.length}）`;
    }
    this.modalListEl.innerHTML = '';
    WISH_NOTES.forEach((note, i) => {
      const unlocked = this.unlocked.has(i);
      const item = document.createElement('div');
      item.className = `wish-card${unlocked ? ' is-unlocked' : ' is-locked'}`;

      const num = document.createElement('span');
      num.className = 'wish-card-num';
      num.textContent = unlocked ? `✦ #${String(i + 1).padStart(2, '0')}` : `✧ #${String(i + 1).padStart(2, '0')}`;

      const body = document.createElement('p');
      body.className = 'wish-card-text';
      body.textContent = unlocked ? note : `抓住夜空飞过的「${METEOR_CHARS.join('·')}」流星解锁这条星愿…`;

      item.append(num, body);
      this.modalListEl.appendChild(item);
    });
    this.modalEl.classList.remove('hidden');
  }

  closeModal() {
    this.modalEl?.classList.add('hidden');
  }

  /**
   * 点击画布时在触点轻盈升起一个发光小字（王 / 玉 / 婷 / ♥ / ✦）
   */
  spawnFloatingChar(clientX, clientY, isHeart = false) {
    if (!this.floatLayer) return;
    const symbol = isHeart && Math.random() < 0.35
      ? '♥'
      : FLOAT_SYMBOLS[this.floatCursor++ % FLOAT_SYMBOLS.length];
    const span = document.createElement('span');
    span.className = `float-char${symbol === '♥' ? ' is-heart' : ''}`;
    span.textContent = symbol;
    const driftX = (Math.random() - 0.5) * 34;
    span.style.left = `${clientX}px`;
    span.style.top = `${clientY}px`;
    span.style.setProperty('--drift-x', `${driftX.toFixed(1)}px`);
    this.floatLayer.appendChild(span);
    setTimeout(() => span.remove(), 1350);
  }

  /**
   * 长按蓄力星光进度环
   */
  updateChargeRing({ active, x = 0, y = 0, progress = 0 }) {
    if (!this.chargeRingEl) return;
    if (!active) {
      this.chargeRingEl.classList.add('hidden');
      this.chargeRingEl.classList.remove('is-full');
      return;
    }
    this.chargeRingEl.classList.remove('hidden');
    this.chargeRingEl.style.left = `${x}px`;
    this.chargeRingEl.style.top = `${y}px`;
    const clamped = Math.max(0, Math.min(1, progress));
    this.chargeRingEl.classList.toggle('is-full', clamped >= 0.9);
    if (this.chargeArcEl) {
      const circumference = 2 * Math.PI * 26;
      this.chargeArcEl.style.strokeDasharray = `${circumference}`;
      this.chargeArcEl.style.strokeDashoffset = `${circumference * (1 - clamped)}`;
    }
  }
}
