(function(){
  "use strict";

  const urlInput   = document.getElementById('urlInput');
  const goBtn      = document.getElementById('goBtn');
  const statusDot  = document.getElementById('statusDot');
  const statusText = document.getElementById('statusText');
  const clearBtn   = document.getElementById('clearBtn');
  const previewBtn = document.getElementById('previewBtn');
  const downloadBtn= document.getElementById('downloadBtn');
  const logBody    = document.getElementById('logBody');
  const logCount   = document.getElementById('logCount');
  const optCss = document.getElementById('optCss');
  const optJs  = document.getElementById('optJs');
  const optImg = document.getElementById('optImg');
  const optCssAssets = document.getElementById('optCssAssets');

  let zipBlob = null;
  let finalHtmlForPreview = '';
  let fileCounter = 0;

  function setStatus(state, text){
    statusDot.className = 'dot' + (state ? ' ' + state : '');
    statusText.textContent = text;
  }

  function resetLog(){
    logBody.innerHTML = '';
    fileCounter = 0;
    logCount.textContent = '0 files';
  }

  function logLine(kind, label, pathText, sizeText){
    if (logBody.querySelector('.log-empty')) logBody.innerHTML = '';
    const row = document.createElement('div');
    row.className = 'log-line ' + kind;
    row.innerHTML = `<span class="tag">${label}</span><span class="path">${pathText}</span><span class="size">${sizeText || ''}</span>`;
    logBody.appendChild(row);
    logBody.scrollTop = logBody.scrollHeight;
    if (kind === 'ok') { fileCounter++; logCount.textContent = fileCounter + ' file' + (fileCounter===1?'':'s'); }
  }

  function fmtBytes(n){
    if (n < 1024) return n + ' B';
    if (n < 1024*1024) return (n/1024).toFixed(1) + ' KB';
    return (n/1024/1024).toFixed(1) + ' MB';
  }

  function safeName(u, fallback){
    try{
      const p = new URL(u).pathname.split('/').filter(Boolean).pop();
      return (p && p.length < 80) ? p : fallback;
    }catch(_){ return fallback; }
  }

  // Try a direct fetch; if it fails (CORS / network), retry through a read-only proxy.
  async function fetchRaw(url){
    try{
      const r = await fetch(url, { mode: 'cors' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r;
    }catch(_){
      const proxied = 'https://api.allorigins.win/raw?url=' + encodeURIComponent(url);
      const r2 = await fetch(proxied);
      if (!r2.ok) throw new Error('Proxy HTTP ' + r2.status);
      return r2;
    }
  }

  async function fetchText(url){
    const r = await fetchRaw(url);
    return await r.text();
  }

  async function fetchBlob(url){
    const r = await fetchRaw(url);
    return await r.blob();
  }

  // Pull url(...) references out of a CSS text block.
  function extractCssUrls(cssText){
    const found = [];
    const re = /url\(\s*(['"]?)([^'")]+)\1\s*\)/g;
    let m;
    while ((m = re.exec(cssText)) !== null){
      const val = m[2].trim();
      if (val && !val.startsWith('data:')) found.push(val);
    }
    return found;
  }

  async function handleClone(){
    let raw = urlInput.value.trim();
    if (!raw){ setStatus('fail', 'Enter a URL first'); return; }
    if (!/^https?:\/\//i.test(raw)) raw = 'https://' + raw;
    urlInput.value = raw;

    goBtn.disabled = true;
    clearBtn.disabled = true;
    previewBtn.disabled = true;
    downloadBtn.disabled = true;
    zipBlob = null;
    resetLog();
    setStatus('busy', 'Fetching page HTML…');

    let baseUrl;
    try { baseUrl = new URL(raw); } catch(_){ setStatus('fail','Invalid URL'); goBtn.disabled=false; return; }

    let htmlText;
    try{
      htmlText = await fetchText(raw);
      logLine('ok', 'HTML', raw, fmtBytes(htmlText.length));
    }catch(err){
      setStatus('fail', 'Could not fetch the page');
      logLine('fail', 'HTML', raw, err.message);
      goBtn.disabled = false;
      return;
    }

    const zip = new JSZip();
    const doc = new DOMParser().parseFromString(htmlText, 'text/html');

    const cssFolder = zip.folder('assets/css');
    const jsFolder  = zip.folder('assets/js');
    const imgFolder = zip.folder('assets/img');

    let cssIndex = 0, jsIndex = 0, imgIndex = 0;
    const usedNames = new Set();

    function uniqueName(name){
      let n = name, i = 1;
      while (usedNames.has(n)){ n = name.replace(/(\.[^.]+)?$/, `-${i}$1`); i++; }
      usedNames.add(n);
      return n;
    }

    // ---- Stylesheets ----
    if (optCss.checked){
      setStatus('busy', 'Downloading stylesheets…');
      const links = Array.from(doc.querySelectorAll('link[rel="stylesheet"][href]'));
      for (const link of links){
        const abs = new URL(link.getAttribute('href'), baseUrl).href;
        const name = uniqueName(safeName(abs, `style-${++cssIndex}.css`));
        try{
          let cssText = await fetchText(abs);

          if (optCssAssets.checked){
            const refs = extractCssUrls(cssText);
            for (const ref of refs){
              try{
                const assetAbs = new URL(ref, abs).href;
                const assetName = uniqueName(safeName(assetAbs, `asset-${++imgIndex}`));
                const blob = await fetchBlob(assetAbs);
                imgFolder.file(assetName, blob);
                cssText = cssText.split(ref).join('../img/' + assetName);
                logLine('ok', 'CSS asset', assetAbs, fmtBytes(blob.size));
              }catch(e){
                logLine('fail', 'CSS asset', ref, 'skipped');
              }
            }
          }

          cssFolder.file(name, cssText);
          link.setAttribute('href', 'assets/css/' + name);
          logLine('ok', 'CSS', abs, fmtBytes(cssText.length));
        }catch(e){
          logLine('fail', 'CSS', abs, 'skipped');
        }
      }
    }

    // ---- Scripts ----
    if (optJs.checked){
      setStatus('busy', 'Downloading scripts…');
      const scripts = Array.from(doc.querySelectorAll('script[src]'));
      for (const s of scripts){
        const abs = new URL(s.getAttribute('src'), baseUrl).href;
        const name = uniqueName(safeName(abs, `script-${++jsIndex}.js`));
        try{
          const jsText = await fetchText(abs);
          jsFolder.file(name, jsText);
          s.setAttribute('src', 'assets/js/' + name);
          logLine('ok', 'JS', abs, fmtBytes(jsText.length));
        }catch(e){
          logLine('fail', 'JS', abs, 'skipped');
        }
      }
    }

    // ---- Images ----
    if (optImg.checked){
      setStatus('busy', 'Downloading images…');
      const imgs = Array.from(doc.querySelectorAll('img[src]'));
      for (const img of imgs){
        const srcAttr = img.getAttribute('src');
        if (!srcAttr || srcAttr.startsWith('data:')) continue;
        const abs = new URL(srcAttr, baseUrl).href;
        const name = uniqueName(safeName(abs, `img-${++imgIndex}.img`));
        try{
          const blob = await fetchBlob(abs);
          imgFolder.file(name, blob);
          img.setAttribute('src', 'assets/img/' + name);
          logLine('ok', 'Image', abs, fmtBytes(blob.size));
        }catch(e){
          logLine('fail', 'Image', abs, 'skipped');
        }
      }
    }

    const finalHtml = '<!-- Saved with Osman Gani\'s Site Vault -->\n' + doc.documentElement.outerHTML;
    zip.file('index.html', finalHtml);
    finalHtmlForPreview = finalHtml;

    setStatus('busy', 'Packing .zip…');
    try{
      zipBlob = await zip.generateAsync({ type: 'blob' });
      setStatus('done', 'Done — ' + fileCounter + ' file(s) saved');
      downloadBtn.disabled = false;
      previewBtn.disabled = false;
    }catch(e){
      setStatus('fail', 'Failed to build the zip');
    }

    goBtn.disabled = false;
    clearBtn.disabled = false;
  }

  function downloadZip(){
    if (!zipBlob) return;
    let domain = 'site';
    try{ domain = new URL(urlInput.value).hostname.replace(/^www\./,'').split('.')[0]; }catch(_){}
    const a = document.createElement('a');
    a.href = URL.createObjectURL(zipBlob);
    a.download = domain + '-clone.zip';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  function previewPage(){
    if (!finalHtmlForPreview) return;
    const w = window.open('about:blank');
    w.document.open();
    w.document.write(finalHtmlForPreview);
    w.document.close();
  }

  function clearAll(){
    zipBlob = null;
    finalHtmlForPreview = '';
    resetLog();
    logBody.innerHTML = '<div class="log-empty">Paste a URL above and click "Fetch site" to begin.</div>';
    setStatus('', 'Waiting for a URL');
    clearBtn.disabled = true;
    previewBtn.disabled = true;
    downloadBtn.disabled = true;
  }

  goBtn.addEventListener('click', handleClone);
  downloadBtn.addEventListener('click', downloadZip);
  previewBtn.addEventListener('click', previewPage);
  clearBtn.addEventListener('click', clearAll);
  urlInput.addEventListener('keydown', e => { if (e.key === 'Enter') handleClone(); });

})();
