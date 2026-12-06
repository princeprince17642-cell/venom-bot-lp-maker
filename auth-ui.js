/* auth-ui.js - login gate + Super Admin dashboard for Venom Landing Page Bot.
   Self-contained (injects its own styles). Loaded by index.html. All dynamic text uses textContent (never innerHTML),
   because Telegram names/usernames are user-controlled. Real authorization is enforced on the server; this file only
   decides which screen to show. */
(function () {
  'use strict';
  var tg = window.Telegram && window.Telegram.WebApp;
  var started = false, readyCb = null, readyFired = false, info = null;

  // ---------- tiny helpers ----------
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined && text !== null) n.textContent = text; return n; }
  function btn(label, cls, fn) { var b = el('button', cls || 'va-btn', label); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); return n; }
  function fmt(d) { if (!d) return '-'; var x = new Date(d); return isNaN(x.getTime()) ? '-' : x.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
  function toast(msg, kind) {
    var t = document.getElementById('toast');
    if (!t) { alert(msg); return; }
    t.textContent = msg; t.className = 'toast show ' + (kind || '');
    clearTimeout(toast.t); toast.t = setTimeout(function () { t.className = 'toast'; }, 3200);
  }
  function copy(text, what) {
    function done() { toast((what || 'Copied') + ' copied', 'ok'); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () { fallback(); });
    else fallback();
    function fallback() {
      var ta = el('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { toast('Select and copy manually', 'err'); } document.body.removeChild(ta);
    }
  }
  function confirmBox(msg, yes) { if (tg && tg.showConfirm) tg.showConfirm(msg, function (ok) { if (ok) yes(); }); else if (window.confirm(msg)) yes(); }

  function api(path, opts) {
    opts = opts || {};
    var headers = { 'X-Telegram-Init-Data': tg ? tg.initData : '' };
    var init = { method: opts.method || 'GET', headers: headers, credentials: 'same-origin' };
    if (opts.raw) { headers['Content-Type'] = opts.raw.type; init.body = opts.raw; }
    else if (opts.body !== undefined) { headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(opts.body); }
    return fetch(path, init).then(function (res) {
      return res.json().then(function (d) {
        if (!res.ok || d.ok === false) { var e = new Error(d.error || 'Request failed'); e.status = res.status; e.code = d.code; e.field = d.field; throw e; }
        return d;
      }, function () { var e = new Error('Unexpected server response (' + res.status + ')'); e.status = res.status; throw e; });
    }, function () { var e = new Error('Network problem. Please try again.'); e.network = true; throw e; });
  }

  // ---------- styles ----------
  var css = '' +
    '.va-ov{position:fixed;inset:0;z-index:90;background:var(--bg,#080b08);overflow-y:auto;-webkit-overflow-scrolling:touch;padding:calc(18px + env(safe-area-inset-top,0px)) 16px calc(40px + env(safe-area-inset-bottom,0px))}' +
    '.va-ov[hidden]{display:none}' +
    '.va-wrap{max-width:560px;margin:0 auto}' +
    '.va-login{min-height:100%;display:flex;flex-direction:column;justify-content:center}' +
    '.va-mark{width:74px;height:74px;margin:0 auto 14px;display:grid;place-items:center;font-size:30px;font-weight:800}' +
    '.va-title{text-align:center;font-size:20px;font-weight:900;letter-spacing:.12em;color:#fff;text-shadow:0 0 18px rgba(166,230,57,.5)}' +
    '.va-sub{text-align:center;margin:8px 0 22px;font-size:13px;color:var(--muted,#91a08c);line-height:1.5}' +
    '.va-card{padding:18px;border-radius:20px;background:linear-gradient(160deg,rgba(255,255,255,.045),rgba(11,17,32,.97) 60%);border:1px solid var(--line,rgba(166,230,57,.2));margin-bottom:12px}' +
    '.va-lbl{display:block;margin:12px 0 6px;font-size:10px;font-weight:800;letter-spacing:.16em;color:var(--muted,#91a08c)}' +
    '.va-lbl:first-child{margin-top:0}' +
    '.va-in{width:100%;padding:13px 14px;border-radius:14px;border:1px solid var(--line,rgba(166,230,57,.2));background:rgba(7,9,19,.7);color:#fff;font:inherit;font-size:15px;outline:none}' +
    '.va-in:focus{border-color:rgba(114,155,55,.8);box-shadow:0 0 0 3px rgba(114,155,55,.2)}' +
    '.va-row{display:flex;gap:8px;align-items:stretch}.va-row .va-in{flex:1;min-width:0}' +
    '.va-btn,.va-btn2,.va-danger{padding:13px 16px;border-radius:14px;font-size:12px;font-weight:800;letter-spacing:.1em;color:#fff;transition:transform .15s,opacity .2s}' +
    '.va-btn{background:linear-gradient(135deg,#547d2c,#729b37);box-shadow:0 8px 22px rgba(114,155,55,.35)}' +
    '.va-btn2{border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.06)}' +
    '.va-danger{border:1px solid rgba(248,113,113,.5);background:rgba(248,113,113,.1);color:#fca5a5}' +
    '.va-btn:active,.va-btn2:active,.va-danger:active{transform:scale(.97)}' +
    '.va-btn[disabled],.va-btn2[disabled]{opacity:.5;pointer-events:none}' +
    '.va-full{display:block;width:100%;margin-top:14px}' +
    '.va-msg{margin-top:12px;padding:10px 12px;border-radius:12px;font-size:12.5px;line-height:1.5}' +
    '.va-msg.err{color:#fca5a5;background:rgba(248,113,113,.08);border:1px solid rgba(248,113,113,.3)}' +
    '.va-msg.ok{color:#86efac;background:rgba(34,197,94,.1);border:1px solid rgba(34,197,94,.3)}' +
    '.va-msg.warn{color:#fde68a;background:rgba(245,158,11,.1);border:1px solid rgba(245,158,11,.35)}' +
    '.va-note{margin-top:14px;text-align:center;font-size:11.5px;color:var(--muted,#91a08c);line-height:1.5}' +
    '.va-big{font-size:34px;text-align:center;margin-bottom:8px}' +
    '.va-top{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px}' +
    '.va-h{font-size:18px;font-weight:900;letter-spacing:.08em;color:#fff}' +
    '.va-tiles{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:14px}' +
    '.va-tile{padding:14px;border-radius:16px;border:1px solid var(--line,rgba(166,230,57,.2));background:rgba(255,255,255,.03)}' +
    '.va-tile b{display:block;font-size:24px;color:#d4ff75}.va-tile span{font-size:10px;font-weight:800;letter-spacing:.12em;color:var(--muted,#91a08c)}' +
    '.va-chips{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0}' +
    '.va-chip{padding:6px 12px;border-radius:999px;font-size:10.5px;font-weight:800;letter-spacing:.08em;border:1px solid var(--line,rgba(166,230,57,.2));color:var(--muted,#91a08c)}' +
    '.va-chip.on{color:#05070f;background:#a6e639;border-color:#a6e639}' +
    '.va-user{display:flex;gap:10px;align-items:center;width:100%;text-align:left;padding:13px;border-radius:16px;margin-bottom:8px;border:1px solid var(--line,rgba(166,230,57,.2));background:linear-gradient(160deg,rgba(255,255,255,.04),rgba(11,17,32,.97) 60%)}' +
    '.va-user .m{flex:1;min-width:0}.va-user .n{font-size:14px;font-weight:700;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.va-user .s{font-size:11.5px;color:var(--muted,#91a08c);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.va-badge{flex:0 0 auto;padding:3px 8px;border-radius:7px;font-size:9px;font-weight:800;letter-spacing:.1em}' +
    '.va-badge.active{color:#86efac;background:rgba(34,197,94,.12)}.va-badge.disabled{color:#fca5a5;background:rgba(248,113,113,.12)}' +
    '.va-badge.nologin{color:#fde68a;background:rgba(245,158,11,.12)}.va-badge.pending{color:#93c5fd;background:rgba(96,165,250,.12)}' +
    '.va-kv{display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-bottom:1px solid rgba(255,255,255,.06);font-size:13px}.va-kv:last-child{border:0}' +
    '.va-kv span:first-child{color:var(--muted,#91a08c)}.va-kv span:last-child{color:#fff;text-align:right;word-break:break-all}' +
    '.va-cred{display:flex;align-items:center;gap:8px;margin-top:8px;padding:12px;border-radius:12px;background:#000;border:1px dashed rgba(212,255,117,.5)}' +
    '.va-cred code{flex:1;min-width:0;font:700 15px ui-monospace,Menlo,Consolas,monospace;color:#d4ff75;word-break:break-all}' +
    '.va-cred button{padding:7px 12px;border-radius:9px;font-size:10px;font-weight:800;letter-spacing:.1em;border:1px solid rgba(255,255,255,.25);color:#fff}' +
    '.va-act{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px}.va-act .va-danger{grid-column:1/-1}' +
    '.va-log{font-size:12px;padding:9px 0;border-bottom:1px solid rgba(255,255,255,.06);color:#cbd5e1;line-height:1.45;word-break:break-word}.va-log small{display:block;color:var(--muted,#91a08c)}' +
    '.va-adminbtn{padding:7px 12px;border-radius:999px;font-size:10px;font-weight:800;letter-spacing:.12em;color:#05070f;background:#a6e639;margin-left:6px}' +
    '.va-outbtn{padding:7px 12px;border-radius:999px;font-size:10px;font-weight:800;letter-spacing:.12em;color:#fff;border:1px solid rgba(255,255,255,.3);margin-left:6px}' +

    '.va-wrap.wide{max-width:1000px}' +
    '.va-support{display:inline-flex;align-items:center;gap:5px;padding:6px 10px;border-radius:999px;font-size:10px;font-weight:800;letter-spacing:.1em;color:#d4ff75;border:1px solid rgba(166,230,57,.35);background:rgba(166,230,57,.07);text-decoration:none;white-space:nowrap}' +
    '.va-support svg{width:12px;height:12px;fill:currentColor}' +
    '.va-tools{display:flex;align-items:center;gap:8px}' +
    '.va-thead,.va-urow{display:grid;grid-template-columns:2.2fr 1.3fr 1.2fr .7fr .8fr .8fr .9fr;gap:10px;align-items:center}' +
    '.va-thead{padding:6px 14px;font-size:9.5px;font-weight:800;letter-spacing:.12em;color:var(--muted,#91a08c)}' +
    '.va-urow{width:100%;text-align:left;padding:12px 14px;border-radius:14px;margin-bottom:8px;border:1px solid var(--line,rgba(166,230,57,.2));background:linear-gradient(160deg,rgba(255,255,255,.04),rgba(11,17,32,.97) 60%);font-size:12.5px;color:#fff}' +
    '.va-urow .c{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.va-urow .c b{display:block;font-size:14px;overflow:hidden;text-overflow:ellipsis}.va-urow .c small{color:var(--muted,#91a08c);font-size:11.5px}' +
    '.va-urow .num{font-weight:800;color:#d4ff75}' +
    '@media (max-width:720px){.va-thead{display:none}.va-urow{grid-template-columns:1fr 1fr 1fr;row-gap:8px}.va-urow .c:first-child{grid-column:1/-1}' +
    '.va-urow .c[data-l]::before{content:attr(data-l);display:block;font-size:9px;font-weight:800;letter-spacing:.12em;color:var(--muted,#91a08c);margin-bottom:2px}}' +
    '.va-tiles.four{grid-template-columns:repeat(4,1fr)}@media (max-width:560px){.va-tiles.four{grid-template-columns:1fr 1fr}}' +
    '.va-tiles.three{grid-template-columns:repeat(3,1fr)}@media (max-width:560px){.va-tiles.three{grid-template-columns:1fr 1fr}}' +
    '.va-tile small{display:block;margin-top:4px;font-size:10.5px;color:var(--muted,#91a08c);line-height:1.35}' +
    '.va-scroll{overflow-x:auto;-webkit-overflow-scrolling:touch}' +
    '.va-tbl{width:100%;border-collapse:collapse;font-size:12px;min-width:420px}.va-tbl th{text-align:right;padding:7px 8px;font-size:9.5px;font-weight:800;letter-spacing:.1em;color:var(--muted,#91a08c);border-bottom:1px solid rgba(255,255,255,.1)}' +
    '.va-tbl td{text-align:right;padding:7px 8px;border-bottom:1px solid rgba(255,255,255,.05);color:#e2e8f0}.va-tbl th:first-child,.va-tbl td:first-child{text-align:left;max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.va-dates{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px}.va-dates .va-in{width:auto;flex:1;min-width:130px;padding:9px 10px;font-size:13px}' +
    '.va-link{color:#d4ff75;word-break:break-all;font-size:12.5px}' +
    '.va-h2{margin:6px 2px 8px;font-size:11px;font-weight:800;letter-spacing:.16em;color:var(--muted,#91a08c)}' +
    '.va-pm{display:flex;gap:10px;align-items:flex-start;width:100%;text-align:left;padding:13px;border-radius:16px;margin-bottom:8px;border:1px solid var(--line,rgba(166,230,57,.2));background:linear-gradient(160deg,rgba(255,255,255,.04),rgba(11,17,32,.97) 60%)}' +
    '.va-pm .m{flex:1;min-width:0}.va-pm .n{font-size:14px;font-weight:700;color:#fff}.va-pm .s{font-size:11.5px;color:var(--muted,#91a08c);margin-top:3px;line-height:1.5;word-break:break-all}.va-pm .t{font-size:11.5px;color:#d4ff75;margin-top:4px;font-weight:700}' +
    'a.va-btn,a.va-btn2{display:block;text-align:center;text-decoration:none}' +
    '#authBar{display:flex;align-items:center}';
  var st = el('style'); st.textContent = css; document.head.appendChild(st);

  // ---------- overlays ----------
  var loginOv = null, adminOv = null;
  function overlay(id) { var o = el('div', 'va-ov'); o.id = id; document.body.appendChild(o); return o; }
  function hide(o) { if (o) { o.hidden = true; } }

  // =====================================================================
  //  BLOCKING SCREENS (login / no account / disabled / not in Telegram)
  // =====================================================================
  function gate() { if (!loginOv) loginOv = overlay('vaGate'); loginOv.hidden = false; return clear(loginOv); }

  function brand(wrap) {
    var m = el('div', 'va-mark venom-mark', 'V'); wrap.appendChild(m);
    wrap.appendChild(el('div', 'va-title', 'VENOM LANDING PAGE BOT'));
  }

  function showLogin(note) {
    var ov = gate(); var wrap = el('div', 'va-wrap va-login'); ov.appendChild(wrap); brand(wrap);
    wrap.appendChild(el('div', 'va-sub', 'Sign in with the User ID and password given to you by the Admin.'));
    var card = el('div', 'va-card'); wrap.appendChild(card);
    card.appendChild(el('label', 'va-lbl', 'USER ID'));
    var uid = el('input', 'va-in'); uid.id = 'vaUser'; uid.type = 'text'; uid.autocomplete = 'username'; uid.autocapitalize = 'off'; uid.autocorrect = 'off'; uid.spellcheck = false; uid.maxLength = 32; uid.placeholder = 'Your User ID';
    card.appendChild(uid);
    card.appendChild(el('label', 'va-lbl', 'PASSWORD'));
    var row = el('div', 'va-row'); var pwd = el('input', 'va-in'); pwd.id = 'vaPass'; pwd.type = 'password'; pwd.autocomplete = 'current-password'; pwd.maxLength = 128; pwd.placeholder = 'Your password';
    var eye = btn('SHOW', 'va-btn2', function () { var s = pwd.type === 'password'; pwd.type = s ? 'text' : 'password'; eye.textContent = s ? 'HIDE' : 'SHOW'; });
    eye.style.padding = '0 14px'; row.appendChild(pwd); row.appendChild(eye); card.appendChild(row);
    var msg = el('div', 'va-msg err'); msg.id = 'vaMsg'; msg.hidden = true; card.appendChild(msg);
    if (note) { msg.hidden = false; msg.className = 'va-msg ' + (note.kind || 'err'); msg.textContent = note.text; }
    var go = btn('LOGIN', 'va-btn va-full', submit); go.id = 'vaLogin'; card.appendChild(go);
    function submit() {
      var u = uid.value.trim(), p = pwd.value;
      if (!u || !p) { msg.hidden = false; msg.className = 'va-msg err'; msg.textContent = 'Enter your User ID and password.'; return; }
      go.disabled = true; go.textContent = 'SIGNING IN...'; msg.hidden = true;
      api('/api/auth/login', { method: 'POST', body: { userId: u, password: p } }).then(function (d) {
        pwd.value = '';
        toast(d.firstLink && d.existingPages ? 'Welcome! Your ' + d.existingPages + ' existing landing page' + (d.existingPages === 1 ? '' : 's') + ' ' + (d.existingPages === 1 ? 'is' : 'are') + ' ready.' : 'Logged in', 'ok');
        enter({ state: 'authenticated', user: d.user });
      }).catch(function (e) {
        go.disabled = false; go.textContent = 'LOGIN'; pwd.value = '';
        if (e.code === 'account_disabled') return showDisabled();
        msg.hidden = false; msg.className = 'va-msg err'; msg.textContent = e.message;
      });
    }
    [uid, pwd].forEach(function (i) { i.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') submit(); }); });
    var who = info && info.telegramId ? 'Telegram account: ' + (info.username ? '@' + info.username + ' - ' : '') + info.telegramId : '';
    wrap.appendChild(el('div', 'va-note', 'Your login only works from the Telegram account it was created for.' + (who ? '\n' + who : ''))).style.whiteSpace = 'pre-line';
    setTimeout(function () { try { uid.focus(); } catch (e) { /* ignore */ } }, 50);
  }

  function infoScreen(icon, title, text, withId) {
    var ov = gate(); var wrap = el('div', 'va-wrap va-login'); ov.appendChild(wrap);
    wrap.appendChild(el('div', 'va-big', icon)); wrap.appendChild(el('div', 'va-title', title)); wrap.appendChild(el('div', 'va-sub', text));
    if (withId && info && info.telegramId) {
      var card = el('div', 'va-card'); card.appendChild(el('div', 'va-lbl', 'YOUR TELEGRAM ID'));
      var c = el('div', 'va-cred'); c.appendChild(el('code', '', info.telegramId)); c.appendChild(btn('COPY', '', function () { copy(info.telegramId, 'Telegram ID'); })); card.appendChild(c);
      card.appendChild(el('div', 'va-note', 'Send this number to the Admin so they can create your login.')); wrap.appendChild(card);
    }
    wrap.appendChild(btn('CHECK AGAIN', 'va-btn2 va-full', function () { boot(); }));
    return wrap;
  }
  function showNoAccount() { infoScreen('\uD83D\uDD12', 'ACCOUNT NOT CREATED', 'Your login account has not been created yet. Please contact the Admin to get your User ID and password. Your existing landing pages are safe and will be here after you log in.', true); }
  function showDisabled() { infoScreen('\u26D4', 'ACCOUNT DISABLED', 'This account has been disabled. Please contact the Admin.', true); }
  function showTelegramOnly() { infoScreen('\u2708\uFE0F', 'OPEN IN TELEGRAM', 'Please open this app from the bot inside Telegram.', false); }
  function showError(m) { infoScreen('\u26A0\uFE0F', 'COULD NOT LOAD', m || 'Something went wrong. Please try again.', false); }

  // =====================================================================
  //  After authentication
  // =====================================================================
  function ensureBar() {
    var bar = document.getElementById('authBar');
    if (!bar) { var h = document.querySelector('header'); if (!h) return null; bar = el('div'); bar.id = 'authBar'; h.appendChild(bar); }
    return clear(bar);
  }

  // Users tab in the bottom navigation: added ONLY after the server confirmed this Telegram ID is the Super Admin.
  // (Hiding is cosmetic; every /api/admin/* route re-checks the admin on the server.)
  function removeUsersTab() {
    var t = document.getElementById('vaUsersTab'); if (t && t.parentNode) t.parentNode.removeChild(t);
    var nav = document.getElementById('nav'), pill = document.getElementById('pill');
    if (nav) nav.style.gridTemplateColumns = ''; if (pill) pill.style.width = '';
  }
  function addUsersTab() {
    var nav = document.getElementById('nav'), pill = document.getElementById('pill'); if (!nav || document.getElementById('vaUsersTab')) return;
    var b = el('button', 'tab'); b.type = 'button'; b.id = 'vaUsersTab';
    var ns = 'http://www.w3.org/2000/svg', sv = document.createElementNS(ns, 'svg'); sv.setAttribute('viewBox', '0 0 24 24');
    ['M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2', 'M9 11a4 4 0 100-8 4 4 0 000 8z', 'M22 21v-2a4 4 0 00-3-3.9', 'M16 3.1a4 4 0 010 7.8'].forEach(function (d) { var pa = document.createElementNS(ns, 'path'); pa.setAttribute('d', d); sv.appendChild(pa); });
    b.appendChild(sv); b.appendChild(document.createTextNode('Users'));
    b.addEventListener('click', function () { openAdmin(); });
    nav.appendChild(b);
    nav.style.gridTemplateColumns = 'repeat(3,1fr)'; if (pill) pill.style.width = 'calc((100% - 12px)/3)';
  }

  function enter(s) {
    hide(loginOv);
    var bar = ensureBar();
    removeUsersTab();
    if (s.state === 'admin') {
      if (bar) bar.appendChild(btn('ADMIN', 'va-adminbtn', openAdmin));
      addUsersTab();
    } else if (bar) {
      bar.appendChild(btn('LOGOUT', 'va-outbtn', function () {
        confirmBox('Log out of Venom Landing Page Bot?', function () {
          api('/api/auth/logout', { method: 'POST', body: {} }).catch(function () {}).then(function () { window.location.reload(); });
        });
      }));
    }
    if (!readyFired) { readyFired = true; if (readyCb) { try { readyCb(s); } catch (e) { /* ignore */ } } }
    else if (window.VenomProjects && window.VenomProjects.refresh) { try { window.VenomProjects.refresh(); } catch (e) { /* ignore */ } }
    if (s.state === 'admin' && !enter.opened) { enter.opened = true; openAdmin(); }      // Super Admin lands on the Admin Dashboard
  }

  function boot() {
    if (!tg || !tg.initData) { info = null; return showTelegramOnly(); }
    api('/api/auth/status').then(function (d) {
      info = d;
      if (d.state === 'admin' || d.state === 'authenticated') return enter(d);
      if (d.state === 'login_required') return showLogin();
      if (d.state === 'no_account') return showNoAccount();
      if (d.state === 'disabled') return showDisabled();
      showError();
    }).catch(function (e) {
      if (e.code === 'telegram_required') return showTelegramOnly();
      if (e.code === 'initdata_expired') return showError('Your Telegram session is too old. Please close and reopen the bot.');
      showError(e.message);
    });
  }

  // A private API call came back "login required" (session expired / logged out elsewhere)
  window.addEventListener('venom-auth-required', function () {
    if (adminOv && !adminOv.hidden) return;
    if (loginOv && !loginOv.hidden) return;
    showLogin({ kind: 'warn', text: 'Your session has ended. Please log in again.' });
  });

  // =====================================================================
  //  SUPER ADMIN DASHBOARD
  // =====================================================================
  var A = { filter: 'all', q: '', timer: null };
  function openAdmin() { if (!adminOv) adminOv = overlay('vaAdmin'); adminOv.hidden = false; document.body.style.overflow = 'hidden'; adminHome(); }
  function closeAdmin() { hide(adminOv); document.body.style.overflow = ''; }
  function page(wide) { clear(adminOv); adminOv.scrollTop = 0; var w = el('div', 'va-wrap' + (wide ? ' wide' : '')); adminOv.appendChild(w); return w; }
  var SUPPORT_URL = 'https://t.me/iamgoku007';      // Telegram support profile (@iamgoku007). Plain redirect, no chat system.
  function supportBtn() {
    var a = el('a', 'va-support'); a.href = SUPPORT_URL; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.id = 'vaSupport';
    a.setAttribute('aria-label', 'Telegram Support @iamgoku007');
    var ns = 'http://www.w3.org/2000/svg', sv = document.createElementNS(ns, 'svg'), pa = document.createElementNS(ns, 'path');
    sv.setAttribute('viewBox', '0 0 24 24'); pa.setAttribute('d', 'M21.9 4.3 18.7 19.6c-.2 1-.9 1.3-1.7.8l-4.8-3.5-2.3 2.2c-.3.3-.5.5-1 .5l.3-4.9 8.9-8c.4-.3-.1-.5-.6-.2L6.5 13 1.8 11.5c-1-.3-1-1 .2-1.5L20.3 3c.9-.3 1.6.2 1.6 1.3z');
    sv.appendChild(pa); a.appendChild(sv); a.appendChild(document.createTextNode('SUPPORT'));
    a.addEventListener('click', function (e) {
      if (tg && tg.openTelegramLink) { e.preventDefault(); try { tg.openTelegramLink(SUPPORT_URL); } catch (x) { window.open(SUPPORT_URL, '_blank', 'noopener'); } }
    });
    return a;
  }
  function safeHttp(u) { return /^https?:\/\//i.test(String(u || '')) ? String(u) : ''; }
  function extLink(url, label, cls) { var a = el('a', cls || 'va-link', label || url); var h = safeHttp(url); if (h) { a.href = h; a.target = '_blank'; a.rel = 'noopener noreferrer'; } return a; }
  function top(w, title, backFn, backLabel, withSupport) {
    var t = el('div', 'va-top'); t.appendChild(btn(backLabel || 'BACK', 'va-btn2', backFn)); t.appendChild(el('div', 'va-h', title));
    if (withSupport) t.appendChild(supportBtn());
    w.appendChild(t);
  }
  function fail(e) { if (e.code === 'initdata_expired') toast('Please close and reopen the bot (session too old).', 'err'); else toast(e.message, 'err'); }
  function kv(card, k, v) { var r = el('div', 'va-kv'); r.appendChild(el('span', '', k)); r.appendChild(el('span', '', v)); card.appendChild(r); }

  // ----- Users (admin home) -----
  function num(x) { return x == null ? '-' : String(x); }
  function adminHome() {
    var w = page(true);
    var t = el('div', 'va-top'); t.appendChild(el('div', 'va-h', 'USERS'));
    var tools = el('div', 'va-tools'); tools.appendChild(supportBtn()); tools.appendChild(btn('CLOSE', 'va-btn2', closeAdmin)); t.appendChild(tools); w.appendChild(t);
    var tiles = el('div', 'va-tiles three'); w.appendChild(tiles);
    w.appendChild(btn('+ CREATE USER', 'va-btn va-full', function () { createForm(''); }));
    var search = el('input', 'va-in'); search.id = 'vaSearch'; search.placeholder = 'Search Telegram ID, username or name...'; search.value = A.q; search.style.marginTop = '14px'; search.autocomplete = 'off'; w.appendChild(search);
    var chips = el('div', 'va-chips'); w.appendChild(chips);
    var head = el('div', 'va-thead'); ['USER', 'TELEGRAM ID', 'REGISTERED', 'PAGES', 'VISITORS', 'JOININGS', 'STATUS'].forEach(function (h) { head.appendChild(el('div', '', h)); }); w.appendChild(head);
    var list = el('div'); list.id = 'vaList'; w.appendChild(list);
    w.appendChild(btn('ALL LANDING PAGES (SEARCH)', 'va-btn va-full', adminPages));
    w.appendChild(btn('ACTIVITY LOG', 'va-btn2 va-full', adminAudit));

    var FILTERS = [['all', 'ALL'], ['with_login', 'WITH LOGIN'], ['no_login', 'NO LOGIN YET'], ['active', 'ACTIVE'], ['disabled', 'DISABLED'], ['pending', 'NOT LOGGED IN YET']];
    function drawChips() { clear(chips); FILTERS.forEach(function (f) { var c = btn(f[1], 'va-chip' + (A.filter === f[0] ? ' on' : ''), function () { A.filter = f[0]; drawChips(); load(); }); chips.appendChild(c); }); }
    drawChips();
    search.addEventListener('input', function () { clearTimeout(A.timer); A.timer = setTimeout(function () { A.q = search.value.trim(); load(); }, 300); });

    api('/api/admin/summary').then(function (d) {
      var s = d.summary; clear(tiles);
      [['REGISTERED USERS', s.totalUsers + s.existingWithoutLogin], ['LANDING PAGES', s.totalLandingPages], ['ACTIVE PAGES', s.activeLandingPages],
       ['LOGIN ACCOUNTS', s.totalUsers], ['DISABLED', s.disabledUsers], ['NO LOGIN YET', s.existingWithoutLogin]].forEach(function (x) { var tl = el('div', 'va-tile'); tl.appendChild(el('b', '', String(x[1]))); tl.appendChild(el('span', '', x[0])); tiles.appendChild(tl); });
    }).catch(fail);
    load();

    function load() {
      clear(list); list.appendChild(el('div', 'va-note', 'Loading users...'));
      api('/api/admin/users?limit=100&filter=' + encodeURIComponent(A.filter) + '&q=' + encodeURIComponent(A.q)).then(function (d) {
        clear(list);
        if (!d.users.length) { list.appendChild(el('div', 'va-note', A.q || A.filter !== 'all' ? 'No users match your search.' : 'No users yet.')); return; }
        d.users.forEach(function (u) {
          var b = el('button', 'va-urow'); b.type = 'button';
          var c1 = el('div', 'c'); c1.appendChild(el('b', '', u.name || (u.username ? '@' + u.username : 'Telegram ' + u.telegramId))); c1.appendChild(el('small', '', u.username ? '@' + u.username : 'no username')); b.appendChild(c1);
          var cells = [['TELEGRAM ID', u.telegramId], ['REGISTERED', u.registeredAt ? fmt(u.registeredAt).replace(/,.*$/, '') : '-'], ['PAGES', num(u.projectCount)], ['VISITORS', num(u.visitors)], ['JOININGS', num(u.joinings)]];
          cells.forEach(function (x) { var c = el('div', 'c' + (x[0] === 'PAGES' || x[0] === 'VISITORS' || x[0] === 'JOININGS' ? ' num' : ''), x[1]); c.setAttribute('data-l', x[0]); b.appendChild(c); });
          var badge = u.accountStatus === 'no_login' ? ['nologin', 'NO LOGIN'] : u.accountStatus === 'disabled' ? ['disabled', 'DISABLED'] : u.pendingFirstLogin ? ['pending', 'NEW'] : ['active', 'ACTIVE'];
          var cs = el('div', 'c'); cs.setAttribute('data-l', 'STATUS'); cs.appendChild(el('span', 'va-badge ' + badge[0], badge[1])); b.appendChild(cs);
          b.addEventListener('click', function () { userDetail(u.telegramId); });
          list.appendChild(b);
        });
        if (d.total > d.users.length) list.appendChild(el('div', 'va-note', 'Showing ' + d.users.length + ' of ' + d.total + '. Use search to narrow down.'));
      }).catch(function (e) { clear(list); list.appendChild(el('div', 'va-msg err', e.message)); });
    }
  }

  // ----- create user -----
  function createForm(prefillTg) {
    var w = page(); top(w, 'CREATE USER', adminHome);
    var card = el('div', 'va-card'); w.appendChild(card);
    card.appendChild(el('label', 'va-lbl', 'TELEGRAM ID (REQUIRED)'));
    var tgIn = el('input', 'va-in'); tgIn.id = 'vaTg'; tgIn.inputMode = 'numeric'; tgIn.placeholder = 'e.g. 123456789'; tgIn.value = prefillTg || ''; tgIn.autocomplete = 'off'; card.appendChild(tgIn);
    var look = el('div'); look.id = 'vaLookup'; card.appendChild(look);
    card.appendChild(el('label', 'va-lbl', 'USER ID (LOGIN NAME)'));
    var r1 = el('div', 'va-row'); var uid = el('input', 'va-in'); uid.id = 'vaUid'; uid.placeholder = 'leave empty to auto-generate'; uid.autocapitalize = 'off'; uid.autocomplete = 'off'; uid.maxLength = 32; r1.appendChild(uid);
    card.appendChild(r1);
    card.appendChild(el('label', 'va-lbl', 'PASSWORD'));
    var r2 = el('div', 'va-row'); var pw = el('input', 'va-in'); pw.id = 'vaPw'; pw.placeholder = 'leave empty to auto-generate (recommended)'; pw.autocomplete = 'off'; pw.maxLength = 128; r2.appendChild(pw); card.appendChild(r2);
    card.appendChild(el('div', 'va-note', 'Manual passwords: 10+ characters with at least one letter and one number.'));
    var msg = el('div', 'va-msg err'); msg.hidden = true; card.appendChild(msg);
    var go = btn('CREATE ACCOUNT', 'va-btn va-full', function () {
      var tgv = tgIn.value.trim();
      if (!/^[1-9]\d{0,14}$/.test(tgv)) { msg.hidden = false; msg.textContent = 'Enter a valid numeric Telegram ID.'; return; }
      go.disabled = true; msg.hidden = true;
      var body = { telegramId: tgv };
      if (uid.value.trim()) body.userId = uid.value.trim(); else body.generateUserId = true;
      if (pw.value) body.password = pw.value; else body.generatePassword = true;
      api('/api/admin/users', { method: 'POST', body: body }).then(function (d) { credentials(d.credentials, d.identity, 'ACCOUNT CREATED'); })
        .catch(function (e) { go.disabled = false; msg.hidden = false; msg.textContent = e.message; });
    });
    card.appendChild(go);
    var timer;
    function lookup() {
      var v = tgIn.value.trim(); clear(look);
      if (!/^[1-9]\d{0,14}$/.test(v)) return;
      api('/api/admin/lookup?telegramId=' + encodeURIComponent(v)).then(function (d) {
        if (tgIn.value.trim() !== v) return; clear(look); var i = d.identity;
        var m;
        if (d.isSuperAdmin) m = el('div', 'va-msg warn', 'This is your own Super Admin ID. It does not need a login.');
        else if (i.account) m = el('div', 'va-msg warn', 'This Telegram ID already has a login (User ID: ' + i.account.userId + '). Use Reset Password instead.');
        else if (i.existingUser) m = el('div', 'va-msg ok', 'Existing user found: ' + (i.name || '@' + i.username || '') + (i.username ? ' (@' + i.username + ')' : '') + '. Their ' + i.projectCount + ' existing landing page' + (i.projectCount === 1 ? '' : 's') + ' will appear automatically after they log in.');
        else m = el('div', 'va-msg warn', 'This Telegram ID has not used the bot before. It will be linked when they first log in.');
        look.appendChild(m);
      }).catch(function () {});
    }
    tgIn.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(lookup, 350); });
    if (prefillTg) lookup();
  }

  // ----- credentials (SHOWN ONCE) -----
  function credentials(c, identity, title) {
    var w = page(); w.appendChild(el('div', 'va-h', title)); w.lastChild.style.marginBottom = '12px';
    var card = el('div', 'va-card'); w.appendChild(card);
    card.appendChild(el('div', 'va-msg warn', 'Save these now. The password is shown ONLY ONCE and cannot be viewed again. Share it privately with the user.'));
    if (identity && identity.existingUser) card.appendChild(el('div', 'va-msg ok', 'Existing user linked: ' + identity.projectCount + ' landing page' + (identity.projectCount === 1 ? '' : 's') + ' will load after their first login.'));
    card.appendChild(el('div', 'va-lbl', 'USER ID')); var a = el('div', 'va-cred'); a.appendChild(el('code', '', c.userId)); a.appendChild(btn('COPY', '', function () { copy(c.userId, 'User ID'); })); card.appendChild(a);
    card.appendChild(el('div', 'va-lbl', 'PASSWORD')); var b = el('div', 'va-cred'); b.appendChild(el('code', '', c.password)); b.appendChild(btn('COPY', '', function () { copy(c.password, 'Password'); })); card.appendChild(b);
    var share = 'Venom Landing Page Bot login\nUser ID: ' + c.userId + '\nPassword: ' + c.password + '\nOpen the bot in Telegram and log in with these details.';
    card.appendChild(btn('COPY MESSAGE TO SHARE', 'va-btn va-full', function () { copy(share, 'Message'); }));
    card.appendChild(btn('DONE', 'va-btn2 va-full', function () { c.password = ''; share = ''; clear(w); adminHome(); }));
  }

  // ----- user detail -----
  function userDetail(tgId) {
    var w = page(true); top(w, 'USER', adminHome, 'USERS', true); w.appendChild(el('div', 'va-note', 'Loading...'));
    api('/api/admin/users/' + encodeURIComponent(tgId)).then(function (d) {
      var i = d.identity, acc = i.account; clear(w); top(w, 'USER', adminHome, 'USERS', true);
      var card = el('div', 'va-card'); w.appendChild(card);
      card.appendChild(el('div', 'va-lbl', 'USER INFORMATION'));
      kv(card, 'Name', i.name || '-'); kv(card, 'Username', i.username ? '@' + i.username : '-'); kv(card, 'Telegram ID', i.telegramId);
      kv(card, 'Registered', fmt(i.firstSeenAt || (acc && acc.createdAt))); kv(card, 'Account status', !acc ? 'NO LOGIN YET' : acc.status.toUpperCase() + (acc.locked ? ' (locked)' : ''));
      var utiles = el('div', 'va-tiles four'); utiles.id = 'vaUserTiles'; w.appendChild(utiles);
      var lc = el('div', 'va-card'); w.appendChild(lc); lc.appendChild(el('div', 'va-lbl', 'LOGIN ACCOUNT'));
      if (!acc) {
        lc.appendChild(el('div', 'va-msg warn', 'No login account yet. This user cannot open the dashboard until you create one.'));
        lc.appendChild(btn('CREATE LOGIN FOR THIS USER', 'va-btn va-full', function () { createForm(i.telegramId); }));
      } else {
        kv(lc, 'User ID', acc.userId); kv(lc, 'Status', acc.status.toUpperCase() + (acc.locked ? ' (locked)' : '')); kv(lc, 'Created', fmt(acc.createdAt));
        kv(lc, 'Last login', fmt(acc.lastLoginAt)); kv(lc, 'First login / linked', acc.linkedAt ? fmt(acc.linkedAt) : 'Not yet'); kv(lc, 'Password changed', fmt(acc.passwordChangedAt)); kv(lc, 'Active sessions', String(d.activeSessions));
        var act = el('div', 'va-act'); lc.appendChild(act);
        act.appendChild(btn('RESET PASSWORD', 'va-btn2', function () {
          confirmBox('Reset the password for ' + acc.userId + '? They will be signed out everywhere.', function () {
            api('/api/admin/users/' + tgId + '/reset-password', { method: 'POST', body: { generatePassword: true } }).then(function (r) { credentials(r.credentials, null, 'PASSWORD RESET'); }).catch(fail);
          });
        }));
        var dis = acc.status === 'active';
        act.appendChild(btn(dis ? 'DEACTIVATE' : 'ACTIVATE', 'va-btn2', function () {
          confirmBox((dis ? 'Deactivate ' : 'Activate ') + acc.userId + '?', function () {
            api('/api/admin/users/' + tgId + '/status', { method: 'POST', body: { status: dis ? 'disabled' : 'active' } }).then(function () { toast(dis ? 'User deactivated' : 'User activated', 'ok'); userDetail(tgId); }).catch(fail);
          });
        }));
        var del = btn('DELETE LOGIN ACCOUNT', 'va-danger', function () {
          var box = el('div', 'va-card'); box.appendChild(el('div', 'va-msg warn', 'This deletes the login only. Landing pages and all data are KEPT and can be re-linked by creating a new login. Type the User ID to confirm.'));
          var inp = el('input', 'va-in'); inp.placeholder = acc.userId; inp.autocapitalize = 'off'; inp.style.marginTop = '10px'; box.appendChild(inp);
          box.appendChild(btn('CONFIRM DELETE', 'va-danger va-full', function () {
            api('/api/admin/users/' + tgId, { method: 'DELETE', body: { confirmUserId: inp.value.trim() } }).then(function (r) { toast('Login deleted. ' + r.projectsKept + ' page(s) kept.', 'ok'); userDetail(tgId); }).catch(fail);
          }));
          w.insertBefore(box, plist); del.disabled = true;
        });
        act.appendChild(del);
      }
      var plist = el('div'); w.appendChild(plist); plist.appendChild(el('div', 'va-h2', 'LANDING PAGES'));
      var oc = el('div', 'va-card'); w.appendChild(oc); oc.appendChild(el('div', 'va-lbl', 'ORDERS'));
      api('/api/admin/users/' + tgId + '/orders').then(function (r) {
        if (!r.available) return oc.appendChild(el('div', 'va-note', 'Orders are not available.'));
        if (!r.orders.length) return oc.appendChild(el('div', 'va-note', 'No orders yet.'));
        r.orders.forEach(function (o) { var row = el('div', 'va-log', o.service + ' - ' + o.amount + ' - ' + String(o.status).toUpperCase()); row.appendChild(el('small', '', fmt(o.createdAt))); oc.appendChild(row); });
      }).catch(function (e) { oc.appendChild(el('div', 'va-msg err', e.message)); });
      plist.appendChild(el('div', 'va-note', 'Loading landing pages...'));
      function tile(label, val, sub) { var tl = el('div', 'va-tile'); tl.appendChild(el('b', '', String(val))); tl.appendChild(el('span', '', label)); if (sub) tl.appendChild(el('small', '', sub)); return tl; }
      api('/api/admin/users/' + tgId + '/projects').then(function (p) {
        clear(plist); plist.appendChild(el('div', 'va-h2', 'LANDING PAGES (' + p.projects.length + ')'));
        var tt = { visitors: 0, clicks: 0, joinings: 0 };
        p.projects.forEach(function (pr) { var x = pr.totals || {}; tt.visitors += x.visitors || 0; tt.clicks += x.clicks || 0; tt.joinings += x.joinings || 0; });
        var ut = document.getElementById('vaUserTiles');
        if (ut) { clear(ut); ut.appendChild(tile('LANDING PAGES', p.projects.length)); ut.appendChild(tile('VISITORS', tt.visitors)); ut.appendChild(tile('JOIN CLICKS', tt.clicks)); ut.appendChild(tile('JOININGS', tt.joinings)); }
        if (!p.projects.length) { plist.appendChild(el('div', 'va-note', 'This user has not created any landing pages yet.')); return; }
        p.projects.forEach(function (pr) {
          var b = el('button', 'va-pm'); b.type = 'button'; var m = el('div', 'm'); var x = pr.totals || {};
          m.appendChild(el('div', 'n', pr.displayName));
          m.appendChild(el('div', 's', 'URL: ' + pr.pageUrl));
          m.appendChild(el('div', 's', 'Channel: ' + (pr.channelTitle || pr.channelName) + (pr.channelUrl ? ' - ' + pr.channelUrl : '') + (pr.botUsername ? ' - bot @' + pr.botUsername : '')));
          m.appendChild(el('div', 's', 'Created ' + fmt(pr.createdAt)));
          m.appendChild(el('div', 't', (x.visitors || 0) + ' visitors - ' + (x.clicks || 0) + ' clicks - ' + (x.joinings || 0) + ' joinings'));
          b.appendChild(m);
          b.appendChild(el('span', 'va-badge ' + (pr.status === 'active' ? 'active' : 'disabled'), pr.status.toUpperCase()));
          b.addEventListener('click', function () { projectDetail(pr.id, tgId); }); plist.appendChild(b);
        });
      }).catch(function (e) { clear(plist); plist.appendChild(el('div', 'va-h2', 'LANDING PAGES')); plist.appendChild(el('div', 'va-msg err', e.message)); });
    }).catch(function (e) { clear(w); top(w, 'USER', adminHome, 'USERS', true); w.appendChild(el('div', 'va-msg err', e.message)); });
  }

  // ----- project detail: overview, live page, edit, analytics -----
  function pctTxt(v) { return v == null ? '-' : v + '%'; }
  function tbl(headers, rows) {
    var sc = el('div', 'va-scroll'), t = el('table', 'va-tbl'), hr = el('tr');
    headers.forEach(function (h) { hr.appendChild(el('th', '', h)); }); var th = el('thead'); th.appendChild(hr); t.appendChild(th);
    var tb = el('tbody'); rows.forEach(function (r) { var tr = el('tr'); r.forEach(function (c) { tr.appendChild(el('td', '', String(c))); }); tb.appendChild(tr); }); t.appendChild(tb); sc.appendChild(t); return sc;
  }
  function dayStr(d) { var x = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return x.toISOString().slice(0, 10); }

  // Design list = the server catalogue (4 original + additional designs). Falls back to the original four if it cannot load.
  var DESIGN_CACHE = null;
  function loadDesigns() {
    if (DESIGN_CACHE) return Promise.resolve(DESIGN_CACHE);
    return fetch('/api/landing/templates', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (d) {
      DESIGN_CACHE = (d.templates || []).map(function (t) { return [t.key, t.name]; });
      if (!DESIGN_CACHE.length) throw new Error('empty');
      return DESIGN_CACHE;
    }).catch(function () { DESIGN_CACHE = [['premium-dark', 'Premium Dark'], ['modern-gradient', 'Modern Gradient'], ['minimal-premium', 'Minimal Premium'], ['neon-tech', 'Neon Tech']]; return DESIGN_CACHE; });
  }

  function projectDetail(id, tgId) {
    if (!DESIGN_CACHE) { loadDesigns().then(function () { projectDetail(id, tgId); }); return; }
    var w = page(true); var back = function () { userDetail(tgId); };
    top(w, 'LANDING PAGE', back, 'USER', true); w.appendChild(el('div', 'va-note', 'Loading...'));
    api('/api/admin/projects/' + encodeURIComponent(id)).then(function (d) {
      var p = d.project; clear(w); top(w, 'LANDING PAGE', back, 'USER', true);
      var on = p.status === 'active';

      // ---- overview + live page ----
      var c = el('div', 'va-card'); w.appendChild(c); c.appendChild(el('div', 'va-lbl', 'OVERVIEW'));
      kv(c, 'Name', p.displayName); kv(c, 'Page ID', p.id); kv(c, 'Owner Telegram ID', d.ownerTelegramId);
      var st = el('span', 'va-badge ' + (on ? 'active' : 'disabled'), p.status.toUpperCase()); var sr = el('div', 'va-kv'); sr.appendChild(el('span', '', 'Status')); sr.appendChild(st); c.appendChild(sr);
      kv(c, 'Design', p.templateKey); kv(c, 'Button text', p.buttonText); kv(c, 'Channel', p.channelTitle || p.channelName); kv(c, 'Channel link', p.channelUrl || '-');
      kv(c, 'Bot', p.botUsername ? '@' + p.botUsername : '-'); kv(c, 'Webhook', p.webhookConnected ? 'Connected' : 'Not connected');
      kv(c, 'Meta Pixel', p.pixelId + (p.hasCapiToken ? ' (CAPI token saved)' : ' (no CAPI token)')); kv(c, 'Created', fmt(p.createdAt)); kv(c, 'Last updated', fmt(p.updatedAt));
      var lk = el('div', 'va-kv'); lk.appendChild(el('span', '', 'Public URL')); lk.appendChild(extLink(p.pageUrl)); c.appendChild(lk);
      var act = el('div', 'va-act'); c.appendChild(act);
      var open = extLink(p.pageUrl + '?preview=1', 'OPEN LIVE PAGE', 'va-btn'); open.id = 'vaOpenLive'; act.appendChild(open);
      act.appendChild(btn('COPY LINK', 'va-btn2', function () { copy(p.pageUrl, 'Link'); }));
      act.appendChild(btn('COPY TRACKING LINK', 'va-btn2', function () { copy(p.trackingUrl, 'Tracking link'); }));
      act.appendChild(btn(on ? 'DEACTIVATE PAGE' : 'ACTIVATE PAGE', on ? 'va-danger' : 'va-btn', function () {
        confirmBox((on ? 'Deactivate' : 'Activate') + ' this landing page? Visitors ' + (on ? 'will no longer be able to open it.' : 'will be able to open it again.'), function () {
          api('/api/admin/projects/' + id + '/status', { method: 'POST', body: { status: on ? 'paused' : 'active' } }).then(function () { toast(on ? 'Page deactivated' : 'Page activated', 'ok'); projectDetail(id, tgId); }).catch(fail);
        });
      }));
      if (!on) c.appendChild(el('div', 'va-msg warn', 'This page is paused: its public URL currently shows "Page not available". The OPEN LIVE PAGE button uses preview mode (no tracking).'));
      else c.appendChild(el('div', 'va-note', 'OPEN LIVE PAGE uses preview mode, so your visit is never counted in the analytics.'));

      // ---- bot access & permissions (admin only; tokens are fetched on demand, never in the page payload) ----
      var sc = el('div', 'va-card'); w.appendChild(sc); sc.appendChild(el('div', 'va-lbl', 'BOT ACCESS AND PERMISSIONS'));
      var sbox = el('div'); sc.appendChild(sbox);
      var sact = el('div', 'va-act'); sc.appendChild(sact);
      sact.appendChild(btn('CHECK PERMISSIONS', 'va-btn2', function () {
        clear(sbox); sbox.appendChild(el('div', 'va-note', 'Checking with Telegram...'));
        api('/api/admin/projects/' + id + '/check', { method: 'POST', body: {} }).then(function (r) {
          clear(sbox); kv(sbox, 'Bot reachable', r.botOk ? 'YES (@' + r.botUsername + ')' : 'NO'); kv(sbox, 'Channel', r.channelTitle || '-');
          kv(sbox, 'Bot is channel admin', r.isAdmin ? 'YES' : 'NO'); kv(sbox, 'Can create invite links', r.canInvite ? 'YES' : 'NO');
          kv(sbox, 'Webhook connected here', r.webhookOk ? 'YES' : 'NO'); kv(sbox, 'Pending updates', String(r.pendingUpdates));
          if (r.webhookError) kv(sbox, 'Last webhook error', r.webhookError); if (r.error) sbox.appendChild(el('div', 'va-msg warn', r.error));
        }).catch(function (e) { clear(sbox); sbox.appendChild(el('div', 'va-msg err', e.message)); });
      }));
      var hideTimer = null;
      sact.appendChild(btn('REVEAL TOKENS', 'va-btn2', function () {
        confirmBox('Show the saved bot token and Meta CAPI token of this page? This view is recorded in the activity log.', function () {
          api('/api/admin/projects/' + id + '/credentials').then(function (r) {
            clear(sbox); sbox.appendChild(el('div', 'va-msg warn', 'Private. Hides automatically in 30 seconds.'));
            function row(label, val) { sbox.appendChild(el('div', 'va-lbl', label)); var c2 = el('div', 'va-cred'); c2.appendChild(el('code', '', val || '(not set)')); if (val) c2.appendChild(btn('COPY', '', function () { copy(val, label); })); sbox.appendChild(c2); }
            row('BOT TOKEN', r.botToken); row('META CAPI TOKEN', r.capiToken); row('META PIXEL ID', r.pixelId);
            sbox.appendChild(el('div', 'va-note', r.webhookSecretNote));
            clearTimeout(hideTimer); hideTimer = setTimeout(function () { clear(sbox); r.botToken = ''; r.capiToken = ''; }, 30000);
          }).catch(fail);
        });
      }));
      sc.appendChild(el('div', 'va-note', 'User passwords are stored only as one-way hashes and can never be viewed. Use Reset Password on the user page instead.'));

      // ---- edit settings ----
      var ed = el('div', 'va-card'); w.appendChild(ed); ed.appendChild(el('div', 'va-lbl', 'EDIT LANDING PAGE'));
      var form = el('div'); ed.appendChild(form);
      var DESIGNS = DESIGN_CACHE;
      var fields = {};
      function field(key, label, value, opts) {
        opts = opts || {}; form.appendChild(el('label', 'va-lbl', label));
        var i;
        if (opts.select) { i = el('select', 'va-in'); opts.select.forEach(function (o) { var op = el('option', '', o[1]); op.value = o[0]; i.appendChild(op); }); i.value = value; }
        else { i = el('input', 'va-in'); i.type = opts.type || 'text'; i.value = value || ''; i.autocomplete = 'off'; i.autocapitalize = 'off'; if (opts.ph) i.placeholder = opts.ph; if (opts.max) i.maxLength = opts.max; }
        i.id = 'vaF_' + key; form.appendChild(i); fields[key] = { node: i, orig: value || '' };
        if (opts.note) form.appendChild(el('div', 'va-note', opts.note)).style.textAlign = 'left';
      }
      field('pageName', 'PAGE NAME (INTERNAL)', p.pageName, { max: 60 });
      field('channelName', 'CHANNEL NAME (SHOWN ON THE PAGE)', p.channelName, { max: 60 });
      field('channelUrl', 'TELEGRAM CHANNEL LINK', p.channelUrl, { ph: 'https://t.me/yourchannel', max: 200 });
      field('buttonText', 'BUTTON TEXT', p.buttonText, { max: 30 });
      field('templateKey', 'DESIGN', p.templateKey, { select: DESIGNS });
      var logoUp = p.hasUploadedLogo;
      field('imageUrl', 'LOGO IMAGE URL (https://)', logoUp ? '' : p.imageUrl, { ph: logoUp ? 'An uploaded logo is in use - leave empty to keep it' : 'https://...', max: 500 });
      field('pixelId', 'META PIXEL ID', p.pixelId, { max: 30 });
      field('capiToken', 'NEW META CAPI TOKEN (OPTIONAL)', '', { type: 'password', ph: p.hasCapiToken ? 'Saved - leave empty to keep it' : 'Paste token', max: 700, note: 'Tokens are encrypted and never shown again. The bot token and channel ID cannot be changed here.' });
      field('testEventCode', 'META TEST EVENT CODE', p.testEventCode, { max: 60 });
      // ---- logo (uploads act on the live page immediately) ----
      form.appendChild(el('label', 'va-lbl', 'UPLOAD A NEW LOGO (PNG, JPG OR WEBP, MAX 1 MB) - APPLIED IMMEDIATELY'));
      var fileIn = el('input', 'va-in'); fileIn.type = 'file'; fileIn.id = 'vaLogoFile'; fileIn.accept = 'image/png,image/jpeg,image/webp'; form.appendChild(fileIn);
      var lrow = el('div', 'va-act'); form.appendChild(lrow);
      lrow.appendChild(btn('UPLOAD LOGO', 'va-btn2', function () {
        var f = fileIn.files && fileIn.files[0];
        if (!f) return toast('Choose an image first', 'err');
        if (f.size > 1048576) return toast('The logo is too large (max 1 MB)', 'err');
        api('/api/admin/projects/' + id + '/logo', { method: 'POST', raw: f }).then(function () { toast('Logo updated on the live page', 'ok'); projectDetail(id, tgId); }).catch(fail);
      }));
      if (logoUp) lrow.appendChild(btn('REMOVE UPLOADED LOGO', 'va-danger', function () {
        confirmBox('Remove the uploaded logo from the live page?', function () {
          api('/api/admin/projects/' + id + '/logo', { method: 'DELETE' }).then(function () { toast('Logo removed', 'ok'); projectDetail(id, tgId); }).catch(fail);
        });
      }));

      // ---- preview of UNSAVED changes (same renderer as the public page; nothing is saved or tracked) ----
      var pvBox = el('div'); ed.appendChild(pvBox);
      var pvBtn = btn('PREVIEW CHANGES', 'va-btn2 va-full', function () {
        var body = { templateKey: fields.templateKey.node.value, channelName: fields.channelName.node.value.trim(), buttonText: fields.buttonText.node.value.trim() };
        var iv = fields.imageUrl.node.value.trim(); if (iv || !logoUp) body.imageUrl = iv;
        pvBtn.disabled = true; clear(pvBox);
        api('/api/admin/projects/' + id + '/preview', { method: 'POST', body: body }).then(function (r) {
          pvBtn.disabled = false; clear(pvBox);
          pvBox.appendChild(el('div', 'va-note', 'Preview of your unsaved changes. Nothing is published until you press SAVE & PUBLISH.')).style.textAlign = 'left';
          var fr = document.createElement('iframe'); fr.id = 'vaPreviewFrame'; fr.setAttribute('sandbox', ''); fr.title = 'Preview'; fr.srcdoc = r.html;
          fr.style.cssText = 'width:100%;height:560px;border:1px solid rgba(255,255,255,.2);border-radius:14px;background:#fff;margin-top:8px'; pvBox.appendChild(fr);
        }).catch(function (e) { pvBtn.disabled = false; clear(pvBox); pvBox.appendChild(el('div', 'va-msg err', e.message)); });
      });
      ed.appendChild(pvBtn);
      var emsg = el('div', 'va-msg err'); emsg.hidden = true; ed.appendChild(emsg);
      var save = btn('SAVE & PUBLISH CHANGES', 'va-btn va-full', function () {
        var body = {}, changed = 0;
        Object.keys(fields).forEach(function (k) { var v = fields[k].node.value.trim(); if (k === 'capiToken' ? v !== '' : (k === 'imageUrl' && logoUp && v === '') ? false : v !== String(fields[k].orig)) { body[k] = v; changed++; } });
        if (!changed) { emsg.hidden = false; emsg.className = 'va-msg warn'; emsg.textContent = 'Nothing changed.'; return; }
        save.disabled = true; save.textContent = 'SAVING...'; emsg.hidden = true;
        api('/api/admin/projects/' + id, { method: 'PATCH', body: body }).then(function (r) {
          toast('Saved to the live landing page', 'ok');
          var np = r.project;
          emsg.hidden = false; emsg.className = 'va-msg ok'; emsg.textContent = 'Saved.' + (r.warning ? ' ' + r.warning : '') + ' Checking the public page...';
          verifyLive(np, emsg, function () { save.disabled = false; save.textContent = 'SAVE & PUBLISH CHANGES'; setTimeout(function () { projectDetail(id, tgId); }, 1800); });
        }).catch(function (e) { save.disabled = false; save.textContent = 'SAVE & PUBLISH CHANGES'; emsg.hidden = false; emsg.className = 'va-msg err'; emsg.textContent = e.message; });
      });
      ed.appendChild(save);

      // ---- analytics with date filter ----
      var an = el('div'); w.appendChild(an); an.appendChild(el('div', 'va-h2', 'ANALYTICS'));
      var chips = el('div', 'va-chips'); an.appendChild(chips);
      var dates = el('div', 'va-dates'); an.appendChild(dates);
      var fromI = el('input', 'va-in'); fromI.type = 'date'; fromI.id = 'vaFrom'; var toI = el('input', 'va-in'); toI.type = 'date'; toI.id = 'vaTo';
      dates.appendChild(fromI); dates.appendChild(toI); dates.appendChild(btn('APPLY', 'va-btn2', function () { if (!fromI.value || !toI.value) return toast('Choose both dates', 'err'); preset = 'custom'; drawChips(); loadRange('from=' + fromI.value + '&to=' + toI.value); }));
      var out = el('div'); out.id = 'vaRange'; an.appendChild(out);
      var preset = '30';
      var PRESETS = [['1', 'TODAY'], ['7', '7 DAYS'], ['30', '30 DAYS'], ['all', 'ALL TIME']];
      function drawChips() { clear(chips); PRESETS.forEach(function (x) { chips.appendChild(btn(x[1], 'va-chip' + (preset === x[0] ? ' on' : ''), function () { preset = x[0]; drawChips(); runPreset(); })); }); }
      function runPreset() {
        if (preset === 'all') return loadRange('all=1');
        var n = Number(preset), to = new Date(), from = new Date(Date.now() - (n - 1) * 86400000);
        loadRange('from=' + dayStr(from) + '&to=' + dayStr(to));
      }
      function loadRange(qs) {
        clear(out); out.appendChild(el('div', 'va-note', 'Loading analytics...'));
        api('/api/admin/projects/' + encodeURIComponent(id) + '/analytics?' + qs).then(function (r) { drawRange(out, r.range, fromI, toI); })
          .catch(function (e) { clear(out); out.appendChild(el('div', 'va-msg err', e.message)); });
      }
      drawChips(); runPreset();

      // ---- all-time / historical ----
      var hc = el('div', 'va-card'); w.appendChild(hc); hc.appendChild(el('div', 'va-lbl', 'HISTORICAL (ALL TIME)'));
      if (!d.analytics) hc.appendChild(el('div', 'va-msg warn', 'All-time analytics are temporarily unavailable for this page.'));
      else {
        var t = d.analytics.totals || {}, rt = d.analytics.rates || {};
        kv(hc, 'Page views', num(t.pageViews)); kv(hc, 'Unique visitors', num(t.uniqueVisitors)); kv(hc, 'JOIN NOW clicks (all taps)', num(t.totalClicks)); kv(hc, 'People who tapped JOIN NOW', num(t.joinClicks));
        kv(hc, 'Telegram joinings', num(t.joinRequests)); kv(hc, 'Conversion rate', pctTxt(rt.conversionRate)); kv(hc, 'Clicked but did not join', num(t.clickedButLeft));
        hc.appendChild(el('div', 'va-note', 'Confirmed channel membership is not measurable with join-request webhooks, so it is never shown or estimated.'));
        var cp = d.analytics.capi || {};
        kv(hc, 'Meta events sent / failed / pending', (cp.sent || 0) + ' / ' + (cp.failed || 0) + ' / ' + ((cp.pending || 0) + (cp.pendingRetry || 0)));
      }
      var h = el('div', 'va-card'); w.appendChild(h); h.appendChild(el('div', 'va-lbl', 'RECENT EVENTS'));
      if (!(d.history || []).length) h.appendChild(el('div', 'va-note', 'No events yet.'));
      (d.history || []).slice(0, 20).forEach(function (x) { var r = el('div', 'va-log', String(x.type).replace(/_/g, ' ') + (x.campaignName ? ' - ' + x.campaignName : '') + (x.capiStatus ? ' (Meta: ' + x.capiStatus + ')' : '')); r.appendChild(el('small', '', fmt(x.at))); h.appendChild(r); });
    }).catch(function (e) { clear(w); top(w, 'LANDING PAGE', back, 'USER', true); w.appendChild(el('div', 'va-msg err', e.message)); });
  }

  function drawRange(out, r, fromI, toI) {
    clear(out); fromI.value = r.from; toI.value = r.to;
    var t = r.totals;
    out.appendChild(el('div', 'va-note', r.from + ' to ' + r.to + ' (' + r.timezone + ')')).style.textAlign = 'left';
    var tiles = el('div', 'va-tiles three'); out.appendChild(tiles);
    function tile(label, val, sub) { var tl = el('div', 'va-tile'); tl.appendChild(el('b', '', String(val))); tl.appendChild(el('span', '', label)); if (sub) tl.appendChild(el('small', '', sub)); tiles.appendChild(tl); }
    tile('PAGE VISITS', t.pageViews, 'Landing page views');
    tile('UNIQUE VISITORS', t.uniqueVisitors, 'Distinct people');
    tile('JOIN CLICKS', t.totalClicks, t.joinClickers + ' people tapped JOIN NOW');
    tile('TELEGRAM JOININGS', t.telegramJoinings, 'Join requests via this page');
    tile('CONVERSION RATE', pctTxt(r.rates.conversionRate), 'Joinings / unique visitors');
    tile('META EVENTS SENT', r.metaEvents.sent, r.metaEvents.failed + ' failed, ' + (r.metaEvents.pending + r.metaEvents.pendingRetry) + ' pending, ' + r.metaEvents.skipped + ' skipped');
    out.appendChild(el('div', 'va-note', r.definitions.telegramJoinings)).style.textAlign = 'left';
    var dc = el('div', 'va-card'); out.appendChild(dc); dc.appendChild(el('div', 'va-lbl', 'DAILY'));
    var rows = r.daily.slice().reverse().map(function (x) { return [x.day, x.pageViews, x.uniqueVisitors, x.totalClicks, x.telegramJoinings]; });
    dc.appendChild(tbl(['DAY', 'VISITS', 'UNIQUE', 'CLICKS', 'JOININGS'], rows));
    function bd(title, key) {
      var arr = (r.breakdowns[key] || []).filter(function (x) { return x.visits || x.joinings || x.clicks; }); if (!arr.length) return;
      var card = el('div', 'va-card'); out.appendChild(card); card.appendChild(el('div', 'va-lbl', title));
      card.appendChild(tbl(['NAME', 'VISITS', 'CLICKS', 'JOININGS', 'CONV.'], arr.map(function (x) { return [x.key === '' ? '(none / direct)' : (x.name && x.name !== x.key ? x.name : x.key), x.visits, x.clicks, x.joinings, pctTxt(x.conversionRate)]; })));
    }
    bd('UTM CAMPAIGN', 'utm_campaign'); bd('UTM SOURCE', 'utm_source'); bd('UTM MEDIUM', 'utm_medium'); bd('UTM CONTENT', 'utm_content'); bd('AD CAMPAIGN', 'campaign'); bd('TRAFFIC TYPE', 'source_type');
  }

  // After an admin save: load the PUBLIC page (preview mode = no tracking) and confirm the new values are really on it.
  function verifyLive(np, box, done) {
    var path = '/p/' + encodeURIComponent(np.id) + '?preview=1';
    if (np.status !== 'active') { box.className = 'va-msg warn'; box.textContent = 'Saved. The page is paused, so the public page is not visible to check.'; return done(); }
    fetch(path, { cache: 'no-store' }).then(function (res) { return res.text().then(function (html) { return { ok: res.ok, html: html }; }); }).then(function (x) {
      var doc = new DOMParser().parseFromString(x.html, 'text/html'), txt = (doc.body ? doc.body.textContent : '') || '';
      var okBtn = txt.toUpperCase().indexOf(String(np.buttonText).toUpperCase()) >= 0, okName = txt.indexOf(np.channelName) >= 0 && !!doc.body && (' ' + doc.body.className + ' ').indexOf(' t-' + np.templateKey + ' ') >= 0;
      if (x.ok && okBtn && okName) { box.className = 'va-msg ok'; box.textContent = 'Saved and verified: the public landing page now shows the updated content.'; }
      else { box.className = 'va-msg warn'; box.textContent = 'Saved, but the public page did not show the new text yet. Open it and refresh to confirm.'; }
      done();
    }).catch(function () { box.className = 'va-msg warn'; box.textContent = 'Saved. Could not load the public page to double-check from here.'; done(); });
  }

  // ----- all landing pages of all users: search + filters -----
  function adminPages() {
    var w = page(true); top(w, 'ALL LANDING PAGES', adminHome, 'USERS', true);
    var S = { q: '', status: '', template: '' };
    var search = el('input', 'va-in'); search.id = 'vaPageSearch'; search.placeholder = 'Search page name, channel, link, page ID, owner Telegram ID or username...'; search.autocomplete = 'off'; search.style.marginTop = '14px'; w.appendChild(search);
    var chips = el('div', 'va-chips'); w.appendChild(chips);
    var sel = el('select', 'va-in'); sel.id = 'vaPageDesign'; sel.style.marginTop = '8px'; w.appendChild(sel);
    var list = el('div'); w.appendChild(list);
    var tmr = null;
    function drawChips() { clear(chips); [['', 'ALL'], ['active', 'ACTIVE'], ['paused', 'PAUSED']].forEach(function (f) { chips.appendChild(btn(f[1], 'va-chip' + (S.status === f[0] ? ' on' : ''), function () { S.status = f[0]; drawChips(); load(); })); }); }
    drawChips();
    loadDesigns().then(function (ds) {
      var o0 = el('option', '', 'ALL DESIGNS'); o0.value = ''; sel.appendChild(o0);
      ds.forEach(function (d) { var o = el('option', '', d[1]); o.value = d[0]; sel.appendChild(o); });
    });
    sel.addEventListener('change', function () { S.template = sel.value; load(); });
    search.addEventListener('input', function () { clearTimeout(tmr); tmr = setTimeout(function () { S.q = search.value.trim(); load(); }, 300); });
    function load() {
      clear(list); list.appendChild(el('div', 'va-note', 'Loading landing pages...'));
      api('/api/admin/projects?limit=100&status=' + encodeURIComponent(S.status) + '&template=' + encodeURIComponent(S.template) + '&q=' + encodeURIComponent(S.q)).then(function (d) {
        clear(list);
        if (!d.projects.length) { list.appendChild(el('div', 'va-note', 'No landing pages match.')); return; }
        d.projects.forEach(function (pr) {
          var c = el('div', 'va-card'); c.setAttribute('data-page', pr.id);
          c.appendChild(el('div', 'va-lbl', (pr.displayName || pr.channelName).toUpperCase()));
          kv(c, 'Page ID', pr.id); kv(c, 'Owner', (pr.ownerUsername ? '@' + pr.ownerUsername + ' - ' : '') + pr.ownerTelegramId); kv(c, 'Design', pr.templateKey);
          kv(c, 'Status', pr.status.toUpperCase()); kv(c, 'Created', fmt(pr.createdAt));
          var ac = el('div', 'va-act'); c.appendChild(ac);
          ac.appendChild(btn('MANAGE / EDIT', 'va-btn2', function () { projectDetail(pr.id, pr.ownerTelegramId); }));
          ac.appendChild(extLink(pr.pageUrl + '?preview=1', 'OPEN PAGE', 'va-btn2'));
          list.appendChild(c);
        });
        if (d.total > d.projects.length) list.appendChild(el('div', 'va-note', 'Showing ' + d.projects.length + ' of ' + d.total + '. Use search to narrow down.'));
      }).catch(function (e) { clear(list); list.appendChild(el('div', 'va-msg err', e.message)); });
    }
    load();
  }

  // ----- audit log -----
  function adminAudit() {
    var w = page(); top(w, 'ACTIVITY LOG', adminHome); var c = el('div', 'va-card'); w.appendChild(c); c.appendChild(el('div', 'va-note', 'Loading...'));
    api('/api/admin/audit?limit=100').then(function (d) {
      clear(c); if (!d.entries.length) c.appendChild(el('div', 'va-note', 'Nothing yet.'));
      d.entries.forEach(function (x) {
        var r = el('div', 'va-log', x.action.replace(/_/g, ' ') + (x.targetUserId ? ' - ' + x.targetUserId : '') + (x.target ? ' (' + x.target + ')' : '')); r.appendChild(el('small', '', fmt(x.at) + (x.actor ? ' - by ' + x.actor : ''))); c.appendChild(r);
      });
    }).catch(function (e) { clear(c); c.appendChild(el('div', 'va-msg err', e.message)); });
  }

  window.VenomAuth = {
    start: function (cb) { if (started) return; started = true; readyCb = cb; var ov = gate(); ov.appendChild(el('div', 'va-note', 'Loading...')).style.marginTop = '40vh'; boot(); },
    openAdmin: openAdmin
  };
})();
