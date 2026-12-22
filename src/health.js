// Source warnings: data/health.txt (scripts/health.py, hourly) lists the sources that failed, went stale or wait for a key.
// Nothing is shown while all is well; otherwise one line under the header names them; ✕ hides it until the list changes.
(function () {
  const $ = (id) => document.getElementById(id);
  const COL = { hata: 'var(--dn)', eski: 'var(--am)', anahtar: 'var(--mu)' };
  function list() {
    const t = (window.TT_RAW || {}).health || ''; if (!t) return [];
    const m = /```tsv\n([\s\S]*?)```/.exec(t); const out = m ? m[1].trim().split('\n').slice(1).filter(Boolean).map((l) => l.split('\t')) : [];
    // the check itself runs hourly on weekdays 09:20-22:20: silent for more than a day (three over a weekend) is a warning too
    const u = /^updated:\s*(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})/m.exec(t); const h = u ? (Date.now() - Date.parse(u[1] + 'T' + u[2] + ':00+03:00')) / 36e5 : 0;
    const wd = new Date().getDay(); if (h > (wd === 0 || wd === 1 || wd === 6 ? 74 : 26)) out.unshift(['Kaynak kontrolü', 'eski', u[1].slice(8) + '.' + u[1].slice(5, 7) + ' ' + u[2], 'GitHub Actions çalışmıyor olabilir']);
    return out;
  }
  function draw() {
    const p = $('src-list'); if (!p) return; const r = list(), key = r.map((x) => x[0] + x[1]).join('|');
    let off = ''; try { off = localStorage.getItem('src-off') || ''; } catch (e) { /* storage blocked */ }
    p.hidden = !r.length || off === key; if (p.hidden) return;   // closed: stays closed until the list changes
    const h = document.createElement('b'); h.textContent = '⚠ ' + r.length + ' kaynak:'; h.style.color = COL[r.some((x) => x[1] === 'hata') ? 'hata' : 'eski'];
    const x = document.createElement('button'); x.type = 'button'; x.textContent = '✕'; x.setAttribute('aria-label', 'Uyarıyı kapat'); x.onclick = () => { try { localStorage.setItem('src-off', key); } catch (e) { /* */ } p.hidden = true; };
    p.replaceChildren(h, ...r.map((x) => { const s = document.createElement('span'); const n = document.createElement('b'); n.textContent = x[0]; n.style.color = COL[x[1]] || ''; const q = document.createElement('i'); q.textContent = ' ' + x[3] + (x[2] ? ' · son başarılı ' + x[2] : ''); s.title = q.textContent.trim(); s.append(n, q); return s; }), x);
  }
  document.addEventListener('tt-run', draw); document.addEventListener('DOMContentLoaded', draw);
})();
