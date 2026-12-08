'use strict';
// Public landing page = the SAME renderer as the design previews (landing-templates.js), plus the live tracking layer.
// The Meta Pixel on this page sends PageView + ViewContent ONLY. It never sends Subscribe.
const { renderLandingTemplate, findTemplate, safeImg, LANDING_TEMPLATES } = require('./landing-templates');

// Every design in the catalogue (the 4 originals + the additional designs) can be saved and published.
const TEMPLATE_KEYS = LANDING_TEMPLATES.map(t => t.key);
const BG_KEYS = ['template', 'midnight', 'aurora', 'sunset', 'carbon', 'royal'];   // kept only so older saved themes still validate

function safeJson(v) {
    return JSON.stringify(v).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}
function esc(v) {
    return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function renderProjectPage(project, opts) {
    const o = opts || {};
    const key = TEMPLATE_KEYS.includes(project.template_key) && findTemplate(project.template_key) ? project.template_key : 'premium-dark';
    const name = project.channel_name || 'Our Community';
    const button = project.button_text || 'JOIN NOW';
    const pixel = /^\d{8,20}$/.test(String(project.pixel_id || '')) ? String(project.pixel_id) : '';
    const apiBase = o.apiBase || '';
    const tsKey = project.turnstile_enabled && o.turnstileSiteKey ? o.turnstileSiteKey : '';

    const pixelSnippet = pixel ? `
!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
fbq('init',${safeJson(pixel)});fbq('track','PageView');fbq('track','ViewContent');` : '';

    const clientJs = `
(function(){
var PID=${safeJson(project.public_id)},API=${safeJson(apiBase)},TS=${safeJson(!!tsKey)},PREVIEW=${safeJson(!!o.preview)};
var KEY='gdx_a_'+PID,KEYS=['fbclid','campaign_id','campaign_name','adset_id','adset_name','ad_id','ad_name','utm_source','utm_medium','utm_campaign','utm_content','utm_term'];
function rnd(){var a=new Uint8Array(16);(window.crypto||window.msCrypto).getRandomValues(a);return Array.prototype.map.call(a,function(x){return ('0'+x.toString(16)).slice(-2)}).join('')}
function ck(n){var m=document.cookie.match(new RegExp('(?:^|; )'+n+'=([^;]*)'));return m?decodeURIComponent(m[1]):''}
function load(){try{return JSON.parse(localStorage.getItem(KEY)||'null')}catch(e){return null}}
function save(){try{localStorage.setItem(KEY,JSON.stringify(A))}catch(e){}}
var q=new URLSearchParams(location.search),cur={};
KEYS.forEach(function(k){var v=q.get(k);if(v&&!/\{\{|\}\}/.test(v))cur[k]=v});
var A=load();
if(!A||!A.sid||(cur.fbclid&&A.attrs&&A.attrs.fbclid!==cur.fbclid)){A={sid:rnd(),attrs:cur,url:location.href,ref:document.referrer||'',t:Date.now()}}
else{KEYS.forEach(function(k){if(!A.attrs[k]&&cur[k])A.attrs[k]=cur[k]})}
save();
function fbc(){var c=ck('_fbc');if(c)return c;return A.attrs.fbclid?('fb.1.'+A.t+'.'+A.attrs.fbclid):''}
function body(extra){var o={sid:A.sid,url:A.url,ref:A.ref,fbc:fbc(),fbp:ck('_fbp'),webdriver:!!navigator.webdriver,elapsed:Math.round(performance.now())};KEYS.forEach(function(k){o[k]=A.attrs[k]||''});for(var k in extra)o[k]=extra[k];return o}
function post(path,data){return fetch(API+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),keepalive:true})}
if(!PREVIEW)setTimeout(function(){post('/api/track/'+PID+'/view',body({})).catch(function(){})},900);
var toast=document.getElementById('toast'),hint=document.getElementById('hint'),btns=[].slice.call(document.querySelectorAll('[data-join]')),busy=false,tt;
function say(m){toast.textContent=m;toast.classList.add('show');clearTimeout(tt);tt=setTimeout(function(){toast.classList.remove('show')},4500)}
function setBusy(b){busy=b;btns.forEach(function(x){x.disabled=b;x.classList.toggle('busy',b)})}
function sleep(ms){return new Promise(function(r){setTimeout(r,ms)})}
function go(link){
 hint.innerHTML='If Telegram did not open, <a href="'+link.replace(/"/g,'&quot;')+'">tap here</a>.';hint.style.display='block';
 window.location.assign(link);
}
async function join(retried){
 retried=retried||0;
 if(PREVIEW){say('Preview mode: tracking is off and no Telegram link is created.');return}
 if(busy&&!retried)return;
 setBusy(true);
 try{
  if(TS&&!window.__ts){say('Please complete the verification first.');setBusy(false);return}
  var r=await post('/api/invite/'+PID,body({turnstile:window.__ts||''}));
  var d={};try{d=await r.json()}catch(e){}
  if(r.ok&&d.ok&&d.link){go(d.link);setTimeout(function(){setBusy(false)},2500);return}
  if(retried<3&&d.code==='too_fast'){await sleep(1500);return join(retried+1)}
  if(retried<3&&d.code==='expired'){A.sid=rnd();save();await sleep(1200);return join(retried+1)}
  say(d.error||'Something went wrong. Please try again.');
 }catch(e){say('Network problem. Please check your connection and try again.')}
 setBusy(false);
}
btns.forEach(function(b){b.addEventListener('click',function(){join(0)})});
window.__tsDone=function(t){window.__ts=t};
})();`;

    const headExtra = (pixel && !o.preview ? `<script>${pixelSnippet}</script>` : '') +
        (tsKey ? '<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>' : '');
    const afterButton = tsKey ? `<div class="ts"><div class="cf-turnstile" data-sitekey="${esc(tsKey)}" data-callback="__tsDone" data-theme="auto"></div></div>` : '';
    const bodyEnd = `<div class="toast" id="toast" role="alert"></div><script>${clientJs}</script>`;

    return renderLandingTemplate(key, { name, button, logoUrl: project.image_url }, { live: { head: headExtra, afterButton, bodyEnd } });
}

module.exports = { renderProjectPage, TEMPLATE_KEYS, BG_KEYS };
