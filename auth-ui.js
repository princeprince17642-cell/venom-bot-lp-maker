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
    if (opts.body !== undefined) { headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(opts.body); }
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
    '.va-support{display:inline-flex;align-items:center;padding:6px 9px;border:1px solid rgba(255,255,255,.18);border-radius:999px;color:#cbd5e1;text-decoration:none;font-size:9px;font-weight:800;letter-spacing:.06em;white-space:nowrap}' +
    '.va-editor{display:grid;grid-template-columns:1fr 1fr;gap:9px}.va-editor label{display:block;font-size:10px;color:var(--muted,#91a08c);font-weight:800;letter-spacing:.08em}.va-editor input,.va-editor select{margin-top:5px;width:100%;box-sizing:border-box;padding:10px;border-radius:10px;border:1px solid var(--line,rgba(166,230,57,.2));background:#080b12;color:#fff;font:inherit;font-size:13px}.va-editor .wide{grid-column:1/-1}.va-daily{overflow-x:auto}.va-daily table{width:100%;border-collapse:collapse;font-size:11px;white-space:nowrap}.va-daily th,.va-daily td{padding:8px;border-bottom:1px solid rgba(255,255,255,.08);text-align:right}.va-daily th:first-child,.va-daily td:first-child{text-align:left}' +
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
  function enter(s) {
    hide(loginOv);
    var bar = ensureBar();
    if (s.state === 'admin') {
      if (bar) bar.appendChild(btn('USERS', 'va-adminbtn', openAdmin));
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
  function openAdmin() { if (!info || info.state !== 'admin') return; if (!adminOv) adminOv = overlay('vaAdmin'); adminOv.hidden = false; document.body.style.overflow = 'hidden'; adminHome(); }
  function closeAdmin() { hide(adminOv); document.body.style.overflow = ''; }
  function page() { clear(adminOv); adminOv.scrollTop = 0; var w = el('div', 'va-wrap'); adminOv.appendChild(w); return w; }
  function top(w, title, backFn, backLabel) {
    var t = el('div', 'va-top'); t.appendChild(btn(backLabel || 'BACK', 'va-btn2', backFn)); t.appendChild(el('div', 'va-h', title));
    var support = el('a', 'va-support', 'TELEGRAM SUPPORT'); support.href = 'https://t.me/iamgoku007'; support.target = '_blank'; support.rel = 'noopener noreferrer'; t.appendChild(support);
    w.appendChild(t);
  }
  function fail(e) { if (e.code === 'initdata_expired') toast('Please close and reopen the bot (session too old).', 'err'); else toast(e.message, 'err'); }
  function kv(card, k, v) { var r = el('div', 'va-kv'); r.appendChild(el('span', '', k)); r.appendChild(el('span', '', v)); card.appendChild(r); }

  // ----- dashboard home -----
  function adminHome() {
    var w = page();
    var t = el('div', 'va-top'); t.appendChild(el('div', 'va-h', 'ADMIN DASHBOARD'));
    var support = el('a', 'va-support', 'TELEGRAM SUPPORT'); support.href='https://t.me/iamgoku007'; support.target='_blank'; support.rel='noopener noreferrer'; t.appendChild(support);
    t.appendChild(btn('CLOSE', 'va-btn2', closeAdmin)); w.appendChild(t);
    var tiles = el('div', 'va-tiles'); w.appendChild(tiles);
    w.appendChild(btn('+ CREATE USER', 'va-btn va-full', function () { createForm(''); }));
    var search = el('input', 'va-in'); search.id = 'vaSearch'; search.placeholder = 'Search Telegram ID, User ID, name...'; search.value = A.q; search.style.marginTop = '14px'; search.autocomplete = 'off'; w.appendChild(search);
    var chips = el('div', 'va-chips'); w.appendChild(chips);
    var list = el('div'); list.id = 'vaList'; w.appendChild(list);
    w.appendChild(btn('ACTIVITY LOG', 'va-btn2 va-full', adminAudit));

    var FILTERS = [['all', 'ALL'], ['with_login', 'WITH LOGIN'], ['no_login', 'NO LOGIN YET'], ['active', 'ACTIVE'], ['disabled', 'DISABLED'], ['pending', 'NOT LOGGED IN YET']];
    function drawChips() { clear(chips); FILTERS.forEach(function (f) { var c = btn(f[1], 'va-chip' + (A.filter === f[0] ? ' on' : ''), function () { A.filter = f[0]; drawChips(); load(); }); chips.appendChild(c); }); }
    drawChips();
    search.addEventListener('input', function () { clearTimeout(A.timer); A.timer = setTimeout(function () { A.q = search.value.trim(); load(); }, 300); });

    api('/api/admin/summary').then(function (d) {
      var s = d.summary; clear(tiles);
      [['REGISTERED USERS', s.totalUsers], ['ACTIVE USERS', s.activeUsers], ['DISABLED USERS', s.disabledUsers], ['LANDING PAGES', s.totalLandingPages],
       ['EXISTING, NO LOGIN YET', s.existingWithoutLogin], ['NOT LOGGED IN YET', s.pendingFirstLogin]].forEach(function (x) { var tl = el('div', 'va-tile'); tl.appendChild(el('b', '', String(x[1]))); tl.appendChild(el('span', '', x[0])); tiles.appendChild(tl); });
      var h = el('div', 'va-note', 'Password hashing: ' + s.hashAlgorithm.toUpperCase()); w.insertBefore(h, w.lastChild);
    }).catch(fail);
    load();

    function load() {
      clear(list); list.appendChild(el('div', 'va-note', 'Loading...'));
      api('/api/admin/users?limit=100&filter=' + encodeURIComponent(A.filter) + '&q=' + encodeURIComponent(A.q)).then(function (d) {
        clear(list);
        if (!d.users.length) { list.appendChild(el('div', 'va-note', 'No users found.')); return; }
        d.users.forEach(function (u) {
          var b = el('button', 'va-user'); b.type = 'button';
          var m = el('div', 'm'); m.appendChild(el('div', 'n', (u.name || (u.username ? '@' + u.username : 'Telegram ' + u.telegramId))));
          m.appendChild(el('div', 's', 'ID ' + u.telegramId + (u.userId ? ' - ' + u.userId : '') + ' - ' + u.projectCount + ' pages · ' + u.totalVisitors + ' visitors · ' + u.totalClicks + ' clicks · ' + u.totalJoinings + ' join requests'));
          b.appendChild(m);
          var badge = !u.hasAccount ? ['nologin', 'NO LOGIN'] : u.status === 'disabled' ? ['disabled', 'DISABLED'] : u.pendingFirstLogin ? ['pending', 'NEW'] : ['active', 'ACTIVE'];
          b.appendChild(el('span', 'va-badge ' + badge[0], badge[1]));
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
    var w = page(); top(w, 'USER', adminHome); w.appendChild(el('div', 'va-note', 'Loading...'));
    api('/api/admin/users/' + encodeURIComponent(tgId)).then(function (d) {
      var i = d.identity, acc = i.account; clear(w); top(w, 'USER', adminHome);
      var card = el('div', 'va-card'); w.appendChild(card);
      kv(card, 'Name', i.name || '-'); kv(card, 'Username', i.username ? '@' + i.username : '-'); kv(card, 'Telegram ID', i.telegramId);
      kv(card, 'Landing pages', String(i.projectCount)); kv(card, 'Total unique visitors', String(i.totalVisitors)); kv(card, 'Total JOIN NOW clicks', String(i.totalClicks)); kv(card, 'Actual Telegram join requests', String(i.totalJoinings)); kv(card, 'Known to bot since', fmt(i.firstSeenAt));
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
      var plist = el('div', 'va-card'); w.appendChild(plist); plist.appendChild(el('div', 'va-lbl', 'LANDING PAGES'));
      plist.appendChild(el('div', 'va-note', 'Loading...'));
      api('/api/admin/users/' + tgId + '/projects').then(function (p) {
        clear(plist); plist.appendChild(el('div', 'va-lbl', 'LANDING PAGES'));
        if (!p.projects.length) { plist.appendChild(el('div', 'va-note', 'No landing pages.')); return; }
        p.projects.forEach(function (pr) {
          var b = el('button', 'va-user'); b.type = 'button'; var m = el('div', 'm');
          m.appendChild(el('div', 'n', pr.displayName)); m.appendChild(el('div', 's', pr.id + ' - ' + (pr.joinRequests || 0) + ' joins')); b.appendChild(m);
          b.appendChild(el('span', 'va-badge ' + (pr.status === 'active' ? 'active' : 'disabled'), pr.status.toUpperCase()));
          b.addEventListener('click', function () { projectDetail(pr.id, tgId); }); plist.appendChild(b);
        });
      }).catch(function (e) { clear(plist); plist.appendChild(el('div', 'va-msg err', e.message)); });
    }).catch(function (e) { clear(w); top(w, 'USER', adminHome); w.appendChild(el('div', 'va-msg err', e.message)); });
  }

  // ----- project detail -----
  function projectDetail(id, tgId) {
    var w = page(); top(w, 'LANDING PAGE', function () { userDetail(tgId); }); w.appendChild(el('div', 'va-note', 'Loading...'));
    api('/api/admin/projects/' + encodeURIComponent(id)).then(function (d) {
      var p = d.project, a = d.analytics || {}, t = a.totals || {}; clear(w); top(w, 'LANDING PAGE', function () { userDetail(tgId); });
      var c = el('div', 'va-card'); w.appendChild(c);
      kv(c, 'Name', p.displayName); kv(c, 'Page ID', p.id); kv(c, 'Owner Telegram ID', d.ownerTelegramId); kv(c, 'Status', p.status.toUpperCase()); kv(c, 'Design', p.templateKey);
      kv(c, 'Channel', p.channelTitle || p.channelName); kv(c, 'Bot', p.botUsername ? '@' + p.botUsername : '-'); kv(c, 'Meta Pixel', p.pixelId + (p.hasCapiToken ? ' (CAPI token set)' : '')); kv(c, 'Created', fmt(p.createdAt));
      var s = el('div', 'va-card'); w.appendChild(s); s.appendChild(el('div', 'va-lbl', 'ANALYTICS'));
      if (!d.analytics) s.appendChild(el('div', 'va-msg warn', 'Analytics are temporarily unavailable for this page.'));
      else {
      kv(s, 'Page views (all time)', String(t.pageViews || 0)); kv(s, 'Unique visitors (all time)', String(t.uniqueVisitors || 0));
      kv(s, 'JOIN NOW clicks (unique clickers)', String(t.joinClicks || 0)); kv(s, 'Total tracked click events', String(t.totalClicks || 0));
      kv(s, 'Actual Telegram join requests', String(t.joinRequests || 0));
      kv(s, 'Visitor-to-join-request conversion', a.rates && a.rates.conversionRate != null ? a.rates.conversionRate + '%' : '-');
      kv(s, 'Join request / clicker rate', a.rates && a.rates.joinRequestRate != null ? a.rates.joinRequestRate + '%' : '-');
      if (a.capi) {
        kv(s, 'Meta CAPI sent', String(a.capi.sent || 0)); kv(s, 'Meta CAPI failed', String(a.capi.failed || 0));
        kv(s, 'Meta CAPI pending retry', String(a.capi.pendingRetry || 0));
      }
      s.appendChild(el('div','va-note','Telegram join requests are recorded events. Confirmed channel membership is not independently available from this webhook.'));
      if (a.breakdowns) {
        var bd=el('div','va-card'); bd.appendChild(el('div','va-lbl','UTM / META CAMPAIGN BREAKDOWN')); s.appendChild(bd);
        ['campaign','adset','ad','utm_source','utm_medium','utm_campaign','utm_content'].forEach(function(key){
          var rows=a.breakdowns[key] || []; if (!rows.length) return;
          bd.appendChild(el('div','va-lbl',key.replace(/_/g,' ').toUpperCase()));
          rows.slice(0,8).forEach(function(x){
            var label=x.name || x.key || '(not set)';
            kv(bd,label,'Visits '+x.visits+' · Clicks '+x.clicks+' · Join requests '+x.joinRequests);
          });
        });
      }
      if (d.stats && d.stats.recentCapi && d.stats.recentCapi.length) {
        var cap=el('div','va-card'); cap.appendChild(el('div','va-lbl','RECENT META CAPI EVENTS')); s.appendChild(cap);
        d.stats.recentCapi.forEach(function(x){kv(cap,x.kind+' · '+(x.ok?'SUCCESS':'FAILED'),fmt(x.createdAt)+' · HTTP '+(x.httpStatus || '-'));});
      }
      }
      var linkCard = el('div', 'va-card'); w.appendChild(linkCard); linkCard.appendChild(el('div', 'va-lbl', 'PUBLIC LINK'));
      var l = el('div', 'va-cred'); l.appendChild(el('code', '', p.pageUrl)); l.appendChild(btn('COPY', '', function () { copy(p.pageUrl, 'Link'); })); linkCard.appendChild(l);
      var daily = el('div', 'va-card'); w.appendChild(daily); daily.appendChild(el('div', 'va-lbl', 'DAILY ANALYTICS'));
      var days = el('select', 'va-in'); days.style.marginBottom = '10px';
      [['7','Last 7 days'],['30','Last 30 days'],['90','Last 90 days'],['365','Last 365 days']].forEach(function (x) { var o = el('option','',x[1]); o.value=x[0]; days.appendChild(o); });
      daily.appendChild(days); var dailyOut = el('div','va-daily'); daily.appendChild(dailyOut);
      function loadDaily() {
        clear(dailyOut); dailyOut.appendChild(el('div','va-note','Loading daily analytics...'));
        api('/api/admin/projects/' + encodeURIComponent(id) + '/daily?days=' + days.value).then(function (r) {
          clear(dailyOut); if (!r.daily.length) { dailyOut.appendChild(el('div','va-note','No recorded events for this period.')); return; }
          var table=el('table'), head=el('tr'); ['DATE','VIEWS','UNIQUE','CLICKS','JOIN REQUESTS'].forEach(function(x){head.appendChild(el('th','',x));});
          var thead=el('thead'); thead.appendChild(head); table.appendChild(thead); var body=el('tbody');
          r.daily.forEach(function(x){var tr=el('tr'); [x.day,x.pageViews,x.uniqueVisitors,x.joinClicks,x.joinRequests].forEach(function(v){tr.appendChild(el('td','',String(v)));});body.appendChild(tr);});
          table.appendChild(body); dailyOut.appendChild(table);
        }).catch(function(e){clear(dailyOut);dailyOut.appendChild(el('div','va-msg err',e.message));});
      }
      days.addEventListener('change',loadDaily); loadDaily();

      var edit = el('div','va-card'); w.appendChild(edit); edit.appendChild(el('div','va-lbl','EDIT LIVE LANDING PAGE SETTINGS'));
      edit.appendChild(el('div','va-note','Changes are saved to the selected project in the database and immediately affect its public page. Bot tokens and channel numeric IDs are protected and cannot be changed here.'));
      var editor=el('div','va-editor'); edit.appendChild(editor);
      function field(label,key,value,wide) { var wrap=el('label',wide?'wide':'',label); var input=el('input'); input.value=value==null?'':String(value); input.name=key; wrap.appendChild(input); editor.appendChild(wrap); return input; }
      var pageName=field('LANDING PAGE NAME','pageName',p.pageName || p.displayName);
      var channelName=field('TELEGRAM CHANNEL NAME','channelName',p.channelName);
      var channelUrl=field('CHANNEL URL','channelUrl',p.channelUrl || '');
      var headline=field('HEADLINE','headline',p.headline || '',true);
      var buttonText=field('JOIN BUTTON TEXT','buttonText',p.buttonText || 'JOIN NOW');
      var imageUrl=field('IMAGE URL (HTTPS)','imageUrl',p.imageUrl || '',true);
      var description=field('DESCRIPTION','description',p.content && p.content.description || '',true);
      var subtitle=field('SUBTITLE','subtitle',p.content && p.content.subtitle || '',true);
      var guidePoints=field('GUIDE POINTS (ONE PER LINE)','guidePoints',(p.content && p.content.guidePoints || []).join('\n'),true);
      var pixelId=field('META PIXEL ID','pixelId',p.pixelId || '');
      var template=el('label','','DESIGN TEMPLATE'); var templateSelect=el('select');
      [['premium-dark','Premium Dark'],['modern-gradient','Modern Gradient'],['minimal-premium','Minimal Premium'],['neon-tech','Neon Tech']].forEach(function(x){var o=el('option','',x[1]);o.value=x[0];templateSelect.appendChild(o);});
      templateSelect.value=p.templateKey; template.appendChild(templateSelect); editor.appendChild(template);
      var accent=field('ACCENT COLOR (#HEX)','accent',p.theme && p.theme.accent || '#A6E639');
      var bgWrap=el('label','','BACKGROUND STYLE'); var bgSelect=el('select');
      [['template','Template default'],['midnight','Midnight'],['aurora','Aurora'],['sunset','Sunset'],['carbon','Carbon'],['royal','Royal']].forEach(function(x){var o=el('option','',x[1]);o.value=x[0];bgSelect.appendChild(o);});
      bgSelect.value=p.theme && p.theme.bg || 'template'; bgWrap.appendChild(bgSelect); editor.appendChild(bgWrap);
      var testCode=field('META TEST EVENT CODE','testEventCode',p.testEventCode || '');
      edit.appendChild(btn('SAVE LIVE PAGE SETTINGS','va-btn va-full',function(){
        var body={pageName:pageName.value,channelName:channelName.value,channelUrl:channelUrl.value,headline:headline.value,buttonText:buttonText.value,imageUrl:imageUrl.value,description:description.value,subtitle:subtitle.value,guidePoints:guidePoints.value,pixelId:pixelId.value,templateKey:templateSelect.value,testEventCode:testCode.value,theme:{accent:accent.value,bg:bgSelect.value}};
        api('/api/admin/projects/'+encodeURIComponent(id),{method:'PATCH',body:body}).then(function(){toast('Live landing page updated','ok');projectDetail(id,tgId);}).catch(fail);
      }));
      var live=el('a','va-support','OPEN LIVE PUBLIC PAGE'); live.href=p.pageUrl; live.target='_blank'; live.rel='noopener noreferrer'; live.style.marginTop='10px'; live.style.display='inline-flex'; linkCard.appendChild(live);
      var h = el('div', 'va-card'); w.appendChild(h); h.appendChild(el('div', 'va-lbl', 'RECENT HISTORY'));
      if (!(d.history || []).length) h.appendChild(el('div', 'va-note', 'No events yet.'));
      (d.history || []).slice(0, 15).forEach(function (x) { var r = el('div', 'va-log', String(x.type).replace(/_/g, ' ') + (x.campaignName ? ' - ' + x.campaignName : '')); r.appendChild(el('small', '', fmt(x.at))); h.appendChild(r); });
      var on = p.status === 'active';
      w.appendChild(btn(on ? 'PAUSE THIS PAGE' : 'ACTIVATE THIS PAGE', on ? 'va-danger va-full' : 'va-btn va-full', function () {
        confirmBox((on ? 'Pause' : 'Activate') + ' this landing page? Visitors ' + (on ? 'will no longer be able to open it.' : 'will be able to open it again.'), function () {
          api('/api/admin/projects/' + id + '/status', { method: 'POST', body: { status: on ? 'paused' : 'active' } }).then(function () { toast('Updated', 'ok'); projectDetail(id, tgId); }).catch(fail);
        });
      }));
    }).catch(function (e) { clear(w); top(w, 'LANDING PAGE', function () { userDetail(tgId); }); w.appendChild(el('div', 'va-msg err', e.message)); });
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
