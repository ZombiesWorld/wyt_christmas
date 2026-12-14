import { PIANO_MELODIES, PIANO_NOTES } from '../config/yuting.js';

const KEY_TO_INDEX = new Map(PIANO_NOTES.map((n, i) => [n.key.toLowerCase(), i]));

export class StarlightPiano {
  constructor(options = {}) {
    this.onNotePlay = options.onNotePlay || (() => {});
    this.onMelodyComplete = options.onMelodyComplete || (() => {});

    this.panelEl = document.getElementById('starlight-piano');
    this.keysWrap = document.getElementById('piano-keys');
    this.guideLabelEl = document.getElementById('piano-guide-label');
    this.btnToggleGuide = document.getElementById('btn-piano-guide');
    this.btnNextMelody = document.getElementById('btn-piano-melody');
    this.btnClose = document.getElementById('btn-piano-close');

    this.open = false;
    this.guideEnabled = true;
    this.melodyIdx = 0;
    this.stepIdx = 0;
    this.keyButtons = [];

    this._buildKeys();
    this._bindEvents();
    this._syncGuideUI();
  }

  get currentMelody() {
    return PIANO_MELODIES[this.melodyIdx % PIANO_MELODIES.length];
  }

  _buildKeys() {
    if (!this.keysWrap) return;
    this.keysWrap.innerHTML = '';
    this.keyButtons = PIANO_NOTES.map((note, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'piano-key';
      btn.style.setProperty('--note-color', note.color);
      btn.setAttribute('aria-label', `音符 ${note.solfege} (${note.key})`);
      btn.innerHTML = `<span class="piano-solfege">${note.label}</span><span class="piano-hotkey">${note.key}</span>`;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.pressNote(idx);
      });
      this.keysWrap.appendChild(btn);
      return btn;
    });
  }

  _bindEvents() {
    this.btnClose?.addEventListener('click', () => this.setOpen(false));
    this.btnToggleGuide?.addEventListener('click', () => {
      this.guideEnabled = !this.guideEnabled;
      this.stepIdx = 0;
      this._syncGuideUI();
    });
    this.btnNextMelody?.addEventListener('click', () => {
      this.melodyIdx = (this.melodyIdx + 1) % PIANO_MELODIES.length;
      this.stepIdx = 0;
      this.guideEnabled = true;
      this._syncGuideUI();
    });
  }

  setOpen(visible) {
    this.open = Boolean(visible);
    this.panelEl?.classList.toggle('hidden', !this.open);
    if (this.open) {
      this._syncGuideUI();
    }
    return this.open;
  }

  toggle() {
    return this.setOpen(!this.open);
  }

  /**
   * 尝试处理键盘 A-K 弹奏（仅在琴键展开时拦截，避免与原有快捷键冲突）
   */
  handleKey(key) {
    if (!this.open) return false;
    const idx = KEY_TO_INDEX.get(String(key || '').toLowerCase());
    if (idx === undefined) return false;
    this.pressNote(idx);
    return true;
  }

  pressNote(index) {
    const note = PIANO_NOTES[index];
    if (!note) return null;

    const btn = this.keyButtons[index];
    if (btn) {
      btn.classList.remove('is-pressed');
      // 触发重排以重播按压光效
      void btn.offsetWidth;
      btn.classList.add('is-pressed');
      setTimeout(() => btn.classList.remove('is-pressed'), 260);
    }

    const heightNorm = index / Math.max(1, PIANO_NOTES.length - 1);
    this.onNotePlay({ index, note, heightNorm });

    let completedMelody = null;
    if (this.guideEnabled) {
      const melody = this.currentMelody;
      const expected = melody.notes[this.stepIdx];
      if (index === expected) {
        this.stepIdx += 1;
        if (this.stepIdx >= melody.notes.length) {
          completedMelody = melody;
          this.stepIdx = 0;
          this.onMelodyComplete(melody);
        }
      }
      this._syncGuideUI();
    }
    return { note, completedMelody };
  }

  _syncGuideUI() {
    const melody = this.currentMelody;
    const expected = this.guideEnabled ? melody.notes[this.stepIdx] : -1;

    this.keyButtons.forEach((btn, idx) => {
      btn.classList.toggle('is-guided', idx === expected);
    });

    if (this.btnToggleGuide) {
      this.btnToggleGuide.classList.toggle('active', this.guideEnabled);
      this.btnToggleGuide.textContent = this.guideEnabled ? '跟弹：开' : '自由弹奏';
    }
    if (this.btnNextMelody) {
      this.btnNextMelody.textContent = melody.name;
    }
    if (this.guideLabelEl) {
      this.guideLabelEl.textContent = this.guideEnabled
        ? `跟着亮灯弹完「${melody.name}」解锁流星雨（${this.stepIdx}/${melody.notes.length}）`
        : '自由弹奏星空八音盒（键盘 A-K 或直接点按）';
    }
  }
}
