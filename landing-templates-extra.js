'use strict';
// landing-templates-extra.js
// 15 high-glow designs. Shared glow system (animated gradient borders, floating light orbs, pulsing emblem,
// shimmering headline, sheen sweep on the JOIN button) + 5 structural layouts:
//   card = glowing card   hero = coloured header + glowing sheet   split = two columns on desktop
//   bio  = compact column  focus = one message, one button (no feature list)
// Pure HTML + CSS (no scripts, no images). Animations only move transforms / gradients and are switched off
// for visitors who prefer reduced motion. No fake counts, reviews or urgency.

const NT_BASE = `
@keyframes ntfloat{0%,100%{transform:translate3d(0,0,0)}50%{transform:translate3d(36px,46px,0)}}
@keyframes ntflow{from{background-position:0 0,0% 0}to{background-position:0 0,200% 0}}
@keyframes ntshimmer{from{background-position:0% 0}to{background-position:200% 0}}
@keyframes ntsheen{0%{transform:translateX(-140%) skewX(-18deg)}60%,100%{transform:translateX(140%) skewX(-18deg)}}
@keyframes ntbtn{0%,100%{box-shadow:0 0 0 1px rgba(255,255,255,.28) inset,0 0 22px var(--g1),0 0 54px -8px var(--g2)}50%{box-shadow:0 0 0 1px rgba(255,255,255,.4) inset,0 0 38px var(--g1),0 0 88px -4px var(--g2)}}
@keyframes ntem{0%,100%{box-shadow:0 0 0 2px var(--g1),0 0 24px var(--g1),0 0 56px var(--g2)}50%{box-shadow:0 0 0 2px var(--g2),0 0 40px var(--g1),0 0 90px var(--g2)}}

body.nt{margin:0;min-height:100vh;display:flex;flex-direction:column;background:var(--bg);color:var(--fg,#fff);font-family:var(--font,system-ui,-apple-system,'Segoe UI',Roboto,sans-serif);-webkit-font-smoothing:antialiased}
body.nt .bg{position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:0;background:var(--bgfx,none)}
body.nt .bg::before,body.nt .bg::after{content:"";position:absolute;width:min(95vw,620px);aspect-ratio:1;border-radius:50%;opacity:.5;will-change:transform}
body.nt .bg::before{left:-22%;top:-14%;background:radial-gradient(circle,var(--g1) 0%,transparent 66%);animation:ntfloat 14s ease-in-out infinite}
body.nt .bg::after{right:-26%;bottom:-16%;background:radial-gradient(circle,var(--g2) 0%,transparent 66%);animation:ntfloat 17s ease-in-out infinite reverse}
body.nt .wrap{position:relative;z-index:1;width:100%;max-width:460px;margin:0 auto;padding:36px 18px 24px;flex:1;display:flex;flex-direction:column;justify-content:center;text-align:center}
body.nt .emblem{width:var(--em,92px);height:var(--em,92px);margin:0 auto 16px;border-radius:var(--emr,50%);background:var(--emblem-bg,var(--btnbg));color:var(--emblem-fg,#fff);display:grid;place-items:center;animation:ntem 3.4s ease-in-out infinite}
body.nt .emblem span{font-size:36px;font-weight:800;text-shadow:0 0 14px rgba(255,255,255,.6)}
body.nt .cname{font-size:12px;font-weight:800;letter-spacing:.24em;text-transform:uppercase;color:var(--t1);text-shadow:0 0 12px var(--g1);overflow-wrap:anywhere}
body.nt .badge{display:inline-block;align-self:center;margin:12px 0 0;padding:7px 14px;border-radius:999px;border:1px solid var(--g1);background:rgba(255,255,255,.04);color:var(--t1);font-size:10.5px;font-weight:800;letter-spacing:.18em;box-shadow:0 0 18px -4px var(--g1),inset 0 0 12px -6px var(--g1)}
body.nt h1{margin:16px 0 12px;font-size:clamp(28px,8.4vw,40px);line-height:1.1;font-weight:900;letter-spacing:-.01em;background:linear-gradient(90deg,var(--t1),var(--t2),var(--t1));background-size:200% 100%;-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;color:transparent;filter:drop-shadow(0 0 14px var(--g1));animation:ntshimmer 6s linear infinite;overflow-wrap:anywhere}
body.nt .sub{margin:0 auto 24px;max-width:380px;color:var(--muted,rgba(255,255,255,.78));font-size:15px;line-height:1.65}
body.nt .btn{position:relative;overflow:hidden;display:flex;width:100%;justify-content:center;align-items:center;gap:10px;padding:18px 22px;border-radius:var(--btnr,16px);background:var(--btnbg);color:var(--btnfg,#fff);font:800 15.5px/1 var(--font,system-ui,sans-serif);letter-spacing:.1em;animation:ntbtn 2.8s ease-in-out infinite}
body.nt .btn::after{content:"";position:absolute;top:0;bottom:0;left:0;width:45%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.6),transparent);animation:ntsheen 3.2s ease-in-out infinite;pointer-events:none}
body.nt .btn:active{transform:translateY(1px) scale(.99)}
body.nt .feats{display:grid;gap:11px;margin-top:24px;text-align:left}
body.nt .feat{display:flex;gap:12px;align-items:flex-start;padding:14px;border-radius:var(--fr,16px);background:var(--fbg,rgba(255,255,255,.04));border:1px solid var(--g1);box-shadow:0 0 16px -5px var(--g1),inset 0 0 20px -10px var(--g2)}
body.nt .feat i{flex:0 0 40px;height:40px;border-radius:12px;display:grid;place-items:center;background:rgba(255,255,255,.06);box-shadow:0 0 14px -2px var(--g1)}
body.nt .feat i svg{width:20px;height:20px;stroke:var(--t1);filter:drop-shadow(0 0 5px var(--g1))}
body.nt .feat b{display:block;font-size:14.5px;margin-bottom:2px;color:var(--fg,#fff)}
body.nt .feat span{font-size:13px;line-height:1.5;color:var(--muted,rgba(255,255,255,.72))}
body.nt .venom-brand{margin-top:20px;color:var(--t1);opacity:.8}

body.l-card .card,body.l-hero .sheet{border:2px solid transparent;border-radius:var(--cr,26px);background:linear-gradient(var(--card),var(--card)) padding-box,linear-gradient(120deg,var(--g1),var(--g2),var(--g1)) border-box;background-size:100% 100%,200% 100%;animation:ntflow 6s linear infinite;box-shadow:0 0 34px -6px var(--g1),0 0 80px -14px var(--g2),0 30px 80px rgba(0,0,0,.55)}
body.l-card .card{padding:30px 22px 24px}
body.l-hero .hero{position:relative;z-index:1;padding:40px 20px 80px;text-align:center;background:var(--hero);color:#fff}
body.l-hero .hero .cname{color:#fff}
body.l-hero .wrap{margin-top:-46px;flex:1 0 auto;justify-content:flex-start}
body.l-hero .sheet{padding:26px 20px 22px}
body.l-hero .sheet h1{margin-top:0}
body.l-split .wrap{max-width:980px}
body.l-split .cols{display:grid;gap:8px}
body.l-split .side,body.l-split .feats{min-width:0}
body.l-bio .wrap{max-width:420px}
body.l-bio .feat{padding:12px;align-items:center}
body.l-bio .badge{margin:0 0 14px}
body.l-focus .wrap{max-width:440px}
body.l-focus .feats{display:none}
body.l-focus h1{font-size:clamp(30px,9.4vw,46px)}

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

const P = (o) => Object.keys(o).map(k => `--${k}:${o[k]}`).join(';');
const T = (key, name, tagline, accent, layout, vars, extra) => ({ key, name, tagline, accent, layout, css: `body.t-${key}{${P(vars)};--gl:${vars.t1};--gl2:${vars.g1}}${extra || ''}` });

const EXTRA_TEMPLATES = [

    T('neon-pulse', 'Neon Pulse', 'Electric violet and pink with a flowing glow border', '#a855f7', 'card',
        { bg: '#07030f', card: '#0f0720', g1: '#a855f7', g2: '#ec4899', t1: '#e9d5ff', t2: '#f9a8d4', btnbg: 'linear-gradient(135deg,#a855f7,#ec4899)' }),

    T('cyber-blue', 'Cyber Blue', 'Ice-blue neon header over a glowing sheet', '#00d4ff', 'hero',
        { bg: '#020b1a', card: '#061428', g1: '#00d4ff', g2: '#3b82f6', t1: '#bff3ff', t2: '#93c5fd', btnbg: 'linear-gradient(135deg,#00d4ff,#2563eb)', btnfg: '#00131f', hero: 'linear-gradient(180deg,#0a3a7a,#041b3d 70%,#020b1a)' }),

    T('toxic-green', 'Toxic Green', 'Matrix-green glow with scan lines, one bold button', '#39ff14', 'focus',
        { bg: '#020a04', card: '#051409', g1: '#39ff14', g2: '#00e676', t1: '#caffbf', t2: '#86efac', btnbg: 'linear-gradient(135deg,#39ff14,#00c853)', btnfg: '#021a05', bgfx: 'repeating-linear-gradient(0deg,rgba(57,255,20,.06) 0 1px,transparent 1px 4px)' }),

    T('inferno', 'Inferno', 'Blazing red and orange fire glow', '#ff4500', 'card',
        { bg: '#0d0300', card: '#1a0803', g1: '#ff4500', g2: '#ffb300', t1: '#ffe0b2', t2: '#ffab91', btnbg: 'linear-gradient(135deg,#ff4500,#ff9800)', btnfg: '#1a0600' }),

    T('golden-royal', 'Golden Royal', 'Shining gold on black, royal and rich', '#ffd24a', 'hero',
        { bg: '#0b0803', card: '#15100a', g1: '#ffd24a', g2: '#ff9d00', t1: '#fff3c4', t2: '#ffd24a', btnbg: 'linear-gradient(135deg,#fff1a8,#ffc83d 50%,#e08a00)', btnfg: '#2a1a00', hero: 'linear-gradient(180deg,#5a3d05,#2a1c04 70%,#0b0803)' }),

    T('ice-crystal', 'Ice Crystal', 'Frozen cyan glow, compact and clean', '#7df9ff', 'bio',
        { bg: '#04101c', card: '#081c2e', g1: '#7df9ff', g2: '#b6c8ff', t1: '#e6fdff', t2: '#c7d2fe', btnbg: 'linear-gradient(135deg,#7df9ff,#8ab4ff)', btnfg: '#031322' }),

    T('hot-pink-rave', 'Hot Pink Rave', 'Party pink and purple, loud and bright', '#ff2e93', 'bio',
        { bg: '#12020d', card: '#200514', g1: '#ff2e93', g2: '#8b5cf6', t1: '#ffd1e8', t2: '#ddd6fe', btnbg: 'linear-gradient(135deg,#ff2e93,#8b5cf6)' }),

    T('galaxy-purple', 'Galaxy Purple', 'Starfield sky with purple and aqua glow', '#7c3aed', 'split',
        { bg: '#05010f', card: '#0c0522', g1: '#7c3aed', g2: '#22d3ee', t1: '#ddd6fe', t2: '#a5f3fc', btnbg: 'linear-gradient(135deg,#7c3aed,#22d3ee)', bgfx: 'radial-gradient(2px 2px at 20px 30px,#fff,transparent),radial-gradient(1.5px 1.5px at 90px 80px,#cdb4ff,transparent),radial-gradient(2px 2px at 160px 20px,#a5f3fc,transparent),radial-gradient(1.5px 1.5px at 60px 110px,#fff,transparent)' },
        'body.t-galaxy-purple .bg{background-size:200px 130px}'),

    T('sunset-blaze', 'Sunset Blaze', 'Orange to pink sunset glowing behind a dark card', '#ff7a18', 'card',
        { bg: 'linear-gradient(160deg,#1a0420,#3b0a2e 55%,#7a1d1d)', card: '#1c0614', g1: '#ff7a18', g2: '#ff2e63', t1: '#ffe6c7', t2: '#ffb3c1', btnbg: 'linear-gradient(135deg,#ff7a18,#ff2e63)' }),

    T('emerald-laser', 'Emerald Laser', 'Green-blue laser beams, two columns on desktop', '#00ffa3', 'split',
        { bg: '#01100c', card: '#031d16', g1: '#00ffa3', g2: '#00b3ff', t1: '#c8fff0', t2: '#bae6fd', btnbg: 'linear-gradient(135deg,#00ffa3,#00b3ff)', btnfg: '#00160f', bgfx: 'repeating-linear-gradient(115deg,rgba(0,255,163,.07) 0 2px,transparent 2px 46px)' }),

    T('plasma-orange', 'Plasma Orange', 'Hot orange against electric blue', '#ff7b00', 'hero',
        { bg: '#050816', card: '#0b1230', g1: '#ff7b00', g2: '#00c2ff', t1: '#ffe1c2', t2: '#b9ecff', btnbg: 'linear-gradient(135deg,#ff7b00,#ff3d00)', hero: 'linear-gradient(180deg,#7a2d00,#1a1240 70%,#050816)' }),

    T('rainbow-glow', 'Rainbow Glow', 'Full-colour animated glow, one bold button', '#ff3cac', 'focus',
        { bg: '#06060c', card: '#0d0d18', g1: '#ff3cac', g2: '#2bd2ff', t1: '#ffd6f0', t2: '#c7f3ff', btnbg: 'linear-gradient(90deg,#ff3cac,#ffd93d,#2bd2ff,#a855f7,#ff3cac)', btnfg: '#0a0a14' },
        '@keyframes ntrain{to{background-position:150% 0}}body.t-rainbow-glow .btn{background-size:300% 100%;animation:ntrain 5s linear infinite,ntbtn 2.8s ease-in-out infinite}body.t-rainbow-glow h1{background-image:linear-gradient(90deg,#ff3cac,#ffd93d,#2bd2ff,#a855f7,#ff3cac);background-size:300% 100%;animation:ntrain 6s linear infinite}'),

    T('royal-sapphire', 'Royal Sapphire', 'Deep sapphire blue with golden light', '#3b82f6', 'card',
        { bg: '#030818', card: '#071334', g1: '#3b82f6', g2: '#fbbf24', t1: '#dbeafe', t2: '#fde68a', btnbg: 'linear-gradient(135deg,#3b82f6,#1d4ed8)' }),

    T('crimson-noir', 'Crimson Noir', 'Black and crimson, dramatic and sharp', '#ff1744', 'hero',
        { bg: '#050102', card: '#12040a', g1: '#ff1744', g2: '#ff80ab', t1: '#ffffff', t2: '#ff8a9b', btnbg: 'linear-gradient(135deg,#ff1744,#b0002a)', hero: 'linear-gradient(180deg,#6b0018,#2a0309 70%,#050102)' }),

    T('aqua-wave', 'Aqua Wave', 'Teal and aqua glow with a rising wave', '#00f5d4', 'bio',
        { bg: '#011417', card: '#03242a', g1: '#00f5d4', g2: '#00bbf9', t1: '#c9fff6', t2: '#bde9ff', btnbg: 'linear-gradient(135deg,#00f5d4,#00bbf9)', btnfg: '#00191c', bgfx: 'radial-gradient(ellipse 120% 34% at 50% 108%,rgba(0,245,212,.35),transparent 70%)' }),
];

module.exports = { EXTRA_TEMPLATES, NT_BASE };
