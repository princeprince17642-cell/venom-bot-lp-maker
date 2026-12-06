'use strict';
// landing-templates-extra.js
// 15 additional landing page designs. Each has its own visual identity AND one of five structural layouts:
//   card  = floating content card        hero  = colour header + overlapping sheet
//   split = two columns on desktop       bio   = compact link-in-bio column
//   focus = one message, one button (no feature list)
// Pure HTML + CSS (no scripts). Rendered by renderLandingTemplate() in landing-templates.js, so the preview,
// the published page and the downloaded HTML are always identical. No fake counts, reviews or urgency anywhere.

// Shared structure. Every theme below only sets CSS variables (plus a little unique decoration).
const NT_BASE = `
body.nt{margin:0;min-height:100vh;display:flex;flex-direction:column;background:var(--bg);color:var(--fg);font-family:var(--font,system-ui,-apple-system,'Segoe UI',Roboto,sans-serif);-webkit-font-smoothing:antialiased}
body.nt .bg{position:fixed;inset:0;pointer-events:none;z-index:0;background:var(--bgfx,none)}
body.nt .wrap{position:relative;z-index:1;width:100%;max-width:460px;margin:0 auto;padding:36px 18px 22px;flex:1;display:flex;flex-direction:column;justify-content:center;text-align:center}
body.nt .emblem{width:var(--em,84px);height:var(--em,84px);margin:0 auto 14px;border-radius:var(--emr,50%);background:var(--emblem-bg,var(--accent));color:var(--emblem-fg,#fff);display:grid;place-items:center;box-shadow:var(--emshadow,none);border:var(--emborder,0)}
body.nt .emblem span{font-size:34px;font-weight:700}
body.nt .cname{font-size:12px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;color:var(--cnamefg,var(--muted));overflow-wrap:anywhere}
body.nt .badge{display:inline-block;align-self:center;margin:10px 0 0;padding:6px 12px;border-radius:var(--chipr,999px);background:var(--chip);color:var(--chipfg,var(--accent));font-size:10.5px;font-weight:700;letter-spacing:.14em}
body.nt h1{margin:14px 0 10px;font-size:clamp(27px,8vw,38px);line-height:1.12;font-weight:var(--h1w,800);letter-spacing:var(--h1ls,-.02em);font-family:var(--hfont,inherit);color:var(--h1fg,var(--fg));text-transform:var(--h1tt,none);overflow-wrap:anywhere}
body.nt .sub{margin:0 auto 22px;max-width:380px;color:var(--muted);font-size:15px;line-height:1.65}
body.nt .btn{display:flex;width:100%;justify-content:center;align-items:center;gap:10px;padding:17px 22px;border-radius:var(--btnr,14px);background:var(--btnbg);color:var(--btnfg);font:700 15px/1 var(--font,system-ui,sans-serif);letter-spacing:var(--btnls,.05em);box-shadow:var(--btnshadow,none);border:var(--btnborder,0)}
body.nt .btn:active{transform:translateY(1px)}
body.nt .feats{display:grid;gap:10px;margin-top:22px;text-align:left}
body.nt .feat{display:flex;gap:12px;align-items:flex-start;padding:14px;border-radius:var(--fr,14px);background:var(--fbg);border:var(--fborder,1px solid var(--fb))}
body.nt .feat i{flex:0 0 38px;height:38px;border-radius:11px;display:grid;place-items:center;background:var(--ibg)}
body.nt .feat i svg{width:20px;height:20px;stroke:var(--accent)}
body.nt .feat b{display:block;font-size:14.5px;margin-bottom:2px;color:var(--fg)}
body.nt .feat span{font-size:13px;line-height:1.5;color:var(--muted)}
body.nt .venom-brand{margin-top:18px;color:var(--muted);opacity:.75}
@media(hover:hover){body.nt .btn:hover{filter:brightness(1.07)}}

body.l-card .card{background:var(--card);border:var(--cardborder,1px solid var(--cardb));border-radius:var(--cr,26px);padding:30px 22px 24px;box-shadow:var(--cshadow,none);-webkit-backdrop-filter:var(--blur,none);backdrop-filter:var(--blur,none)}

body.l-hero .hero{position:relative;z-index:1;padding:40px 20px 76px;text-align:center;background:var(--hero);color:var(--herofg,#fff)}
body.l-hero .hero .cname{color:var(--herofg,#fff);opacity:.92}
body.l-hero .hero .badge{background:rgba(255,255,255,.18);color:var(--herofg,#fff)}
body.l-hero .wrap{margin-top:-44px;flex:1 0 auto;justify-content:flex-start}
body.l-hero .sheet{background:var(--card);border:1px solid var(--cardb);border-radius:24px;padding:26px 20px 22px;box-shadow:var(--cshadow,0 20px 50px rgba(0,0,0,.15))}
body.l-hero .sheet h1{margin-top:0}

body.l-split .wrap{max-width:980px}
body.l-split .cols{display:grid;gap:8px}
body.l-split .side,body.l-split .feats{min-width:0}

body.l-bio .wrap{max-width:420px}
body.l-bio .feat{padding:12px;align-items:center}
body.l-bio .badge{margin:0 0 14px}

body.l-focus .wrap{max-width:440px}
body.l-focus .feats{display:none}
body.l-focus h1{font-size:clamp(30px,9vw,44px)}

@media(min-width:820px){
  body.l-split .cols{grid-template-columns:1.05fr .95fr;align-items:center;gap:56px}
  body.l-split .side{text-align:left}
  body.l-split .side .emblem{margin-left:0}
  body.l-split .side .sub{margin-left:0}
  body.l-split h1{font-size:46px}
  body.l-split .feats{margin-top:0}
  body.l-card .wrap,body.l-bio .wrap,body.l-focus .wrap{padding-top:56px}
  body.l-hero .sheet{padding:32px 28px 26px}
}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
`;

const T = (key, name, tagline, accent, layout, vars, extra) => ({ key, name, tagline, accent, layout, css: `body.t-${key}{${vars}}${extra || ''}` });

const EXTRA_TEMPLATES = [

    T('aurora-glass', 'Aurora Glass', 'Frosted glass card on a glowing aurora', '#7dd3fc', 'card',
        `--bg:#0b1020;--fg:#eef2ff;--muted:#aab4d6;--accent:#7dd3fc;--btnbg:linear-gradient(135deg,#7c3aed,#06b6d4);--btnfg:#fff;--btnshadow:0 12px 30px rgba(124,58,237,.45);--card:rgba(255,255,255,.07);--cardb:rgba(255,255,255,.18);--blur:blur(18px);--cshadow:0 30px 80px rgba(0,0,0,.45);--chip:rgba(125,211,252,.14);--fbg:rgba(255,255,255,.05);--fb:rgba(255,255,255,.12);--ibg:rgba(125,211,252,.12);--emblem-bg:linear-gradient(135deg,#7c3aed,#06b6d4);--emr:26px;--emshadow:0 12px 34px rgba(6,182,212,.4);--bgfx:radial-gradient(600px 420px at 12% 8%,rgba(124,58,237,.6),transparent 70%),radial-gradient(540px 440px at 92% 88%,rgba(6,182,212,.5),transparent 70%)`),

    T('clean-white', 'Clean White', 'Bright, airy and trustworthy', '#2563eb', 'card',
        `--bg:#f4f6fb;--fg:#0f172a;--muted:#64748b;--accent:#2563eb;--btnbg:#2563eb;--btnfg:#fff;--btnshadow:0 10px 24px rgba(37,99,235,.3);--card:#fff;--cardb:#e6e9f2;--cshadow:0 24px 60px rgba(30,41,90,.1);--chip:#e8f0ff;--fbg:#f8fafc;--fb:#e8ecf4;--ibg:#e8f0ff;--emblem-bg:#2563eb;--emr:22px;--emshadow:0 10px 26px rgba(37,99,235,.28)`),

    T('saas-indigo', 'SaaS Indigo', 'Product-style hero with an overlapping sheet', '#4f46e5', 'hero',
        `--bg:#f5f6ff;--fg:#14143a;--muted:#5b5f83;--accent:#4f46e5;--btnbg:#4f46e5;--btnfg:#fff;--btnshadow:0 12px 26px rgba(79,70,229,.32);--card:#fff;--cardb:#e5e7fb;--cshadow:0 24px 60px rgba(49,46,129,.18);--chip:#eef0ff;--fbg:#f8f8ff;--fb:#e8eafc;--ibg:#eef0ff;--hero:linear-gradient(160deg,#4338ca,#6366f1 55%,#818cf8);--emblem-bg:rgba(255,255,255,.18);--emborder:2px solid rgba(255,255,255,.65);--emr:28px;--em:92px`),

    T('midnight-card', 'Midnight Card', 'Deep navy card with a cyan edge', '#22d3ee', 'card',
        `--bg:#060b17;--fg:#e6edf8;--muted:#8a99b8;--accent:#22d3ee;--btnbg:linear-gradient(135deg,#22d3ee,#0ea5e9);--btnfg:#04121c;--btnshadow:0 12px 28px rgba(14,165,233,.35);--card:#0d1526;--cardb:#1c2a48;--cshadow:0 0 0 1px rgba(34,211,238,.08),0 30px 70px rgba(0,0,0,.6);--chip:rgba(34,211,238,.12);--fbg:#0a1224;--fb:#18233e;--ibg:rgba(34,211,238,.1);--emblem-bg:#0ea5e9;--emr:18px;--cr:20px;--bgfx:radial-gradient(560px 320px at 50% -60px,rgba(34,211,238,.22),transparent 70%)`,
        'body.t-midnight-card .card{border-top:2px solid #22d3ee}'),

    T('sunset-pop', 'Sunset Pop', 'Warm gradient, big friendly button', '#ff5e7e', 'bio',
        `--bg:linear-gradient(160deg,#ff9a62,#ff5e7e 50%,#8f4cff);--fg:#fff;--muted:rgba(255,255,255,.9);--accent:#fff;--btnbg:#fff;--btnfg:#c81e4d;--btnr:999px;--btnshadow:0 14px 34px rgba(80,0,40,.32);--chip:rgba(255,255,255,.22);--chipfg:#fff;--fbg:rgba(255,255,255,.16);--fb:rgba(255,255,255,.3);--ibg:rgba(255,255,255,.22);--emblem-bg:rgba(255,255,255,.25);--emborder:3px solid #fff;--em:96px;--emshadow:0 14px 34px rgba(80,0,40,.28);--bgfx:radial-gradient(420px 300px at 85% 5%,rgba(255,255,255,.28),transparent 70%)`),

    T('emerald-trust', 'Emerald Trust', 'Calm green, split layout on desktop', '#059669', 'split',
        `--bg:#f3faf6;--fg:#0b2a1f;--muted:#4b6b5d;--accent:#059669;--btnbg:#059669;--btnfg:#fff;--btnr:12px;--btnshadow:0 12px 26px rgba(5,150,105,.32);--chip:#d9f5e7;--fbg:#fff;--fb:#d7eadf;--ibg:#dcf7ea;--emblem-bg:#059669;--emr:24px;--em:96px;--emshadow:0 12px 28px rgba(5,150,105,.3);--bgfx:radial-gradient(540px 340px at 0 0,rgba(16,185,129,.18),transparent 70%)`),

    T('paper-ink', 'Paper & Ink', 'Stark editorial type, one clear action', '#0a0a0a', 'focus',
        `--bg:#fff;--fg:#0a0a0a;--muted:#555;--accent:#0a0a0a;--btnbg:#0a0a0a;--btnfg:#fff;--btnr:0;--btnls:.22em;--chip:transparent;--chipfg:#0a0a0a;--chipr:0;--emblem-bg:#0a0a0a;--emr:0;--em:72px;--hfont:Georgia,'Times New Roman',serif;--h1w:700;--h1ls:-.03em`,
        'body.t-paper-ink .cname{display:inline-block;padding-bottom:6px;border-bottom:1px solid #0a0a0a;color:#0a0a0a}body.t-paper-ink .badge{border:1px solid #0a0a0a;margin-top:18px}body.t-paper-ink .btn{text-transform:uppercase;font-size:13px}'),

    T('obsidian-red', 'Obsidian Red', 'Black and crimson with a bold header', '#f87171', 'hero',
        `--bg:#0a0a0b;--fg:#f4f4f5;--muted:#a1a1aa;--accent:#f87171;--btnbg:linear-gradient(135deg,#ef4444,#b91c1c);--btnfg:#fff;--btnshadow:0 12px 30px rgba(239,68,68,.35);--card:#131316;--cardb:#26262b;--cshadow:0 24px 60px rgba(0,0,0,.6);--chip:rgba(239,68,68,.14);--fbg:#0f0f12;--fb:#232328;--ibg:rgba(239,68,68,.12);--hero:linear-gradient(180deg,#7f1d1d,#450a0a 72%,#0a0a0b);--emblem-bg:#0a0a0b;--emborder:2px solid #f87171;--emr:50%;--emshadow:0 0 36px rgba(239,68,68,.45)`),

    T('ocean-wave', 'Ocean Wave', 'Deep blue gradient with a soft wave glow', '#38bdf8', 'bio',
        `--bg:linear-gradient(180deg,#0369a1,#0c4a6e 60%,#082f49);--fg:#f0f9ff;--muted:#bae6fd;--accent:#7dd3fc;--btnbg:#fff;--btnfg:#075985;--btnr:16px;--btnshadow:0 12px 30px rgba(0,20,40,.4);--chip:rgba(125,211,252,.16);--fbg:rgba(255,255,255,.07);--fb:rgba(255,255,255,.15);--ibg:rgba(125,211,252,.14);--emblem-bg:rgba(255,255,255,.14);--emborder:2px solid rgba(255,255,255,.5);--em:88px;--bgfx:radial-gradient(ellipse 120% 38% at 50% 108%,rgba(56,189,248,.4),transparent 70%),radial-gradient(ellipse 80% 26% at 20% 102%,rgba(125,211,252,.28),transparent 70%)`),

    T('rose-quartz', 'Rose Quartz', 'Soft pink glass with an elegant serif', '#db2777', 'card',
        `--bg:linear-gradient(160deg,#fff1f2,#fce7f3 55%,#f3e8ff);--fg:#4a1d33;--muted:#8b5a73;--accent:#db2777;--btnbg:linear-gradient(135deg,#ec4899,#be185d);--btnfg:#fff;--btnr:999px;--btnshadow:0 12px 28px rgba(190,24,93,.3);--card:rgba(255,255,255,.75);--cardb:#fbcfe8;--blur:blur(10px);--cshadow:0 24px 60px rgba(190,24,93,.12);--chip:#fce7f3;--fbg:rgba(255,255,255,.7);--fb:#fbcfe8;--ibg:#fce7f3;--emblem-bg:#ec4899;--emborder:3px solid #fff;--emshadow:0 10px 26px rgba(190,24,93,.25);--hfont:Georgia,'Times New Roman',serif;--h1w:700`),

    T('slate-pro', 'Slate Pro', 'Grid-paper professional, split layout', '#334155', 'split',
        `--bg:#e9edf3;--fg:#111827;--muted:#4b5563;--accent:#334155;--btnbg:#111827;--btnfg:#fff;--btnr:10px;--btnshadow:0 10px 24px rgba(17,24,39,.25);--chip:#dbe2ec;--chipfg:#334155;--fbg:#fff;--fb:#d5dbe5;--ibg:#e5eaf2;--emblem-bg:#111827;--emr:16px;--em:90px;--bgfx:linear-gradient(rgba(15,23,42,.05) 1px,transparent 1px),linear-gradient(90deg,rgba(15,23,42,.05) 1px,transparent 1px)`,
        'body.t-slate-pro .bg{background-size:32px 32px}'),

    T('lavender-soft', 'Lavender Soft', 'Gentle pastel purple, rounded and friendly', '#7c3aed', 'bio',
        `--bg:linear-gradient(180deg,#f5f0ff,#ece4ff);--fg:#2e1f55;--muted:#6b5a94;--accent:#7c3aed;--btnbg:#7c3aed;--btnfg:#fff;--btnr:20px;--btnshadow:0 12px 28px rgba(124,58,237,.35);--chip:#e4d9ff;--fbg:rgba(255,255,255,.8);--fb:#ddd0fb;--fr:18px;--ibg:#ece4ff;--emblem-bg:#8b5cf6;--emr:32px;--em:92px;--emshadow:0 12px 28px rgba(124,58,237,.3)`),

    T('carbon-lime', 'Carbon Lime', 'Black carbon with an electric lime button', '#a6e639', 'focus',
        `--bg:#0b0c0b;--fg:#f3f6ee;--muted:#9aa393;--accent:#a6e639;--btnbg:#a6e639;--btnfg:#0b1200;--btnshadow:0 10px 30px rgba(166,230,57,.28);--chip:rgba(166,230,57,.12);--emblem-bg:#151815;--emblem-fg:#a6e639;--emborder:2px solid #a6e639;--emshadow:0 0 30px rgba(166,230,57,.25);--h1w:900;--h1ls:-.03em;--bgfx:radial-gradient(520px 300px at 50% 0,rgba(166,230,57,.16),transparent 70%)`),

    T('sky-bright', 'Sky Bright', 'Fresh sky blue, made for Telegram communities', '#229ed9', 'hero',
        `--bg:#f1f8fe;--fg:#0d2c40;--muted:#52728a;--accent:#229ed9;--btnbg:#229ed9;--btnfg:#fff;--btnshadow:0 12px 26px rgba(34,158,217,.35);--card:#fff;--cardb:#d9ecf8;--cshadow:0 24px 56px rgba(20,90,140,.16);--chip:#e3f3fc;--fbg:#f6fbff;--fb:#dcedf8;--ibg:#e3f3fc;--hero:linear-gradient(170deg,#2aabee,#229ed9 60%,#1b8bc4);--emblem-bg:rgba(255,255,255,.22);--emborder:3px solid #fff;--em:92px;--emshadow:0 12px 30px rgba(10,70,110,.3)`),

    T('bold-brutal', 'Bold Brutal', 'Loud yellow, thick outlines, zero clutter', '#111111', 'card',
        `--bg:#ffe14d;--fg:#111;--muted:#333;--accent:#111;--font:'Trebuchet MS',system-ui,sans-serif;--btnbg:#111;--btnfg:#ffe14d;--btnr:12px;--btnborder:3px solid #111;--btnshadow:4px 4px 0 #ff4d8d;--card:#fff;--cardborder:3px solid #111;--cr:18px;--cshadow:7px 7px 0 #111;--chip:#111;--chipfg:#ffe14d;--chipr:6px;--fbg:#fff5c2;--fborder:2px solid #111;--fr:12px;--ibg:#ffe14d;--emblem-bg:#ff4d8d;--emborder:3px solid #111;--emr:16px;--h1w:900;--h1tt:uppercase;--h1ls:-.01em`,
        'body.t-bold-brutal .feat i{border:2px solid #111}'),
];

module.exports = { EXTRA_TEMPLATES, NT_BASE };
