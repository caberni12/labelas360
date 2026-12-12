'use strict';
globalThis.LabelFormat=(()=>{
  const magic=new TextEncoder().encode('ASL360\x01');
  const plainMagic=new TextEncoder().encode('ASL360\x02');
  const max=12*1024*1024;
  const mime='application/x-aslabel360';
  function matches(head,signature){return signature.every((v,i)=>head[i]===v);}
  function check(raw){
    if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Archivo de etiqueta no válido.');
    if(raw.kind==='ASLabel360-format'&&raw.version!==1)throw Error('Versión de formato no compatible.');
    const d=raw.kind==='ASLabel360-format'?raw.design:raw;
    if(!d||!Array.isArray(d.objects)||!Number.isFinite(+d.w)||!Number.isFinite(+d.h))throw Error('No es un diseño editable AS Label360. Usa un archivo .asl360 o JSON de diseño anterior, no PNG, SVG ni comandos de impresión.');
    return raw;
  }
  async function encode(raw){
    check(raw);const content=new TextEncoder().encode(JSON.stringify(raw));
    if(content.length>max)throw Error('Formato demasiado grande.');
    if(typeof CompressionStream!=='function')return new Blob([plainMagic,content],{type:mime});
    const packed=await new Response(new Blob([content]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
    return new Blob([magic,packed],{type:mime});
  }
  async function decode(file){
    if(file.size>max+65536)throw Error('Archivo demasiado grande.');
    const head=new Uint8Array(await file.slice(0,magic.length).arrayBuffer());
    let body;
    if(matches(head,magic)){
      if(typeof DecompressionStream!=='function')throw Error('Este navegador no admite la apertura de formatos comprimidos. Actualiza Edge, Chrome o Firefox.');
      const reader=file.slice(magic.length).stream().pipeThrough(new DecompressionStream('gzip')).getReader();let length=0,chunks=[];
      try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>max)throw Error('Formato descomprimido demasiado grande.');chunks.push(value);}}
      catch(error){throw Error('No se pudo leer el archivo comprimido: '+error.message);}
      finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
      body=new Blob(chunks);
    }else if(matches(head,plainMagic)){body=file.slice(plainMagic.length);}
    else{body=file;}
    if(body.size>max)throw Error('Formato demasiado grande.');
    let raw;try{raw=JSON.parse(await body.text());}catch{throw Error('Archivo de etiqueta inválido o dañado. Abre el .asl360 original o un JSON de diseño anterior.');}
    return check(raw);
  }
  return {encode,decode};
})();
