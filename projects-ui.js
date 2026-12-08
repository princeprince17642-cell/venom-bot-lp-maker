/* projects-ui.js - "BUY NOW" project form, project list and project details (Venom Landing Page Builder).
   Self-contained: injects its own styles and a full-screen overlay. Opened from the BUY NOW button. */
(function () {
  'use strict';

  var tg = window.Telegram && window.Telegram.WebApp;
  var TEMPLATES = [
    { key: 'premium-dark', name: 'Premium Dark', tagline: 'Elegant black and gold luxury look' },
    { key: 'modern-gradient', name: 'Modern Gradient', tagline: 'Vibrant colors with glass cards' },
    { key: 'minimal-premium', name: 'Minimal Premium', tagline: 'Clean, light and refined' },
    { key: 'neon-tech', name: 'Neon Tech', tagline: 'Futuristic glowing neon style' }
  ];
  var FIELD_IDS = { templateKey: 'gp-tpl', pixelId: 'gp-pixel', capiToken: 'gp-capi', testEventCode: 'gp-test', botToken: 'gp-bot', channelId: 'gp-channel',
    channelName: 'gp-name', pageName: 'gp-pagename', channelUrl: 'gp-channelurl', logo: 'gp-logo' };

  var AD_PARAMS = 'campaign_id={{campaign.id}}&campaign_name={{campaign.name}}&adset_id={{adset.id}}&adset_name={{adset.name}}&ad_id={{ad.id}}&ad_name={{ad.name}}&utm_source=facebook&utm_medium=paid&utm_campaign={{campaign.name}}&utm_content={{ad.name}}&utm_term={{adset.name}}';
  var root, body, titleEl, stack = [], cfg = null, lastKey = 'premium-dark', verified = null;

  // ---------- helpers ----------
  function esc(v) {
    return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function $(id) { return document.getElementById(id); }
  function tplName(k) { for (var i = 0; i < TEMPLATES.length; i++) if (TEMPLATES[i].key === k) return TEMPLATES[i].name; return k; }

  function api(path, opts) {
    opts = opts || {};
    var headers = { 'X-Telegram-Init-Data': tg ? tg.initData : '' };
    var init = { method: opts.method || 'GET', headers: headers };
    if (opts.body !== undefined) { headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(opts.body); }
    return fetch(path, init).then(function (res) {
      return res.json().then(function (d) {
        if (!res.ok || d.ok === false) {
          if (res.status === 401 && d.code === 'login_required') { try { window.dispatchEvent(new Event('venom-auth-required')); } catch (x) { /* ignore */ } }
          var e = new Error(d.error || 'Request failed'); e.field = d.field; e.status = res.status; throw e;
        }
        return d;
      }, function () { var e = new Error('Unexpected server response'); e.status = res.status; throw e; });
    });
  }
  function errText(e) { return (e && e.name === 'TypeError') ? 'Network problem. Please try again.' : (e && e.message) || 'Something went wrong.'; }

  var toastTimer;
  function toast(msg, kind) {
    var t = $('toast');
    if (!t) {      // host page has no toast element: create one instead of a blocking alert()
      t = document.createElement('div'); t.id = 'toast'; t.className = 'toast';
      t.setAttribute('style', 'position:fixed;left:50%;bottom:90px;transform:translateX(-50%);z-index:100000;background:#1b2440;color:#fff;padding:12px 18px;border-radius:12px;max-width:86%;font-size:14px;display:none');
      document.body.appendChild(t);
    }
    if (t.getAttribute('style') && /display:none/.test(t.getAttribute('style'))) t.style.display = 'block';
    t.textContent = msg; t.className = 'toast show ' + (kind || '');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.className = 'toast'; }, 3200);
  }
  function copy(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { toast('Copied', 'ok'); }, function () { toast(text, ''); });
    else toast(text, '');
  }
  function openLink(url) { if (tg && tg.openLink) tg.openLink(url); else window.open(url, '_blank'); }
  function confirmBox(msg, yes) {
    if (tg && tg.showConfirm) tg.showConfirm(msg, function (ok) { if (ok) yes(); });
    else if (window.confirm(msg)) yes();
  }
  function fmtDate(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); }

  // ---------- styles ----------
  var CSS = '' +
  '.gp{position:fixed;inset:0;z-index:92;display:flex;flex-direction:column;background:#070913;color:#e8eefc;font-family:"Segoe UI",system-ui,-apple-system,Roboto,sans-serif;padding-top:env(safe-area-inset-top,0px)}' +
  '.gp[hidden]{display:none}' +
  '.gp *{box-sizing:border-box}' +
  '.gp-top{display:flex;align-items:center;gap:12px;padding:10px 14px;border-bottom:1px solid rgba(59,130,246,.22);background:rgba(11,17,32,.96)}' +
  '.gp-back{display:flex;align-items:center;gap:8px;padding:6px 14px 6px 6px;border-radius:999px;border:1px solid rgba(59,130,246,.3);background:rgba(11,17,32,.9);color:#fff;font:700 12px inherit;cursor:pointer}' +
  '.gp-back i{width:26px;height:26px;border-radius:50%;display:grid;place-items:center;background:linear-gradient(135deg,#3b82f6,#8b5cf6);font-style:normal;font-size:15px}' +
  '.gp-title{font-size:16px;font-weight:800;letter-spacing:.04em;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
  '.gp-body{flex:1;overflow-y:auto;padding:16px 16px 40px;max-width:640px;width:100%;margin:0 auto;-webkit-overflow-scrolling:touch}' +
  '.gp-card{margin-bottom:14px;padding:16px;border-radius:20px;background:linear-gradient(160deg,rgba(255,255,255,.045),rgba(11,17,32,.97) 60%);border:1px solid rgba(59,130,246,.22)}' +
  '.gp-h{display:flex;align-items:center;gap:8px;margin:0 0 4px;font-size:12px;font-weight:800;letter-spacing:.18em;color:#7f8cab}' +
  '.gp-sub{margin:0 0 12px;font-size:12.5px;color:#7f8cab;line-height:1.5}' +
  '.gp label{display:block;margin:12px 0 6px;font-size:12.5px;font-weight:700;color:#cbd5f0}' +
  '.gp label small{font-weight:500;color:#7f8cab}' +
  '.gp input[type=text],.gp input[type=password],.gp input[type=url],.gp textarea{width:100%;padding:13px 14px;border-radius:13px;border:1px solid rgba(59,130,246,.25);background:rgba(7,9,19,.75);color:#fff;font:inherit;font-size:14px;outline:none}' +
  '.gp textarea{min-height:88px;resize:vertical}' +
  '.gp input:focus,.gp textarea:focus{border-color:rgba(139,92,246,.75);box-shadow:0 0 0 3px rgba(139,92,246,.18)}' +
  '.gp input.bad,.gp textarea.bad{border-color:#f87171}' +
  '.gp-err{margin-top:6px;font-size:12.5px;color:#fca5a5;line-height:1.4}' +
  '.gp-err:empty{display:none}' +
  '.gp-row{display:flex;gap:10px;align-items:stretch}' +
  '.gp-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:13px 18px;border-radius:14px;border:0;font:800 12.5px inherit;letter-spacing:.12em;color:#fff;cursor:pointer;background:linear-gradient(135deg,#6366f1,#8b5cf6);box-shadow:0 8px 22px rgba(99,102,241,.4);transition:transform .15s,opacity .2s}' +
  '.gp-btn:active{transform:scale(.97)}.gp-btn:disabled{opacity:.55;cursor:default}' +
  '.gp-btn.wide{width:100%;margin-top:6px;padding:16px;font-size:14px}' +
  '.gp-btn.gold{color:#1a1400;background:linear-gradient(135deg,#fde047,#facc15 55%,#eab308);box-shadow:0 8px 24px rgba(250,204,21,.3)}' +
  '.gp-btn.green{background:linear-gradient(135deg,#22c55e,#06b6d4);box-shadow:0 8px 22px rgba(34,197,94,.3)}' +
  '.gp-btn.red{background:linear-gradient(135deg,#f87171,#ef4444);box-shadow:0 8px 22px rgba(239,68,68,.3)}' +
  '.gp-btn.ghost{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.2);box-shadow:none}' +
  '.gp-btn.sm{padding:10px 14px;font-size:11px;letter-spacing:.1em}' +
  '.gp-spin{width:15px;height:15px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:gprot .7s linear infinite}' +
  '@keyframes gprot{to{transform:rotate(360deg)}}' +
  '.gp-tpls{display:grid;grid-template-columns:1fr 1fr;gap:10px}' +
  '.gp-tpl{position:relative;padding:12px;border-radius:14px;border:1px solid rgba(59,130,246,.25);background:rgba(7,9,19,.6);cursor:pointer;text-align:left;color:#fff;font:inherit}' +
  '.gp-tpl b{display:block;font-size:13px}.gp-tpl span{display:block;margin-top:2px;font-size:11px;color:#7f8cab;line-height:1.35}' +
  '.gp-tpl.on{border-color:#facc15;box-shadow:0 0 18px rgba(250,204,21,.25);background:rgba(250,204,21,.06)}' +
  '.gp-tpl.on::after{content:"\\2713";position:absolute;top:8px;right:10px;color:#facc15;font-weight:900}' +
  '.gp-chips{display:flex;flex-wrap:wrap;gap:8px}' +
  '.gp-chip{padding:8px 13px;border-radius:999px;border:1px solid rgba(59,130,246,.28);background:rgba(11,17,32,.9);color:#9db0d6;font:700 12px inherit;cursor:pointer}' +
  '.gp-chip.on{color:#fff;background:linear-gradient(135deg,#3b82f6,#8b5cf6);border-color:transparent}' +
  '.gp-sw{width:30px;height:30px;border-radius:50%;border:2px solid transparent;cursor:pointer;padding:0}' +
  '.gp-sw.on{border-color:#fff;box-shadow:0 0 0 2px rgba(255,255,255,.25)}' +
  '.gp-auto{display:inline-grid;place-items:center;font:800 9px inherit;color:#cbd5f0;background:#1f2937}' +
  '.gp-ok{padding:10px 12px;margin-top:10px;border-radius:12px;font-size:12.5px;line-height:1.5;border:1px solid}' +
  '.gp-ok.good{color:#86efac;background:rgba(34,197,94,.1);border-color:rgba(34,197,94,.3)}' +
  '.gp-ok.warn{color:#fcd34d;background:rgba(245,158,11,.1);border-color:rgba(245,158,11,.3)}' +
  '.gp-ok.bad{color:#fca5a5;background:rgba(248,113,113,.08);border-color:rgba(248,113,113,.3)}' +
  '.gp-check{display:flex;align-items:flex-start;gap:10px;margin-top:12px;font-size:13px;color:#cbd5f0;line-height:1.45}' +
  '.gp-check input{margin-top:3px;width:18px;height:18px;accent-color:#8b5cf6;flex:0 0 auto}' +
  '.gp-note{padding:12px 14px;border-radius:14px;font-size:12.5px;line-height:1.55;color:#b6c0dc;background:rgba(59,130,246,.07);border:1px solid rgba(59,130,246,.25);margin-bottom:14px}' +
  '.gp-list{display:flex;flex-direction:column;gap:10px}' +
  '.gp-item{display:flex;align-items:center;gap:12px;padding:14px;border-radius:18px;border:1px solid rgba(59,130,246,.22);background:linear-gradient(160deg,rgba(255,255,255,.045),rgba(11,17,32,.97) 60%);cursor:pointer;text-align:left;color:#fff;font:inherit;width:100%}' +
  '.gp-item b{display:block;font-size:14.5px}.gp-item span{display:block;font-size:11.5px;color:#7f8cab;margin-top:2px}' +
  '.gp-chip2{padding:3px 9px;border-radius:6px;font-size:9px;font-weight:800;letter-spacing:.1em}' +
  '.gp-chip2.active{color:#4ade80;background:rgba(34,197,94,.14)}.gp-chip2.paused{color:#fbbf24;background:rgba(245,158,11,.14)}' +
  '.gp-url{display:flex;gap:8px;align-items:center;padding:10px 12px;border-radius:12px;background:rgba(7,9,19,.75);border:1px solid rgba(59,130,246,.25);font:12.5px ui-monospace,Menlo,Consolas,monospace;color:#93c5fd;word-break:break-all}' +
  '.gp-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}' +
  '.gp-stat{padding:12px;border-radius:14px;border:1px solid rgba(59,130,246,.2);background:rgba(7,9,19,.55)}' +
  '.gp-stat small{display:block;font-size:10px;font-weight:700;letter-spacing:.1em;color:#7f8cab}' +
  '.gp-stat b{display:block;margin-top:4px;font-size:20px}' +
  '.gp-tbl{width:100%;border-collapse:collapse;font-size:12px}' +
  '.gp-tbl th{padding:6px 4px;text-align:left;font-size:10px;letter-spacing:.1em;color:#7f8cab}' +
  '.gp-tbl td{padding:8px 4px;border-top:1px solid rgba(255,255,255,.06);word-break:break-all}' +
  '.gp-code{margin-top:8px;padding:10px 12px;border-radius:12px;background:rgba(7,9,19,.75);border:1px solid rgba(59,130,246,.25);font:11.5px ui-monospace,Menlo,Consolas,monospace;color:#cbd5f0;word-break:break-all}' +
  '.gp-empty{padding:34px 16px;text-align:center;color:#7f8cab;font-size:13.5px}' +
  '.gp-ico{width:42px;height:42px;border-radius:13px;display:grid;place-items:center;font-size:20px;background:linear-gradient(135deg,#6366f1,#ec4899);flex:0 0 42px}' +
  '.gp-hero{margin-bottom:12px;padding:18px;border-radius:22px;background:linear-gradient(150deg,rgba(236,72,153,.18),rgba(99,102,241,.1) 55%,rgba(11,17,32,.97));border:1px solid rgba(236,72,153,.28)}' +
  '.gp-hero small,.gp-tile small{display:block;font-size:10px;font-weight:800;letter-spacing:.14em;color:#8b95b3}' +
  '.gp-big{margin:6px 0 2px;font-size:40px;font-weight:900;line-height:1.05}' +
  '.gp-tile{padding:14px;border-radius:18px;background:linear-gradient(160deg,rgba(255,255,255,.045),rgba(11,17,32,.97) 65%);border:1px solid rgba(139,92,246,.22)}' +
  '.gp-tile b{display:block;margin-top:5px;font-size:24px;font-weight:900}.gp-tile b em{font-style:normal;font-size:13px;font-weight:600;color:#7f8cab}' +
  '.gp-tsub{margin-top:4px;font-size:11px;line-height:1.45;color:#7f8cab;font-weight:400}' +
  '.gp-bars{display:flex;align-items:flex-end;gap:5px;height:84px;margin-top:6px}' +
  '.gp-bar{flex:1;height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:4px}' +
  '.gp-bar i{display:block;width:100%;border-radius:6px 6px 3px 3px;background:linear-gradient(180deg,#ec4899,#8b5cf6);opacity:.8}' +
  '.gp-bar small{font-size:8.5px;color:#7f8cab}' +
  '.gp-prog{height:6px;margin-top:10px;border-radius:99px;background:rgba(255,255,255,.08);overflow:hidden}.gp-prog i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#ec4899,#8b5cf6)}' +
  '.gp-rate{margin-top:12px;font-size:13px}.gp-rate b{font-size:15px}' +
  '.gp-tcards{display:grid;grid-template-columns:1fr 1fr;gap:12px}' +
  '.gp-tcard{padding:10px;border-radius:18px;border:1px solid rgba(139,92,246,.25);background:linear-gradient(160deg,rgba(255,255,255,.045),rgba(11,17,32,.97) 65%);display:flex;flex-direction:column}' +
  '.gp-tcard b{margin-top:10px;font-size:14px}.gp-tcard span{font-size:11px;color:#7f8cab;line-height:1.35;margin-top:2px}' +
  '.gp-thumb{position:relative;height:190px;border-radius:12px;overflow:hidden;background:#000;border:1px solid rgba(255,255,255,.08)}' +
  '.gp-thumb iframe{position:absolute;top:0;left:0;width:390px;height:620px;border:0;transform:scale(.4);transform-origin:0 0;pointer-events:none}' +
  '.gp-pv{height:calc(100vh - 210px);min-height:380px;border-radius:16px;overflow:hidden;border:1px solid rgba(139,92,246,.3);background:#000}.gp-pv iframe{width:100%;height:100%;border:0;background:#fff}' +
  '.gp-hero-btn{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;margin-top:12px;padding:12px;border-radius:14px;border:1px solid rgba(139,92,246,.45);background:rgba(139,92,246,.1);color:#c4b5fd;font:800 12px inherit;letter-spacing:.12em;cursor:pointer}';

  function ensureDom() {
    if (root) return;
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    root = document.createElement('div'); root.id = 'venom-projects-overlay'; root.className = 'gp'; root.hidden = true;
    root.innerHTML = '<div class="gp-top"><button type="button" class="gp-back" id="gpBack"><i>&#8249;</i>BACK</button><div class="gp-title" id="gpTitle"></div></div><div class="gp-body" id="gpBody"></div>';
    document.body.appendChild(root);
    body = $('gpBody'); titleEl = $('gpTitle');
    $('gpBack').addEventListener('click', back);
  }

  // ---------- navigation ----------
  function onTgBack() { back(); }
  function show() {
    ensureDom();
    if (root.hidden) {
      root.hidden = false; document.body.style.overflow = 'hidden';
      if (tg && tg.BackButton) { tg.BackButton.show(); tg.BackButton.onClick(onTgBack); }
    }
  }
  function close() {
    if (!root || root.hidden) return;
    root.hidden = true; document.body.style.overflow = ''; stack = [];
    if (tg && tg.BackButton) { tg.BackButton.offClick(onTgBack); tg.BackButton.hide(); }
  }
  function push(screen, args, replace) {
    if (replace) stack.pop();
    stack.push({ screen: screen, args: args || {} });
    render();
  }
  function back() {
    if (stack.length <= 1) { close(); return; }
    stack.pop(); render();
  }
  function render() {
    var cur = stack[stack.length - 1];
    body.scrollTop = 0;
    if (cur.screen === 'form') renderForm(cur.args);
    else if (cur.screen === 'list') renderList();
    else if (cur.screen === 'pages') renderPages();
    else if (cur.screen === 'designs') renderDesigns();
    else if (cur.screen === 'preview') renderPreview(cur.args.key);
    else if (cur.screen === 'orders') renderOrders();
    else if (cur.screen === 'order') renderOrder(cur.args.id);
    else if (cur.screen === 'detail') renderDetail(cur.args.id);
  }

  function loadCfg() {
    if (cfg) return Promise.resolve(cfg);
    return api('/api/projects/config').then(function (c) { cfg = c; return c; }, function () { cfg = { turnstileAvailable: false }; return cfg; });
  }
  function loadTemplates() {
    return fetch('/api/landing/templates').then(function (r) { return r.json(); }).then(function (d) { if (d && d.templates && d.templates.length) TEMPLATES = d.templates; }).catch(function () {});
  }

  // ---------- FORM (create + edit) ----------
  var pendingLogo = null, removeLogo = false, logoObjUrl = '';
  var LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp'], LOGO_MAX = 1024 * 1024;

  function avatar(p, size) {
    var s = size || 44, st = 'width:' + s + 'px;height:' + s + 'px;border-radius:50%;flex:0 0 ' + s + 'px;';
    if (p && p.imageUrl) return '<img src="' + esc(p.imageUrl) + '" alt="" referrerpolicy="no-referrer" style="' + st + 'object-fit:cover;background:#111">';
    var ch = (Array.from(String((p && (p.displayName || p.channelName)) || 'G').trim())[0] || 'G').toUpperCase();
    return '<div style="' + st + 'display:grid;place-items:center;background:linear-gradient(135deg,#6366f1,#ec4899);font-weight:800">' + esc(ch) + '</div>';
  }

  function renderForm(args) {
    var edit = !!args.project, p = args.project || {};
    var tpl = edit ? p.templateKey : (args.templateKey || lastKey);
    verified = null; pendingLogo = null; removeLogo = false;
    if (logoObjUrl) { try { URL.revokeObjectURL(logoObjUrl); } catch (e) { /* ignore */ } logoObjUrl = ''; }
    titleEl.textContent = edit ? 'EDIT LANDING PAGE' : 'CREATE YOUR LANDING PAGE';

    var tplHtml = TEMPLATES.map(function (t) {
      return '<button type="button" class="gp-tpl' + (t.key === tpl ? ' on' : '') + '" data-tpl="' + esc(t.key) + '"><b>' + esc(t.name) + '</b><span>' + esc(t.tagline) + '</span></button>';
    }).join('');

    var h = '';
    if (!edit) h += '<div class="gp-note">Fill this short form and we create your landing page and the Meta tracking. A <b>Subscribe</b> event is sent to Meta <b>only</b> when a visitor sends a Telegram <b>Join Request</b> through the unique link made by your page. Tokens are encrypted and are never shown again.</div>';

    h += '<div class="gp-card"><div class="gp-h">1. DESIGN</div><div class="gp-sub">' + (edit ? 'You can switch the design.' : 'Your selected design is already chosen. You can change it here.') + '</div><div class="gp-tpls" id="gp-tpl">' + tplHtml + '</div><div class="gp-err" data-err="templateKey"></div></div>';

    if (!edit) {
      h += '<div class="gp-card"><div class="gp-h">2. META PIXEL</div><div class="gp-sub">From Meta Events Manager &gt; your Pixel &gt; Settings.</div>' +
        '<label for="gp-pixel">Pixel ID</label><input type="text" id="gp-pixel" inputmode="numeric" autocomplete="off" placeholder="e.g. 1234567890123456"><div class="gp-err" data-err="pixelId"></div>' +
        '<label for="gp-capi">CAPI Access Token</label><input type="password" id="gp-capi" autocomplete="new-password" placeholder="Paste the Conversions API token"><div class="gp-err" data-err="capiToken"></div>' +
        '<label for="gp-test">Test Event Code <small>(optional)</small></label><input type="text" id="gp-test" autocomplete="off" placeholder="e.g. TEST12345"><div class="gp-err" data-err="testEventCode"></div>' +
        '<label>Campaign tracking parameters</label><div class="gp-sub" style="margin:0 0 6px">Add this in your Meta ad &gt; Tracking &gt; URL parameters. Then every join is linked to its campaign, ad set and ad.</div><div class="gp-code" id="gp-params">' + esc(AD_PARAMS) + '</div><button type="button" class="gp-btn sm ghost" id="gp-copyparams" style="margin-top:8px">COPY PARAMETERS</button></div>';

      h += '<div class="gp-card"><div class="gp-h">3. TELEGRAM BOT &amp; CHANNEL</div><div class="gp-sub">Use <b>your own</b> bot (create it in @BotFather). Each bot can be used in one page only; you can connect different bots to the same channel for separate pages. Add each bot to your channel as an admin with the <b>Invite users via link</b> permission.</div>' +
        '<label for="gp-bot">Bot Token</label><input type="password" id="gp-bot" autocomplete="new-password" placeholder="123456789:ABC..."><div class="gp-err" data-err="botToken"></div>' +
        '<label for="gp-channel">Channel ID</label><div class="gp-row"><input type="text" id="gp-channel" inputmode="numeric" autocomplete="off" placeholder="-1001234567890"><button type="button" class="gp-btn sm" id="gp-verify">VERIFY</button></div><div class="gp-err" data-err="channelId"></div><div id="gp-vres"></div>' +
        '<div class="gp-ok warn" style="margin-top:10px">Heads up: connecting replaces any webhook this bot already has.</div></div>';
    } else {
      h += '<div class="gp-card"><div class="gp-h">META PIXEL &amp; CONNECTION</div><div class="gp-sub">Bot <b>@' + esc(p.botUsername) + '</b> &middot; Channel <b>' + esc(p.channelTitle) + '</b> (the bot and channel cannot be changed here). Saved tokens are encrypted and never shown.</div>' +
        '<label for="gp-pixel">Pixel ID</label><input type="text" id="gp-pixel" inputmode="numeric" autocomplete="off" value="' + esc(p.pixelId) + '"><div class="gp-err" data-err="pixelId"></div>' +
        '<label for="gp-capi">New CAPI Access Token <small>(leave empty to keep the saved one)</small></label><input type="password" id="gp-capi" autocomplete="new-password" placeholder="Only if you want to replace it"><div class="gp-err" data-err="capiToken"></div>' +
        '<label for="gp-test">Test Event Code <small>(optional)</small></label><input type="text" id="gp-test" autocomplete="off" value="' + esc(p.testEventCode) + '" placeholder="e.g. TEST12345"><div class="gp-err" data-err="testEventCode"></div></div>';
    }

    h += '<div class="gp-card"><div class="gp-h">' + (edit ? 'PAGE DETAILS' : '4. PAGE DETAILS') + '</div>' +
      '<label for="gp-pagename">Landing page name <small>(only you see it; optional)</small></label><input type="text" id="gp-pagename" maxlength="60" autocomplete="off" value="' + esc(edit ? p.pageName : '') + '" placeholder="e.g. Summer campaign"><div class="gp-err" data-err="pageName"></div>' +
      '<label for="gp-name">Channel name <small>(shown on the page)</small></label><input type="text" id="gp-name" maxlength="60" autocomplete="off" value="' + esc(edit ? p.channelName : '') + '" placeholder="e.g. My Community"><div class="gp-err" data-err="channelName"></div>' +
      '<label for="gp-channelurl">Channel URL <small>(optional, e.g. https://t.me/yourchannel)</small></label><input type="url" id="gp-channelurl" maxlength="200" autocomplete="off" value="' + esc(edit ? (p.channelUrl || '') : '') + '" placeholder="https://t.me/yourchannel"><div class="gp-err" data-err="channelUrl"></div>' +
      '<label>Channel logo <small>(PNG, JPG or WebP, max 1 MB)</small></label>' +
      '<div class="gp-row" style="align-items:center"><div id="gp-logo-prev">' + avatar(edit ? p : null, 64) + '</div><div style="flex:1;display:flex;flex-direction:column;gap:8px">' +
      '<button type="button" class="gp-btn sm ghost" id="gp-logo-btn">UPLOAD LOGO</button>' +
      ((edit && p.imageUrl) ? '<button type="button" class="gp-btn sm ghost" id="gp-logo-rm">REMOVE LOGO</button>' : '') + '</div></div>' +
      '<input type="file" id="gp-logo" accept="image/png,image/jpeg,image/webp" hidden><div class="gp-err" data-err="logo"></div>' +
      '<div class="gp-sub" id="gp-logo-note" style="margin:6px 0 0">' + (edit && p.imageUrl && !p.hasUploadedLogo ? 'This page uses an image link from before. Uploading a logo replaces it.' : 'The logo appears in your selected design.') + '</div></div>';

    if (cfg && cfg.turnstileAvailable) h += '<div class="gp-card"><div class="gp-h">PROTECTION</div><label class="gp-check"><input type="checkbox" id="gp-ts"' + (edit && p.turnstileEnabled ? ' checked' : '') + '><span>Show a Cloudflare Turnstile check on the Join button.</span></label></div>';

    h += '<div class="gp-err" id="gp-top-err" style="margin:0 0 10px;font-size:13.5px"></div>';
    h += '<button type="button" class="gp-btn gold wide" id="gp-submit">' + (edit ? 'SAVE CHANGES' : 'CREATE LANDING PAGE') + '</button>';
    body.innerHTML = h;

    body.querySelectorAll('[data-tpl]').forEach(function (b) {
      b.addEventListener('click', function () {
        body.querySelectorAll('[data-tpl]').forEach(function (x) { x.classList.remove('on'); });
        b.classList.add('on'); lastKey = b.getAttribute('data-tpl');
      });
    });
    $('gp-logo-btn').addEventListener('click', function () { $('gp-logo').click(); });
    $('gp-logo').addEventListener('change', function () { pickLogo(this, edit ? p : null); });
    if ($('gp-logo-rm')) $('gp-logo-rm').addEventListener('click', function () {
      pendingLogo = null; removeLogo = true; $('gp-logo').value = '';
      $('gp-logo-prev').innerHTML = avatar({ channelName: val('gp-name') || p.channelName }, 64);
      $('gp-logo-note').textContent = 'The logo will be removed when you save.'; setErr('logo', '');
    });
    if (!edit) { $('gp-verify').addEventListener('click', doVerify); $('gp-copyparams').addEventListener('click', function () { copy(AD_PARAMS); }); }
    $('gp-submit').addEventListener('click', function () { submitForm(edit, p); });
  }

  // Checks the chosen file (type + size) and shows it before anything is saved.
  function pickLogo(input, p) {
    setErr('logo', '');
    var f = input.files && input.files[0];
    if (!f) return;
    if (LOGO_TYPES.indexOf(f.type) < 0) { input.value = ''; pendingLogo = null; setErr('logo', 'Only PNG, JPG or WebP images are allowed.'); return; }
    if (f.size > LOGO_MAX) { input.value = ''; pendingLogo = null; setErr('logo', 'This image is ' + (f.size / 1048576).toFixed(1) + ' MB. The maximum is 1 MB.'); return; }
    if (f.size < 100) { input.value = ''; pendingLogo = null; setErr('logo', 'This file looks empty.'); return; }
    pendingLogo = f; removeLogo = false;
    if (logoObjUrl) { try { URL.revokeObjectURL(logoObjUrl); } catch (e) { /* ignore */ } }
    logoObjUrl = URL.createObjectURL(f);
    $('gp-logo-prev').innerHTML = '<img src="' + logoObjUrl + '" alt="" style="width:64px;height:64px;border-radius:50%;object-fit:cover">';
    $('gp-logo-note').textContent = 'Preview only: ' + f.name.slice(0, 40) + ' (' + Math.max(1, Math.round(f.size / 1024)) + ' KB). It is saved when you press the button below.';
  }

  function uploadLogo(id, file) {
    return fetch('/api/projects/' + id + '/logo', { method: 'POST', headers: { 'X-Telegram-Init-Data': tg ? tg.initData : '', 'Content-Type': file.type }, body: file })
      .then(function (res) {
        return res.json().then(function (d) {
          if (!res.ok || d.ok === false) { var e = new Error(d.error || 'Logo upload failed'); e.field = 'logo'; throw e; }
          return d;
        }, function () { throw new Error('Logo upload failed'); });
      });
  }

  function val(id) { var n = $(id); return n ? n.value.trim() : ''; }
  function setErr(field, msg) {
    var n = body.querySelector('[data-err="' + field + '"]');
    var input = $(FIELD_IDS[field] || '');
    if (n) n.textContent = msg || '';
    if (input && input.classList) input.classList.toggle('bad', !!msg);
    if (!n && $('gp-top-err')) $('gp-top-err').textContent = msg || '';
  }
  function clearErrors() {
    body.querySelectorAll('[data-err]').forEach(function (n) { n.textContent = ''; });
    body.querySelectorAll('.bad').forEach(function (n) { n.classList.remove('bad'); });
    $('gp-top-err').textContent = '';
  }

  function doVerify() {
    clearErrors();
    var btn = $('gp-verify'), res = $('gp-vres');
    var bot = val('gp-bot'), ch = val('gp-channel');
    if (!/^\d{6,12}:[A-Za-z0-9_-]{30,50}$/.test(bot)) { setErr('botToken', 'Enter the full bot token first (123456789:ABC...).'); return; }
    if (!/^-100\d{6,14}$/.test(ch)) { setErr('channelId', 'Channel ID must start with -100 followed by digits.'); return; }
    btn.disabled = true; btn.innerHTML = '<span class="gp-spin"></span>';
    api('/api/projects/verify-channel', { method: 'POST', body: { botToken: bot, channelId: ch } }).then(function (d) {
      verified = d;
      var nm = $('gp-name'); if (nm && !nm.value.trim() && d.channelTitle) nm.value = d.channelTitle.slice(0, 60);
      res.innerHTML = '<div class="gp-ok ' + (d.ready ? 'good' : 'warn') + '">Bot <b>@' + esc(d.botUsername) + '</b> &middot; Channel <b>' + esc(d.channelTitle) + '</b><br>' +
        (d.isAdmin ? '&#10003; Bot is admin' : '&#10007; Bot is NOT admin') + ' &middot; ' + (d.canInvite ? '&#10003; Can invite users' : '&#10007; Missing "Invite users via link" permission') + '</div>';
    }).catch(function (e) {
      verified = null; res.innerHTML = '';
      setErr(e.field === 'botToken' ? 'botToken' : 'channelId', errText(e));
    }).then(function () { btn.disabled = false; btn.textContent = 'VERIFY'; });
  }

  function collect(edit) {
    var tplOn = body.querySelector('.gp-tpl.on');
    var o = {
      templateKey: tplOn ? tplOn.getAttribute('data-tpl') : lastKey,
      pageName: val('gp-pagename'), channelName: val('gp-name'), channelUrl: val('gp-channelurl'),
      testEventCode: val('gp-test'), turnstileEnabled: !!($('gp-ts') && $('gp-ts').checked), pixelId: val('gp-pixel')
    };
    if (edit) { var tk = val('gp-capi'); if (tk) o.capiToken = tk; }
    else { o.capiToken = val('gp-capi'); o.botToken = val('gp-bot'); o.channelId = val('gp-channel'); }
    return o;
  }

  function clientValidate(o, edit) {
    var errs = [];
    if (!/^\d{8,20}$/.test(o.pixelId)) errs.push(['pixelId', 'Pixel ID must be 8 to 20 digits.']);
    if (!edit) {
      if (!/^[A-Za-z0-9_-]{20,600}$/.test(o.capiToken)) errs.push(['capiToken', 'Paste the full CAPI access token.']);
      if (!/^\d{6,12}:[A-Za-z0-9_-]{30,50}$/.test(o.botToken)) errs.push(['botToken', 'The bot token looks wrong (123456789:ABC...).']);
      if (!/^-100\d{6,14}$/.test(o.channelId)) errs.push(['channelId', 'Channel ID must start with -100 followed by digits.']);
    } else if (o.capiToken && !/^[A-Za-z0-9_-]{20,600}$/.test(o.capiToken)) errs.push(['capiToken', 'The new token looks incomplete.']);
    if (o.testEventCode && !/^[A-Za-z0-9_-]{3,40}$/.test(o.testEventCode)) errs.push(['testEventCode', 'Test Event Code looks wrong (example: TEST12345).']);
    if (o.pageName.length > 60) errs.push(['pageName', 'Landing page name can be up to 60 characters.']);
    if (o.channelName.length < 2 || o.channelName.length > 60) errs.push(['channelName', 'Name must be 2 to 60 characters.']);
    if (o.channelUrl && !/^(https?:\/\/)?(t|telegram)\.me\/[A-Za-z0-9_+\/-]{3,100}$/i.test(o.channelUrl) && !/^@[A-Za-z0-9_]{4,32}$/.test(o.channelUrl)) errs.push(['channelUrl', 'Channel URL must look like https://t.me/yourchannel']);
    return errs;
  }

  function goDetail(id, create) {
    if (create) stack = [{ screen: 'list', args: {} }, { screen: 'pages', args: {} }, { screen: 'detail', args: { id: id } }];
    else { stack.pop(); stack.push({ screen: 'detail', args: { id: id } }); }
    render();
  }

  function submitForm(edit, p) {
    clearErrors();
    var o = collect(edit);
    var errs = clientValidate(o, edit);
    if (errs.length) {
      errs.forEach(function (e) { setErr(e[0], e[1]); });
      var first = body.querySelector('.bad'); if (first && first.scrollIntoView) first.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    var btn = $('gp-submit'), label = btn.textContent;
    btn.disabled = true;
    btn.innerHTML = '<span class="gp-spin"></span> ' + (edit ? 'SAVING...' : 'CHECKING BOT, CHANNEL &amp; PIXEL...');
    var logoFile = pendingLogo, dropLogo = removeLogo, warn = '';
    var req = edit ? api('/api/projects/' + p.id, { method: 'PATCH', body: o }) : api('/api/projects', { method: 'POST', body: o });
    req.then(function (d) {
      warn = d.warning || '';
      var id = d.project.id;
      var step = Promise.resolve();
      if (logoFile) step = uploadLogo(id, logoFile).catch(function (e) { warn = 'Saved, but the logo was not uploaded: ' + errText(e) + ' Open EDIT to try again.'; });
      else if (edit && dropLogo) step = api('/api/projects/' + id + '/logo', { method: 'DELETE' }).catch(function () { warn = 'Saved, but the logo could not be removed.'; });
      return step.then(function () { return id; });
    }).then(function (id) {
      toast(edit ? 'Changes saved. The public page is updated.' : 'Your landing page is ready!', 'ok');
      if (warn) setTimeout(function () { toast(warn, 'err'); }, 1200);
      goDetail(id, !edit);
    }).catch(function (e) {
      btn.disabled = false; btn.textContent = label;
      if (e.field && body.querySelector('[data-err="' + e.field + '"]')) {
        setErr(e.field, errText(e));
        var n = $(FIELD_IDS[e.field] || ''); if (n && n.scrollIntoView) n.scrollIntoView({ block: 'center', behavior: 'smooth' });
      } else { $('gp-top-err').textContent = errText(e); }
    });
  }

  // ---------- tracking helpers ----------
  function shareLink(url, text) {
    if (tg && tg.openTelegramLink) { tg.openTelegramLink('https://t.me/share/url?url=' + encodeURIComponent(url) + '&text=' + encodeURIComponent(text || '')); return; }
    if (navigator.share) { navigator.share({ url: url, text: text || '' }).catch(function () {}); return; }
    copy(url);
  }
  function canShare() { return !!((tg && tg.openTelegramLink) || navigator.share); }
  function num(n) { return (n === null || n === undefined) ? 'Unavailable' : Number(n).toLocaleString('en-IN'); }
  function rate(r) { return (r === null || r === undefined) ? '&mdash;' : r + '%'; }
  var DIMS = [['campaign', 'Campaign'], ['adset', 'Ad set'], ['ad', 'Ad'], ['utm_source', 'UTM source'], ['utm_medium', 'UTM medium'], ['utm_campaign', 'UTM campaign'], ['utm_content', 'UTM content'], ['source_type', 'Source']];
  var ACT = { page_view: 'Page opened', join_click: 'JOIN NOW clicked', join_request: 'Telegram Join Request received', created: 'Landing page created', updated: 'Landing page updated',
    capi_sent: 'Meta Subscribe sent', capi_failed: 'Meta Subscribe failed', capi_retry: 'Meta Subscribe will retry', capi_skipped: 'Join Request saved (not from a Meta ad, not sent to Meta)', order_created: 'Order created' };
  var SRC = { meta_ad: 'Meta ad', utm_campaign: 'Campaign link', organic: 'Organic', referral: 'Referral', direct: 'Direct' };
  var CAPI_TXT = { sent: 'Meta: sent', pending_retry: 'Meta: will retry', failed: 'Meta: failed', pending: 'Meta: sending' };

  function breakdownTable(a, dim) {
    var rows = (a.breakdowns[dim] || []);
    if (!rows.length) return '<div class="gp-sub" style="margin:0">No traffic yet.</div>';
    return '<table class="gp-tbl"><tr><th>' + esc(dim.replace('_', ' ').toUpperCase()) + '</th><th>VISITS</th><th>CLICKS</th><th>JOIN REQ.</th><th>CONV.</th></tr>' + rows.map(function (r) {
      var label = r.unattributed ? 'Unattributed / unknown' : (dim === 'source_type' ? esc(SRC[r.key] || r.key) : esc(r.name || r.key) + (r.name && r.key !== r.name ? '<br><small style="color:#7f8cab">' + esc(r.key) + '</small>' : ''));
      return '<tr><td>' + label + '</td><td>' + r.visits + '</td><td>' + r.clicks + '</td><td>' + r.joinRequests + '</td><td>' + rate(r.conversionRate) + '</td></tr>';
    }).join('') + '</table>';
  }

  function analyticsHtml(a) {
    var t = a.totals, d = a.today, r = a.rates;
    function tile(label, v, sub) { return '<div class="gp-tile"><small>' + label + '</small><b>' + v + '</b>' + (sub ? '<div class="gp-tsub">' + sub + '</div>' : '') + '</div>'; }
    function rateRow(label, v, hint) {
      return '<div class="gp-rate"><div style="display:flex;justify-content:space-between"><span>' + label + '</span><b>' + rate(v) + '</b></div><div class="gp-prog"><i style="width:' + (v === null || v === undefined ? 0 : Math.min(100, v)) + '%"></i></div><div class="gp-tsub">' + hint + '</div></div>';
    }
    var h = '<div class="gp-hero"><small>JOIN REQUESTS &middot; ALL TIME</small><div class="gp-big">' + num(t.joinRequests) + '</div>' +
      '<div class="gp-sub" style="margin:2px 0 0">' + num(d.joinRequests) + ' today &middot; only actual Telegram Join Requests are counted (a click or a Telegram redirect is not a Join Request)</div></div>';

    h += '<div class="gp-grid" style="margin-bottom:12px">' +
      tile('TOTAL VISITORS', num(t.uniqueVisitors), num(t.pageViews) + ' page views') +
      tile('TODAY&#39;S VISITORS', num(d.uniqueVisitors)) +
      tile('TOTAL CLICKS', num(t.totalClicks), 'tracked JOIN NOW taps') +
      tile('TODAY&#39;S CLICKS', num(d.totalClicks)) +
      tile('JOIN NOW CLICKS', num(t.joinClicks), 'people who clicked') +
      tile('JOIN REQUESTS', num(t.joinRequests), 'actual Telegram requests') + '</div>';
    h += '<div class="gp-tile" style="margin-bottom:12px"><small>CLICKED BUT LEFT</small><b>' + num(t.clickedButLeft) + '</b><div class="gp-tsub">Pressed JOIN NOW, no Join Request within ' + esc(a.leftWindowMinutes) + ' minutes.' +
      (t.clickedPending ? ' ' + num(t.clickedPending) + ' more still inside that window are not counted yet.' : '') + ' A request that arrives later is never counted as left.</div></div>';

    h += '<div class="gp-card"><div class="gp-h">RATES</div>' +
      rateRow('Conversion Rate', r.conversionRate, 'Join Requests &divide; Visitors &times; 100') +
      rateRow('Join Request Rate', r.joinRequestRate, 'Join Requests &divide; people who clicked JOIN NOW &times; 100 (can pass 100% if several people join through one link)') +
      rateRow('Clickers Who Requested', r.clickerJoinRate, 'People who clicked and sent a Join Request &divide; people who clicked &times; 100') +
      rateRow('Left Rate', r.leftRate, 'Clicked but Left &divide; Eligible JOIN NOW Clicks &times; 100 (eligible: ' + num(t.eligibleClicks) + ')') +
      '<div class="gp-sub" style="margin:10px 0 0">&mdash; means no data yet (the divisor is zero). Day boundary: ' + esc(a.timezone) + '.</div></div>';

    if (a.joinSources && a.joinSources.total) {
      var js = a.joinSources;
      h += '<div class="gp-card"><div class="gp-h">WHERE JOIN REQUESTS CAME FROM</div><div class="gp-sub" style="margin:0">' + num(js.total) + ' Join Requests, each counted once per person: ' +
        '<b>' + num(js.fromClickedVisitors) + '</b> from a visitor with a recorded JOIN NOW click' +
        (js.viaSharedLink ? ', <b>' + num(js.viaSharedLink) + '</b> from someone using an invite link another visitor had already opened (shared / forwarded link)' : '') +
        (js.noClickRecord ? ', <b>' + num(js.noClickRecord) + '</b> with no click record' + (js.beforeClickTracking ? ' (' + num(js.beforeClickTracking) + ' of them from before click tracking existed)' : '') : '') + '.</div></div>';
    }
    h += '<div class="gp-card"><div class="gp-h">FUNNEL</div>' + a.funnel.map(function (f, i) {
      return '<div class="gp-code" style="margin-top:' + (i ? 6 : 0) + 'px"><b>' + esc(f.label) + ':</b> ' + (f.value === null ? 'Unavailable' : num(f.value)) + (f.note && f.value === null ? '<br><small style="color:#7f8cab">' + esc(f.note) + '</small>' : '') + '</div>';
    }).join('') + '<div class="gp-sub" style="margin:10px 0 0">Meta (CAPI) delivery of Join Requests: sent <b>' + a.capi.sent + '</b> &middot; will retry <b>' + (a.capi.pendingRetry + a.capi.pending) + '</b> &middot; failed <b>' + a.capi.failed + '</b> &middot; not from a Meta ad (not sent) <b>' + (a.capi.skipped || 0) + '</b>' +
      (a.otherJoinRequests ? '<br>Join requests not made through your page (never sent to Meta): <b>' + a.otherJoinRequests + '</b>' : '') + '</div></div>';

    h += '<div class="gp-card"><div class="gp-h">CAMPAIGN VISITORS</div><div class="gp-chips" id="d-dims" style="margin-bottom:10px">' + DIMS.map(function (x, i) {
      return '<button type="button" class="gp-chip' + (i === 0 ? ' on' : '') + '" data-dim="' + x[0] + '">' + x[1] + '</button>';
    }).join('') + '</div><div id="d-bd">' + breakdownTable(a, 'campaign') + '</div></div>';
    return h;
  }

  // ---------- YOUR SERVICES / YOUR LANDING PAGES / DESIGNS (always loaded from the database) ----------
  function tabs(active) {
    return '<div class="gp-row" style="margin:0 0 14px"><button type="button" class="gp-btn sm ' + (active === 'services' ? 'gold' : 'ghost') + '" data-tab="list" style="flex:1">YOUR SERVICES</button>' +
      '<button type="button" class="gp-btn sm ' + (active === 'orders' ? 'gold' : 'ghost') + '" data-tab="orders" style="flex:1">ORDERS</button></div>';
  }
  function bindTabs() {
    body.querySelectorAll('[data-tab]').forEach(function (b) { b.addEventListener('click', function () { stack = [{ screen: b.getAttribute('data-tab'), args: {} }]; render(); }); });
  }
  function dateOnly(v) { try { return new Date(v).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }); } catch (e) { return ''; } }
  function retryBox(fn, e) {
    body.innerHTML = '<div class="gp-empty">' + esc(errText(e)) + '<br><br><button type="button" class="gp-btn sm ghost" id="gp-retry">TRY AGAIN</button></div>';
    var r = $('gp-retry'); if (r) r.addEventListener('click', fn);
  }

  // Your Services: a short menu. The landing pages themselves live one level deeper.
  function renderList() {
    titleEl.textContent = 'YOUR SERVICES';
    body.innerHTML = '<div class="gp-empty">Loading...</div>';
    api('/api/services').then(function (d) {
      var n = d.landingPages.length;
      var h = tabs('services') +
        '<button type="button" class="gp-item" id="gp-lp-tile"><span class="gp-ico">&#9636;</span><span style="flex:1"><b>My Landing Pages</b><span>' + n + ' page' + (n === 1 ? '' : 's') + ' &middot; create, edit and track</span></span><i style="font-style:normal;font-size:22px;color:#7f8cab">&#8250;</i></button>';
      if (d.otherServices.length) {
        h += '<div class="gp-h" style="margin:18px 0 8px">OTHER SERVICES</div>' + d.otherServices.map(function (o) {
          return '<div class="gp-card"><div style="display:flex;justify-content:space-between;gap:10px"><div><b>' + esc(o.name) + '</b><div class="gp-sub" style="margin:2px 0 0">Order ' + esc(o.orderCode) + ' &middot; ' + esc(dateOnly(o.createdAt)) + '</div></div><span class="gp-chip2">' + esc(String(o.status).toUpperCase()) + '</span></div></div>';
        }).join('');
      }
      body.innerHTML = h; bindTabs();
      $('gp-lp-tile').addEventListener('click', function () { push('pages', {}); });
    }).catch(function (e) { retryBox(renderList, e); });
  }

  function bars(series) {
    var max = 1; series.forEach(function (x) { if (x.joins > max) max = x.joins; });
    return '<div class="gp-bars">' + series.map(function (x, i) {
      var hgt = x.joins > 0 ? Math.max(8, Math.round(x.joins / max * 100)) : 4;
      return '<div class="gp-bar" title="' + esc(x.day) + ': ' + x.joins + '"><i style="height:' + hgt + '%' + (i === series.length - 1 ? ';opacity:1' : '') + '"></i><small>' + esc(x.day.slice(8)) + '</small></div>';
    }).join('') + '</div>';
  }

  // My Landing Pages: totals + searchable list. Each entry: name, channel, design, status, Edit, Analytics.
  function renderPages() {
    titleEl.textContent = 'YOUR LANDING PAGES';
    body.innerHTML = '<div class="gp-empty">Loading...</div>';
    api('/api/landing-pages').then(function (d) {
      var ov = d.overview, pages = d.pages, h = '';
      h += '<button type="button" class="gp-btn gold wide" id="gp-new" style="margin:0 0 14px">+ NEW LANDING PAGE</button>';
      if (!pages.length) {
        h += '<div class="gp-empty">You have no landing pages yet.<br>Tap NEW LANDING PAGE, choose a design and press BUY NOW.</div>';
        body.innerHTML = h; $('gp-new').addEventListener('click', function () { push('designs', {}); }); return;
      }
      h += '<div class="gp-hero"><small>JOIN REQUESTS &middot; ALL TIME</small><div class="gp-big">' + num(ov.totalJoins) + '</div>' +
        '<div class="gp-sub" style="margin:2px 0 8px">' + num(ov.todayJoins) + ' today &middot; counted from real Telegram Join Requests</div>' + bars(ov.series) + '</div>';
      h += '<div class="gp-grid" style="margin-bottom:12px">' +
        '<div class="gp-tile"><small>ACTIVE PAGES</small><b>' + ov.activePages + '<em> / ' + ov.totalPages + '</em></b></div>' +
        '<div class="gp-tile"><small>VISITORS</small><b>' + num(ov.visitors) + '</b></div>' +
        '<div class="gp-tile"><small>CLICKS &middot; ALL TIME</small><b>' + num(ov.totalClicks) + '</b></div>' +
        '<div class="gp-tile"><small>CONVERSION</small><b>' + rate(ov.conversionRate) + '</b></div></div>';
      if (ov.best) h += '<div class="gp-tile" style="margin-bottom:12px;display:flex;align-items:center;gap:12px"><span style="font-size:24px">&#127942;</span><div style="min-width:0"><small>BEST PERFORMER</small><b style="font-size:15px;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(ov.best.name) + ' &middot; ' + num(ov.best.joins) + '</b></div></div>';
      h += '<div class="gp-h" style="margin:14px 0 8px">ALL PAGES</div><input type="text" id="gp-search" placeholder="Search pages..." autocomplete="off" style="margin-bottom:10px"><div id="gp-plist"></div>';
      body.innerHTML = h;
      $('gp-new').addEventListener('click', function () { push('designs', {}); });
      var max = 1; pages.forEach(function (p) { if (p.stats.joins > max) max = p.stats.joins; });
      function byId(id) { for (var i = 0; i < pages.length; i++) if (pages[i].id === id) return pages[i]; return null; }
      function draw(filter) {
        var f = (filter || '').toLowerCase();
        var rows = pages.filter(function (p) { return !f || (p.displayName + ' ' + p.channelName).toLowerCase().indexOf(f) >= 0; });
        $('gp-plist').innerHTML = rows.length ? rows.map(function (p) {
          return '<div class="gp-card"><div style="display:flex;gap:12px;align-items:center">' + avatar(p, 46) +
            '<div style="min-width:0;flex:1"><b style="display:block;font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(p.displayName) + '</b>' +
            '<div class="gp-sub" style="margin:2px 0 0">Channel: ' + esc(p.channelName) + '<br>Design: ' + esc(tplName(p.templateKey)) + '</div></div>' +
            '<span class="gp-chip2 ' + esc(p.status) + '">' + esc(p.status.toUpperCase()) + '</span></div>' +
            '<div class="gp-prog"><i style="width:' + Math.round(p.stats.joins / max * 100) + '%"></i></div>' +
            '<div class="gp-sub" style="margin:4px 0 0">' + num(p.stats.joins) + ' join requests &middot; ' + num(p.stats.clicks) + ' clicks &middot; ' + num(p.stats.visitors) + ' visitors</div>' +
            '<div class="gp-row" style="margin-top:10px"><button type="button" class="gp-btn sm" data-edit="' + esc(p.id) + '" style="flex:1">EDIT</button>' +
            '<button type="button" class="gp-btn sm green" data-open="' + esc(p.id) + '" style="flex:1">ANALYTICS</button></div>' +
            '<div class="gp-row" style="margin-top:8px"><button type="button" class="gp-btn sm ghost" data-lcopy="' + esc(p.id) + '" style="flex:1">COPY LINK</button>' +
            '<button type="button" class="gp-btn sm ghost" data-lprev="' + esc(p.id) + '" style="flex:1">PREVIEW</button></div></div>';
        }).join('') : '<div class="gp-empty">No page matches your search.</div>';
        body.querySelectorAll('[data-open]').forEach(function (b) { b.addEventListener('click', function () { push('detail', { id: b.getAttribute('data-open') }); }); });
        body.querySelectorAll('[data-edit]').forEach(function (b) { b.addEventListener('click', function () { var p = byId(b.getAttribute('data-edit')); if (p) push('form', { project: p }); }); });
        body.querySelectorAll('[data-lcopy]').forEach(function (b) { b.addEventListener('click', function () { var p = byId(b.getAttribute('data-lcopy')); if (p) copy(p.link); }); });
        body.querySelectorAll('[data-lprev]').forEach(function (b) { b.addEventListener('click', function () { var p = byId(b.getAttribute('data-lprev')); if (p) openLink(p.previewUrl); }); });
      }
      draw('');
      $('gp-search').addEventListener('input', function () { draw(this.value); });
    }).catch(function (e) { retryBox(renderPages, e); });
  }

  // Design cards (all available designs). PREVIEW never creates or buys anything; BUY NOW continues into the normal create flow with that design.
  function buyDesign(key) {
    lastKey = key;
    api('/api/landing/select', { method: 'POST', body: { template: key } }).catch(function () { /* the selection is also sent with the form */ });
    push('form', { templateKey: key });
  }
  function renderDesigns() {
    titleEl.textContent = 'CHOOSE A DESIGN';
    var h = '<div class="gp-note">Pick any design. PREVIEW shows the full page. BUY NOW continues with that design. The page you publish looks exactly like its preview.</div><div class="gp-tcards">' +
      TEMPLATES.map(function (t) {
        return '<div class="gp-tcard"><div class="gp-thumb"><iframe src="/preview/landing/' + esc(t.key) + '?thumb=1" sandbox="" loading="lazy" tabindex="-1" title="' + esc(t.name) + '"></iframe></div>' +
          '<b>' + esc(t.name) + '</b><span>' + esc(t.tagline) + '</span>' +
          '<div class="gp-row" style="margin-top:10px"><button type="button" class="gp-btn sm ghost" data-prev="' + esc(t.key) + '" style="flex:1">PREVIEW</button><button type="button" class="gp-btn sm gold" data-buy="' + esc(t.key) + '" style="flex:1">BUY NOW</button></div></div>';
      }).join('') + '</div>';
    body.innerHTML = h;
    body.querySelectorAll('[data-prev]').forEach(function (b) { b.addEventListener('click', function () { push('preview', { key: b.getAttribute('data-prev') }); }); });
    body.querySelectorAll('[data-buy]').forEach(function (b) { b.addEventListener('click', function () { buyDesign(b.getAttribute('data-buy')); }); });
  }
  function renderPreview(key) {
    titleEl.textContent = tplName(key).toUpperCase() + ' PREVIEW';
    body.innerHTML = '<div class="gp-pv"><iframe src="/preview/landing/' + esc(key) + '" sandbox="" title="' + esc(tplName(key)) + '"></iframe></div>' +
      '<div class="gp-row" style="margin-top:12px"><button type="button" class="gp-btn ghost" id="pv-back" style="flex:1">&#8249; BACK</button><button type="button" class="gp-btn gold" id="pv-buy" style="flex:1">BUY NOW</button></div>';
    $('pv-back').addEventListener('click', back);
    $('pv-buy').addEventListener('click', function () { buyDesign(key); });
  }

  function renderOrders() {
    titleEl.textContent = 'ORDERS';
    body.innerHTML = '<div class="gp-empty">Loading...</div>';
    api('/api/my-orders').then(function (d) {
      var h = tabs('orders');
      if (!d.orders.length) h += '<div class="gp-empty">No orders yet.</div>';
      h += d.orders.map(function (o) {
        return '<div class="gp-card"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><div style="min-width:0"><b>' + esc(o.service) + '</b>' +
          '<div class="gp-sub" style="margin:2px 0 0">Order ' + esc(o.code) + ' &middot; ' + esc(dateOnly(o.createdAt)) + (o.landingPageId ? '<br>Landing page ID ' + esc(o.landingPageId) : '') + '</div></div><span class="gp-chip2">' + esc(String(o.status).toUpperCase()) + '</span></div>' +
          (o.link ? '<div class="gp-url" style="margin-top:10px"><span style="flex:1">' + esc(o.pageUrl) + '</span></div>' : '') +
          '<div class="gp-row" style="margin-top:10px">' + (o.link ? '<button type="button" class="gp-btn sm" data-ocopy="' + esc(o.id) + '" style="flex:1">COPY LINK</button>' : '') + '<button type="button" class="gp-btn sm ghost" data-order="' + esc(o.id) + '" style="flex:1">VIEW DETAILS</button></div></div>';
      }).join('');
      body.innerHTML = h; bindTabs();
      body.querySelectorAll('[data-order]').forEach(function (b) { b.addEventListener('click', function () { push('order', { id: b.getAttribute('data-order') }); }); });
      body.querySelectorAll('[data-ocopy]').forEach(function (b) { b.addEventListener('click', function () { d.orders.forEach(function (o) { if (o.id === b.getAttribute('data-ocopy')) copy(o.link); }); }); });
    }).catch(function (e) { body.innerHTML = '<div class="gp-empty">' + esc(errText(e)) + '</div>'; });
  }

  function renderOrder(id) {
    titleEl.textContent = 'ORDER DETAILS';
    body.innerHTML = '<div class="gp-empty">Loading...</div>';
    api('/api/my-orders/' + id).then(function (d) {
      var o = d.order;
      var h = '<div class="gp-card"><div style="display:flex;justify-content:space-between;gap:10px"><div><b style="font-size:16px">' + esc(o.service) + '</b><div class="gp-sub" style="margin:2px 0 0">Order ' + esc(o.code) + '<br>' + esc(fmtDate(o.createdAt)) + '<br>Amount: ' + esc(o.amount.toFixed(2)) + '</div></div><span class="gp-chip2">' + esc(String(o.status).toUpperCase()) + '</span></div></div>';
      if (d.project) {
        var p = d.project;
        h += '<div class="gp-card"><div class="gp-h">LANDING PAGE</div><div class="gp-sub"><b>' + esc(p.channelName) + '</b><br>ID: ' + esc(p.landingPageId) + '</div><div class="gp-url"><span style="flex:1">' + esc(p.link) + '</span></div>' +
          '<div class="gp-row" style="margin-top:10px"><button type="button" class="gp-btn sm" id="o-copy" style="flex:1">COPY LINK</button><button type="button" class="gp-btn sm green" id="o-prev" style="flex:1">PREVIEW</button><button type="button" class="gp-btn sm ghost" id="o-open" style="flex:1">MANAGE</button></div></div>';
        h += analyticsHtml(d.analytics);
      } else if (o.landingPageId) h += '<div class="gp-card"><div class="gp-sub" style="margin:0">The landing page of this order was deleted. Its analytics are gone with it.</div></div>';
      body.innerHTML = h;
      if (d.project) {
        $('o-copy').addEventListener('click', function () { copy(d.project.link); });
        $('o-prev').addEventListener('click', function () { openLink(d.project.previewUrl); });
        $('o-open').addEventListener('click', function () { push('detail', { id: d.project.id }); });
        bindDims(d.analytics);
      }
    }).catch(function (e) { body.innerHTML = '<div class="gp-empty">' + esc(errText(e)) + '</div>'; });
  }
  function bindDims(a) {
    var dimBox = $('d-dims');
    if (dimBox) dimBox.querySelectorAll('[data-dim]').forEach(function (b) {
      b.addEventListener('click', function () {
        dimBox.querySelectorAll('[data-dim]').forEach(function (x) { x.classList.remove('on'); });
        b.classList.add('on'); $('d-bd').innerHTML = breakdownTable(a, b.getAttribute('data-dim'));
      });
    });
  }

  // ---------- DETAIL ----------
  var STAT_LABELS = [['page_views', 'Page views'], ['join_clicks', 'Join attempts (all)'], ['link_requests', 'Link requests'], ['links_issued', 'Links issued'],
    ['join_requests', 'Join requests'], ['capi_success', 'CAPI sent'], ['capi_failed', 'CAPI failed'], ['blocked', 'Blocked clicks']];

  function renderDetail(id) {
    titleEl.textContent = 'ANALYTICS';
    body.innerHTML = '<div class="gp-empty">Loading...</div>';
    api('/api/projects/' + id).then(function (d) {
      var p = d.project, s = d.stats, t = s.totals;
      titleEl.textContent = String(p.displayName).toUpperCase();
      var h = '<div class="gp-card"><div style="display:flex;justify-content:space-between;align-items:center;gap:12px">' + avatar(p, 48) + '<div style="flex:1;min-width:0"><b style="font-size:16px">' + esc(p.displayName) + '</b><div class="gp-sub" style="margin:2px 0 0">Channel: ' + esc(p.channelName) + '<br>' + esc(tplName(p.templateKey)) + ' &middot; bot @' + esc(p.botUsername) + (p.channelUrl ? '<br>' + esc(p.channelUrl) : '') + '</div></div><span class="gp-chip2 ' + esc(p.status) + '">' + esc(p.status.toUpperCase()) + '</span></div></div>';


      h += '<div class="gp-card"><div class="gp-h">YOUR LINK</div><div class="gp-sub">ID: <b>' + esc(p.landingPageId) + '</b> &middot; Created ' + esc(fmtDate(p.createdAt)) + '<br>One link for everything: paste it in your Meta ad or share it anywhere. Campaign details are filled in by Meta and tracked automatically.</div><div class="gp-url" id="d-track"><span style="flex:1">' + esc(p.link) + '</span></div>' +
        '<div class="gp-row" style="margin-top:10px"><button type="button" class="gp-btn sm" id="d-copy" style="flex:1">COPY LINK</button>' + (canShare() ? '<button type="button" class="gp-btn sm ghost" id="d-share" style="flex:1">SHARE</button>' : '') + '<button type="button" class="gp-btn sm green" id="d-open" style="flex:1">PREVIEW</button></div>' +
        '</div>';


      if (d.analytics) h += analyticsHtml(d.analytics);
      h += '<div class="gp-card"><div class="gp-h">BOT &amp; CHANNEL CONNECTION</div><div class="gp-sub" style="margin:0 0 8px">Bot <b>@' + esc(p.botUsername) + '</b> &middot; Channel <b>' + esc(p.channelTitle) + '</b> &middot; Webhook: <b>' + (p.webhookConnected ? 'connected' : 'not connected') + '</b></div><div id="d-conn"></div><button type="button" class="gp-btn sm ghost" id="d-check">CHECK CONNECTION</button></div>';

      h += '<div class="gp-card"><div class="gp-h">RECENT META (CAPI) RESULTS</div>';
      if (!s.recentCapi.length) h += '<div class="gp-sub" style="margin:0">Nothing sent yet.</div>';
      else h += s.recentCapi.map(function (c) {
        return '<div class="gp-code">' + (c.ok ? '&#10003;' : '&#10007;') + ' ' + esc(c.kind) + ' &middot; HTTP ' + esc(c.httpStatus) + ' &middot; received ' + esc(c.eventsReceived) + ' &middot; ' + esc(fmtDate(c.createdAt)) + (c.error ? '<br>' + esc(c.error) : '') + (c.fbtraceId ? '<br>trace ' + esc(c.fbtraceId) : '') + '</div>';
      }).join('');
      h += '</div>';


      h += '<div class="gp-row"><button type="button" class="gp-btn ghost" id="d-edit" style="flex:1">EDIT</button><button type="button" class="gp-btn ghost" id="d-pause" style="flex:1">' + (p.status === 'active' ? 'PAUSE' : 'RESUME') + '</button><button type="button" class="gp-btn red" id="d-del" style="flex:1">DELETE</button></div>';
      body.innerHTML = h;

      $('d-check').addEventListener('click', function () { checkConn(p); });
      $('d-copy').addEventListener('click', function () { copy(p.link); });
      if ($('d-share')) $('d-share').addEventListener('click', function () { shareLink(p.link, p.channelName); });
      $('d-open').addEventListener('click', function () { openLink(p.previewUrl); });
      var dimBox = $('d-dims');
      if (dimBox) dimBox.querySelectorAll('[data-dim]').forEach(function (b) {
        b.addEventListener('click', function () {
          dimBox.querySelectorAll('[data-dim]').forEach(function (x) { x.classList.remove('on'); });
          b.classList.add('on'); $('d-bd').innerHTML = breakdownTable(d.analytics, b.getAttribute('data-dim'));
        });
      });
      $('d-edit').addEventListener('click', function () { push('form', { project: p }); });
      $('d-pause').addEventListener('click', function () {
        api('/api/projects/' + p.id, { method: 'PATCH', body: { status: p.status === 'active' ? 'paused' : 'active' } }).then(function () { toast('Updated', 'ok'); renderDetail(p.id); }).catch(function (e) { toast(errText(e), 'err'); });
      });
      $('d-del').addEventListener('click', function () {
        confirmBox('Delete this project and its page? This cannot be undone.', function () {
          api('/api/projects/' + p.id, { method: 'DELETE' }).then(function () { toast('Project deleted', 'ok'); stack = [{ screen: 'list', args: {} }, { screen: 'pages', args: {} }]; render(); }).catch(function (e) { toast(errText(e), 'err'); });
        });
      });
    }).catch(function (e) { body.innerHTML = '<div class="gp-empty">' + esc(errText(e)) + '</div>'; });
  }

  function checkConn(p) {
    var btn = $('d-check'), box = $('d-conn');
    btn.disabled = true; box.innerHTML = '<div class="gp-sub">Checking...</div>';
    api('/api/projects/' + p.id + '/check', { method: 'POST' }).then(function (d) {
      var good = d.botOk && d.isAdmin && d.canInvite && d.webhookOk;
      box.innerHTML = '<div class="gp-ok ' + (good ? 'good' : 'warn') + '">' +
        (d.botOk ? '&#10003; Bot works' : '&#10007; Bot cannot reach the channel') + '<br>' +
        (d.isAdmin ? '&#10003; Bot is admin' : '&#10007; Bot is not admin') + '<br>' +
        (d.canInvite ? '&#10003; Can create invite links' : '&#10007; Missing "Invite users via link" permission') + '<br>' +
        (d.webhookOk ? '&#10003; Webhook points to this project' : '&#10007; Webhook is not set to this project') +
        (d.webhookError ? '<br>Telegram: ' + esc(d.webhookError) : '') + (d.error ? '<br>' + esc(d.error) : '') + '</div>';
    }).catch(function (e) { box.innerHTML = '<div class="gp-ok bad">' + esc(errText(e)) + '</div>'; })
      .then(function () { btn.disabled = false; });
  }

  // ---------- public API ----------
  function open(templateKey) {
    if (!tg || !tg.initData) { toast('Please open your client Telegram bot inside Telegram.', 'err'); return; }
    if (templateKey) lastKey = templateKey;
    ensureDom();
    stack = [];
    show();
    body.innerHTML = '<div class="gp-empty">Loading...</div>';
    Promise.all([loadCfg(), loadTemplates()]).then(function () {
      if (cfg && cfg.encryptionReady === false) {
        titleEl.textContent = 'NOT READY';
        body.innerHTML = '<div class="gp-card"><div class="gp-h">SETUP NEEDED</div><div class="gp-sub">Project tokens cannot be stored yet. The server owner must add <b>TOKEN_ENCRYPTION_KEY</b> in Railway &gt; Variables.</div></div>';
        stack = [{ screen: 'none', args: {} }];
        return;
      }
      push('form', { templateKey: templateKey || lastKey });
    });
  }
  function openList() {
    if (!tg || !tg.initData) { toast('Please open your client Telegram bot inside Telegram.', 'err'); return; }
    ensureDom(); stack = []; show();
    loadTemplates().then(function () { push('list', {}); });      // the full design list is needed by the edit form
  }
  function openOrders() {
    if (!tg || !tg.initData) { toast('Please open your client Telegram bot inside Telegram.', 'err'); return; }
    ensureDom(); stack = []; show(); push('orders', {});
  }

  // Entry points are re-created whenever the host page re-renders (a one-time injection used to vanish with it).
  function injectEntry() {
    var head = document.querySelector('#landing .lp-head');
    if (!head || head.querySelector('.gp-hero-btn') || document.getElementById('openServices')) return;
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'gp-hero-btn'; b.textContent = 'YOUR SERVICES';
    b.addEventListener('click', openList);
    head.appendChild(b);
  }
  var navTries = 0;
  // Adds "Your Services" next to the existing bottom navigation (clones the Orders item so the style matches).
  function injectNav() {
    if (document.querySelector('[data-venom-services]') || navTries++ > 20) return;
    var all = document.body.querySelectorAll('*'), item = null, i, el, n, par;
    for (i = 0; i < all.length && !item; i++) {
      el = all[i];
      if (el.children.length > 2 || !/^\s*orders\s*$/i.test(el.textContent || '')) continue;
      for (n = el; n && n !== document.body; n = n.parentNode) {
        par = n.parentNode;
        if (par && par.children.length >= 3 && par.children.length <= 8 && /home/i.test(par.textContent) && /account/i.test(par.textContent)) { item = n; break; }
      }
    }
    if (!item) return;
    var c = item.cloneNode(true);
    c.setAttribute('data-venom-services', '1');
    [c].concat([].slice.call(c.querySelectorAll('*'))).forEach(function (x) {
      x.removeAttribute('onclick'); x.removeAttribute('id'); x.removeAttribute('href');
      [].slice.call(x.attributes).forEach(function (at) { if (/^data-(?!gdx)/.test(at.name)) x.removeAttribute(at.name); });
      x.classList.remove('active', 'on', 'selected');
    });
    var w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT, null), t;
    while ((t = w.nextNode())) { if (/orders/i.test(t.nodeValue)) t.nodeValue = t.nodeValue.replace(/orders/i, 'Your Services'); }
    c.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); openList(); }, true);
    item.parentNode.insertBefore(c, item.nextSibling);
  }
  // injectNav() (5th bottom tab) is intentionally NOT called: the host nav is a fixed 4-column grid and a 5th item would wrap and break it.
  function injectAll() { try { injectEntry(); } catch (e) { /* never break the host page */ } }
  var injT = 0;
  function scheduleInject() { if (injT) return; injT = setTimeout(function () { injT = 0; injectAll(); }, 400); }
  function startInject() {
    injectAll();
    if (window.MutationObserver) new MutationObserver(scheduleInject).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startInject); else startInject();

  window.VenomProjects = { open: open, openList: openList, openServices: openList, openOrders: openOrders };
})()
