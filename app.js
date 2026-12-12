'use strict';
const C=LabelCore,$=id=>document.getElementById(id),clone=x=>JSON.parse(JSON.stringify(x)),e=C.esc;let design,selected=null,history=[],future=[],data=[],dataColumns=[],dataOrigin=null,rowIndex=0,templates=[],aiDraft=null,aiEndpoint='',activeTab='account',drag=null,saveTimer;
const key='aslabel360-v1';function toast(s) {
  const notice=$('toast');
  (document.querySelector('dialog[open]:not(#question)') || document.body).append(notice);
  notice.textContent=s;notice.hidden=false;
  clearTimeout(toast.t);
  toast.t=setTimeout(()=>notice.hidden=true,4200);
}
function fail(err){toast(err.message||String(err));console.error(err)}function run(fn){return async ev=>{try{await fn(ev)}catch(err){fail(err)}}}function get(k,d){try{return JSON.parse(localStorage.getItem(key+k))??d}catch{return d}}function store(k,v){try{localStorage.setItem(key+k,JSON.stringify(v));return true}catch{toast('No se pudo guardar localmente. Descarga un respaldo.');return false}}function persist(){clearTimeout(saveTimer);saveTimer=setTimeout(persistDraft,180)}function persistDraft(){design.printFormat=currentPrintFormat();if(store('design',design)){store('activeLocalFormat',activeFormat&&!activeFormat.cloud?{id:activeFormat.id}:null);store('importedFormatName',activeFormat?'':importedName);}}function backupState(){history.push(clone(design));if(history.length>40)history.shift();future=[]}function undo(){if(!history.length)return;future.push(clone(design));design=history.pop();selected=null;refresh()}function redo(){if(!future.length)return;history.push(clone(design));design=future.pop();selected=null;refresh()}
const fontDefaults={uiFont:'Segoe UI',uiScale:100,labelFont:'Arial',textSize:4.5,counterSize:4,logoSize:6,bold:false};
let fontPrefs=normalizeFonts(get('fontPrefs',fontDefaults));
function normalizeFonts(raw){raw={...fontDefaults,...raw};return {uiFont:C.fontName(raw.uiFont),uiScale:C.num(raw.uiScale,100,85,150),labelFont:C.fontName(raw.labelFont),textSize:C.num(raw.textSize,4.5,0.5,100),counterSize:C.num(raw.counterSize,4,0.5,100),logoSize:C.num(raw.logoSize,6,0.5,100),bold:raw.bold===true};}
function applyInterface(p){document.documentElement.style.setProperty('--ui-font',C.fontFamily(p.uiFont));document.documentElement.style.fontSize=(p.uiScale/100*16)+'px';}
function fontFor(type,p=fontPrefs){return {fontFamily:p.labelFont,font:type==='counter'?p.counterSize:type==='logo'?p.logoSize:p.textSize,bold:p.bold};}
function fitTextBox(o){const minHeight=Math.min(design.h,Math.ceil(o.font*1.35*10)/10);o.h=Math.max(o.h,minHeight);o.y=Math.max(0,Math.min(o.y,design.h-o.h));}
function sample(){let w=80,h=50;let obj=(type,a)=>({...C.defaultObject(type,w,h),...a});return {w,h,bg:'#ffffff',objects:[obj('logo',{x:4,y:3,w:13,h:8,value:'AS',bg:'#1555a6',color:'#ffffff',font:6,bold:true,align:'center'}),obj('text',{x:20,y:3,w:56,h:8,value:'CAFÉ PREMIUM',font:5.2,bold:true}),obj('text',{x:4,y:14,w:46,h:6,value:'Café tostado · 250 g',font:3.3}),obj('text',{x:4,y:21,w:46,h:10,value:'$4.990',font:7,bold:true,color:'#1555a6'}),obj('barcode',{x:3,y:33,w:48,h:14,value:'PROD-001'}),obj('qr',{x:52,y:14,w:24,h:24,value:'https://example.com',color:'#153f72'}),obj('text',{x:51,y:40,w:26,h:6,value:'Escanea aquí',font:3,align:'center'})]}}
function refresh(){syncRollDimensions();renderDesign();renderProps();renderLayers();Classic.sync();persist()}function choose(id){selected=id;renderDesign();renderProps();renderLayers();Classic.sync()}function current(){return design.objects.find(x=>x.id===selected)}function row(){return data[rowIndex]||null}function columns(){return dataColumns}function setDesign(d){const checked=C.validateDesign(d);history=[];future=[];design=checked;selected=null;activeFormat=null;importedName='';restorePrintFormat(checked.printFormat);renderFormatStatus();refresh()}
function renderDesign() {
  const board = $('board');
  const canvas = $('canvas');
  const scroller = document.querySelector('.drawing-scroll');
  if(activeTab!=='studio'||!scroller.clientWidth)return;
  const clearance=matchMedia('(max-width:580px),(max-height:480px) and (orientation:landscape)').matches ? 44 : 69;
  const available = Math.max(20, scroller.clientWidth - clearance);
  const zoom=Number($('editorZoom').value); const scale=zoom?96/25.4*zoom/100:Math.min(available / design.w, Math.max(20, scroller.clientHeight - clearance) / design.h, 22);
  board.style.width = design.w * scale + 'px';
  board.style.height = design.h * scale + 'px';
  drawRulers(scale);
  canvas.setAttribute('viewBox', `0 0 ${design.w} ${design.h}`);
  const record = row();
  let invalid = 0;
  const elements = design.objects.map(o => {
    let content;
    let valid = o.x >= 0 && o.y >= 0 && o.x + o.w <= design.w + 0.01 && o.y + o.h <= design.h + 0.01;
    try {
      if (o.type === 'counter') C.counterRange(o);
      content = C.elementSVG(o, record);
    } catch (error) {
      valid = false;
      content = `<g transform="translate(${o.x} ${o.y})"><rect width="${o.w}" height="${o.h}" fill="#ffe2e2" stroke="#be3434" stroke-width=".3"/><text x="1" y="3" font-size="2.2" fill="#b42318">${e(error.message.slice(0, 32))}</text></g>`;
    }
    if (!valid) invalid++;
    const isSelected = o.id === selected;
    const hs = Math.min(o.w, o.h, 8/scale);
    const handle = isSelected && !o.locked
      ? `<rect class="resize" data-id="${e(o.id)}" data-resize="1" x="${o.w - hs/2}" y="${o.h - hs/2}" width="${hs}" height="${hs}" rx="0"/>`
      : '';
    return `<g>${content}<g transform="translate(${o.x} ${o.y}) rotate(${o.angle || 0} ${o.w / 2} ${o.h / 2})"><rect class="hit${isSelected ? ' selection' : ''}" data-id="${e(o.id)}" width="${o.w}" height="${o.h}" fill="transparent"/>${handle}</g></g>`;
  });
  canvas.innerHTML = `<rect width="100%" height="100%" fill="${C.hex(design.bg, '#ffffff')}"/>` + elements.join('');
  $('measure').textContent = `${design.w} × ${design.h} mm · ${design.objects.length} objetos`;
  $('dw').value = design.w;
  $('dh').value = design.h;
  $('labelOrientation').value = orientationOf(design.w,design.h);
  $('dbg').value = design.bg;
  $('designStatus').textContent = invalid ? `${invalid} elementos requieren revisión` : 'Diseño listo para revisar';
  $('designStatus').className = invalid ? 'warning' : 'muted';
}

function showCounterHint(counter) {
  const hint = $('counterHint');
  try {
    const {start, end, count} = C.counterRange(counter);
    const samples = start === end ? `${start} de ${end}` : `${start} de ${end} … ${end} de ${end}`;
    hint.textContent = `${count} ${count === 1 ? 'etiqueta' : 'etiquetas'} · ${samples}`;
    hint.className = 'muted';
  } catch (error) {
    hint.textContent = error.message;
    hint.className = 'warning';
  }
}

function renderProps() {
  const props = $('props');
  const o = current();
  if (!o) {
    Classic.labelDetails(props);
    return;
  }

  const isCounter = o.type === 'counter';
  const hasCode = o.type === 'barcode' || o.type === 'qr';
  const mode = C.codeDisplay(o);
  const fields = [...new Set([...columns(), o.bind])].filter(Boolean);
  const field = (name, title, type = 'number', attrs = '') =>
    `<label>${title}<input data-prop="${name}" type="${type}" value="${e(o[name] ?? '')}" ${attrs}></label>`;
  const select = (name, title, options, value = o[name]) =>
    `<label>${title}<select data-prop="${name}">${options.map(([key, label]) =>
      `<option value="${e(key)}" ${String(value) === String(key) ? 'selected' : ''}>${e(label)}</option>`
    ).join('')}</select></label>`;
  const check = (name, title) =>
    `<label class="check"><input data-prop="${name}" type="checkbox" ${o[name] ? 'checked' : ''}>${title}</label>`;

  const content = o.type === 'image' || o.type === 'shape' ? '' : isCounter
    ? `<div class="prop-group"><h4>Rango de impresión</h4><div class="grid2">${field('counterStart', 'Iniciar en', 'number', 'min="0" step="1" required')}${field('counterEnd', 'Terminar en', 'number', 'min="0" step="1" required')}</div><p id="counterHint" role="status"></p></div>`
    : `<div class="prop-group"><label>Contenido<textarea data-prop="value" rows="2">${e(o.value)}</textarea></label>${select('bind', 'Vincular a columna', [['', 'Valor fijo'], ...fields.map(name => [name, name])])}</div>`;

  const presentation = hasCode ? select('codeDisplay', 'Mostrar en la etiqueta', [
    ['symbol', o.type === 'qr' ? 'Solo QR' : 'Solo barras'],
    ['both', o.type === 'qr' ? 'QR + valor' : 'Barras + valor'],
    ['value', 'Solo valor']
  ], mode) : '';
  let symbolOptions = '';
  if (mode !== 'value' && o.type === 'barcode') symbolOptions = select('format', 'Formato', C.formats.map(format => [format, format]));
  if (mode !== 'value' && o.type === 'qr') {
    symbolOptions = select('style', 'Estilo', [['square', 'Cuadrado'], ['round', 'Redondeado']]) +
      select('ecc', 'Corrección', [['H', 'Alta'], ['Q', 'Media alta'], ['M', 'Media'], ['L', 'Baja']]) +
      field('bg', 'Fondo', 'color') +
      `<label>Logotipo central<input id="qrLogo" type="file" accept="image/png,image/jpeg,image/webp"></label>
       <div class="actions"><button id="removeLogo">Quitar logotipo</button><button id="verifyQR">Verificar lectura digital</button></div>`;
  }
  const typography = ['text', 'logo', 'counter'].includes(o.type)
    ? select('fontFamily', 'Fuente', Object.keys(C.fonts).map(name=>[name,name]), C.fontName(o.fontFamily)) + field('font', 'Tamaño de letra (mm)', 'number', 'min="0.5" max="100" step="0.1"') + `<p class="muted" id="fontPoints">${(o.font*72/25.4).toFixed(1)} pt</p>` +
      select('align', 'Alineación', [['left', 'Izquierda'], ['center', 'Centro'], ['right', 'Derecha']]) + check('bold', 'Negrita') + check('italic', 'Cursiva') + check('underline', 'Subrayado')
    : '';
  props.innerHTML = content + presentation + symbolOptions + typography +
    (['logo', 'shape'].includes(o.type) ? field('bg', 'Relleno', 'color') : '') +
    (o.type === 'shape' ? select('shape', 'Figura', [['', 'Rectángulo'], ['circle', 'Elipse'], ['line', 'Línea']]) : '') +
    `<div class="grid2 prop-geometry">${field('x', 'X (mm)', 'number', 'step="0.1"')}${field('y', 'Y (mm)', 'number', 'step="0.1"')}
      ${field('w', 'Ancho (mm)', 'number', 'min="0.5" step="0.1"')}${field('h', 'Alto (mm)', 'number', 'min="0.5" step="0.1"')}
      ${field('angle', 'Giro (°)', 'number', 'step="1"')}${field('color', 'Color', 'color')}</div>
     ${check('locked', 'Bloquear posición')}
     <div class="actions">${isCounter ? '' : '<button id="copyObj">Duplicar</button>'}<button id="upObj">Subir capa</button><button id="downObj">Bajar capa</button><button id="delObj">Eliminar</button></div>`;

  if (isCounter) showCounterHint(o);
  for (const input of props.querySelectorAll('[data-prop]')) {
    // Keep the paper responsive while typing. One focus session is one undo step.
    if (input.dataset.prop==='value') {
      let editing=false;
      input.oninput=()=>{
        if (!editing) { backupState(); editing=true; }
        o.value=input.value;
        renderDesign();renderLayers();Classic.sync();persist();
      };
      input.onblur=()=>{editing=false};
      continue;
    }
    input.onchange = () => {
      const name = input.dataset.prop;
      const counterNumber = name === 'counterStart' || name === 'counterEnd';
      const value = input.type === 'checkbox' ? input.checked : input.type === 'number' ? Number(input.value) : input.value;
      if (counterNumber && (!input.value || !Number.isSafeInteger(value) || value < 0)) {
        input.value = o[name];
        toast('Ingresa un entero desde 0.');
        return;
      }
      if (typeof value === 'number' && (!Number.isFinite(value) || (['w', 'h', 'font'].includes(name) && value <= 0) || (name==='font' && (value<0.5||value>100)))) {
        input.value = o[name];
        toast('Medida inválida');
        return;
      }
      backupState();
      o[name] = value;
      if(name==='font'){fitTextBox(o);renderProps();}
      renderDesign();
      renderLayers();
      Classic.sync();
      persist();
      if (counterNumber) showCounterHint(o);
      if (name === 'codeDisplay') {
        renderProps();
        props.querySelector('[data-prop="codeDisplay"]').focus({preventScroll: true});
      }
    };
  }

  if ($('copyObj')) $('copyObj').onclick = () => {
    backupState();
    const copy = {...clone(o), id: C.uid(), x: o.x + 1, y: o.y + 1};
    design.objects.push(copy);
    choose(copy.id);
    persist();
  };
  $('delObj').onclick = () => {
    backupState();
    design.objects = design.objects.filter(object => object.id !== o.id);
    selected = null;
    refresh();
  };
  for (const [id, direction] of [['upObj', 1], ['downObj', -1]]) {
    $(id).onclick = () => {
      const index = design.objects.indexOf(o);
      const target = index + direction;
      if (target < 0 || target >= design.objects.length) return;
      backupState();
      [design.objects[index], design.objects[target]] = [design.objects[target], design.objects[index]];
      refresh();
    };
  }
  if ($('qrLogo')) $('qrLogo').onchange = run(async event => {
    const image = await imageData(event.target.files[0]);
    backupState();
    o.logo = image;
    o.ecc = 'H';
    refresh();
  });
  if ($('removeLogo')) $('removeLogo').onclick = () => {
    backupState();
    o.logo = '';
    refresh();
  };
  if ($('verifyQR')) $('verifyQR').onclick = run(async () => {
    if (!('BarcodeDetector' in window)) throw Error('Este navegador no dispone de lector digital. Verifica con cámara externa.');
    const svg = C.art(o, row());
    const bitmap = await svgBitmap(svg, 600, 600);
    try {
      const detector = new BarcodeDetector({formats: ['qr_code']});
      const result = await detector.detect(bitmap);
      toast(result.some(code => code.rawValue === C.valueOf(o, row()))
        ? 'QR leído correctamente en pantalla' : 'No se pudo leer. Reduce el logo o usa mayor contraste.');
    } finally {
      bitmap.close();
    }
  });
}

function renderLayers() {
  const layers = $('layers');
  layers.replaceChildren();
  for (const o of [...design.objects].reverse()) {
    const layer = document.createElement('div');
    layer.className = 'layer' + (o.id === selected ? ' active' : '');
    const button = document.createElement('button');
    const description = o.type === 'image' ? 'imagen' : String(o.bind || C.valueOf(o, null) || 'figura').slice(0, 23);
    button.textContent = (o.locked ? '🔒 ' : '') + Classic.name(o) + ' · ' + description;
    button.setAttribute('aria-pressed', String(o.id===selected));
    button.onclick = () => choose(o.id);
    layer.append(button);
    layers.append(layer);
  }
}

function add(type, extra = {}) {
  if (type === 'counter') {
    const existing = design.objects.find(object => object.type === 'counter');
    if (existing) {
      choose(existing.id);
      $('props').querySelector('[data-prop="counterStart"]').focus();
      return;
    }
  }
  backupState();
  const o = {...C.defaultObject(type, design.w, design.h), ...extra};
  if (type === 'logo') {
    Object.assign(o, {w: Math.min(22, design.w - 2), h: Math.min(12, design.h - 2),
      bg: '#1555a6', color: '#ffffff', bold: true, align: 'center', font: 6});
  }
  if(['text','logo','counter'].includes(type)){Object.assign(o,fontFor(type));fitTextBox(o);}
  design.objects.push(o);
  choose(o.id);
  persist();
  if (type === 'counter') $('props').querySelector('[data-prop="counterStart"]').focus();
}
const canvas=$('canvas');canvas.onpointerdown=ev=>{let id=ev.target.dataset.id;if(!id){choose(null);return}ev.preventDefault();let o=design.objects.find(x=>x.id===id);if(!o)return;choose(id);if(o.locked)return;let r=canvas.getBoundingClientRect();drag={id,resize:ev.target.dataset.resize==='1',x:ev.clientX,y:ev.clientY,ox:o.x,oy:o.y,w:o.w,h:o.h,scaleX:design.w/r.width,scaleY:design.h/r.height};canvas.setPointerCapture(ev.pointerId)};canvas.onpointermove=ev=>{if(!drag)return;if(!drag.moved){if(Math.hypot(ev.clientX-drag.x,ev.clientY-drag.y)<2)return;backupState();drag.moved=true;}let o=design.objects.find(x=>x.id===drag.id),dx=(ev.clientX-drag.x)*drag.scaleX,dy=(ev.clientY-drag.y)*drag.scaleY,snap=n=>$('snap').checked?Math.round(n*2)/2:Math.round(n*10)/10;if(drag.resize){o.w=snap(Math.max(.5,Math.min(design.w-o.x,drag.w+dx)));o.h=snap(Math.max(.5,Math.min(design.h-o.y,drag.h+dy)));if(o.type==='qr'){o.w=o.h=Math.max(.5,Math.min(o.w,o.h))}}else{o.x=snap(Math.max(0,Math.min(design.w-o.w,drag.ox+dx)));o.y=snap(Math.max(0,Math.min(design.h-o.h,drag.oy+dy)))}renderDesign()};canvas.onpointerup=canvas.onpointercancel=()=>{if(drag){drag=null;renderProps();Classic.sync();persist()}};
function tab(id) {
  if(id!=='account'&&!LicenseGate.allowed())return;
  if (activeTab !== id) {cameraScanner.stop(); $('toast').hidden=true;}
  activeTab = id;
  document.body.dataset.page=id;
  document.body.classList.toggle('account-view', id === 'account');
  document.body.classList.toggle('classic-view', id === 'studio');
  document.querySelectorAll('.tab').forEach(section => section.hidden = section.id !== id);
  for (const button of $('nav').querySelectorAll('[data-tab]')) {
    const current = button.dataset.tab === id;
    button.classList.toggle('active', current);
    if (current) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  if (id === 'studio') {requestAnimationFrame(()=>{if(activeTab==='studio')refresh()});if(usingCloudTemplates()&&LabelCloud.user)loadCloudTemplates().catch(fail);}
  if (id === 'print') {
    syncRollDimensions();
    refreshPrintLookup();
  }
  if (id === 'data') listSourcesWhenSignedIn();
  if (id === 'scan') scanModule.open();
  const heading = $(id).querySelector('h1');
  heading.tabIndex = -1;
  heading.focus({preventScroll: true});
  $('nav').querySelector('[aria-current="page"]')?.scrollIntoView({block: 'nearest', inline: 'nearest'});
  $(id).scrollTop=0;
  Classic.onPage();
  if(id==='scan' && $('scanMode').value!=='camera') $('scanInput').focus({preventScroll:true});
  if(id==='home'){openPendingLabel();} if(id==='studio')openPendingLabel();
}
for (const button of document.querySelectorAll('[data-open]')) {
  button.onclick = () => button.dataset.open === 'account' ? (LabelCloud.user ? Classic.settings('user') : openAccount('login')) : tab(button.dataset.open);
}
$('nav').querySelectorAll('button').forEach(b=>b.onclick=()=>tab(b.dataset.tab));document.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>add(b.dataset.add));$('new').onclick=()=>Classic.newLabel();
$('sample').onclick=()=>Classic.openExample('coffee');
function orientationOf(w,h){return w===h?'square':w>h?'landscape':'portrait';}
function orientPair(w,h,orientation){return orientation==='landscape'?[Math.max(w,h),Math.min(w,h)]:orientation==='portrait'?[Math.min(w,h),Math.max(w,h)]:[w,h];}
function syncOrientationInput(select,w,h){$(select).value=orientationOf(+$(w).value,+$(h).value);}
function changeOrientationInputs(select,w,h){
  const a=+$(w).value,b=+$(h).value;
  if(a>0&&b>0){const [nw,nh]=orientPair(a,b,$(select).value);$(w).value=nw;$(h).value=nh;}
  syncOrientationInput(select,w,h);
}
// Keep contents upright. Preserve dimensions if they fit; otherwise scale the
// full group uniformly (including fonts), accounting for existing rotations.
function orientDesign(w,h){
  const oldW=design.w,oldH=design.h;
  if(oldW===w&&oldH===h)return false;
  let scaled=false;
  if(design.objects.length){
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
    for(const o of design.objects){
      const a=(o.angle||0)*Math.PI/180,c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a));
      const cx=o.x+o.w/2,cy=o.y+o.h/2,rx=Math.max(o.w,c*o.w+s*o.h)/2,ry=Math.max(o.h,s*o.w+c*o.h)/2;
      left=Math.min(left,cx-rx);right=Math.max(right,cx+rx);top=Math.min(top,cy-ry);bottom=Math.max(bottom,cy+ry);
    }
    const scale=Math.min(1,w/(right-left),h/(bottom-top));scaled=scale<.999999;
    const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
    const dx=clamp((w-oldW*scale)/2,-left*scale,w-right*scale);
    const dy=clamp((h-oldH*scale)/2,-top*scale,h-bottom*scale);
    for(const o of design.objects){o.x=o.x*scale+dx;o.y=o.y*scale+dy;o.w*=scale;o.h*=scale;o.font=Math.max(.5,o.font*scale);}
  }
  design.w=w;design.h=h;
  return scaled;
}
$('labelOrientation').onchange=()=>{
  const [w,h]=orientPair(design.w,design.h,$('labelOrientation').value);
  if(w===design.w&&h===design.h){$('labelOrientation').value=orientationOf(w,h);return;}
  backupState();const scaled=orientDesign(w,h);refresh();
  toast(scaled?'Orientación cambiada. Contenido ajustado; revisa la legibilidad de los códigos.':'Orientación cambiada. Contenido conservado.');
};
$('undo').onclick=undo;$('redo').onclick=redo;for(let [id,k] of [['dw','w'],['dh','h'],['dbg','bg']])$(id).onchange=()=>{let v=k==='bg'?$(id).value:Number($(id).value);if(k!=='bg'&&(!Number.isFinite(v)||v<5||v>500)){toast('Medida entre 5 y 500 mm');refresh();return}backupState();design[k]=v;refresh()};new ResizeObserver(()=>{if(activeTab==='studio'&&!drag)renderDesign()}).observe(document.querySelector('.drawing-scroll'));
function download(name,content,mime){let b=content instanceof Blob?content:new Blob([content],{type:mime});let u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000)}async function svgBitmap(svg,w,h){let blob=new Blob([svg.replace(/<svg([^>]+)>/,'<svg$1>')],{type:'image/svg+xml'}),im=new Image(),url=URL.createObjectURL(blob);try{await new Promise((res,rej)=>{im.onload=res;im.onerror=()=>rej(Error('No se pudo renderizar SVG'));im.src=url});let c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(im,0,0,w,h);return await createImageBitmap(c)}finally{URL.revokeObjectURL(url)}}async function imageData(f){if(!f||!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>10*1024*1024)throw Error('Imagen PNG, JPG o WebP de hasta 10 MB');let b=await createImageBitmap(f),canvas=document.createElement('canvas'),sc=Math.min(1,700/Math.max(b.width,b.height));canvas.width=Math.max(1,Math.round(b.width*sc));canvas.height=Math.max(1,Math.round(b.height*sc));canvas.getContext('2d').drawImage(b,0,0,canvas.width,canvas.height);b.close();return canvas.toDataURL('image/png')}
$('addImage').onclick=()=>$('imageFile').click();$('imageFile').onchange=run(async ev=>{add('image',{value:await imageData(ev.target.files[0]),w:Math.min(25,design.w-2),h:Math.min(20,design.h-2)});ev.target.value=''});$('exportSVG').onclick=run(()=>download('etiqueta.svg',C.labelSVG(design,row()),'image/svg+xml'));$('exportPNG').onclick=run(async()=>{let w=Math.round(design.w*300/25.4),h=Math.round(design.h*300/25.4),b=await svgBitmap(C.labelSVG(design,row()),w,h),cv=document.createElement('canvas');cv.width=w;cv.height=h;cv.getContext('2d').drawImage(b,0,0);b.close();download('etiqueta-300dpi.png',await new Promise(r=>cv.toBlob(r,'image/png')),'image/png')});$('exportDesign').onclick=$('downloadFormat').onclick=run(()=>exportFormat(activeFormat?.name || importedName || 'Mi etiqueta',formatSnapshot(),true));
$('importDesign').onclick=$('openFormatFile').onclick=$('homeOpenFormat').onclick=()=>$('designFile').click();
$('designFile').onchange=run(async ev=>{const file=ev.target.files[0];ev.target.value='';if(file)await openLabelFile(file);});
let cloudTemplates = [], activeFormat=null, importedName='', pendingLabelFile=null, openingLabelFile=false;
async function openLabelFile(file){
  if(openingLabelFile)throw Error('Ya se está abriendo un formato.');
  if(activeTab==='account'){pendingLabelFile=file;accountStatus('Archivo listo para abrir: '+file.name+'. Ingresa o continúa en modo local.');return;}
  openingLabelFile=true;
  try{
    const raw=await LabelFormat.decode(file);
    const checked=C.validateDesign(raw.kind==='ASLabel360-format'?raw.design:raw);
    const name=String((raw.kind==='ASLabel360-format'&&raw.name)||file.name?.replace(/(?:\.label360)?\.(asl360|json|label360|txt|bin)$/i,'')||'Mi etiqueta').slice(0,160);
    if(!await Classic.confirm('¿Abrir «'+name+'»? Se reemplazará el diseño actual del editor. Los formatos guardados no se modificarán.'))return;
    setDesign(checked);importedName=name;renderFormatStatus();tab('studio');persistDraft();toast('Formato abierto · '+name);
  }finally{openingLabelFile=false;}
}
function openPendingLabel(){if(!pendingLabelFile||activeTab==='account')return;const file=pendingLabelFile;pendingLabelFile=null;openLabelFile(file).catch(fail);}
const dropTargets=[$('formatDrop'),$('homeFormatDrop')];
for(const target of dropTargets){target.addEventListener('dragover',ev=>{if(ev.dataTransfer.types.includes('Files')){ev.preventDefault();ev.dataTransfer.dropEffect='copy';target.classList.add('drag-ready');}});target.addEventListener('dragleave',()=>target.classList.remove('drag-ready'));target.addEventListener('drop',run(async ev=>{ev.preventDefault();target.classList.remove('drag-ready');const files=ev.dataTransfer.files;if(files.length!==1)throw Error('Selecciona un solo archivo de etiqueta.');await openLabelFile(files[0]);}));}
// PWA file association is available only after installation in a compatible browser.
if('launchQueue' in window && typeof window.launchQueue.setConsumer==='function')window.launchQueue.setConsumer(async params=>{try{if(!params.files?.length)return;if(params.files.length!==1)throw Error('Abre un archivo de etiqueta a la vez.');await openLabelFile(await params.files[0].getFile());}catch(error){fail(error);}});
const usingCloudTemplates = () => $('templateMode').value === 'cloud';
function currentPrintFormat(){syncRollDimensions();return {preset:$('paperPreset').value,...paper(),orientation:orientationOf(+$('p_pw').value,+$('p_ph').value),startAt:Number($('startAt').value),printer:clone(printerProfile)};}
function formatSnapshot(){const snapshot=clone(design);snapshot.printFormat=currentPrintFormat();return C.validateDesign(snapshot);}
function restorePrintFormat(f){printerProfile=normalizePrinter(f?.printer);showPrinterSummary();if(!f||!['A4','Carta','Rollo','Custom'].includes(f.preset))return;$('paperPreset').value=f.preset;$('paperPreset').onchange();for(const [k] of pf){const v=f[k];if(typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=100000)$('p_'+k).value=v;}if(Number.isSafeInteger(f.startAt)&&f.startAt>0)$('startAt').value=f.startAt;syncRollDimensions();}
async function exportFormat(name,snapshot,chooseLocation=false){
  const filename=(name.replace(/[^\p{L}\p{N}_. -]/gu,'_').trim()||'etiqueta').replace(/\.+$/,'').slice(0,100)+'.asl360';
  let handle=null;
  if(chooseLocation&&typeof window.showSaveFilePicker==='function'){
    try{handle=await window.showSaveFilePicker({suggestedName:filename,types:[{description:'Diseño AS Label360',accept:{'application/x-aslabel360':['.asl360']}}],excludeAcceptAllOption:true});}
    catch(error){if(error.name==='AbortError')return false;if(!['SecurityError','NotAllowedError','TypeError','NotSupportedError'].includes(error.name))throw error;}
  }
  const blob=await LabelFormat.encode({kind:'ASLabel360-format',version:1,name,design:snapshot});
  if(handle){const writer=await handle.createWritable();try{await writer.write(blob);await writer.close();}catch(error){await writer.abort().catch(()=>{});throw error;}toast('Archivo guardado: '+handle.name);}
  else{download(filename,blob,'application/x-aslabel360');if(chooseLocation)toast('Descarga solicitada: '+filename+'. Para editar, usa Abrir archivo de formato.');}
  return true;
}
function renderFormatStatus(){const name=activeFormat?.name||importedName;$('formatTitle').textContent=name||'Formato sin nombre';$('formatStatus').textContent=activeFormat?('Ubicación: '+(activeFormat.cloud?'Supabase':'Este navegador')+' · Guardar actualiza el formato.'): (importedName?'Archivo abierto · Guarda en Mis formatos para reutilizarlo.':'Guarda el formato con nombre para reutilizarlo.');}
$('homeNew').onclick=()=>Classic.newLabel();
function refreshTemplates() {
  const picker = $('templates');const selected=picker.value;
  const list = usingCloudTemplates() ? cloudTemplates : templates;
  picker.replaceChildren(new Option('Selecciona...', ''), ...list.map(template => new Option(template.name, template.id)));
  if (list.some(template => template.id === selected)) picker.value = selected;
}
async function loadCloudTemplates(){const owner=LabelCloud.user?.id;if(!owner)throw Error('Inicia sesión para consultar formatos en Supabase.');const list=await LabelCloud.list('disenos',{is_template:true},1000);if(LabelCloud.user?.id!==owner)return;cloudTemplates=list;refreshTemplates();}
$('templateMode').onchange=run(async()=>{refreshTemplates();if(usingCloudTemplates())await loadCloudTemplates();});
async function saveFormat(asNew=false){
  const cloud=usingCloudTemplates();const owner=LabelCloud.user?.id;
  if(cloud&&!owner)throw Error('Inicia sesión para guardar en Supabase.');
  const updating=!asNew&&activeFormat&&activeFormat.cloud===cloud&&(!cloud||activeFormat.owner===owner);
  const name=updating?activeFormat.name:(await Classic.ask('Guardar formato',cloud?'Ubicación de destino · Supabase':'Ubicación de destino · Este navegador','Nombre del formato',importedName||activeFormat?.name||'Mi etiqueta','Guardar'))?.trim();
  if(!name)return;if(name.length>160)throw Error('El nombre admite hasta 160 caracteres.');
  const snapshot=formatSnapshot();const button=asNew?$('saveTemplateAs'):$('saveTemplate');
  await busy(button,async()=>{let record;
    if(cloud){const id=updating?activeFormat.id:null;({record}=await LabelCloud.request('disenos',{method:id?'PATCH':'POST',...(id?{params:{id}}:{}),body:{name,is_template:true,design:snapshot}}));if(LabelCloud.user?.id!==owner)throw Error('La sesión cambió.');cloudTemplates=[record,...cloudTemplates.filter(t=>t.id!==record.id)];}
    else{record={id:updating?activeFormat.id:C.uid(),name,design:snapshot};const next=[record,...templates.filter(t=>t.id!==record.id)];if(!store('templates',next))throw Error('No se pudo guardar en el navegador. Usa Descargar formato editable.');templates=next;}
    activeFormat={id:record.id,name,cloud,owner};importedName='';design.printFormat=snapshot.printFormat;persist();refreshTemplates();$('templates').value=record.id;renderFormatStatus();
    if($('downloadOnSave').checked)await exportFormat(name,snapshot);
    Classic.refreshViews();toast('Formato '+(updating?'actualizado':'guardado')+($('downloadOnSave').checked?' · archivo preparado':'')+'.');
  });
}
$('saveTemplate').onclick=run(()=>saveFormat());$('saveTemplateAs').onclick=run(()=>saveFormat(true));
$('loadTemplate').onclick=run(async()=>{const id=$('templates').value,cloud=usingCloudTemplates(),owner=LabelCloud.user?.id;if(!id)throw Error('Selecciona un formato.');await busy($('loadTemplate'),async()=>{const record=cloud?(await LabelCloud.request('disenos',{params:{id}})).record:templates.find(t=>t.id===id);if(!record)throw Error('Formato no encontrado.');if(cloud&&(LabelCloud.user?.id!==owner||!usingCloudTemplates()||$('templates').value!==id))return;setDesign(record.design);importedName='';activeFormat={id,name:record.name,cloud,owner};renderFormatStatus();toast('Formato abierto: '+record.name);});});
$('deleteTemplate').onclick=run(async()=>{const id=$('templates').value,cloud=usingCloudTemplates();if(!id||!await Classic.confirm('¿Eliminar este formato guardado? Los archivos descargados no se borran.'))return;if(cloud){await busy($('deleteTemplate'),async()=>{await LabelCloud.request('disenos',{method:'DELETE',params:{id}});cloudTemplates=cloudTemplates.filter(t=>t.id!==id);});}else{const next=templates.filter(t=>t.id!==id);if(!store('templates',next))return;templates=next;}if(activeFormat?.id===id&&activeFormat.cloud===cloud){activeFormat=null;renderFormatStatus();persist();}refreshTemplates();});

async function busy(button, task) {
  if (button.disabled) return;
  button.disabled = true;
  try {
    return await task();
  } finally {
    button.disabled = false;
  }
}

function table(headers,rows){return `<table><thead><tr>${headers.map(x=>`<th>${e(x)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map(x=>`<td>${e(x)}</td>`).join('')+'</tr>').join('')}</tbody></table>`}
let fileCatalog = null;
let datasetIndex = 0;
let sourceLoad = null;
let sourceTrigger = null;
const sourceDialog = $('sourceDialog');

for (const trigger of document.querySelectorAll('[data-source-panel]')) {
  trigger.onclick = () => {
    cameraScanner.stop();
    sourceTrigger = trigger;
    $('sourceDialogBody').append($('sourceWorkspace'));
    $('closeSourceDialog').textContent = ({studio:'Volver al editor',print:'Volver a impresión'})[activeTab] || 'Cerrar';
    sourceDialog.scrollTop = 0;
    sourceDialog.showModal();
    listSourcesWhenSignedIn();
  };
}
$('closeSourceDialog').onclick = () => sourceDialog.close();
sourceDialog.addEventListener('close', () => {
  $('data').append($('sourceWorkspace'));
  if(activeTab==='studio')refresh();
  if (sourceTrigger?.closest('.tab')?.id === activeTab) sourceTrigger.focus({preventScroll: true});
});

function displayCount(value) {
  return value.toLocaleString('es-CL');
}

function setData(records, origin = null) {
  if (!Array.isArray(records) || records.some(record => !record || typeof record !== 'object' || Array.isArray(record))) {
    throw Error('La fuente debe contener una lista de registros con columnas.');
  }
  const fields = new Set();
  const next = records.slice(0, LabelSources.maxRows);
  for (const record of next) {
    for (const field of Object.keys(record)) fields.add(field);
  }
  data = next;
  dataColumns = [...fields];
  dataOrigin = origin;
  rowIndex = 0;
  $('searchData').value = '';
  refreshData();
}

function refreshData() {
  const firstColumn = columns()[0];
  const origin = [dataOrigin?.name, dataOrigin?.dataset].filter(Boolean).join(' · ');
  const suffix = dataOrigin?.limited ? ' · límite de 50.000 registros' : '';
  const recordCount = `${displayCount(data.length)} ${data.length === 1 ? 'registro' : 'registros'}`;
  const description = origin ? `${origin} · ${recordCount}${suffix}` : 'Sin base cargada';
  $('dataInfo').textContent = description + (origin ? ` · ${columns().length} columnas` : '');
  $('studioDataInfo').textContent = description;
  $('printSource').options[0].textContent = origin ? `Base cargada · ${origin.slice(0, 75)}` : 'Base de datos cargada';
  $('rowPicker').innerHTML = data.length
    ? data.map((record, index) => `<option value="${index}">${index + 1} · ${e(String(record[firstColumn] ?? '').slice(0, 45))}</option>`).join('')
    : '<option value="0">Sin datos</option>';
  $('rowPicker').disabled = !data.length;
  setActiveRow(rowIndex);
  $('keepData').disabled = !data.length;
  $('keepCloudData').disabled = !data.length;
  $('clearData').disabled = !dataOrigin && !data.length;
  renderDataTable();
  if (activeTab === 'print') {
    lookup.page = 0;
    refreshPrintLookup();
  }
}

function setActiveRow(index) {
  rowIndex = Math.max(0, Math.min(data.length - 1, index));
  $('rowPicker').value = rowIndex;
  $('prevRow').disabled = rowIndex === 0;
  $('nextRow').disabled = rowIndex >= data.length - 1;
  if (activeTab === 'studio') refresh();
  if (activeTab === 'print') previewPrint(previewPage);
  Classic.activeRow();
}

function renderDataTable() {
  const query = normalizeTerm($('searchData').value);
  const fields = columns();
  const filtered = query ? data.filter(record => Object.values(record).some(value => normalizeTerm(value).includes(query))) : data;
  const visibleFields = fields.slice(0, 40);
  const shown=filtered.slice(0,200);
  const note = filtered.length > 200 || fields.length > 40 ? ' · Vista de hasta 200 filas y 40 columnas' : '';
  const target=$('dataTable');
  if(!fields.length){
    target.innerHTML='<div class="guide"><svg class="ico" aria-hidden="true"><use href="#ic-table"/></svg><div><strong>Selecciona el origen de los registros</strong><p>Abre un archivo, usa una conexión en línea o prueba la tabla con datos de ejemplo.</p></div></div>';
  } else {
    const indices=new Map();
    if(query) {
      const visible=new Set(shown);
      for(let i=0;i<data.length&&indices.size<visible.size;i++){
        if(visible.has(data[i]))indices.set(data[i],i);
      }
    }
    const body = shown.map((record,i)=>{
      const index=query?indices.get(record):i;
      const cells=visibleFields.map(field=>{
        const value=Object.hasOwn(record,field)?record[field]:'';
        return '<td title="'+e(value)+'">'+e(value)+'</td>';
      }).join('');
      return `<tr data-record="${index}"><td><button type="button" aria-label="Activar registro ${index+1}">${index+1}</button></td>${cells}</tr>`;
    }).join('');
    target.innerHTML='<table><thead><tr><th>N.º</th>'+visibleFields.map(field=>'<th>'+e(field)+'</th>').join('')+
      '</tr></thead><tbody>'+body+'</tbody></table><p>'+displayCount(filtered.length)+' coincidencias'+note+'.</p>';
  }
  Classic.activeRow();
}
$('dataTable').onclick=ev=>{
  const item=ev.target.closest('tr[data-record]');
  if(item)setActiveRow(Number(item.dataset.record));
};

function sourceStatus(message, error = false) {
  const status = $('sourceStatus');
  status.hidden = !message;
  status.className = error ? 'danger' : 'muted';
  status.textContent = message;
}

function showFileCatalog(catalog, index = 0) {
  if (fileCatalog !== catalog) fileCatalog?.close?.();
  fileCatalog = catalog;
  datasetIndex = index;
  const names = catalog?.names ?? [];
  const picker = $('sheetPicker');
  $('datasetField').hidden = !names.length;
  $('datasetLabel').textContent = catalog?.selector || 'Hoja o tabla';
  picker.replaceChildren(...names.map((name, i) => new Option(name, String(i))));
  picker.value = String(index);
}

function cancelSourceLoad() {
  sourceLoad?.abort();
  sourceLoad = null;
}

async function loadSource(read) {
  cancelSourceLoad();
  const controller = new AbortController();
  sourceLoad = controller;
  let catalog;
  sourceStatus('Cargando registros…');
  try {
    const result = await read(controller.signal);
    catalog = result.catalog;
    if (controller.signal.aborted) return;
    const origin = {...result.origin, limited: result.rows.length > LabelSources.maxRows};
    setData(result.rows, origin);
    showFileCatalog(catalog ?? null);
    catalog = null;
    sourceStatus(data.length ? 'Registros disponibles para vincular e imprimir.' : 'La fuente no devolvió registros.');
  } catch (error) {
    if (!controller.signal.aborted) sourceStatus(error.message, true);
  } finally {
    catalog?.close?.();
    if (sourceLoad === controller) sourceLoad = null;
  }
}

$('chooseDataFile').onclick = () => $('dataFile').click();
$('dataFile').onchange = event => {
  const file = event.target.files[0];
  if (!file) return;
  event.target.value = '';
  return loadSource(async signal => {
    const catalog = await LabelSources.local(file);
    try {
      signal.throwIfAborted();
      return {
        rows: catalog.read(0), catalog,
        origin: {name: file.name, dataset: catalog.names[0], kind: catalog.type.toLowerCase() === 'excel' ? 'xlsx' : catalog.type.toLowerCase()}
      };
    } catch (error) {
      catalog.close?.();
      throw error;
    }
  });
};
$('sheetPicker').onchange = event => {
  const index = Number(event.target.value);
  cancelSourceLoad();
  try {
    const records = fileCatalog.read(index);
    setData(records, {...dataOrigin, dataset: fileCatalog.names[index], limited: records.length > LabelSources.maxRows});
    datasetIndex = index;
    sourceStatus(data.length ? 'Registros disponibles para vincular e imprimir.' : 'La selección está vacía.');
  } catch (error) {
    event.target.value = String(datasetIndex);
    sourceStatus(error.message, true);
  }
};

function saveDataSnapshot() {
  return store('data', {rows: data, origin: dataOrigin});
}
$('keepData').onclick = () => {
  if (saveDataSnapshot()) sourceStatus('Copia guardada en este navegador.');
  else sourceStatus('El navegador no pudo guardar la copia local.', true);
};
$('clearData').onclick = async () => {
  if (!await Classic.confirm('¿Quitar la base de datos y su copia local?')) return;
  cancelSourceLoad();
  showFileCatalog(null);
  setData([]);
  saveDataSnapshot();
  sourceStatus('');
};
$('searchData').oninput = renderDataTable;
$('rowPicker').onchange = () => setActiveRow(Number($('rowPicker').value));
$('prevRow').onclick = () => setActiveRow(rowIndex - 1);
$('nextRow').onclick = () => setActiveRow(rowIndex + 1);

function publicKey(value) {
  if (value.startsWith('sb_secret_')) throw Error('Usa la clave pública de Supabase.');
  if (value.split('.').length === 3) {
    try {
      const payload = JSON.parse(atob(value.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      if (payload.role && payload.role !== 'anon') throw Error('Clave pública requerida');
    } catch {
      throw Error('Usa una clave pública anon o publishable válida.');
    }
  }
  return value;
}

let cloudDatasets = [];
let cloudDatasetOwner = null;
let pendingSourceCopy = null;

function drawCloudDatasets() {
  const picker = $('cloudDataset');
  const selected = picker.value;
  picker.replaceChildren(new Option('Catálogo de productos', ''), ...cloudDatasets.map(source =>
    new Option(source.name + ' · ' + displayCount(source.row_count) + ' registros', source.id)));
  if (cloudDatasets.some(source => source.id === selected)) picker.value = selected;
}

async function loadCloudDatasets() {
  const owner = LabelCloud.user?.id;
  const sources = await LabelCloud.list('fuentes', {}, 1000);
  if (owner !== LabelCloud.user?.id) return;
  cloudDatasetOwner = owner;
  cloudDatasets = sources;
  drawCloudDatasets();
}

function listSourcesWhenSignedIn() {
  if (activeTab !== 'data' && !sourceDialog.open) return;
  if (!LabelCloud.user || $('dataSource').value !== 'labelas360' || cloudDatasetOwner === LabelCloud.user.id) return;
  loadCloudDatasets().catch(error => sourceStatus(error.message, true));
}

$('cloudDatasetsReload').onclick = () => busy($('cloudDatasetsReload'), async () => {
  try {
    await loadCloudDatasets();
    sourceStatus(cloudDatasets.length ? 'Bases de Supabase actualizadas.' : 'Puedes guardar tu primera base en Supabase desde Registros cargados.');
  } catch (error) {
    sourceStatus(error.message, true);
  }
});
$('keepCloudData').onclick = () => busy($('keepCloudData'), async () => {
  try {
    if (!LabelCloud.user) throw Error('Inicia sesión para guardar una base en Supabase.');
    if (!data.length) throw Error('Carga registros antes de guardarlos.');
    const records = data;
    let next = pendingSourceCopy;
    if (next?.records !== records) {
      const suggested = [dataOrigin?.name, dataOrigin?.dataset].filter(Boolean).join(' · ').slice(0, 160);
      const name = (await Classic.ask('Guardar en Supabase','Se enviarán los registros de la base activa.','Nombre de la nueva base',suggested||'Mi base de productos','Guardar'))?.trim();
      if (!name) return;
      const body = {expected_revision: 0, records};
      if (new TextEncoder().encode(JSON.stringify(body)).length > 4 * 1024 * 1024) {
        throw Error('Esta base supera 4 MiB. Carga una hoja más pequeña o divide el archivo.');
      }
      sourceStatus('Creando la base en Supabase…');
      const {record} = await LabelCloud.request('fuentes', {method: 'POST', body: {
        name, kind: dataOrigin?.kind || 'manual'
      }});
      next = {records, body, source: record, owner: LabelCloud.user.id};
      pendingSourceCopy = next;
    }
    sourceStatus('Guardando los registros…');
    let uploaded;
    try {
      ({record: uploaded} = await LabelCloud.request('registros', {
        method: 'POST', params: {source_id: next.source.id}, body: next.body
      }));
    } catch (error) {
      if (error.status !== 409) throw error;
      const {record} = await LabelCloud.request('fuentes', {params: {id: next.source.id}});
      const remote = await LabelCloud.list('registros', {source_id: record.id}, records.length + 1);
      if (!sameSourceRecords(records, remote)) throw error;
      uploaded = record;
    }
    pendingSourceCopy = null;
    cloudDatasets = [uploaded, ...cloudDatasets.filter(source => source.id !== uploaded.id)];
    drawCloudDatasets();
    if (data === records) $('cloudDataset').value = uploaded.id;
    sourceStatus('Base guardada en Supabase · ' + uploaded.name + ' · ' + displayCount(uploaded.row_count) + ' registros.');
  } catch (error) {
    sourceStatus(error.message + (pendingSourceCopy?.records === data
      ? ' Pulsa Guardar base en Supabase para reintentar en la misma base.' : ''), true);
  }
});

function sameSourceRecords(left, right) {
  if (left.length !== right.length) return false;
  const canon = (value) => {
    if (Array.isArray(value)) return value.map(canon);
    if (value && typeof value === 'object') return Object.fromEntries(
      Object.keys(value).sort().map(key => [key, canon(value[key])]));
    return value;
  };
  return left.every((record, index) => JSON.stringify(canon(record)) === JSON.stringify(canon(right[index])));
}

function updateSourceOptions() {
  const type = $('dataSource').value;
  const edge = type === 'labelas360';
  $('cloudSourceFields').hidden = !edge;
  $('sourceUrlField').hidden = edge;
  $('sourceUrl').required = !edge;
  $('restFields').hidden = type !== 'rest';
  $('supabaseFields').hidden = type !== 'supabase';
  $('sourceUrl').placeholder = {
    rest: 'https://ejemplo.cl/api/productos', csv: 'https://ejemplo.cl/productos.csv', supabase: 'https://proyecto.supabase.co'
  }[type] || '';
  $('onlineHint').textContent = edge
    ? (LabelCloud.user ? 'Consulta directa a la función labelas360.' : 'Inicia sesión para consultar este proyecto.')
    : type === 'supabase' ? 'Lectura según los permisos del proyecto ingresado.'
    : 'Usa una URL HTTPS cuyo servidor permita el acceso desde la web (CORS).';
  if (edge) listSourcesWhenSignedIn();
}

$('dataSource').onchange = updateSourceOptions;
$('onlineSource').onsubmit = event => {
  event.preventDefault();
  return loadSource(async signal => {
    const type = $('dataSource').value;
    if (type === 'labelas360') {
      const sourceId = $('cloudDataset').value;
      const rows = sourceId
        ? await LabelCloud.list('registros', {source_id: sourceId}, LabelSources.maxRows + 1, signal)
        : await LabelCloud.list('productos', {}, LabelSources.maxRows + 1, signal);
      const source = cloudDatasets.find(item => item.id === sourceId);
      return {rows, origin: {name: 'Supabase · ' + (source?.name || 'Catálogo de productos'),
        kind: 'supabase', cloudOwner: LabelCloud.user.id}};
    }
    const url = LabelSources.sourceURL($('sourceUrl').value);
    const settings = {type, url};
    let name = (type === 'csv' ? 'CSV/TSV' : 'API REST') + ' · ' + url.host;
    if (type === 'rest') settings.token = $('sourceToken').value.trim();
    if (type === 'supabase') {
      const table = $('sourceTable').value.trim();
      const ownSession = false;
      if (url.origin === LabelCloud.origin) throw Error('Usa la fuente ASLabel360 para consultar el sistema mediante su servicio integrado.');
      if (ownSession && url.origin !== LabelCloud.origin) throw Error('La sesión corresponde al proyecto AS Label360.');
      const apiKey = publicKey($('sourceKey').value.trim() || (ownSession ? LabelCloud.key : ''));
      if (!table || !apiKey) throw Error('Ingresa el nombre de la tabla o vista y la clave pública.');
      settings.table = table;
      settings.publicKey = apiKey;
      if (ownSession) {
        settings.token = await LabelCloud.token();
        signal.throwIfAborted();
      } else if (apiKey.split('.').length === 3) settings.token = apiKey;
      name = 'Supabase · ' + table;
    }
    const rows = await LabelSources.online(settings, signal);
    return {rows, origin: {name, kind: type, ...(settings.token && $('sourceAuth').checked && type === 'supabase'
      ? {cloudOwner: LabelCloud.user.id} : {})}};
  });
};
const lookup = {source: null, exact: false, page: 0, matches: [], picked: null};
const resultsPerPage = 8;
const normalizeTerm = value => String(value ?? '').normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const recordHasCode = (record, code) => Object.values(record).some(value => normalizeTerm(value) === code);

function lookupSource() {
  return 'data';
}

function showPrintResults() {
  const from = lookup.page * resultsPerPage;
  const to = Math.min(from + resultsPerPage, lookup.matches.length);
  $('printMatches').innerHTML = lookup.matches.slice(from, to).map((row, index) => {
    const fields = Object.entries(row).filter(([, value]) => value != null && String(value).trim());
    const key = field => normalizeTerm(field[0]).replace(/[^a-z0-9]/g, '');
    const name = fields.find(field => /^(nombre|nombreproducto|producto|name|product|descripcion|description|articulo)$/.test(key(field)));
    const code = fields.find(field => /^(sku|id|cod|codigo|codigobarras|codigodebarras|barcode|ean|ean13|upc|referencia|qr)$/.test(key(field)));
    const main = name ?? code ?? fields[0];
    const title = main ? String(main[1]).slice(0, 120) : 'Registro sin nombre';
    const details = [...new Set([code, ...fields])].filter(field => field && field !== main)
      .slice(0, 2).map(([field, value]) => field + ' ' + String(value).slice(0, 90)).join(' · ');
    const selected = row === lookup.picked && $('printMode').value === 'picked';
    return `<li><button type="button" class="lookup-record" data-result="${from + index}" aria-pressed="${selected}"><span><strong>${e(title)}</strong>${details ? '<small>' + e(details) + '</small>' : ''}</span><span class="lookup-action">${selected ? 'Elegido' : 'Elegir'}</span></button></li>`;
  }).join('');

  const status = data.length ? 'Sin coincidencias.' : 'Importa un archivo o consulta una fuente en Datos variables.';
  const count = lookup.matches.length;
  $('printMatchStatus').textContent = count ? count.toLocaleString('es-CL') + (count === 1 ? ' registro' : ' registros') : status;
  $('printUseMatches').disabled = !count;
  $('printResultPages').hidden = count <= resultsPerPage;
  $('printResultRange').textContent = `${from + 1}–${to} de ${count}`;
  $('printPrevResults').disabled = from === 0;
  $('printNextResults').disabled = to >= count;
}

const maxPrintLabels = 2000;
const hasMultipleRecords = mode =>
  (mode === 'all' && data.length > 1) || (mode === 'filtered' && lookup.matches.length > 1);
const printCounter = () => design.objects.find(object => object.type === 'counter');

function updatePrintMode() {
  const mode = $('printMode').value;
  const quantity = $('quantityColumn');
  const previous = quantity.value;
  const counter = printCounter();
  const autoCount = counter && !hasMultipleRecords(mode);
  let records = [];
  if (mode === 'all') records = data;
  if (mode === 'picked' || mode === 'filtered') records = data;
  const fields = records.length ? columns() : [];
  quantity.replaceChildren(new Option('Cantidad fija', ''));
  for (const field of fields) quantity.add(new Option(field, field));
  if (fields.includes(previous)) quantity.value = previous;
  quantity.disabled = !fields.length || Boolean(autoCount);
  updateCopyInput();
  $('serialOptions').hidden = mode !== 'seq';

  const tip = $('counterPrintInfo');
  tip.hidden = !counter;
  if (counter) {
    const {counterStart: start, counterEnd: end} = counter;
    tip.textContent = autoCount
      ? `Contador de ${start} a ${end}. El rango determina la cantidad de etiquetas.`
      : `Contador de ${start} a ${end}. Ajusta las copias para que el total coincida con el rango.`;
  }
  previewPrint();
}

function updateCopyInput() {
  const mode = $('printMode').value;
  const quantity = $('quantityColumn');
  const counter = printCounter();
  const autoCount = counter && !hasMultipleRecords(mode);
  const copies = $('copies');
  copies.dataset.fixed ??= copies.value;
  copies.disabled = Boolean(autoCount) || (!quantity.disabled && Boolean(quantity.value));
  if (!autoCount) {
    copies.value = copies.dataset.fixed;
    return;
  }
  try {
    copies.value = C.counterRange(counter).count;
  } catch {
    copies.value = '';
  }
}

function refreshPrintLookup() {
  const source = lookupSource();
  $('printSource').value = source;
  const records = data;
  const query = normalizeTerm($('printSearch').value);
  if (!query) {
    lookup.matches = records;
  } else if (lookup.exact) {
    lookup.matches = records.filter(row => recordHasCode(row, query));
  } else {
    const words = query.split(/\s+/);
    lookup.matches = records.filter(row => {
      const values = normalizeTerm(Object.values(row).join(' '));
      return words.every(word => values.includes(word));
    });
  }
  if (!lookup.matches.includes(lookup.picked)) lookup.picked = null;
  const lastPage = Math.max(0, Math.ceil(lookup.matches.length / resultsPerPage) - 1);
  lookup.page = Math.min(lookup.page, lastPage);
  showPrintResults();
  updatePrintMode();
}

function applyPrintQuery(exact) {
  lookup.exact = exact;
  lookup.page = 0;
  lookup.picked = null;
  $('printMode').value = $('printSearch').value.trim() ? 'filtered' : 'single';
  refreshPrintLookup();
}

function applyPrintCode(text, exactOnly) {
  $('printSearch').value = text.trim();
  const code = normalizeTerm($('printSearch').value);
  applyPrintQuery(exactOnly || (!!code && data.some(row => recordHasCode(row, code))));
}

$('printSearch').oninput = () => applyPrintQuery(false);
$('printSearch').onkeydown = event => {
  if (event.key !== 'Enter' || event.isComposing) return;
  event.preventDefault();
  applyPrintCode(event.currentTarget.value, false);
};
$('printSource').onchange = event => {
  lookup.source = event.currentTarget.value;
  applyPrintQuery(lookup.exact);
};
$('printScan').onclick = run(() => cameraScanner.toggle($('printScan'), $('printScanVideo'), code => {
  applyPrintCode(code, true);
  toast(lookup.matches.length ? 'Código leído' : 'Código leído. Sin registros asociados.');
}, fail));
$('printMatches').onclick = event => {
  const button = event.target.closest('[data-result]');
  if (!button) return;
  lookup.picked = lookup.matches[Number(button.dataset.result)];
  $('printMode').value = 'picked';
  showPrintResults();
  $('printMatches').querySelector('[aria-pressed="true"]')?.focus({preventScroll: true});
  updatePrintMode();
};
$('printUseMatches').onclick = () => {
  lookup.picked = null;
  $('printMode').value = 'filtered';
  showPrintResults();
  updatePrintMode();
};
$('printPrevResults').onclick = () => {
  lookup.page--;
  showPrintResults();
};
$('printNextResults').onclick = () => {
  lookup.page++;
  showPrintResults();
};
$('printMode').onchange = () => {
  showPrintResults();
  updatePrintMode();
};

// Standalone scanner: camera, keyboard-wedge USB/Bluetooth and manual entry.
const scanModule = (() => {
  let last = null, history = [], devicesRequest = 0;
  const prefs = get('scanPrefs', {}) || {};
  const mode = $('scanMode'), device = $('scanDevice'), continuous = $('scanContinuous');
  const input = $('scanInput'), format = $('scanFormat');
  const messages = {
    camera: 'Activa la cámara y centra el código en la imagen. Puedes escribir un código también.',
    usb: 'Conecta un lector USB configurado como teclado HID con sufijo Enter. Selecciona el campo y escanea.',
    bluetooth: 'Empareja el lector Bluetooth en los ajustes del dispositivo, en modo teclado HID con sufijo Enter. Selecciona el campo y escanea.',
    manual: 'Escribe o pega el código y presiona Enter o Leer código.'
  };
  mode.value = Object.hasOwn(messages, prefs.mode) ? prefs.mode : 'camera';
  continuous.checked = prefs.continuous !== false;
  function savePrefs() { store('scanPrefs', {mode:mode.value, device:prefs.device || '', continuous:continuous.checked}); }
  function status(text) { $('scanStatus').textContent = text; }
  async function listCameras() {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    const token = ++devicesRequest;
    try {
      const cameras = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput' && d.deviceId);
      if (token !== devicesRequest) return;
      device.replaceChildren(new Option('Automática (preferir trasera)', ''));
      cameras.forEach((d,i) => device.add(new Option(d.label || 'Cámara '+(i+1), d.deviceId)));
      device.value = cameras.some(d=>d.deviceId===prefs.device) ? prefs.device : '';
    } catch { /* Camera permissions may hide device names. */ }
  }
  function updateMode() {
    cameraScanner.stop();
    $('scanCameraControls').hidden = mode.value !== 'camera';
    $('scanInstructions').textContent = messages[mode.value];
    if (mode.value === 'camera') listCameras();
    if (activeTab === 'scan' && mode.value !== 'camera') input.focus();
    status('Listo para escanear.');
  }
  function drawHistory() {
    const host = $('scanHistory'); host.replaceChildren();
    history.forEach(entry => {
      const button = document.createElement('button'), text = document.createElement('span'), meta = document.createElement('small');
      button.type='button'; text.textContent=entry.code; meta.textContent=entry.format || entry.method;
      button.append(text,meta); button.onclick=()=>show(entry); host.append(button);
    });
  }
  function show(entry) {
    last=entry; $('scanResult').value=entry?.code || ''; format.value='auto';
    for (const id of ['scanInsert','scanPrint','scanCopy']) $(id).disabled=!entry;
    if (!entry) { $('scanMatch').textContent='Sin lectura.'; return; }
    const n=data.filter(record=>recordHasCode(record,normalizeTerm(entry.code))).length;
    $('scanMatch').textContent=(entry.format ? entry.format+' · ' : '')+(n ? `${n} registro(s) asociado(s).` : data.length?'Sin registros asociados.':'No hay datos cargados. Puedes insertar el código igualmente.');
    status('Código leído correctamente.');
  }
  function accept(code, detected='', method=mode.value) {
    if (activeTab!=='scan' || !LicenseGate.allowed()) { cameraScanner.stop(); return; }
    code=String(code).replace(/[\r\n]+$/,'');
    if (!code.trim()) {status('Introduce un código válido.');return;}
    if (code.length>10000) {status('Código demasiado largo (máximo 10.000 caracteres).');return;}
    const entry={code,format:detected,method}; history.unshift(entry); history=history.slice(0,50);
    show(entry);drawHistory();
    input.value='';
    if (method!=='camera'&&continuous.checked) input.focus();
    else if (method!=='camera') $('scanInsert').focus();
  }
  function insert() {
    if(!last || !LicenseGate.allowed())return;
    const code=last.code, map={QR_CODE:'qr',CODE_128:'CODE128',CODE_39:'CODE39',CODE_93:'CODE93',EAN_13:'EAN13',EAN_8:'EAN8',UPC_A:'UPCA',ITF:'ITF'};
    let choice=format.value;
    if(choice==='auto') {
      choice=map[last.format];
      if (!choice) choice=last.format?'text':/^https?:\/\//i.test(code)?'qr':/^[ -~]+$/.test(code)&&code.length<=100?'CODE128':'text';
    }
    let type=choice==='qr'?'qr':choice==='text'?'text':'barcode';
    if(type==='barcode') C.barcode(choice,code);
    if(type==='qr') C.qrSVG(code);
    if(code.length>2000)throw new Error('El editor admite hasta 2.000 caracteres por objeto.');
    tab('studio');
    const extra={value:code,bind:''};
    if(type==='barcode')extra.format=choice;
    if(type==='qr')extra.w=extra.h=Math.max(.5,Math.min(22,design.w-4,design.h-4));
    add(type,extra);toast('Código incorporado al diseño.');
  }
  mode.onchange=()=>{savePrefs();updateMode();};
  device.onchange=()=>{cameraScanner.stop();prefs.device=device.value;savePrefs();status('Cámara seleccionada. Presiona Activar cámara.');};
  continuous.onchange=savePrefs;
  $('scanForm').onsubmit=e=>{e.preventDefault();accept(input.value,'',mode.value==='camera'?'manual':mode.value);};
  $('scanStart').onclick=run(async()=>{
    if (!LicenseGate.allowed())return;
    await cameraScanner.toggle($('scanStart'),$('scanVideo'),(code,detected)=>accept(code,detected,'camera'),error=>{status(error.message);fail(error);}, {deviceId:device.value,continuous:()=>continuous.checked,onReady:()=>{listCameras();status('Cámara activa. Centra el código.');}});
    if($('scanVideo').hidden && $('scanStatus').textContent !== 'Código leído correctamente.') status('Cámara detenida.');
  });
  $('scanInsert').onclick=run(insert);
  $('scanPrint').onclick=()=>{if(!last||!LicenseGate.allowed())return;tab('print');applyPrintCode(last.code,true);toast(lookup.matches.length?'Selecciona los registros y revisa la impresión.':'Sin coincidencias. Puedes insertar el código desde Escáner.');};
  $('scanCopy').onclick=run(async()=>{if(!last)return;if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(last.code);toast('Código copiado.');}else{$('scanResult').focus();$('scanResult').select();toast('Usa Ctrl+C para copiar el código.');}});
  $('scanClear').onclick=()=>{history=[];drawHistory();show(null);status('Historial limpiado.');};
  navigator.mediaDevices?.addEventListener?.('devicechange',()=>{if(activeTab==='scan')listCameras();});
  return {open(){updateMode();if(last)show(last);},reset(){cameraScanner.stop();history=[];last=null;drawHistory();show(null);input.value='';}};
})();

const pf = [
  ['pw', 'Ancho papel (mm)', 210], ['ph', 'Alto papel (mm)', 297],
  ['left', 'Margen izquierdo (mm)', 5], ['right', 'Margen derecho (mm)', 5],
  ['top', 'Margen superior (mm)', 5], ['bottom', 'Margen inferior (mm)', 5],
  ['gx', 'Separación horizontal (mm)', 3], ['gy', 'Separación vertical (mm)', 3],
  ['cols', 'Columnas (0 = auto)', 0], ['rows', 'Filas (0 = auto)', 0]
];
$('paperFields').innerHTML = pf.map(([id, name, value]) =>
  `<label>${name}<input id="p_${id}" type="number" min="0" step="0.1" value="${value}"></label>`).join('');

function paper() {
  const settings = {w: design.w, h: design.h};
  for (const [key] of pf) settings[key] = Number($('p_' + key).value);
  return settings;
}

function syncRollDimensions() {
  const roll = $('paperPreset').value === 'Rollo';
  $('p_pw').disabled = roll;
  $('p_ph').disabled = roll;
  $('paperOrientation').disabled = roll;
  $('paperOrientationHint').textContent=roll?'En rollo, cambia la orientación en el Diseñador.':'Orientación de la hoja completa, sin modificar la etiqueta.';
  if (roll) {
    $('p_pw').value = design.w;
    $('p_ph').value = design.h;
  }
  syncOrientationInput('paperOrientation','p_pw','p_ph');
}

$('paperPreset').onchange = () => {
  const preset = $('paperPreset').value;
  syncRollDimensions();
  if (preset === 'Custom') return;
  const roll = preset === 'Rollo';
  const [width, height] = roll ? [design.w, design.h] : preset === 'Carta' ? [215.9, 279.4] : [210, 297];
  $('p_pw').value = width;
  $('p_ph').value = height;
  for (const key of ['left', 'right', 'top', 'bottom']) $('p_' + key).value = roll ? 0 : 5;
  for (const key of ['gx', 'gy']) $('p_' + key).value = roll ? 0 : 3;
  $('p_cols').value = roll ? 1 : 0;
  $('p_rows').value = roll ? 1 : 0;
  syncRollDimensions();
};
$('paperOrientation').onchange=()=>{
  if($('paperPreset').value==='Rollo')return;
  changeOrientationInputs('paperOrientation','p_pw','p_ph');
  previewPrint();persist();
};

function jobs() {
  const mode = $('printMode').value;
  const counter = printCounter();
  const range = counter ? C.counterRange(counter) : null;
  const autoCount = range && !hasMultipleRecords(mode);
  const copies = autoCount ? range.count : Number($('copies').value);
  const column = $('quantityColumn').disabled ? '' : $('quantityColumn').value;
  const limit = `Máximo ${displayCount(maxPrintLabels)} etiquetas por trabajo. Divide el lote.`;
  if (range?.count > maxPrintLabels) throw Error(limit);
  if (!column && (!Number.isInteger(copies) || copies < 1 || copies > maxPrintLabels)) {
    throw Error(`Ingresa de 1 a ${displayCount(maxPrintLabels)} copias por registro.`);
  }

  if (mode === 'seq') {
    const codeIndex = design.objects.findIndex(object => ['qr', 'barcode'].includes(object.type));
    if (codeIndex < 0) throw Error('Añade un QR o código de barras para generar correlativos.');
    const first = Number($('serialStart').value);
    const digits = Number($('serialDigits').value);
    if (!Number.isSafeInteger(first) || !Number.isSafeInteger(first + copies - 1) || first < 0 ||
        !Number.isInteger(digits) || digits < 1 || digits > 12) throw Error('Correlativo inválido.');
    const prefix = $('serialPrefix').value;
    const record = row();
    return Array.from({length: copies}, (_, index) => ({
      r: record, seq: [prefix + String(first + index).padStart(digits, '0'), codeIndex],
      labelNumber: range ? range.start + index : undefined
    }));
  }

  let records = [row()];
  if (mode === 'all') records = data;
  if (mode === 'filtered') records = lookup.matches;
  if (mode === 'picked') {
    if (!lookup.picked) throw Error('Elige un registro en los resultados.');
    records = [lookup.picked];
  }
  if (!records.length) throw Error('No hay registros para imprimir.');
  const result = [];
  records.forEach((record, index) => {
    const count = column ? Number(record?.[column]) : copies;
    if (!Number.isInteger(count) || count < 0 || count > maxPrintLabels) {
      throw Error(`Cantidad inválida en el registro ${index + 1} de la columna «${column}».`);
    }
    if (result.length + count > maxPrintLabels) throw Error(limit);
    for (let i = 0; i < count; i++) {
      result.push({r: record, labelNumber: range ? range.start + result.length : undefined});
    }
  });
  if (range && result.length !== range.count) {
    throw Error(`El contador requiere ${range.count} etiquetas y el lote tiene ${result.length}. Ajusta las copias o el rango en el editor.`);
  }
  if (!result.length) throw Error('Sin etiquetas a imprimir.');
  return result;
}

function jobSVG(job) {
  if (!job.seq) return C.labelSVG(design, job.r, job.labelNumber);
  const [serial, index] = job.seq;
  const objects = design.objects.map((object, position) => position === index
    ? {...object, bind: '', value: serial} : object);
  return C.labelSVG({...design, objects}, job.r, job.labelNumber);
}

function printPlan() {
  const p = paper();
  const l = C.layout(p);
  const js = jobs();
  const start = Number($('startAt').value) - 1;
  if (!Number.isInteger(start) || start < 0 || start >= l.per) throw Error('Posición inicial fuera de la hoja.');
  return {p, l, js, start, pages: Math.ceil((start + js.length) / l.per)};
}

function pageHTML({p, l, js, start}, pageIndex, preview = false) {
  const pageClass = preview ? 'paper-preview' : 'print-page';
  const size = preview ? `aspect-ratio:${p.pw}/${p.ph}` : `width:${p.pw}mm;height:${p.ph}mm`;
  const offset = pageIndex * l.per;
  const items = [];
  for (let i = Math.max(0, start - offset); i < Math.min(l.per, start + js.length - offset); i++) {
    const jobIndex = offset + i - start;
    const {x, y} = l.position(i);
    const style = preview
      ? `left:${x / p.pw * 100}%;top:${y / p.ph * 100}%;width:${p.w / p.pw * 100}%;height:${p.h / p.ph * 100}%`
      : `left:${x}mm;top:${y}mm;width:${p.w}mm;height:${p.h}mm`;
    let svg;
    try {
      svg = jobSVG(js[jobIndex]);
    } catch (error) {
      throw Error(`Etiqueta ${jobIndex + 1} · ${error.message}`);
    }
    if (preview) svg = svg.replace(/width="[\d.]+mm" height="[\d.]+mm"/, 'width="100%" height="100%"');
    items.push(`<div class="print-label" style="${style}">${svg}</div>`);
  }
  return `<div class="${pageClass}" style="${size}">${items.join('')}</div>`;
}

let previewPage = 0;
function previewPrint(pageIndex = 0) {
  const summary = $('printSummary');
  const preview = $('printPreview');
  const hint = $('printBindingHint');
  const paging = $('previewPaging');
  paging.hidden = true;
  hint.hidden = true;
  try {
    const plan = printPlan();
    previewPage = Math.max(0, Math.min(pageIndex, plan.pages - 1));
    paging.hidden = plan.pages <= 1;
    $('printPageIndicator').textContent = `Página ${previewPage + 1} de ${plan.pages}`;
    $('printPrevPage').disabled = previewPage === 0;
    $('printNextPage').disabled = previewPage === plan.pages - 1;
    preview.innerHTML = pageHTML(plan, previewPage, true);
    preview.style.setProperty('--ratio',plan.p.pw/plan.p.ph);
    $('previewMeasure').textContent=$('paperPreset').selectedOptions[0].textContent.split(' ')[0]+' · '+({portrait:'Vertical',landscape:'Horizontal',square:'Cuadrada'})[orientationOf(plan.p.pw,plan.p.ph)]+' · '+plan.p.pw+' × '+plan.p.ph+' mm';
    const labels = plan.js.length === 1 ? '1 etiqueta' : `${displayCount(plan.js.length)} etiquetas`;
    const pages = plan.pages === 1 ? '1 página' : `${displayCount(plan.pages)} páginas`;
    summary.textContent = `${labels} · ${pages} · ${plan.l.cols} × ${plan.l.rows} por página`;
    const record = plan.js[Math.max(0, previewPage * plan.l.per - plan.start)].r;
    const usesData = ['picked', 'filtered', 'all'].includes($('printMode').value);
    const bindings = design.objects.map(object => object.bind).filter(Boolean);
    hint.hidden = !usesData || !record ||
      (bindings.length > 0 && bindings.every(field => Object.hasOwn(record, field)));
    summary.className = '';
    $('doPrint').disabled = printInProgress;
  } catch (error) {
    preview.textContent=error.message;
    $('previewMeasure').textContent='Revisar opciones';
    summary.textContent = error.message;
    summary.className = 'danger';
    $('doPrint').disabled = true;
  }
}

$('printPrevPage').onclick = () => previewPrint(previewPage - 1);
$('printNextPage').onclick = () => previewPrint(previewPage + 1);
$('copies').oninput = () => {
  $('copies').dataset.fixed = $('copies').value;
  previewPrint();
};
$('quantityColumn').onchange = () => {
  updateCopyInput();
  previewPrint();
};
for (const field of ['paperPreset', 'startAt', 'serialPrefix', 'serialStart', 'serialDigits',
  ...pf.map(([id]) => 'p_' + id)]) {
  $(field).addEventListener('change', () => {syncRollDimensions();previewPrint();persist();});
}
function cloudPrintPayload(plan) {
  const snapshot = clone(design);
  let serialField = '';
  if (plan.js[0].seq) {
    serialField = 'Correlativo AS Label360';
    while (columns().includes(serialField) || snapshot.objects.some(object => object.bind === serialField)) {
      serialField += '_';
    }
    snapshot.objects[plan.js[0].seq[1]].bind = serialField;
  }
  const groups = [];
  let previous;
  for (const label of plan.js) {
    if (!label.seq && groups.length && previous === label.r) {
      groups.at(-1).copies++;
    } else {
      const record = label.seq ? {...label.r, [serialField]: label.seq[0]} : label.r || {};
      groups.push({record, copies: 1});
    }
    previous = label.r;
  }
  const name = ('Lote' + (dataOrigin?.name ? ' · ' + dataOrigin.name : '')).slice(0, 160);
  return {name, design: snapshot, paper: {...plan.p, startAt: plan.start + 1}, groups};
}

const jobStatus = {prepared: 'Preparado', sent_to_print: 'Enviado a imprimir', cancelled: 'Cancelado'};
let cloudJobs = [];
let historyLoad = 0;
let jobDetailLoad = 0;

function showCloudJobs() {
  $('cloudJobs').innerHTML = cloudJobs.map(job => `<div class="cloud-job">
    <div><strong>${e(job.name)}</strong><p class="muted">${e(new Date(job.created_at).toLocaleString('es-CL'))} ·
    ${e(job.total_labels)} etiquetas · ${e(jobStatus[job.status] || job.status)}</p></div>
    <div class="actions"><button type="button" data-job="${e(job.id)}">Ver etiquetas</button>
    ${job.status === 'prepared' ? `<button type="button" data-job="${e(job.id)}" data-status="sent_to_print">Marcar enviado</button>
      <button type="button" data-job="${e(job.id)}" data-status="cancelled">Cancelar lote</button>` : ''}</div>
  </div>`).join('');
}

async function fetchCloudJobs() {
  const index = ++historyLoad;
  const notice = $('cloudHistoryStatus');
  if (!LabelCloud.user) {
    notice.textContent = 'Inicia sesión para consultar el historial.';
    return;
  }
  notice.textContent = 'Consultando historial…';
  try {
    const records = await LabelCloud.list('lotes', {}, 100);
    if (index !== historyLoad) return;
    cloudJobs = records;
    showCloudJobs();
    notice.textContent = records.length ? displayCount(records.length) + ' lotes recientes.' : 'Aún no hay lotes guardados.';
  } catch (error) {
    if (index === historyLoad) notice.textContent = error.message;
  }
}

$('cloudPrintHistory').ontoggle = () => {
  if ($('cloudPrintHistory').open) fetchCloudJobs();
};
$('reloadCloudJobs').onclick = () => busy($('reloadCloudJobs'), fetchCloudJobs);
$('cloudJobs').onclick = run(async event => {
  const button = event.target.closest('[data-job]');
  if (!button) return;
  const {job, status} = button.dataset;
  if (status === 'cancelled' && !await Classic.confirm('¿Marcar este lote como cancelado?')) return;
  if (status) {
    await busy(button, async () => {
      const {record} = await LabelCloud.request('lotes', {method: 'PATCH', params: {id: job}, body: {status}});
      cloudJobs = cloudJobs.map(item => item.id === job ? record : item);
      showCloudJobs();
    });
    return;
  }

  const index = ++jobDetailLoad;
  await busy(button, async () => {
    const labels = await LabelCloud.list('etiquetas', {job_id: job}, 2000);
    if (index !== jobDetailLoad) return;
    const detail = $('cloudJobDetail');
    detail.innerHTML = '<h3>Etiquetas guardadas</h3>' + table(['Posición', 'Contador', 'SKU'],
      labels.map(label => [label.ordinal, label.counter_text, label.record?.SKU ?? label.record?.sku ?? '']));
    detail.hidden = false;
  });
});

let printInProgress = false;
$('doPrint').onclick = run(async () => {
  if (printInProgress) return;
  const plan = printPlan();
  const labels = plan.js.length === 1 ? '1 etiqueta' : `${plan.js.length} etiquetas`;
  const pages = Array.from({length: plan.pages}, (_, index) => pageHTML(plan, index)).join('');
  if (!await Classic.confirm(`¿Imprimir ${labels}?`)) return;
  const size = `@page{size:${plan.p.pw}mm ${plan.p.ph}mm;margin:0}`;
  printInProgress = true;
  $('doPrint').disabled = true;
  try {
    if ($('auditPrint').checked) {
      $('auditStatus').textContent = 'Guardando lote en Supabase…';
      try {
        const record = await LabelCloud.createWithRetry('lotes', cloudPrintPayload(plan));
        if (record.total_labels !== plan.js.length) throw Error('La cantidad guardada difiere del lote preparado.');
        $('auditStatus').textContent = `Lote guardado en Supabase · ${record.total_labels} etiquetas.`;
        historyLoad++;
        cloudJobs = [record, ...cloudJobs.filter(item => item.id !== record.id)];
        if ($('cloudPrintHistory').open) fetchCloudJobs();
      } catch (error) {
        $('auditStatus').textContent = error.message;
        return;
      }
    }

    if (window.Capacitor?.getPlatform?.() === 'android') {
      const html = `<!doctype html><html lang="es"><head><meta charset="utf-8">
        <meta name="viewport" content="width=device-width,initial-scale=1">
        <style>${size}
        html,body{margin:0;padding:0;background:white}
        .print-page{position:relative;overflow:hidden;break-after:page;page-break-after:always;print-color-adjust:exact;-webkit-print-color-adjust:exact}
        .print-page:last-child{break-after:auto;page-break-after:auto}
        .print-label{position:absolute;overflow:hidden}
        .print-label>svg{width:100%;height:100%;display:block}</style></head><body>${pages}</body></html>`;
      await window.Capacitor.Plugins.LabelPrinting.printDocument({html, width: plan.p.pw, height: plan.p.ph});
      return;
    }

    $('pageStyle')?.remove();
    const style = document.createElement('style');
    style.id = 'pageStyle';
    style.textContent = size;
    document.head.append(style);
    $('printRoot').innerHTML = pages;
    if(!LicenseGate.allowed())throw Error('Licencia no activa.');
    window.print();
  } finally {
    printInProgress = false;
    if (activeTab === 'print') previewPrint(previewPage);
  }
});
window.addEventListener('afterprint', () => $('printRoot').replaceChildren());
function aiContext(d){return {w:d.w,h:d.h,bg:d.bg,objects:d.objects.filter(o=>o.type!=='image').map(({type,x,y,w,h,font,fontFamily,color,bg,bold,align,format,bind,counterStart,counterEnd,codeDisplay,angle,shape,value})=>({type,x,y,w,h,font,fontFamily,color,bg,bold,align,format,bind,counterStart,counterEnd,codeDisplay,angle,shape,value:bind?"":String(value??"").slice(0,1000)}))};}
function aiMessage(who,text){const p=document.createElement('p');p.className=who==='Tú'?'ai-user':'ai-assistant';const b=document.createElement('strong');b.textContent=who+' · ';p.append(b,document.createTextNode(text));$('aiConversation').append(p);$('aiConversation').scrollTop=$('aiConversation').scrollHeight;}
$('aiMode').onchange=()=>{Classic.aiNotice();$('aiEngineLabel').textContent=$('aiMode').value==='local'?'Modo local · sin consumo de API':'IA generativa · servicio externo';};
$('generate').onclick=run(async()=>{const prompt=$('prompt').value.trim();if(!prompt)throw Error('Describe la etiqueta');const revise=$('aiOperation').value==='revise';const base=revise?(aiDraft||design):null;const mode=$('aiMode').value;await busy($('generate'),async()=>{aiMessage('Tú',prompt);$('aiStatus').textContent='Preparando diseño…';try{let d;if(mode==='remote'){const payload={prompt,operation:revise?'revise':'create',columns:columns(),design:base?aiContext(base):null};if(aiEndpoint){const res=await fetch(aiEndpoint,{method:'POST',signal:AbortSignal.timeout(120000),headers:{'Content-Type':'application/json',...($('aiToken').value?{'Authorization':'Bearer '+$('aiToken').value}:{})},body:JSON.stringify(payload)});if(!res.ok)throw Error('Agente HTTP '+res.status);d=await res.json();}else{if(location.origin!=='http://127.0.0.1:17360')throw Error('Configura un servicio IA HTTPS o abre el puente local.');const session=await fetch('/api/session',{cache:'no-store'}).then(r=>r.json());const res=await fetch('/api/design',{method:'POST',signal:AbortSignal.timeout(120000),headers:{'Content-Type':'application/json','X-ASL-Token':session.token},body:JSON.stringify(payload)});d=await res.json();if(!res.ok)throw Error(d.error||'No se pudo generar');}}else d=LabelAgent.generate(prompt,base,columns());if(mode==='remote'&&base){const images=base.objects.filter(o=>o.type==='image');if(images.length&&!/elimina|quita|borra|sin imagen|sin logo/i.test(prompt)){d.objects.push(...images.map(clone));}}const checked=C.validateDesign(d);for(const o of checked.objects){if(o.x<0||o.y<0||o.x+o.w>checked.w+0.01||o.y+o.h>checked.h+0.01)throw Error('El borrador contiene elementos fuera del papel. Solicita corregir las medidas.');if(o.type==='counter')C.counterRange(o);}const preview=C.labelSVG(checked,row());aiDraft=checked;Classic.aiView(preview);$('openDesign').disabled=false;$('aiOperation').value='revise';$('aiStatus').textContent='Borrador editable · revisa los valores de los códigos.';aiMessage('AS Design',`${checked.w} × ${checked.h} mm · ${checked.objects.length} elementos. Revisa o solicita otro ajuste.`);}catch(err){$('aiStatus').textContent=err.message;aiMessage('AS Design',err.message);throw err;}});});
for(const b of document.querySelectorAll('.example'))b.onclick=()=>{$('prompt').value=b.textContent;$('aiOperation').value='create';};
$('openDesign').onclick=async()=>{if(!aiDraft)return;if(!await Classic.confirm('¿Abrir el borrador y reemplazar el diseño actual? Los formatos guardados se conservan.'))return;setDesign(aiDraft);tab('studio');};
$('voice').onclick=()=>{const R=window.SpeechRecognition||window.webkitSpeechRecognition;if(!R)return toast('Dictado no disponible en este navegador');const r=new R();r.lang='es-CL';r.onresult=ev=>$('prompt').value=ev.results[0][0].transcript;r.onerror=ev=>toast('Dictado: '+ev.error);r.start();};
function renderSession() {
  const user = LabelCloud.user;
  $('session').textContent = user?.email || 'Modo local';
  $('accessCloud').hidden = Boolean(user);
  $('settingsSignIn').hidden = Boolean(user);
  $('cloudSessionActions').hidden = !user;
  for (const button of document.querySelectorAll('[data-cloud-settings]')) {
    button.hidden = Boolean(user);
  }
  $('authStatus').textContent = user ? 'Sesión activa · ' + (user.email || user.displayName) :
    'Inicia sesión con Google para utilizar ASLabel360.';
  $('auditPrint').disabled = !user;
  if (!user) $('auditPrint').checked = false;
  $('auditStatus').textContent = user ? '' : 'Inicia sesión para guardar un historial.';
  updateSourceOptions();
}

function handleCloudAccount(user) {
  if(activeFormat?.cloud&&activeFormat.owner!==user?.id){activeFormat=null;renderFormatStatus();}
  cloudTemplates = [];
  cloudDatasets = [];
  cloudDatasetOwner = null;
  pendingSourceCopy = null;
  historyLoad++;
  jobDetailLoad++;
  cloudJobs = [];
  $('cloudJobDetail').hidden = true;
  $('cloudJobDetail').replaceChildren();
  showCloudJobs();
  drawCloudDatasets();
  refreshTemplates();
  if (dataOrigin?.cloudOwner && dataOrigin.cloudOwner !== user?.id) {
    showFileCatalog(null);
    setData([]);
  }
  const saved = get('data', []);
  if (user && !data.length && saved?.origin?.cloudOwner === user.id) {
    try { setData(saved.rows, saved.origin); } catch { setData([]); }
  }
  renderSession();
  if (usingCloudTemplates() && user && activeTab === 'studio') loadCloudTemplates().catch(fail);
  if (activeTab === 'print' && $('cloudPrintHistory').open) fetchCloudJobs();
}

let accountPending = false;
function setLocalEntry(active) {
  try {
    if (active) sessionStorage.setItem('aslabel360-v1-local-entry', 'yes');
    else sessionStorage.removeItem('aslabel360-v1-local-entry');
  } catch {}
}
function hasLocalEntry() {
  try { return sessionStorage.getItem('aslabel360-v1-local-entry') === 'yes'; }
  catch { return false; }
}

function accountStatus(message, isError = false) {
  const notice = $('accountStatus');
  notice.hidden = !message;
  notice.dataset.error = String(isError);
  notice.textContent = message;
}

function openAccount(_mode='login',message='',isError=false){setLocalEntry(false);accountStatus(message,isError);tab('account');}
$('localAccess').onclick=()=>{if(LicenseGate.allowed())tab('studio');};
function accountError(error){return error.message||'No se pudo iniciar sesión con Google.';}
async function accountOperation(message, operation) {
  if (accountPending) return;
  accountPending = true;
  const controls = [...$('account').querySelectorAll('button, input')].filter(control => !control.disabled);
  controls.forEach(control => { control.disabled = true; });
  $('account').setAttribute('aria-busy', 'true');
  accountStatus(message);
  try {
    await operation();
  } catch (error) {
    accountStatus(accountError(error), true);
  } finally {
    controls.forEach(control => { control.disabled = false; });
    $('account').removeAttribute('aria-busy');
    accountPending = false;
  }
}

function enteredAccount() {
  if (!LabelCloud.user) return;
  setLocalEntry(false);
  accountStatus('');
  tab('studio');
}

$('googleLogin').onclick = () => accountOperation('Abriendo Google…', () => LabelCloud.google(true));
$('testCloud').onclick = () => busy($('testCloud'), async () => {
  try {
    $('authStatus').textContent = 'Comprobando perfil y conexión con la función…';
    await LabelCloud.restore();
    const result = await LabelCloud.request('disenos', {params: {limit: 1}});
    const total = result.pagination?.total;
    $('authStatus').textContent = 'Conexión correcta con labelas360.' +
      (Number.isInteger(total) ? ` ${displayCount(total)} diseños guardados.` : '');
  } catch (error) {
    $('authStatus').textContent = error.message;
  }
});

$('logout').onclick = () => busy($('logout'), async () => {
  await LabelCloud.logout();
  openAccount('login', 'Sesión cerrada.');
});

for (const button of document.querySelectorAll('[data-cloud-settings]')) {
  button.onclick = () => {
    if (sourceDialog.open) sourceDialog.close();
    openAccount('login');
  };
}

function settingsFromForm(){return normalizeFonts({uiFont:$('uiFont').value,uiScale:Number($('uiScale').value),labelFont:$('labelFont').value,textSize:Number($('textSize').value),counterSize:Number($('counterSize').value),logoSize:Number($('logoSize').value),bold:$('defaultBold').checked});}
function showFontPreview(){const p=settingsFromForm();$('fontPreview').style.fontFamily=C.fontFamily(p.labelFont);$('fontPreview').style.fontWeight=p.bold?'bold':'normal';$('fontPreview').replaceChildren(...[[p.textSize,'Texto de etiqueta'],[p.counterSize,'1 de 20'],[p.logoSize,'AS']].map(([mm,text])=>{const line=document.createElement('div');line.textContent=text;line.dataset.spec=(text==='AS'?'Logotipo':text==='1 de 20'?'Contador':'Texto')+' · '+p.labelFont+' · '+mm+' mm';line.style.fontSize=Math.min(mm*96/25.4,72)+'px';return line;}));}
function showFontSettings(p){for(const key of ['uiFont','uiScale','labelFont','textSize','counterSize','logoSize'])$(key).value=p[key];$('defaultBold').checked=p.bold;showFontPreview();}
for(const id of ['uiFont','labelFont'])$(id).replaceChildren(...Object.keys(C.fonts).map(name=>new Option(name,name)));
showFontSettings(fontPrefs);applyInterface(fontPrefs);
$('fontSettings').oninput=showFontPreview;
$('fontSettings').onsubmit=run(ev=>{ev.preventDefault();fontPrefs=settingsFromForm();applyInterface(fontPrefs);if(store('fontPrefs',fontPrefs))toast('Configuración de fuentes guardada.');});
$('applyFonts').onclick=run(async()=>{if(!$('fontSettings').reportValidity())return;const p=settingsFromForm();if(!await Classic.confirm('¿Aplicar las fuentes y tamaños a todos los textos, logos y contadores del diseño actual?'))return;backupState();for(const o of design.objects)if(['text','logo','counter'].includes(o.type)){Object.assign(o,fontFor(o.type,p));fitTextBox(o);}refresh();toast('Tipografía aplicada. Revisa el espacio de cada elemento.');});
$('resetFonts').onclick=()=>{fontPrefs={...fontDefaults};showFontSettings(fontPrefs);applyInterface(fontPrefs);store('fontPrefs',fontPrefs);};
$('saveAI').onclick=run(()=>{if(!$('aiUrl').value.trim()){aiEndpoint='';store('ai','');toast('Se usará el puente local para IA generativa.');return;}let u=new URL($('aiUrl').value);if(u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname)))throw Error('Usa HTTPS o localhost');aiEndpoint=u.href;store('ai',aiEndpoint);toast('Endpoint guardado')});
$('backup').onclick=()=>download('label360-respaldo.json',JSON.stringify({version:1,design:formatSnapshot(),templates,data,fontPrefs},null,2),'application/json');$('restore').onclick=()=>$('backupFile').click();$('backupFile').onchange=run(async ev=>{let x=JSON.parse(await ev.target.files[0].text());if(x.version!==1||!Array.isArray(x.templates)||!Array.isArray(x.data))throw Error('Respaldo inválido');let d=C.validateDesign(x.design);if(!await Classic.confirm('¿Reemplazar diseño, formatos y datos locales?'))return;design=d;activeFormat=null;importedName='';renderFormatStatus();restorePrintFormat(d.printFormat);if(x.fontPrefs){fontPrefs=normalizeFonts(x.fontPrefs);showFontSettings(fontPrefs);applyInterface(fontPrefs);store('fontPrefs',fontPrefs);}templates=x.templates;cancelSourceLoad();showFileCatalog(null);setData(x.data,x.data.length?{name:'Respaldo local'}:null);saveDataSnapshot();sourceStatus('');store('templates',templates);refreshTemplates();refresh();toast('Respaldo restaurado')});
window.addEventListener('pagehide',()=>{if(design){clearTimeout(saveTimer);persistDraft();}});

const printerDefaults={id:'',name:'Impresora del sistema',model:'',protocol:'driver',connection:'system',ip:'',port:9100,queue:'',com:'COM3',baud:9600,bits:8,parity:'None',stop:'One',flow:'None',gap:3,dpi:203,media:'gap',speed:4,dark:10};
const printerFields=[['printerName','name'],['printerModel','model'],['printerProtocol','protocol'],['printerConnection','connection'],['printerIP','ip'],['printerPort','port'],['printerQueue','queue'],['printerCOM','com'],['printerBaud','baud'],['printerBits','bits'],['printerParity','parity'],['printerStop','stop'],['printerFlow','flow'],['printerGap','gap'],['printerDpi','dpi'],['printerMedia','media'],['printerSpeed','speed'],['printerDark','dark']];
function normalizePrinter(x){x=x||{};const one=(k,opts)=>opts.includes(x[k])?x[k]:printerDefaults[k];const number=(k,opts)=>opts.includes(Number(x[k]))?Number(x[k]):printerDefaults[k];const str=(k,n)=>String(x[k]??printerDefaults[k]).trim().slice(0,n);return {id:str('id',100),name:str('name',100)||printerDefaults.name,model:str('model',120),protocol:one('protocol',['driver',...LabelRaw.protocols]),connection:one('connection',['system','tcp','usb','com']),ip:str('ip',40),port:Math.round(C.num(x.port,9100,1,65535)),queue:str('queue',250),com:str('com',12).toUpperCase(),baud:number('baud',[9600,19200,38400,57600,115200]),bits:number('bits',[7,8]),parity:one('parity',['None','Even','Odd']),stop:one('stop',['One','Two']),flow:one('flow',['None','XOnXOff','RequestToSend']),gap:C.num(x.gap,3,0,50),dpi:number('dpi',[203,300,600]),media:one('media',['gap','mark','continuous','sheet']),speed:Math.round(C.num(x.speed,4,2,14)),dark:Math.round(C.num(x.dark,10,0,30))};}
function readPrinter(){return normalizePrinter(Object.fromEntries(printerFields.map(([id,k])=>[k,$(id).value])));}
function validatePrinter(p){if(p.connection==='system'&&p.protocol!=='driver')return; if(p.connection!=='system'&&p.protocol==='driver')throw Error('Para salida directa selecciona el lenguaje RAW del equipo. Para cualquier driver usa Controlador del sistema.');if(p.connection==='tcp'&&(!/^\d{1,3}(\.\d{1,3}){3}$/.test(p.ip)||p.ip.split('.').some(n=>Number(n)>255)))throw Error('Introduce una dirección IPv4 válida.');if(p.connection==='usb'&&!p.queue)throw Error('Selecciona la cola Windows de la impresora.');if(p.connection==='com'&&!/^COM[1-9]\d{0,3}$/.test(p.com))throw Error('Introduce un puerto COM válido.');}
function updatePrinterFields(){const c=$('printerConnection').value;for(const [id,show] of [['printerIP',c==='tcp'],['printerPort',c==='tcp'],['printerQueue',c==='usb'],...['printerCOM','printerBaud','printerBits','printerParity','printerStop','printerFlow'].map(id=>[id,c==='com'])])$(id).closest('label').hidden=!show;}

let printerProfile=normalizePrinter(null),printerProfiles=get('printerProfiles',[]);if(!Array.isArray(printerProfiles))printerProfiles=[];printerProfiles=printerProfiles.map(normalizePrinter);
function showPrinterSummary(){Classic.printerStatus();$('printerSummary').textContent=printerProfile.name+' · '+printerProfile.dpi+' dpi · '+(printerProfile.protocol==='driver'?'Controlador del sistema':printerProfile.protocol.toUpperCase()+' / '+({system:'Sistema',tcp:'TCP/IP',usb:'USB',com:'COM'})[printerProfile.connection]);}
const printerDialog=$('printerDialog');
function fillPrinter(p){for(const [id,k] of printerFields)$(id).value=p[k];updatePrinterFields();}
$('printerConnection').onchange=updatePrinterFields;
$('printerOrientation').onchange=()=>changeOrientationInputs('printerOrientation','printerWidth','printerHeight');
$('printerWidth').oninput=$('printerHeight').oninput=()=>syncOrientationInput('printerOrientation','printerWidth','printerHeight');
function listPrinters(id){$('printerProfiles').replaceChildren(new Option('Perfil actual / nuevo',''),...printerProfiles.map(p=>new Option(p.name,p.id)));$('printerProfiles').value=printerProfiles.some(p=>p.id===id)?id:'';}
function openPrinter(){listPrinters(printerProfile.id);fillPrinter(printerProfile);$('printerWidth').value=design.w;$('printerHeight').value=design.h;syncOrientationInput('printerOrientation','printerWidth','printerHeight');$('printerPaper').value=$('paperPreset').value;printerDialog.showModal();printerDialog.querySelector('.dialog-body').scrollTop=0;}
for(const b of document.querySelectorAll('.open-printer'))b.onclick=openPrinter;
$('closePrinter').onclick=()=>printerDialog.close();$('printerProfiles').onchange=()=>fillPrinter(printerProfiles.find(p=>p.id===$('printerProfiles').value)||printerProfile);
$('newPrinter').onclick=()=>{listPrinters('');fillPrinter({...printerDefaults,name:'Nuevo perfil'});};
$('removePrinter').onclick=async()=>{const id=$('printerProfiles').value;if(!id||!await Classic.confirm('¿Eliminar el perfil de la biblioteca? Los formatos conservan su copia.'))return;const next=printerProfiles.filter(p=>p.id!==id);if(store('printerProfiles',next)){printerProfiles=next;listPrinters('');toast('Perfil eliminado');}};
$('printerForm').onsubmit=run(async ev=>{ev.preventDefault();const id=$('printerProfiles').value||C.uid();const p={...readPrinter(),id};validatePrinter(p);const w=Number($('printerWidth').value),h=Number($('printerHeight').value);const swapped=w===design.h&&h===design.w&&w!==h;if(!swapped&&design.objects.some(o=>o.x+o.w>w+0.01||o.y+o.h>h+0.01)&&!await Classic.confirm('Hay elementos fuera de las nuevas dimensiones. ¿Continuar?'))return;const next=[p,...printerProfiles.filter(x=>x.id!==id)];if(!store('printerProfiles',next))return;printerProfiles=next;printerProfile=p;backupState();if(swapped)orientDesign(w,h);else{design.w=w;design.h=h;}if($('paperPreset').value!==$('printerPaper').value){$('paperPreset').value=$('printerPaper').value;$('paperPreset').onchange();}syncRollDimensions();design.printFormat=formatSnapshot().printFormat;showPrinterSummary();printerDialog.close();refresh();if(activeTab==='print')previewPrint();toast('Perfil guardado y aplicado a la etiqueta.');});
function drawRulers(scale){const tick=(mm,vertical)=>{const step=scale<3?5:scale<7?2:1,n=Math.floor(mm/step);return `<svg xmlns="http://www.w3.org/2000/svg" width="${vertical?24:mm*scale+1}" height="${vertical?mm*scale+1:24}" aria-hidden="true">${Array.from({length:n+1},(_,i)=>{let v=i*step,q=v*scale,major=v%10===0,mid=v%5===0,len=major?13:mid?9:5;return vertical?`<path d="M${24-len} ${q} H24" stroke="currentColor" stroke-width=".7"/>${major?`<text x="2" y="${q+9}" font-size="9" fill="currentColor">${v}</text>`:''}`:`<path d="M${q} ${24-len} V24" stroke="currentColor" stroke-width=".7"/>${major?`<text x="${q+2}" y="9" font-size="9" fill="currentColor">${v}</text>`:''}`;}).join('')}</svg>`;};$('rulerTop').innerHTML=tick(design.w,false);$('rulerLeft').innerHTML=tick(design.h,true);}
$('editorZoom').onchange=()=>{if(activeTab!=='studio')tab('studio');renderDesign()};
for(const b of document.querySelectorAll('[data-command]'))b.onclick=()=>{
  if(activeTab!=='studio'&&['addImage','duplicateObject','undo','redo'].includes(b.dataset.command))tab('studio');
  $(b.dataset.command).click();
};
$('duplicateObject').onclick=()=>{const o=current();if(!o)return toast('Selecciona un elemento.');if(o.type==='counter')return toast('Solo se admite un contador por etiqueta.');backupState();const n={...clone(o),id:C.uid(),x:Math.min(design.w-o.w,o.x+2),y:Math.min(design.h-o.h,o.y+2),locked:false};design.objects.push(n);selected=n.id;refresh();};

async function rawPrintBlob(p,plan){if(!LabelRaw.protocols.includes(p.protocol))throw Error('Selecciona un lenguaje RAW compatible.');if($('paperPreset').value!=='Rollo'||plan.l.per!==1)throw Error('La salida RAW requiere una etiqueta por página (Rollo).');if(plan.js.length>100)throw Error('Máximo 100 etiquetas por lote directo. Divide el lote.');const w=Math.round(design.w*p.dpi/25.4),h=Math.round(design.h*p.dpi/25.4);if(Math.ceil(w/8)*h*plan.js.length>6*1024*1024)throw Error('Lote demasiado grande. Reduce copias o resolución.');const cv=document.createElement('canvas');cv.width=w;cv.height=h;const ctx=cv.getContext('2d',{willReadFrequently:true});const out=[];for(const job of plan.js){const bitmap=await svgBitmap(jobSVG(job),w,h);ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.drawImage(bitmap,0,0);bitmap.close();out.push(...LabelRaw.command(p,w,h,LabelRaw.pack(ctx.getImageData(0,0,w,h).data,w,h)));}return new Blob(out,{type:'application/octet-stream'});}
async function bridge(action,p={},data){if(location.hostname!=='127.0.0.1'||location.port!=='17360')throw Error('Abre la aplicación con INICIAR_IMPRESION_LOCAL.cmd en Windows. El navegador público solo admite el diálogo de impresión y exportación.');const cfg=await fetch('/api/session',{cache:'no-store'});if(!cfg.ok)throw Error('Puente local no disponible.');const {token}=await cfg.json();const r=await fetch('/api/'+action,{method:'POST',headers:{'Content-Type':'application/json','X-ASL-Token':token},body:JSON.stringify({profile:p,...(data?{data}:{})})});const x=await r.json();if(!r.ok)throw Error(x.error||'Error del puente local');return x;}
$('listDevices').onclick=run(async()=>{const d=await bridge('devices');$('printerQueues').replaceChildren(...d.queues.map(q=>new Option(q)));$('printerCOMs').replaceChildren(...d.ports.map(q=>new Option(q)));toast(`${d.queues.length} colas · ${d.ports.length} puertos COM detectados`);});
$('testPrinter').onclick=run(async()=>{const p=readPrinter();validatePrinter(p);if(p.connection==='system')throw Error('Prueba el controlador desde el diálogo de impresión del sistema.');const r=await bridge('test',p);toast(r.message);});
$('exportZpl').onclick=run(async()=>{const p=printerProfile;const blob=await rawPrintBlob(p,printPlan());download('etiquetas.'+(p.protocol==='zpl'?'zpl':'prn'),blob,'application/octet-stream');toast('Comandos exportados. Comprueba compatibilidad del equipo.');});
$('directPrint').onclick=run(async()=>{if(printInProgress)return;const p=printerProfile;validatePrinter(p);if(p.connection==='system')throw Error('Selecciona una conexión directa o usa Imprimir / Guardar PDF.');if($('auditPrint').checked)throw Error('Para impresión directa desactiva el registro Supabase; no se registra el historial de esta modalidad.');const plan=printPlan();if(!await Classic.confirm(`¿Enviar ${plan.js.length} etiquetas a ${p.name} por ${p.connection.toUpperCase()} / ${p.protocol.toUpperCase()}?`))return;printInProgress=true;$('directPrint').disabled=true;try{const blob=await rawPrintBlob(p,plan);const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(blob);});const result=await bridge('print',p,data);toast(result.message);}finally{printInProgress=false;$('directPrint').disabled=false;}});


try{design=C.validateDesign(get('design',null)||Classic.template('delivery'))}catch{design=sample()}templates=get('templates',[]);aiEndpoint=get('ai','');$('aiUrl').value=aiEndpoint;const savedData = get('data', []);
try {
  if (Array.isArray(savedData)) {
    setData(savedData, savedData.length ? {name: 'Copia local'} : null);
  } else {
    if (savedData.origin?.cloudOwner) setData([]);
    else setData(savedData.rows, savedData.origin);
  }
} catch {
  setData([]);
}
const previousFormat=templates.find(t=>t.id===get('activeLocalFormat',{})?.id);if(previousFormat)activeFormat={id:previousFormat.id,name:previousFormat.name,cloud:false};else importedName=String(get('importedFormatName','')||'').slice(0,160);restorePrintFormat(design.printFormat);renderFormatStatus();refreshTemplates();
renderSession();
Classic.start();
LabelCloud.subscribe(handleCloudAccount);
// La sesión local anterior ya no concede acceso.
LicenseGate.init();
(async()=>{try{if(location.hash.includes('asl_code='))$('licMessage').textContent='Completando acceso con Google…';const returned=await LabelCloud.finishReturn();if(returned!=='signed-in')await LabelCloud.restore();await LicenseGate.refresh();}catch(error){$('licMessage').textContent=error.message+' Pulsa Comprobar licencia o cierra la sesión si deseas cambiar de cuenta.';}finally{LicenseGate.ready();}})();
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
if('serviceWorker'in navigator&&location.protocol!=='file:'&&!window.Capacitor?.isNativePlatform?.()){
  if(location.hostname==='127.0.0.1'&&location.port==='17360'){
    navigator.serviceWorker.getRegistrations().then(items=>Promise.all(items.filter(r=>r.scope===location.origin+'/').map(r=>r.unregister()))).catch(console.warn);
  }else navigator.serviceWorker.register('./sw.js?v=11010',{updateViaCache:'none'}).catch(console.warn);
}
