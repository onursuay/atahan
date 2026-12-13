// Hesap & Profil Sistemi (Kaydetme, Giriş Yapma, Hesap Değiştirme, Silme & Küfür Filtresi)
const ACCOUNTS_KEY = 'atahan_accounts_v1';
const ACTIVE_KEY = 'atahan_active_account_v1';

const EXACT_BAD_WORDS = [
  'amk', 'aq', 'oc', 'pic', 'sik', 'got', 'mal', 'sex', 'ass'
];
const SUBSTRING_BAD_WORDS = [
  'orospu', 'orspu', 'siktir', 'yarrak', 'yarak', 'amcik', 'pezevenk', 'kahpe', 'kaltak', 'ibne', 'pust',
  'serefsiz', 'gerizekali', 'fuck', 'shit', 'bitch', 'asshole', 'pussy', 'cunt', 'whore', 'slut', 'bastard',
  'nigger', 'nigga', 'faggot', 'retard', 'porn'
];

function normalizeForFilter(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/ı/g, 'i').replace(/İ/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g')
    .replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's')
    .replace(/[^a-z0-9]/g, '');
}

export function isOffensiveName(name) {
  const raw = String(name || '');
  const tokens = raw
    .toLowerCase()
    .split(/[^a-zçğıöşü0-9]+/)
    .map(t => normalizeForFilter(t))
    .filter(Boolean);
  if (!tokens.length) return false;
  if (tokens.some(tok => EXACT_BAD_WORDS.includes(tok))) return true;
  const clean = normalizeForFilter(raw);
  return SUBSTRING_BAD_WORDS.some(w => clean.includes(w));
}

function readStorage(key, fallback) {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (_) {
    return fallback;
  }
}

function writeStorage(key, val) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, JSON.stringify(val));
  } catch (_) {}
}

export const AccountManager = {
  getAccounts() {
    const arr = readStorage(ACCOUNTS_KEY, []);
    return Array.isArray(arr) ? arr : [];
  },

  getActive() {
    const id = readStorage(ACTIVE_KEY, null);
    const list = this.getAccounts();
    return list.find(a => a.id === id) || list[0] || null;
  },

  setActive(id) {
    writeStorage(ACTIVE_KEY, id || null);
    this._syncMenuBadge();
  },

  addAccount(username, password) {
    const name = String(username || '').trim();
    const pass = String(password || '').trim();
    if (name.length < 2 || name.length > 20) {
      return { ok: false, error: 'Kullanıcı adı 2 ile 20 karakter arasında olmalıdır.' };
    }
    if (isOffensiveName(name)) {
      return { ok: false, error: 'Üzgünüz, yanlış kelimeyle olamaz.' };
    }
    if (pass.length < 2) {
      return { ok: false, error: 'Lütfen en az 2 karakterli bir şifre girin.' };
    }
    const list = this.getAccounts();
    if (list.some(a => a.name.toLowerCase() === name.toLowerCase())) {
      return { ok: false, error: 'Bu kullanıcı adı zaten kayıtlı.' };
    }
    const acc = {
      id: 'acc_' + Date.now() + '_' + Math.floor(Math.random() * 9999),
      name,
      password: pass,
      createdAt: Date.now()
    };
    list.push(acc);
    writeStorage(ACCOUNTS_KEY, list);
    this.setActive(acc.id);
    return { ok: true, account: acc };
  },

  loginAccount(id, password = null) {
    const list = this.getAccounts();
    const acc = list.find(a => a.id === id);
    if (!acc) return { ok: false, error: 'Hesap bulunamadı.' };
    if (password !== null && acc.password !== String(password).trim()) {
      return { ok: false, error: 'Şifre hatalı!' };
    }
    this.setActive(acc.id);
    return { ok: true, account: acc };
  },

  deleteAccount(id) {
    const list = this.getAccounts().filter(a => a.id !== id);
    writeStorage(ACCOUNTS_KEY, list);
    const active = readStorage(ACTIVE_KEY, null);
    if (active === id) {
      writeStorage(ACTIVE_KEY, list[0] ? list[0].id : null);
    }
    this._syncMenuBadge();
  },

  _syncMenuBadge() {
    if (typeof document === 'undefined') return;
    const active = this.getActive();
    const lbl = document.getElementById('mm-account-label');
    if (lbl) {
      lbl.textContent = active ? `👤 ${active.name} (Değiştir)` : '👤 Hesap Ekle / Giriş';
    }
  }
};

export function showAccountGate(onReady, options = {}) {
  if (typeof document === 'undefined') {
    if (onReady) onReady(null);
    return;
  }
  const allowClose = !!options.allowClose;
  let existing = document.getElementById('account-gate-overlay');
  if (existing) existing.remove();

  if (!document.getElementById('account-gate-css')) {
    const st = document.createElement('style');
    st.id = 'account-gate-css';
    st.textContent = `
      #account-gate-overlay {
        position: fixed; inset: 0; z-index: 999990;
        background: radial-gradient(circle at 50% 35%, rgba(15,23,42,0.96), rgba(2,6,23,0.99));
        display: flex; align-items: center; justify-content: center;
        font-family: system-ui, -apple-system, sans-serif; color: #f8fafc;
        pointer-events: auto;
      }
      .ag-card {
        width: min(440px, 94vw); max-height: 90vh; overflow-y: auto;
        background: #0f172a; border: 2px solid #38bdf8; border-radius: 18px;
        padding: 22px; box-shadow: 0 24px 70px rgba(0,0,0,0.88);
        display: flex; flex-direction: column; gap: 14px;
      }
      .ag-title { font-size: 20px; font-weight: 900; color: #38bdf8; text-align: center; }
      .ag-sub { font-size: 12px; color: #94a3b8; text-align: center; }
      .ag-list { display: flex; flex-direction: column; gap: 8px; }
      .ag-row {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        background: #1e293b; border: 1px solid #334155; border-radius: 11px; padding: 10px 12px;
      }
      .ag-row.active { border-color: #22c55e; background: rgba(20, 83, 45, 0.35); }
      .ag-name { font-weight: 800; font-size: 14px; color: #f8fafc; }
      .ag-actions { display: flex; gap: 6px; }
      .ag-btn {
        border: none; border-radius: 8px; padding: 7px 11px; font-size: 12px;
        font-weight: 700; cursor: pointer; color: #fff;
      }
      .ag-btn.enter { background: #16a34a; }
      .ag-btn.del { background: #b91c1c; }
      .ag-btn.add { background: #0284c7; width: 100%; padding: 10px; font-size: 13px; }
      .ag-btn.ghost { background: #334155; width: 100%; padding: 8px; }
      .ag-form {
        display: flex; flex-direction: column; gap: 9px;
        border-top: 1px solid #334155; padding-top: 12px;
      }
      .ag-input {
        background: #090d16; border: 1px solid #475569; border-radius: 9px;
        padding: 10px 12px; color: #f8fafc; font-size: 13px; outline: none;
      }
      .ag-input:focus { border-color: #38bdf8; }
      .ag-err { color: #f87171; font-size: 12px; font-weight: 700; min-height: 16px; }
    `;
    document.head.appendChild(st);
  }

  const ov = document.createElement('div');
  ov.id = 'account-gate-overlay';
  document.body.appendChild(ov);

  const finish = (acc) => {
    ov.remove();
    AccountManager._syncMenuBadge();
    if (onReady) onReady(acc);
  };

  const render = () => {
    const accounts = AccountManager.getAccounts();
    const active = AccountManager.getActive();
    ov.innerHTML = `
      <div class="ag-card">
        <div class="ag-title">👤 HESAP GİRİŞİ & PROFİL</div>
        <div class="ag-sub">Hesabın her girişte kaydedilir. Uygunsuz / küfürlü isimler kabul edilmez.</div>
        ${accounts.length ? `
          <div style="font-size:12px;font-weight:800;color:#cbd5e1;">Kayıtlı Hesaplar (${accounts.length})</div>
          <div class="ag-list">
            ${accounts.map(a => `
              <div class="ag-row ${active && active.id === a.id ? 'active' : ''}">
                <div>
                  <div class="ag-name">${a.name}</div>
                  <div style="font-size:10px;color:#94a3b8;">${active && active.id === a.id ? 'Seçili Hesap' : 'Kayıtlı'}</div>
                </div>
                <div class="ag-actions">
                  <button type="button" class="ag-btn enter" data-login="${a.id}">Giriş Yap</button>
                  <button type="button" class="ag-btn del" data-del="${a.id}">Sil</button>
                </div>
              </div>
            `).join('')}
          </div>
        ` : `<div style="font-size:12px;color:#94a3b8;text-align:center;padding:8px;background:#1e293b;border-radius:10px;">Henüz kayıtlı hesap yok. Aşağıdan yeni hesap ekle!</div>`}

        <div class="ag-form">
          <div style="font-size:12px;font-weight:800;color:#38bdf8;">➕ Yeni Hesap Ekle</div>
          <input id="ag-user" class="ag-input" maxlength="20" placeholder="Kullanıcı adı (küfür yasak)" autocomplete="off"/>
          <input id="ag-pass" class="ag-input" type="password" maxlength="24" placeholder="Şifre" autocomplete="off"/>
          <div id="ag-err" class="ag-err"></div>
          <button type="button" id="ag-save" class="ag-btn add">💾 Kaydet ve Giriş Yap</button>
          ${allowClose ? `<button type="button" id="ag-close" class="ag-btn ghost">Kapat</button>` : ''}
        </div>
      </div>
    `;

    ov.querySelectorAll('[data-login]').forEach(btn => {
      btn.onclick = () => {
        const res = AccountManager.loginAccount(btn.dataset.login, null);
        if (res.ok) finish(res.account);
      };
    });
    ov.querySelectorAll('[data-del]').forEach(btn => {
      btn.onclick = () => {
        AccountManager.deleteAccount(btn.dataset.del);
        render();
      };
    });
    const errEl = ov.querySelector('#ag-err');
    const saveBtn = ov.querySelector('#ag-save');
    const userInp = ov.querySelector('#ag-user');
    const passInp = ov.querySelector('#ag-pass');
    const submitNew = () => {
      const res = AccountManager.addAccount(userInp.value, passInp.value);
      if (!res.ok) {
        errEl.textContent = '⚠️ ' + res.error;
        return;
      }
      finish(res.account);
    };
    saveBtn.onclick = submitNew;
    passInp.addEventListener('keydown', (e) => { if (e.key === 'Enter') submitNew(); });
    const closeBtn = ov.querySelector('#ag-close');
    if (closeBtn) closeBtn.onclick = () => ov.remove();
  };

  render();
}
