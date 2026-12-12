(function(g){'use strict';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=(v,d,min,max)=>{let n=Number(v);return Number.isFinite(n)?Math.max(min,Math.min(max,n)):d};
const hex=(v,d='#111827')=>/^#[0-9a-f]{6}$/i.test(v||'')?v:d;
const uid=()=>crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2);
const fonts = {'Arial':'Arial, sans-serif','Verdana':'Verdana, sans-serif','Tahoma':'Tahoma, sans-serif','Segoe UI':'Segoe UI, sans-serif','Helvetica':'Helvetica, Arial, sans-serif','Times New Roman':'Times New Roman, serif','Georgia':'Georgia, serif','Courier New':'Courier New, monospace','Monospace':'monospace','System UI':'system-ui, sans-serif'};
const fontName = value => typeof value === 'string' && Object.hasOwn(fonts,value) ? value : 'Arial';
const fontFamily = value => fonts[fontName(value)];
const formats=['CODE128','CODE39','CODE93','EAN13','EAN8','UPCA','ITF','ITF14'];
const L=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];const G=['0100111','0110011','0011011','0100001','0011101','0111001','0000101','0010001','0001001','0010111'];const R=L.map(s=>s.replace(/[01]/g,x=>x==='0'?'1':'0'));const PAR=['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];
function gtin(s,n){if(!new RegExp('^\\d{'+(n-1)+','+n+'}$').test(s))throw Error('Se requieren '+(n-1)+' o '+n+' dígitos');const raw=s.slice(0,n-1);let sum=0;[...raw].reverse().forEach((x,i)=>sum+=Number(x)*(i%2?1:3));let check=String((10-sum%10)%10);if(s.length===n&&s[n-1]!==check)throw Error('Dígito verificador incorrecto (esperado '+check+')');return raw+check}
function barcode(type,input){let s=String(input??''),bits='';if(!s)throw Error('Código vacío');const p=g.BAR_PATTERNS;const runs=(str,mode)=>[...str].map((x,i)=>{let w=mode==='39'?(x===x.toUpperCase()?3:1):x.toLowerCase().charCodeAt(0)-96;return (i%2?'0':'1').repeat(w)}).join('');
 if(type==='EAN13'||type==='EAN8'||type==='UPCA'){let n=type==='EAN13'?13:type==='EAN8'?8:12;s=gtin(s,n);let x=type==='UPCA'?'0'+s:s;if(type==='EAN8')bits='101'+[...x.slice(0,4)].map(v=>L[v]).join('')+'01010'+[...x.slice(4)].map(v=>R[v]).join('')+'101';else bits='101'+[...x.slice(1,7)].map((v,i)=>PAR[x[0]][i]==='L'?L[v]:G[v]).join('')+'01010'+[...x.slice(7)].map(v=>R[v]).join('')+'101';}
 else if(type==='CODE128'){if(!/^[ -~]+$/.test(s))throw Error('Code 128 B admite ASCII imprimible');let a=[104,...[...s].map(c=>c.charCodeAt(0)-32)],c=a.reduce((t,v,i)=>t+v*(i||1),0)%103;a.push(c,106);bits=a.map(x=>runs(p.c128[x])).join('');}
 else if(type==='CODE39'){if(!/^[0-9A-Z .\-$/+%]+$/.test(s))throw Error('Code 39: mayúsculas, números y . - $ / + %');bits=[...('*'+s+'*')].map(x=>runs(p.c39[x],'39')).join('0');}
 else if(type==='CODE93'){const a=[...s].map(c=>p.c93[c]);if(a.some(x=>!x||x[1]<0||x[1]>42))throw Error('Code 93: caracteres básicos en mayúscula');let v=a.map(x=>x[1]);const checksum=(a,m)=>[...a].reverse().reduce((sum,x,i)=>sum+x*(i%m+1),0)%47;v.push(checksum(v,20));v.push(checksum(v,15));let lookup=Object.values(p.c93);bits=runs(p.c93.start[0])+v.map(x=>runs(lookup.find(y=>y[1]===x)[0])).join('')+runs(p.c93.stop[0]);}
 else if(type==='ITF'||type==='ITF14'){if(type==='ITF14')s=gtin(s,14);if(!/^\d+$/.test(s)||s.length%2)throw Error('ITF requiere cantidad par de dígitos');const pat=['11331','31113','13113','33111','11313','31311','13311','11133','31131','13131'];bits='1010';for(let i=0;i<s.length;i+=2)for(let j=0;j<5;j++)bits+='1'.repeat(+pat[s[i]][j])+'0'.repeat(+pat[s[i+1]][j]);bits+='11101';}
 else throw Error('Formato no disponible');return {bits,text:s};}
function barcodeSVG(type,s,color='#111827',show=true){let a=barcode(type,s),quiet=12,w=a.bits.length+quiet*2,ht=show?58:46;let d='';for(let i=0;i<a.bits.length;i++)if(a.bits[i]==='1')d+=`M${quiet+i} 1h1v44h-1Z`;return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${ht}" preserveAspectRatio="none"><rect width="100%" height="100%" fill="white"/><path d="${d}" fill="${hex(color)}"/>${show?`<text x="${w/2}" y="54" font-size="8" text-anchor="middle" font-family="Arial" fill="${hex(color)}">${esc(a.text)}</text>`:''}</svg>`}
function qrSVG(s,opt={}){s=String(s??'');if(!s)throw Error('QR vacío');if(new TextEncoder().encode(s).length>750)throw Error('Máximo 750 bytes en esta versión');let level=opt.logo?'H':(['L','M','Q','H'].includes(opt.ecc)?opt.ecc:'H');let q=new g.QRCodeCore(-1,g.QRLevels[level]);q.addData(Array.from(new TextEncoder().encode(s),x=>String.fromCharCode(x)).join(''));q.make();let n=q.getModuleCount(),v=n+8,fg=hex(opt.color),bg=hex(opt.bg,'#ffffff'),rounded=opt.style==='round',d='';for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(q.isDark(y,x)){let finder=(x<8&&y<8)||(x>=n-8&&y<8)||(x<8&&y>=n-8);d+=rounded&&!finder?`<rect x="${x+4}" y="${y+4}" width="1" height="1" rx=".26"/>`:`<rect x="${x+4}" y="${y+4}" width="1" height="1"/>`;}
let logo='';if(opt.logo&&/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(opt.logo)){let m=Math.max(3,Math.floor(n*.14)),pos=(v-m)/2;logo=`<rect x="${pos-.65}" y="${pos-.65}" width="${m+1.3}" height="${m+1.3}" rx=".5" fill="${bg}"/><image href="${esc(opt.logo)}" x="${pos}" y="${pos}" width="${m}" height="${m}" preserveAspectRatio="xMidYMid meet"/>`;}
return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${v} ${v}"><rect width="${v}" height="${v}" fill="${bg}"/><g fill="${fg}">${d}</g>${logo}</svg>`;}
function layout(p){let w=Number(p.w),h=Number(p.h),pw=Number(p.pw),ph=Number(p.ph),l=Number(p.left),r=Number(p.right),t=Number(p.top),b=Number(p.bottom),gx=Number(p.gx),gy=Number(p.gy);if([w,h,pw,ph,l,r,t,b,gx,gy].some(x=>!Number.isFinite(x))||Math.min(w,h,pw,ph)<=0||Math.min(l,r,t,b,gx,gy)<0)throw Error('Medidas inválidas');let mc=Math.floor((pw-l-r+gx+1e-8)/(w+gx)),mr=Math.floor((ph-t-b+gy+1e-8)/(h+gy));let c=Number(p.cols)||mc,rows=Number(p.rows)||mr;if(!Number.isInteger(c)||!Number.isInteger(rows)||c<1||rows<1||c>mc||rows>mr||c*rows>10000)throw Error('Las etiquetas no caben en el papel configurado');return {cols:c,rows,per:c*rows,position:i=>({x:l+(i%c)*(w+gx),y:t+Math.floor(i/c)*(h+gy)})};}
function csv(text,separator){text=text.replace(/^\uFEFF/,'');let sep=separator||([',',';','\t'].sort((a,b)=>text.split('\n')[0].split(b).length-text.split('\n')[0].split(a).length)[0]);let rows=[],row=[],field='',quoted=false;for(let i=0;i<text.length;i++){let c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){field+='"';i++}else quoted=!quoted;}else if(!quoted&&c===sep){row.push(field);field=''}else if(!quoted&&(c==='\n'||c==='\r')){if(c==='\r'&&text[i+1]==='\n')i++;row.push(field);rows.push(row);row=[];field=''}else field+=c;}if(quoted)throw Error('CSV con comillas sin cerrar');if(row.length||field){row.push(field);rows.push(row)}return rows;}
function records(rows){if(!rows.length)return [];let seen=new Set(),headers=rows[0].map((v,i)=>{let base=String(v||'Columna '+(i+1)),x=base,j=2;while(seen.has(x))x=base+' '+j++;seen.add(x);return x});return rows.slice(1).filter(r=>r.some(v=>String(v??'')!=='')).map(r=>Object.fromEntries(headers.map((h,i)=>[h,String(r[i]??'')])));}
function movement(products,sku,delta){let a=products.find(x=>x.sku===sku);if(!a)throw Error('SKU desconocido');if(!Number.isFinite(delta)||delta===0)throw Error('Cantidad inválida');if(Number(a.stock)+delta<0)throw Error('Stock insuficiente');a.stock=Number(a.stock)+delta;return a.stock;}
function defaultObject(type, w, h) {
  const object = {
    id: uid(), type, x: 2, y: 2,
    w: Math.max(1, Math.min(w - 4, type === 'qr' ? 22 : 40)),
    h: Math.max(1, Math.min(h - 4, type === 'qr' ? 22 : type === 'barcode' ? 15 : 8)),
    value: ({ text: 'Nuevo texto', barcode: 'PROD-001', qr: 'https://example.com', logo: 'AS' })[type] || '',
    color: '#111827', bg: '#ffffff', font: 4, fontFamily: 'Arial', angle: 0, format: 'CODE128', bind: '',
    logo: '', style: 'square', ecc: 'H', bold: false, locked: false, align: 'left'
  };
  if (type === 'counter') {
    const width = Math.min(25, w - 1);
    const height = Math.min(5.8, h - 1);
    Object.assign(object, {
      x: Math.max(0.5, w - width - 3), y: h - height - 0.5, w: width, h: height,
      font: 4, align: 'right', counterStart: 1, counterEnd: 20
    });
  }
  return object;
}

function counterRange(counter) {
  const start = counter.counterStart;
  const end = counter.counterEnd;
  const count = end - start + 1;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) ||
      !Number.isSafeInteger(count) || start < 0 || count < 1) {
    throw Error('Contador inválido. El número final debe ser igual o mayor que el inicial.');
  }
  return { start, end, count };
}

function valueOf(o, row, labelNumber) {
  if (o.type === 'counter') return `${labelNumber ?? o.counterStart} de ${o.counterEnd}`;
  return o.bind && row && Object.hasOwn(row, o.bind) ? String(row[o.bind] ?? '') : String(o.value ?? '');
}

function codeDisplay(o) {
  if (['symbol', 'both', 'value'].includes(o.codeDisplay)) return o.codeDisplay;
  return o.type === 'barcode' && o.show !== false ? 'both' : 'symbol';
}

function art(o, row) {
  const value = valueOf(o, row);
  if (o.type === 'qr') return qrSVG(value, o);
  if (o.type === 'barcode') return barcodeSVG(o.format, value, o.color, codeDisplay(o) === 'both');
  return '';
}

function codeCaption(value, width, height, top, fill) {
  const text = value.replace(/\s+/g, ' ');
  const font = Math.min(height * 0.72, width / Math.max(1, Array.from(text).length) * 1.55, 5);
  return `<text x="${width / 2}" y="${top + (height + font) / 2 - font * 0.15}" text-anchor="middle" font-size="${font}" font-family="Arial,sans-serif" fill="${fill}">${esc(text)}</text>`;
}

function codeElement(o, row, value, fill) {
  const mode = codeDisplay(o);
  if (mode === 'value') return codeCaption(value, o.w, o.h, 0, fill);
  const captionHeight = mode === 'both' && o.type === 'qr' ? Math.min(4.5, o.h * 0.2) : 0;
  const symbolHeight = o.h - captionHeight;
  const symbol = art(o, row).replace('<svg ', `<svg x="0" y="0" width="${o.w}" height="${symbolHeight}" `);
  return symbol + (captionHeight ? codeCaption(value, o.w, captionHeight, symbolHeight, fill) : '');
}

function elementSVG(o, row, labelNumber) {
  const {w, h} = o;
  const value = valueOf(o, row, labelNumber);
  const fill = hex(o.color);
  const bg = hex(o.bg, '#ffffff');
  let content = '';
  if (o.type === 'qr' || o.type === 'barcode') {
    content = codeElement(o, row, value, fill);
  } else if (o.type === 'image') {
    if (/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(o.value)) {
      content = `<image href="${esc(o.value)}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet"/>`;
    }
  } else if (o.type === 'shape') {
    content = o.shape === 'line' ? `<line x1="0" y1="${h/2}" x2="${w}" y2="${h/2}" stroke="${fill}" stroke-width=".3"/>` : o.shape === 'circle'
      ? `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2}" ry="${h / 2}" fill="${bg}" stroke="${fill}" stroke-width=".3"/>`
      : `<rect width="${w}" height="${h}" rx="${num(o.round, 0, 0, 250)}" fill="${bg}" stroke="${fill}" stroke-width=".3"/>`;
  } else {
    const anchor = o.align === 'center' ? 'middle' : o.align === 'right' ? 'end' : 'start';
    const x = anchor === 'middle' ? w / 2 : anchor === 'end' ? w : 0;
    const font = num(o.font, 4, 0.5, 100);
    if (o.type === 'logo') content = `<rect width="${w}" height="${h}" rx="1" fill="${bg}"/>`;
    const lines = value.split('\n').map((line, i) => `<tspan x="${x}" dy="${i ? font * 1.2 : 0}">${esc(line)}</tspan>`);
    content += `<text x="${x}" y="${font}" text-anchor="${anchor}" font-size="${font}" font-family="${esc(fontFamily(o.fontFamily))}" font-weight="${o.bold ? 'bold' : 'normal'}" font-style="${o.italic === true ? 'italic' : 'normal'}" text-decoration="${o.underline === true ? 'underline' : 'none'}" fill="${fill}">${lines.join('')}</text>`;
  }
  return `<g transform="translate(${o.x} ${o.y}) rotate(${o.angle || 0} ${w / 2} ${h / 2})">${content}</g>`;
}

function labelSVG(d, row, labelNumber) {
  const elements = d.objects.map(o => elementSVG(o, row, labelNumber));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${d.w}mm" height="${d.h}mm" viewBox="0 0 ${d.w} ${d.h}"><rect width="100%" height="100%" fill="${hex(d.bg, '#ffffff')}"/>${elements.join('')}</svg>`;
}

function validateDesign(d) {
  if (!d || !Array.isArray(d.objects) || d.objects.length > 100 ||
      !Number.isFinite(+d.w) || !Number.isFinite(+d.h) ||
      +d.w < 5 || +d.h < 5 || +d.w > 500 || +d.h > 500) throw Error('Diseño inválido');
  if (d.objects.filter(o => o?.type === 'counter').length > 1) throw Error('Usa un contador por diseño.');
  const objects = d.objects.map(a => {
    if (!a || !['text', 'barcode', 'qr', 'shape', 'logo', 'image', 'counter'].includes(a.type)) {
      throw Error('Elemento no permitido');
    }
    const o = {...defaultObject(a.type, +d.w, +d.h), ...a, id: uid()};
    for (const key of ['x', 'y', 'w', 'h', 'font', 'angle']) {
      o[key] = Number(o[key]);
      if (!Number.isFinite(o[key])) throw Error('Medida inválida');
    }
    o.fontFamily = fontName(o.fontFamily);
    o.font = num(o.font, 4, 0.5, 100);
    if (o.w <= 0 || o.h <= 0 || o.w > 500 || o.h > 500) throw Error('Tamaño inválido');
    if (o.type === 'counter') {
      for (const key of ['counterStart', 'counterEnd']) {
        o[key] = Number(o[key]);
        if (!Number.isSafeInteger(o[key]) || o[key] < 0) throw Error('Número de contador inválido');
      }
      o.bind = '';
    }
    if (o.type === 'qr' || o.type === 'barcode') o.codeDisplay = codeDisplay(o);
    return o;
  });
  const result = {w: +d.w, h: +d.h, bg: hex(d.bg, '#ffffff'), objects};
  if (d.printFormat && typeof d.printFormat === 'object') result.printFormat = d.printFormat;
  return result;
}

g.LabelCore={esc,num,hex,uid,formats,gtin,barcode,barcodeSVG,qrSVG,layout,csv,records,movement,defaultObject,
  counterRange,valueOf,codeDisplay,art,elementSVG,labelSVG,validateDesign,fonts,fontName,fontFamily};})(globalThis);
