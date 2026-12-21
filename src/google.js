// "Continue with Google" without leaving the page, as on REAL EVR Estates: Google
// Identity Services shows Google's account chooser over Swapa and hands back a signed
// ID token, which Supabase verifies. If the script can't load (blocked, offline, or no
// client ID set), Swapa's own button stays and does the usual redirect through Google.
import { GOOGLE_CLIENT_ID } from './config.js';
import * as api from './api.js';
import { toast } from './ui.js';

let ready = null;
function loadScript() {
  if (!GOOGLE_CLIENT_ID) return Promise.reject(new Error('no client id'));
  ready ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => (window.google?.accounts?.id ? resolve() : reject(new Error('no gis')));
    s.onerror = () => { ready = null; reject(new Error('gis blocked')); };
    document.head.appendChild(s);
    setTimeout(() => reject(new Error('gis timeout')), 6000);
  });
  return ready;
}

// Google gets the SHA-256 of a one-time nonce and Supabase the nonce itself, so a
// token can't be replayed.
let nonce = '';
async function freshNonce() {
  nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24))));
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce));
  return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('');
}

async function onCredential({ credential }) {
  try { await api.signInGoogleToken(credential, nonce); }
  catch (x) { toast(x.message); }
}

// Swap each of Swapa's Google buttons on the page for Google's own button.
export async function mountGoogle() {
  const buttons = [...document.querySelectorAll('button[data-google]')];
  if (!buttons.length) return;
  try { await loadScript(); } catch { return; }
  window.google.accounts.id.initialize({
    client_id: GOOGLE_CLIENT_ID, callback: onCredential, nonce: await freshNonce(),
    ux_mode: 'popup', use_fedcm_for_button: true, context: 'signin',
  });
  for (const b of buttons) {
    if (!b.isConnected) continue;
    const w = b.offsetWidth, text = b.dataset.google === 'start' ? 'signup_with' : 'continue_with';
    const box = document.createElement('div');
    box.className = 'gsi';
    box.style.cssText = b.getAttribute('style') || '';
    b.replaceWith(box);
    window.google.accounts.id.renderButton(box, {
      theme: 'outline', size: 'large', shape: 'pill', text,
      width: Math.min(320, Math.max(200, w || 300)), logo_alignment: 'left',
    });
  }
}
