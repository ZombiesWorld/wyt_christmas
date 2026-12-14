import { GACHA_CARDS, TARGET_NAME } from '../config/yuting.js';

const GACHA_STORAGE_KEY = 'galaxy_tree_yuting_gacha_v1';

export class GachaCardOverlay {
  constructor(options = {}) {
    this.storage = options.storage !== undefined ? options.storage : (typeof localStorage !== 'undefined' ? localStorage : null);
    this.onDrawRequest = options.onDrawRequest || (() => {});
    this.onSound = options.onSound || (() => {});
    this.onSSRCelebrate = options.onSSRCelebrate || (() => {});

    this.revealModal = document.getElementById('gacha-reveal-modal');
    this.cardStage = document.getElementById('gacha-holo-card');
    this.cardRarityEl = document.getElementById('gacha-card-rarity');
    this.cardIconEl = document.getElementById('gacha-card-icon');
    this.cardTitleEl = document.getElementById('gacha-card-title');
    this.cardSubEl = document.getElementById('gacha-card-subtitle');
    this.cardDescEl = document.getElementById('gacha-card-desc');
    this.cardTagEl = document.getElementById('gacha-card-new-tag');
    this.btnRevealAgain = document.getElementById('btn-gacha-again');
    this.btnRevealBag = document.getElementById('btn-gacha-open-bag');
    this.btnRevealClose = document.getElementById('btn-gacha-reveal-close');

    this.bagModal = document.getElementById('gacha-bag-modal');
    this.bagTitleEl = document.getElementById('gacha-bag-title');
    this.bagGridEl = document.getElementById('gacha-bag-grid');
    this.btnBagDraw = document.getElementById('btn-gacha-bag-draw');
    this.btnBagClose = document.getElementById('btn-gacha-bag-close');

    this.state = this._loadState(); // { owned: { [id]: { count, redeemed } } }
    this._bindEvents();
  }

  _loadState() {
    try {
      const raw = this.storage?.getItem?.(GACHA_STORAGE_KEY);
      if (!raw) return { owned: {} };
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.owned === 'object' && parsed.owned) {
        return { owned: parsed.owned };
      }
    } catch {
      // 忽略损坏缓存
    }
    return { owned: {} };
  }

  _saveState() {
    try {
      this.storage?.setItem?.(GACHA_STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // 忽略无痕模式存储失败
    }
  }

  _bindEvents() {
    this.btnRevealClose?.addEventListener('click', () => this.closeReveal());
    this.revealModal?.addEventListener('click', (e) => {
      if (e.target === this.revealModal) this.closeReveal();
    });
    this.btnRevealAgain?.addEventListener('click', () => {
      this.closeReveal();
      this.onDrawRequest();
    });
    this.btnRevealBag?.addEventListener('click', () => {
      this.closeReveal();
      this.openBag();
    });

    this.btnBagClose?.addEventListener('click', () => this.closeBag());
    this.bagModal?.addEventListener('click', (e) => {
      if (e.target === this.bagModal) this.closeBag();
    });
    this.btnBagDraw?.addEventListener('click', () => {
      this.closeBag();
      this.onDrawRequest();
    });

    // 全息卡片 3D 倾斜与镭射高光跟随
    if (this.cardStage) {
      const handleMove = (clientX, clientY) => {
        const rect = this.cardStage.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const nx = (clientX - rect.left) / rect.width;
        const ny = (clientY - rect.top) / rect.height;
        const rotY = (nx - 0.5) * 22;
        const rotX = (0.5 - ny) * 18;
        this.cardStage.style.setProperty('--rx', `${rotX.toFixed(1)}deg`);
        this.cardStage.style.setProperty('--ry', `${rotY.toFixed(1)}deg`);
        this.cardStage.style.setProperty('--mx', `${(nx * 100).toFixed(1)}%`);
        this.cardStage.style.setProperty('--my', `${(ny * 100).toFixed(1)}%`);
      };
      this.cardStage.addEventListener('pointermove', (e) => handleMove(e.clientX, e.clientY));
      this.cardStage.addEventListener('pointerleave', () => {
        this.cardStage.style.setProperty('--rx', '0deg');
        this.cardStage.style.setProperty('--ry', '0deg');
        this.cardStage.style.setProperty('--mx', '50%');
        this.cardStage.style.setProperty('--my', '30%');
      });
    }
  }

  isOpen() {
    const revOpen = Boolean(this.revealModal && !this.revealModal.classList.contains('hidden'));
    const bagOpen = Boolean(this.bagModal && !this.bagModal.classList.contains('hidden'));
    return revOpen || bagOpen;
  }

  closeAll() {
    this.closeReveal();
    this.closeBag();
  }

  closeReveal() {
    this.revealModal?.classList.add('hidden');
  }

  closeBag() {
    this.bagModal?.classList.add('hidden');
  }

  get ownedCount() {
    return Object.keys(this.state.owned).length;
  }

  /**
   * 加权抽取一张恋爱盲盒特权卡（优先提升未集齐卡片的概率，让收集体验更愉快）
   */
  drawCard() {
    const unowned = GACHA_CARDS.filter((c) => !this.state.owned[c.id]);
    const pool = unowned.length > 0 && Math.random() < 0.78 ? unowned : GACHA_CARDS;
    const weights = pool.map((c) => (c.rarity === 'SSR' ? 1.4 : c.rarity === 'SR' ? 2.8 : 3.6));
    const sum = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * sum;
    let picked = pool[pool.length - 1];
    for (let i = 0; i < pool.length; i++) {
      r -= weights[i];
      if (r <= 0) {
        picked = pool[i];
        break;
      }
    }

    const prev = this.state.owned[picked.id];
    const isNew = !prev;
    this.state.owned[picked.id] = {
      count: (prev?.count || 0) + 1,
      redeemed: Boolean(prev?.redeemed),
    };
    this._saveState();
    return { card: picked, isNew };
  }

  revealDraw() {
    const { card, isNew } = this.drawCard();
    if (card.rarity === 'SSR') {
      this.onSound('gachaSSR');
      this.onSSRCelebrate();
    } else {
      this.onSound('gachaOpen');
    }

    if (this.revealModal && this.cardStage) {
      this.cardStage.dataset.rarity = card.rarity;
      this.cardStage.style.setProperty('--rx', '0deg');
      this.cardStage.style.setProperty('--ry', '0deg');
      if (this.cardRarityEl) this.cardRarityEl.textContent = `${card.rarity} · 专属特权券`;
      if (this.cardIconEl) this.cardIconEl.textContent = card.icon;
      if (this.cardTitleEl) this.cardTitleEl.textContent = card.title;
      if (this.cardSubEl) this.cardSubEl.textContent = card.subtitle;
      if (this.cardDescEl) this.cardDescEl.textContent = card.desc;
      if (this.cardTagEl) {
        this.cardTagEl.textContent = isNew ? '✦ NEW 首次解锁' : `✦ 已拥有 ×${this.state.owned[card.id].count}`;
      }
      this.revealModal.classList.remove('hidden');
    }
    return { card, isNew };
  }

  toggleRedeemed(cardId) {
    const entry = this.state.owned[cardId];
    if (!entry) return false;
    entry.redeemed = !entry.redeemed;
    this._saveState();
    this.renderBag();
    return entry.redeemed;
  }

  openBag() {
    if (!this.bagModal) return;
    this.renderBag();
    this.bagModal.classList.remove('hidden');
  }

  renderBag() {
    if (this.bagTitleEl) {
      this.bagTitleEl.textContent = `${TARGET_NAME}的专属特权卡包（${this.ownedCount} / ${GACHA_CARDS.length}）`;
    }
    if (!this.bagGridEl) return;
    this.bagGridEl.innerHTML = '';

    for (const card of GACHA_CARDS) {
      const owned = this.state.owned[card.id];
      const el = document.createElement('div');
      el.className = `gacha-bag-item rarity-${card.rarity.toLowerCase()}${owned ? ' is-owned' : ' is-locked'}${owned?.redeemed ? ' is-redeemed' : ''}`;

      const head = document.createElement('div');
      head.className = 'gacha-bag-head';
      const badge = document.createElement('span');
      badge.className = 'gacha-rarity-pill';
      badge.textContent = card.rarity;
      const icon = document.createElement('span');
      icon.className = 'gacha-bag-icon';
      icon.textContent = owned ? card.icon : '🎁';
      head.append(badge, icon);

      const title = document.createElement('strong');
      title.className = 'gacha-bag-name';
      title.textContent = owned ? card.title : '点击星树下礼盒解锁';

      const desc = document.createElement('p');
      desc.className = 'gacha-bag-desc';
      desc.textContent = owned ? card.desc : '隐藏在星河盲盒里的甜蜜特权，快去开启礼盒吧 ✨';

      el.append(head, title, desc);

      if (owned) {
        const footer = document.createElement('div');
        footer.className = 'gacha-bag-footer';
        const cnt = document.createElement('span');
        cnt.textContent = `×${owned.count}`;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'gacha-redeem-btn';
        btn.textContent = owned.redeemed ? '已兑现 ♥' : '标记兑现';
        btn.addEventListener('click', () => this.toggleRedeemed(card.id));
        footer.append(cnt, btn);
        el.append(footer);
      }

      this.bagGridEl.appendChild(el);
    }
  }
}
