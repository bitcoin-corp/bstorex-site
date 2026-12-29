/* Connect bWalletX (client only, no server). Put <span data-bwx-connect></span> in the header and load this after
   @bwalletx/connect's global build. Asks the wallet for your identity key over BRC-100: the bWalletX extension or
   the iPhone/Android app's in-app browser answer straight away; otherwise a QR pairs the phone app (or paste the
   link into web.bwalletx.com). Once connected, bWalletX wears this site's /.well-known/bwalletx-theme.json.
   It is a connection, not a sign-in: nothing here proves who you are to a server. */
(() => {
  const C = window.bWalletXConnect;
  const slots = [...document.querySelectorAll('[data-bwx-connect]')];
  if (!C || !slots.length) return;
  const STORE = 'bwx:connected';
  const get = () => { try { return localStorage.getItem(STORE); } catch { return null; } };
  const set = (v) => { try { v ? localStorage.setItem(STORE, v) : localStorage.removeItem(STORE); } catch {} };
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const short = (k) => k.slice(0, 6) + '…' + k.slice(-4);
  const css = document.createElement('style');
  css.textContent = `.bwxc{text-decoration:none;display:inline-flex;align-items:center;gap:8px;min-height:38px;padding:0 16px;border-radius:999px;border:1px solid var(--bwxc-edge,rgba(255,210,77,.45));background:var(--bwxc-bg,#0b0b0c);color:var(--bwxc-fg,#ffd24d);font-family:inherit;font-size:14px;font-weight:600;line-height:1;cursor:pointer;white-space:nowrap}
  .bwxc:hover{border-color:var(--bwxc-fg,#ffd24d)}.bwxc:focus-visible{outline:2px solid var(--bwxc-fg,#ffd24d);outline-offset:2px}
  .bwxc.on{background:var(--bwxc-fg,#ffd24d);color:var(--bwxc-on,#000);border-color:transparent}
  .bwxc i{width:8px;height:8px;border-radius:50%;background:currentColor;display:block;flex:none}
  .bwxc{max-width:min(46vw,260px);overflow:hidden;text-overflow:ellipsis}@media(max-width:520px){.bwxc{padding:0 12px}.bwxc .w{display:none}}`;
  document.head.appendChild(css);
  // Brand colour for the button: <span data-bwx-connect data-fg="#5ab8ff" data-on="#000"></span> (default gold).
  slots.forEach((s) => { if (s.dataset.fg) s.style.setProperty('--bwxc-fg', s.dataset.fg); if (s.dataset.on) s.style.setProperty('--bwxc-on', s.dataset.on); if (s.dataset.fg) s.style.setProperty('--bwxc-edge', s.dataset.fg + '73'); });

  // What this browser remembers of the connection: "<identity key> <pairing>". The pairing is '' for a wallet in this
  // browser; the key is '?' for a phone that hasn't said it yet. (Before 29 Dec 2026: the key alone.)
  const PAIR = 'bwalletx.connect.pairing.v1', SEEN = 'bwx:seen', BACK = 'bwx:back', DAY = 864e5, SETTLE = 1500;
  const paired = () => { try { return JSON.parse(localStorage.getItem(PAIR)).c || ''; } catch { return ''; } };
  const saved = () => { const [k, via = null] = (get() || '').split(' '); return k ? { key: /^0[23][0-9a-f]{64}$/i.test(k) ? k : null, via } : null; };
  const touch = !!window.matchMedia && matchMedia('(pointer: coarse)').matches;

  // ONE wallet control in the nav, by state (owner, 28 Oct 2026): no wallet in this browser -> Get bWalletX (by platform);
  // a wallet here -> Connect; connected -> the $handle chip. Phones can't be told apart, so they get Connect (it pairs).
  const ua = navigator.userAgent, phone = /iPhone|iPad|Android/i.test(ua);
  const getUrl = /iPhone|iPad|iPod/i.test(ua) ? 'https://bwalletx.com/iphone' : /Android/i.test(ua) ? 'https://bwalletx.com/android'
    : /Chrome\//.test(ua) && !/Edg\/|OPR\//.test(ua) ? 'https://bwalletx.com/extension' : 'https://bwalletx.com/get';
  let key = null, handle = null, busy = false, noWallet = false;
  let wallet = null, via = null; // via: null when not connected, else as above
  let bad = ''; // a pairing that was refused here
  let turn = 0; // goes up whenever the connection changes: an answer to an older question is not used
  const draw = () => slots.forEach((s) => {
    s.innerHTML = '';
    if (via === null && !busy && noWallet) {
      const a = document.createElement('a');
      a.className = 'bwxc'; a.href = getUrl; a.target = '_blank'; a.rel = 'noopener';
      a.textContent = 'Get bWalletX';
      s.appendChild(a);
      return;
    }
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'bwxc' + (via !== null ? ' on' : '');
    b.innerHTML = via !== null ? `<i></i>${key ? esc(handle || short(key)) : 'Connected'}` : busy ? 'Connecting…' : 'Connect<span class="w"> bWalletX</span>';
    b.title = via !== null ? 'Connected to bWalletX. Click to disconnect.' : 'Connect your bWalletX';
    b.disabled = busy;
    // A page's own click() on the button (it wants the wallet) never disconnects a phone that hasn't said its name yet.
    b.onclick = via === null ? connect : (e) => (key || e.isTrusted ? disconnect() : learn(wallet, via));
    s.appendChild(b);
  });
  // Public, CORS-open lookup of the $handle (bWalletX paymail) for an identity key.
  const lookup = async (k) => {
    try {
      const r = await fetch(`https://pay.bwallet.space/api/paymail/lookup?key=${encodeURIComponent(k)}`);
      const j = r.ok ? await r.json() : null;
      if (j && typeof j.paymail === 'string' && key === k) { handle = '$' + j.paymail.split('@')[0]; draw(); }
    } catch {}
  };

  function connected(w, v, k = null) {
    const news = k && (k !== key || w !== wallet);
    if (k !== key) handle = null;
    turn++; wallet = w; via = v; key = k;
    const now = `${k || '?'} ${v}`;
    if (get() !== now) set(now);
    draw();
    if (!news) return;
    lookup(k);
    document.dispatchEvent(new CustomEvent('bwalletx:connected', { detail: { identityKey: k } }));
  }
  // keep: what is remembered now belongs to a newer connection, made in another tab.
  function off(keep) {
    const was = via !== null;
    turn++; wallet = null; via = null; key = null; handle = null;
    if (!keep) set(null);
    draw();
    if (was) document.dispatchEvent(new CustomEvent('bwalletx:disconnected'));
  }

  // Ask a wallet for its identity key, without holding up the page. Nothing is shown until it answers, unless the page
  // says connected already. NO_ANSWER is a phone that is asleep; anything else (refused, unpaired, ANOTHER_WALLET) ends it.
  let learning = -1; // the turn a question is out for
  async function learn(w, v, after = 0) {
    const t = turn;
    if (learning === t) return;
    learning = t;
    try {
      if (after) await new Promise((r) => setTimeout(r, after));
      if (t !== turn) return;
      const { publicKey } = await w.getPublicKey({ identityKey: true });
      if (t !== turn) return;
      if (!v) seen();
      connected(w, v, publicKey);
    } catch (e) {
      if (t === turn && (v || via !== null) && !(e && e.code === 'NO_ANSWER')) { bad = v; off(); }
    } finally {
      if (learning === t) learning = -1;
    }
  }
  const seen = () => { try { localStorage.setItem(SEEN, Date.now()); } catch {} };
  const lately = () => { try { return Date.now() - localStorage.getItem(SEEN) < DAY - 36e5; } catch { return false; } };

  // The person clicked. A wallet in this browser connects at once; otherwise a QR (or a link, on a phone) pairs one.
  async function connect() {
    let modal = null;
    const before = get();
    turn++; busy = true; draw();
    try {
      // A phone paired before that never answered: a new link opens bWalletX, the old pairing would only wait for it.
      const p = paired(), s = saved();
      if (touch && p && (p === bad || (s && !s.key && s.via === p)) && C.clearPairing) await C.clearPairing();
      modal = C.pairingModal({ title: 'Connect bWalletX' });
      const { wallet: w, method } = await C.connectBwalletX({ pairing: modal });
      const v = method === 'pairing' ? paired() : '';
      if (v && touch) { connected(w, v); learn(w, v, SETTLE); return; } // its bWalletX is behind this page now, and can't answer
      const { publicKey } = await w.getPublicKey({ identityKey: true });
      if (!v) seen();
      connected(w, v, publicKey);
    } catch (e) {
      if (e && e.code === 'NOT_FOUND') location.href = 'https://bwalletx.com/get';
      else if (e && e.code === 'RETURNED_IN_ANOTHER_TAB') { /* bWalletX opened a new tab, and it is connected there: see below */ }
      else if (!(e && e.name === 'AbortError')) console.warn('bWalletX connect:', e);
    } finally {
      try { modal && modal.close(); } catch {}
      busy = false; draw();
      if (via === null && get() && get() !== before) follow(true); // another tab connected meanwhile
    }
  }

  // Take up the connection this browser remembers. Never opens a sheet or a QR, and never asks what a wallet would show
  // a prompt for. fresh: it was made a moment ago (in another tab, or bWalletX has just come back here), so say so at once.
  async function follow(fresh) {
    const s = saved(), p = paired();
    if (!s && !(fresh && p)) { if (via !== null) off(); return; }
    if (s && s.key && via !== null && s.via === via) return connected(wallet, via, s.key);
    const t = ++turn;
    if (!s || s.via) {
      const w = p && C.restorePairing ? await C.restorePairing().catch(() => null) : null;
      if (t !== turn) return;
      if (!w) return off();
      if (s && s.key && s.via === p) return connected(w, p, s.key);
      if (fresh) connected(w, p);
      return learn(w, p, fresh ? SETTLE : 0);
    }
    const f = await C.discoverBwalletX(800).catch(() => null);
    if (t !== turn) return;
    if (f) {
      const a = await Promise.resolve(f.wallet.isAuthenticated({})).catch(() => null);
      if (t !== turn || !a || !a.authenticated) return; // locked: asking would open it
      // bWalletX asks "Reconnect?" when a site it hasn't heard from for a day wants the key: use the one we have.
      return lately() || !s.key ? learn(f.wallet, '') : connected(f.wallet, '', s.key);
    }
    if (s.via === null && p && C.restorePairing) { // remembered before pairings were: it may have been a phone
      const w = await C.restorePairing().catch(() => null);
      if (w && t === turn) learn(w, p);
    }
  }

  function disconnect() {
    const w = wallet, v = via, s = saved();
    // Only this pairing: another tab may have made a newer one, and forget() removes whatever is stored.
    if (v && paired() === v) Promise.resolve(w.forget()).catch(() => { if (paired() === v) C.clearPairing(); });
    else if (v && w.close) w.close();
    // Tell the bWalletX extension this site disconnected, so it stops wearing the site's theme.
    try { window.postMessage({ type: 'bwallet:disconnect' }, location.origin); } catch {}
    off(!!s && s.via !== v);
  }

  // Another tab connected, learned the key, or disconnected.
  addEventListener('storage', (e) => {
    if (busy || (e.key !== STORE && e.key !== null)) return;
    const s = saved();
    if (!s) { if (via !== null) off(); return; } // its pairing may still be stored, while that tab says goodbye to the wallet
    if (s.via !== via || (s.key && s.key !== key)) follow(true);
  });
  // Back on this page, perhaps from bWalletX: a phone that hasn't said its key can answer now.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && via && !key) learn(wallet, via, SETTLE); });

  draw();
  (async () => {
    let fresh = false;
    try { fresh = !!sessionStorage.getItem(BACK); sessionStorage.removeItem(BACK); } catch {}
    // bWalletX on a phone comes back to the front page after Connect, usually in a new tab (#bwx=…, which the connector
    // takes off the address as it loads). The tab it left may have finished the connection already: then there is null.
    if (C.hasReturnFragment && C.hasReturnFragment()) {
      busy = true; draw();
      const r = await C.resumeReturnedPairing().catch(() => null);
      busy = false; draw();
      if (r) {
        connected(r.wallet, paired());
        if (r.page && r.page !== location.origin + location.pathname) { // where Connect was pressed
          try { sessionStorage.setItem(BACK, '1'); } catch {}
          return location.replace(r.page);
        }
        return learn(r.wallet, via, SETTLE);
      }
      fresh = true;
    }
    if (!fresh && !get() && !phone && !window.CWI) C.discoverBwalletX(800).then((f) => { if (!f && via === null) { noWallet = true; draw(); } }).catch(() => {});
    follow(fresh);
  })();
})();
