'use strict';
// Translate presentation only. The language has no bearing on engineering
// units, canonical option values, CSV headers, permissions or API payloads.
(() => {
  const catalogue = globalThis.OilPixelsES || {};
  const normalize = (v) => v.trim().replace(/\s+/g, ' ');
  const words = new Map(), patterns = [];
  for (const [key, translation] of Object.entries(catalogue)) {
    const id = normalize(key);
    if (!/\{\d+\}/.test(id)) words.set(id, translation);
    else {
      const parts = id.split(/\{\d+\}/);
      const indices = Array.from(id.matchAll(/\{(\d+)\}/g), m=>m[1]);
      if (parts.some((s,i)=>i>0 && i<parts.length-1 && !s)) continue;
      patterns.push({parts,indices,translation,weight:parts.join('').length});
    }
  }
  // Prefer specific matches such as "Batch {0} of {1}" over "Batch {0}".
  // Search literal separators, never evaluate user content as a regex or HTML.
  patterns.sort((a,b)=>b.weight-a.weight);
  function interpolate(s) {
    for (const {parts,indices,translation} of patterns) {
      if (!s.startsWith(parts[0]) || !s.endsWith(parts.at(-1))) continue;
      let pos=parts[0].length;
      const args = [];
      for (let i=1;i<parts.length;i++) {
        const end=i===indices.length ? s.length-parts[i].length : s.indexOf(parts[i],pos);
        if (end<=pos) break;
        args[indices[i-1]]=s.slice(pos,end);
        pos=end+parts[i].length;
      }
      if (pos===s.length && indices.every(i=>args[i]!==undefined))
        return translation.replace(/\{(\d+)\}/g, (_,i)=>args[i] ?? '');
    }
  }
  const months = {Jan:'ene',Feb:'feb',Mar:'mar',Apr:'abr',May:'may',Jun:'jun',Jul:'jul',Aug:'ago',Sep:'sep',Oct:'oct',Nov:'nov',Dec:'dic'};
  function spanish(text) {
    const s=normalize(text);
    if (!s || s.length>3200) return text;
    let value=words.get(s);
    if (value==null && /[a-zA-Z]/.test(s)) {
      // Separators may join a translated label with a unit, name or date.
      if (s.includes(' · ')) {
        const parts=s.split(' · ').map(spanish).join(' · ');
        if (parts!==s) value=parts;
      }
      value ??= interpolate(s);
      if (value==null) {
        const pair=s.match(/^(.+?)( \([^()]+\)| ·|:| \*| →)$/);
        if (pair && words.has(pair[1])) value=words.get(pair[1])+pair[2];
      }
    }
    value=(value??s).replace(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2})\b(?:, (\d{4}))?/g,
      (_,m,d,y)=>d+' '+months[m]+(y?' '+y:''));
    return value===s ? text : text.replace(text.trim(),()=>value);
  }
  if (typeof document==='undefined') {
    if (typeof module!=='undefined') module.exports=spanish;
    return;
  }
  const key='oilpixels.language';
  let locale='en';
  try { if (localStorage.getItem(key)==='es') locale='es'; } catch { /* session only */ }
  globalThis.opText = text => locale==='es' ? spanish(String(text)) : text;
  globalThis.opLanguage = () => '<label class="op-language"><span>Language</span>'+
    '<select id="language" aria-label="Language" data-language>'+
    '<option lang="en" value="en" translate="no">English</option>'+
    '<option lang="es" value="es" translate="no"'+(locale==='es'?' selected':'')+'>Español</option></select></label>';

  // Preserve English originals only for the life of a live DOM node. Changing
  // language must leave unsaved spreadsheets, file inputs and 3D views mounted.
  const originals=new WeakMap();
  const attributes=['title','aria-label','placeholder','aria-description','alt'];
  const skip='[translate="no"],script,style,textarea,pre,code,kbd,math,datalist,[contenteditable],.notes,.avatar,.math,[data-act="detail"],[data-act="case"],a[href^="https://doi.org/"]';
  function paint(node,attr=null) {
    const current=attr ? node.getAttribute(attr) : node.data;
    if (!current) return;
    const record=originals.get(node) || {};
    const previous=record[attr];
    const source=previous?.rendered===current ? previous.source : current;
    const rendered=opText(source);
    if (current===rendered) return;
    record[attr]={source,rendered};
    originals.set(node,record);
    if (attr) node.setAttribute(attr,rendered);
    else {
      const parent=node.parentElement;
      if (parent?.tagName==='OPTION' && !parent.hasAttribute('value')) parent.value=parent.value;
      node.data=rendered;
    }
  }
  globalThis.opSource = element => {
    const txt=element?.firstChild, prev=originals.get(txt)?.null;
    return prev && prev.rendered===txt.data ? prev.source : element?.textContent;
  };
  function translate(node) {
    if (node.nodeType===3) return paint(node);
    if (node.nodeType!==1) return;
    if (node.matches('textarea:not([translate="no"])')) {
      for (const attr of attributes) if (node.hasAttribute(attr)) paint(node,attr);
      return;
    }
    if (node.matches(skip)) return;
    for (const attr of attributes) if (node.hasAttribute(attr)) paint(node,attr);
    if (node.matches('[data-language]')) node.value=locale;
    for (const child of node.childNodes) translate(child);
  }
  const observer=new MutationObserver(changes=>{
    const dirty=new Set();
    for (const change of changes) {
      if (change.type==='childList') for (const node of change.addedNodes) dirty.add(node);
      else dirty.add(change.target);
    }
    for (const node of dirty) {
      if (!node.isConnected || node.parentElement?.closest(skip)) continue;
      translate(node);
    }
  });
  function display() {
    observer.disconnect();
    document.documentElement.lang=locale;
    translate(document.documentElement);
    if (locale==='es') observer.observe(document.documentElement,{
      subtree:true, childList:true,characterData:true,attributes:true,attributeFilter:attributes,
    });
  }
  document.addEventListener('change',event=>{
    if (!event.target.matches('[data-language]')) return;
    locale=event.target.value==='es'?'es':'en';
    try { localStorage.setItem(key,locale); } catch { /* private browsing */ }
    display();
    window.dispatchEvent(new CustomEvent('op-language',{detail:locale}));
  });
  const host=document.querySelector('[data-language-slot]');
  if (host) host.innerHTML=opLanguage();
  display();
})();
