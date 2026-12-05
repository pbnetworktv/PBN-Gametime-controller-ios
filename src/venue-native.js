// The venue editors use the Fetch API. Keep their requests on the same signed-in
// native session as Event Control, including multipart photos and private logos.
const origin = 'https://www.pbnetwork.tv';
const apiPath = /^\/api\/(?:fields\/|game-time\/)/;
function localPath(value) {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return null;
  const url = new URL(value, origin);
  return url.origin === origin ? url.pathname + url.search : null;
}

async function multipart(form) {
  const result = [];
  for (const [key, item] of form) {
    if (typeof item === 'string') result.push({key, type:'string', value:item});
    else {
      const value = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1]);
        reader.onerror = () => reject(Error('Could not read the selected image.'));
        reader.readAsDataURL(item);
      });
      result.push({key, type:'base64File', value, fileName:item.name.replace(/[\r\n"\\]/g, '_'), contentType:item.type || 'application/octet-stream'});
    }
  }
  return result;
}

export function installNativeVenue(session, request) {
  const fallback = window.fetch.bind(window);
  async function send(path, init, binary = false) {
    const member = await session();
    if (!member?.token) return new Response(null, {status:401});
    if (init.signal?.aborted) throw new DOMException('Request cancelled.', 'AbortError');
    const headers = new Headers(init.headers);
    headers.set('Authorization', 'Bearer ' + member.token);
    headers.set('X-PBN-Native-Client', 'game-time-controller');
    headers.set('X-PBN-Controller-Mode', 'field-manager');
    let data = init.body, dataType;
    if (data instanceof FormData) {
      data = await multipart(data);
      dataType = 'formData';
      headers.set('Content-Type', 'multipart/form-data; boundary=PBN' + crypto.randomUUID());
    }
    if ((await session())?.token !== member.token) return new Response(null, {status:401});
    const response = await request({url:origin + path, method:init.method || 'GET',
      headers:Object.fromEntries(headers), data, dataType, responseType:binary?'blob':'text',
      disableRedirects:true, connectTimeout:15000, readTimeout:45000});
    if (init.signal?.aborted) throw new DOMException('Request cancelled.', 'AbortError');
    if ((await session())?.token !== member.token) return new Response(null, {status:401});
    if (response.status >= 300 && response.status < 400) throw Error('Unexpected venue redirect.');
    if (response.status === 428) window.dispatchEvent(new Event('pbn:nda-required'));
    const body = response.status === 204 || response.status === 205 ? null :
      binary && response.status === 200 ? Uint8Array.from(atob(response.data), c=>c.charCodeAt(0)) :
      typeof response.data === 'string' ? response.data : JSON.stringify(response.data);
    return new Response(body, {status:response.status, headers:response.headers});
  }
  window.fetch = (input, init = {}) => {
    const path = typeof input === 'string' && localPath(input);
    return path && apiPath.test(path) ? send(path, init) : fallback(input, init);
  };
  const media = new Map();
  function release(image) {
    const entry = media.get(image);
    if (entry?.url) URL.revokeObjectURL(entry.url);
    media.delete(image);
  }
  function update(element) {
    if (element.tagName === 'A') {
      const path = localPath(element.getAttribute('href'));
      if (path?.startsWith('/game-time-controller/index.html?leaguePortal=')) {
        element.href = './index.html?' + path.split('?')[1];
        element.removeAttribute('target');
      } else if (path?.startsWith('/game-time/')) element.href = origin + path;
      return;
    }
    const value = element.getAttribute('src'), path = localPath(value);
    const previous = media.get(element);
    if (previous && (value === previous.url || path === previous.path)) return;
    release(element);
    if (!path) return;
    if (!apiPath.test(path)) {
      if (path.startsWith('/field-board-scenes/') || path.startsWith('/game-time/')) element.src = origin + path;
      return;
    }
    const entry = {path,url:null};
    media.set(element,entry);
    void send(path,{},true).then(async response => {
      if (!response.ok || !response.headers.get('content-type')?.toLowerCase().startsWith('image/')) return;
      const blob = await response.blob();
      if (media.get(element) !== entry || element.getAttribute('src') !== value || !element.isConnected) return;
      entry.url = URL.createObjectURL(blob);
      element.src = entry.url;
    }).catch(()=>{});
  }
  function visit(node) {
    if (node.nodeType !== 1) return;
    if (node.matches('img[src],a[href]')) update(node);
    node.querySelectorAll('img[src],a[href]').forEach(update);
  }
  new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'attributes') update(record.target);
      else record.addedNodes.forEach(visit);
    }
    for (const image of media.keys()) if (!image.isConnected) release(image);
  }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['src','href']});
  visit(document.body);
}
