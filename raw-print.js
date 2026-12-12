'use strict';
globalThis.LabelRaw=(()=>{
const protocols=['zpl','tspl','epl','cpcl'];const enc=new TextEncoder();const hex=Array.from({length:256},(_,i)=>i.toString(16).padStart(2,'0').toUpperCase());
function pack(pixels,w,h){const stride=Math.ceil(w/8),bytes=new Uint8Array(stride*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;const a=pixels[i+3]/255;const lum=(pixels[i]*.299+pixels[i+1]*.587+pixels[i+2]*.114)*a+255*(1-a);if(lum<128)bytes[y*stride+(x>>3)]|=128>>(x%8);}return bytes;}
function command(p,w,h,bytes){const stride=Math.ceil(w/8);if(bytes.length!==stride*h)throw Error('Bitmap inválido');const mm=x=>(x*25.4/p.dpi).toFixed(2);const text=s=>enc.encode(s);const inverse=()=>Uint8Array.from(bytes,b=>255-b);let parts;
if(p.protocol==='zpl')parts=[text(`^XA\n^PW${w}\n^LL${h}\n^PR${p.speed}\n^MD${p.dark}\n^FO0,0^GFA,${bytes.length},${bytes.length},${stride},${Array.from(bytes,b=>hex[b]).join('')}^FS\n^PQ1\n^XZ\n`)];
else if(p.protocol==='tspl')parts=[text(`SIZE ${mm(w)} mm,${mm(h)} mm\r\n${p.media==='continuous'?'GAP 0 mm,0 mm':p.media==='mark'?`BLINE ${p.gap} mm,0 mm`:`GAP ${p.gap} mm,0 mm`}\r\nSPEED ${Math.min(12,p.speed)}\r\nDENSITY ${Math.round(p.dark/2)}\r\nDIRECTION 1\r\nCLS\r\nBITMAP 0,0,${stride},${h},0,`),inverse(),text('\r\nPRINT 1,1\r\n')];
else if(p.protocol==='epl')parts=[text(`\nN\nq${w}\nQ${h},${Math.round(p.gap*p.dpi/25.4)}\nGW0,0,${stride},${h},`),inverse(),text('\nP1\n')];
else if(p.protocol==='cpcl'){if(p.dpi!==203)throw Error('Este exportador CPCL está limitado a 203 dpi.');parts=[text(`! 0 200 200 ${h} 1\r\nPAGE-WIDTH ${w}\r\nEG ${stride} ${h} 0 0 ${Array.from(bytes,b=>hex[b]).join('')}\r\nFORM\r\nPRINT\r\n`)];}
else throw Error('Selecciona un lenguaje compatible.');return parts;}
return {protocols,pack,command};})();
