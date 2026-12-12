/* ASLabel360 PRO AI 1.1.10 — shared window and label controls.
   This script declares the view functions. app.js starts them after loading the document. */
'use strict';
const Classic=(()=>{
  const titles={account:'Acceso',home:'Inicio',studio:'Diseñador',data:'Base de datos',scan:'Escáner',print:'Impresión',ai:'Agente IA',settings:'Configuración'};
  const names={select:'Seleccionar',text:'Bloque de texto',barcode:'Código de barras',qr:'Código QR',rect:'Rectángulo',line:'Línea',ellipse:'Elipse',counter:'Contador',logo:'Logotipo',image:'Imagen'};
  const sections={properties:'Propiedades',library:'Biblioteca de formatos',layers:'Capas'};
  const examples={delivery:'Despacho',coffee:'Producto',shelf:'Ubicación'};
  let ready=false,tool='select',clipboard=null,homeChoice=null,pref='fonts';
  function name(o){
    return o.type==='shape' ? names[o.shape==='line'?'line':o.shape==='circle'?'ellipse':'rect'] : names[o.type]||'Elemento';
  }
  // All examples are native label objects. They use the same rendering, editing and export path.
  function template(which){
    if(which==='coffee')return sample();
    const shelf=which==='shelf',w=shelf?80:100,h=shelf?40:60,objects=[];
    const put=(type,x,y,width,height,props)=>objects.push({...C.defaultObject(type,w,h),x,y,w:width,h:height,color:'#111820',...props});
    const text=(value,x,y,width,font,bold=false,align='left')=>put('text',x,y,width,font*1.25,{font,bold,align,value});
    const line=(y)=>put('shape',3,y,94,.45,{shape:'line'});
    if(shelf){
      put('logo',3,3,18,8,{value:'ZONA',font:4.7,align:'center',bold:true,bg:'#121820',color:'#ffffff'});
      text('PASILLO  •  NIVEL',24,4,53,4.2,true,'right');
      text('A–04–12',2,13,52,10.8,true);
      put('barcode',1.5,27,52,10,{value:'A0412'});
      put('qr',55,14,23,23,{value:'A-04-12'});
    }else{
      put('logo',3,3,18,8,{value:'AS',font:5.7,align:'center',bold:true,bg:'#111820',color:'#ffffff'});
      text('DESPACHO',24,3.6,43,5.65,true);
      text('ORDEN  000127',65,4.5,32,3.55,true,'right');
      line(13.2);
      text('DESTINO',3.4,15.8,43,2.75,true);
      text('SANTIAGO',3,19.8,60,7.5,true);
      text('Región Metropolitana',3.4,29,61,3.8);
      put('qr',70.5,14.4,24.7,24.7,{value:'AS-000127'});
      line(39.6);
      put('barcode',1.1,42,63.5,15.5,{value:'AS-000127',format:'CODE128'});
      text('BULTO',68,42.6,29,2.9,true,'center');
      text('01 / 01',68,47,29,6.8,true,'center');
    }
    return {w,h,objects,bg:'#ffffff',printFormat:{preset:'Rollo',startAt:1}};
  }
  function meta(d){return d.w+' × '+d.h+' mm · '+d.objects.length+' objetos'}
  function paperView(id,d,record,svg){
    const host=$(id);
    host.style.setProperty('--ratio',d.w/d.h);
    try {host.innerHTML=svg||C.labelSVG(d,record)}
    catch(error){host.textContent='Revisa los datos de la etiqueta. '+error.message;}
  }
  function ask(title,body,label='',initial='',accept='Aceptar'){
    const q=$('question'), input=$('askValue');
    if(q.open)return Promise.resolve(null);
    $('askTitle').textContent=title;
    $('askText').textContent=body;
    $('askLabel').textContent=label;
    $('askField').hidden=!label;
    input.value=initial;
    input.required=Boolean(label);
    $('askAccept').textContent=accept;
    q.returnValue='';
    return new Promise(resolve=>{
      q.addEventListener('close',()=>resolve(q.returnValue==='yes'?(label?input.value:true):null),{once:true});
      q.showModal();
      if(label){input.focus();input.select()}else $('askCancel').focus();
    });
  }
  function confirmAction(body){
    return ask('Confirmación',body,'','',body.startsWith('¿Imprimir')?'Imprimir':'Aceptar');
  }
  function newLabel(){
    $('newForm').reset();
    syncOrientationInput('newOrientation','newWidth','newHeight');
    $('newLabel').showModal();
  }
  function previewLogin(){
    const d=template($('examplePicker').value);
    paperView('accountPreview',d);
    $('exampleSize').textContent=d.w+' × '+d.h+' mm';
  }
  async function openExample(key){
    if(design.objects.length&&!await confirmAction('¿Abrir el ejemplo «'+examples[key]+'» y reemplazar el diseño actual? Los formatos guardados se conservan.'))return;
    if(activeTab==='account')setLocalEntry(true);
    setDesign(template(key));importedName=examples[key];renderFormatStatus();tab('studio');
  }
  function previewHome(choice=null){
    homeChoice=choice;
    const source=choice?.design||design;
    try{
      const d=C.validateDesign(source);
      paperView('homePreview',d,row());
      $('homeLabelName').textContent=choice?.name||activeFormat?.name||importedName||'Etiqueta actual';
      $('homeLabelMeta').textContent=meta(d);
      $('homeNote').textContent=choice?(choice.example?'Ejemplo editable':'Formato guardado'):'Diseño en el editor';
      $('homeEdit').disabled=false;
      $('homePrint').disabled=false;
    }catch{
      $('homePreview').textContent='No se puede abrir este formato.';
      $('homeLabelMeta').textContent='';
      $('homeEdit').disabled=true;$('homePrint').disabled=true;
    }
    for(const button of document.querySelectorAll('.recent-card'))button.setAttribute('aria-pressed',String(button.item===choice));
  }
  function recent(target,item){
    const button=document.createElement('button');
    button.type='button';
    button.className='recent-card';button.item=item;
    const thumb=document.createElement('span');thumb.className='recent-thumb';
    try{thumb.innerHTML=C.labelSVG(C.validateDesign(item.design),null)}catch{thumb.textContent='—'}
    const info=document.createElement('span');
    const title=document.createElement('strong');title.textContent=item.name;
    const desc=document.createElement('small');desc.textContent=item.design?.w+' × '+item.design?.h+' mm';
    info.append(title,desc);button.append(thumb,info);
    button.onclick=()=>{
      previewHome(homeChoice===item?null:item);
      if(matchMedia('(max-width:760px)').matches)$('home').scrollTo(0,0);
    };
    button.ondblclick=()=>{previewHome(item);openHome('studio')};
    $(target).append(button);
  }
  function home(){
    $('recentDesigns').replaceChildren();
    $('examplesList').replaceChildren();
    if(!templates.length)$('recentDesigns').innerHTML='<p class="empty-library">Usa Archivo → Guardar para añadir el diseño actual a esta lista.</p>';
    for(const item of templates.slice(0,12))recent('recentDesigns',item);
    for(const [key,title] of Object.entries(examples))recent('examplesList',{name:title,example:key,design:template(key)});
    previewHome();
  }
  async function openHome(page){
    const item=homeChoice;
    if(item){
      if(design.objects.length&&!await confirmAction('¿Abrir «'+item.name+'» en lugar de la etiqueta actual? Se conservarán los formatos guardados.'))return;
      setDesign(item.design);
      if(item.example)importedName=item.name;
      else{
        activeFormat={id:item.id,name:item.name,cloud:false};
        $('templateMode').value='local';refreshTemplates();$('templates').value=item.id;
      }
      renderFormatStatus();persistDraft();
    }
    tab(page);
  }
  function printerStatus(){
    const p=printerProfile;
    const dst={system:'Sistema',tcp:'Red TCP/IP',com:'Serie COM',usb:'USB / cola Windows'};
    $('statusPrinter').querySelector('span').textContent=p.name+' · '+p.dpi+' dpi';
    $('statusPrinter').title='Configurar impresora · '+p.name;
    const props=[['Nombre',p.name],['Modelo',p.model||'Sin especificar'],['Salida',p.protocol==='driver'?'Controlador del sistema':p.protocol.toUpperCase()],['Conexión',dst[p.connection]],['Resolución',p.dpi+' dpi'],['Etiqueta',design.w+' × '+design.h+' mm'],['Papel',$('paperPreset').selectedOptions[0].textContent]];
    $('settingsPrinter').innerHTML='<dl>'+props.map(([k,v])=>'<dt>'+e(k)+'</dt><dd>'+e(v)+'</dd>').join('')+'</dl>';
  }
  function labelDetails(host){
    host.innerHTML='<h4>Etiqueta</h4><dl class="label-meta"><dt>Ancho</dt><dd>'+design.w+' mm</dd><dt>Alto</dt><dd>'+design.h+' mm</dd><dt>Objetos</dt><dd>'+design.objects.length+'</dd><dt>Resolución</dt><dd>'+printerProfile.dpi+' dpi</dd></dl>'+
    '<p>Selecciona un objeto para editar el contenido, la posición y las columnas vinculadas.</p><button type="button">Configurar etiqueta e impresora…</button>';
    host.querySelector('button').onclick=openPrinter;
  }
  function setPref(section){
    pref=section;
    for(const p of document.querySelectorAll('.prefs'))p.hidden=p.id!=='prefs-'+section;
    for(const b of document.querySelectorAll('[data-pref]'))b.setAttribute('aria-pressed',String(b.dataset.pref===section));
    $('fontPreview').hidden=section!=='fonts';
    $('prefsLabel').hidden=section==='fonts';
    $('prefsPreviewName').textContent=section==='fonts'?'Muestra tipográfica':'Etiqueta actual';
    $('prefsNote').textContent=section==='fonts'?'Texto, contador y logotipo':meta(design);
    $('backupSummary').textContent=templates.length+' formatos locales · '+displayCount(data.length)+' registros';
    if(section!=='fonts')paperView('prefsLabel',design,row());
    printerStatus();
    document.querySelector('.preferences').scrollTop=0;
  }
  function settings(section){pref=section;tab('settings')}
  function activeRow(){
    for(const tr of $('dataTable').querySelectorAll('tr[data-record]'))tr.setAttribute('aria-selected',String(+tr.dataset.record===rowIndex));
    const rec=row();
    $('recordTitle').textContent=rec?'Registro '+(rowIndex+1)+' de '+displayCount(data.length):'Registro activo';
    $('recordNote').textContent=rec?'Selecciona una fila para cambiar de registro.':'';
    const dst=$('recordFields');dst.replaceChildren();
    if(!rec)dst.innerHTML='<p>Al cargar registros podrás vincular sus columnas a textos, códigos y logotipos desde las propiedades de cada objeto.</p>';
    else for(const [key,value] of Object.entries(rec).slice(0,40)){
      const field=document.createElement('div'),k=document.createElement('strong'),v=document.createElement('span');
      k.textContent=key;v.textContent=String(value??'').slice(0,2000);field.append(k,v);dst.append(field);
    }
    if(!ready)return;
    if(activeTab==='home')previewHome(homeChoice);
    if(activeTab==='ai')aiView();
    if(activeTab==='settings'&&pref!=='fonts')paperView('prefsLabel',design,row());
  }
  function aiView(svg){
    const d=aiDraft||design;
    $('aiHeading').textContent=aiDraft?'Borrador editable':'Etiqueta actual';
    $('aiDimensions').textContent=meta(d);
    paperView('aiPreview',d,row(),svg);
    if(svg&&matchMedia('(max-width:760px)').matches)$('aiPreview').scrollIntoView({block:'center'});
  }
  function aiNotice(){
    $('aiNotice').textContent=$('aiMode').value==='local'?'El asistente local usa reglas y funciona sin conexión.':'El servicio remoto recibe la instrucción, los nombres de columna y el diseño con sus textos fijos. Las imágenes y los registros quedan en el dispositivo.';
  }
  function refreshViews(){
    if(!ready)return;
    if(activeTab==='home')home();
    if(activeTab==='settings')setPref(pref);
    if(activeTab==='ai')aiView();
    if(activeTab==='print'&&!printInProgress)previewPrint(previewPage);
  }
  function onPage(){
    $('statusPage').textContent=titles[activeTab];
    document.title='ASLabel360 PRO AI · '+titles[activeTab]+' · 1.1.10';
    if(activeTab!=='studio'&&tool!=='select')setTool('select');
    if(activeTab==='account')previewLogin();
    if(activeTab==='studio'&&!$('classicDrawer').hidden&&$('classicDrawer').dataset.panel==='properties')$('classicDrawer').scrollTop=0;
    if(activeTab==='data')activeRow();
    sync();
  }
  function panel(which,force=false){
    if(activeTab!=='studio')tab('studio');
    const drawer=$('classicDrawer');
    const same=!drawer.hidden&&drawer.dataset.panel===which;
    drawer.hidden=same&&!force;drawer.dataset.panel=which;
    for(const [key,id] of Object.entries({properties:'classicProperties',layers:'classicLayers',library:'classicLibrary'}))$(id).hidden=key!==which;
    $('drawerTitle').textContent=sections[which];
    if(!same)drawer.scrollTop=0;
    sync();
  }
  function setTool(next){
    if(next!=='select'&&activeTab!=='studio')tab('studio');
    tool=next;
    for(const b of document.querySelectorAll('.classic-toolbox [data-tool]'))b.setAttribute('aria-pressed',String(b.dataset.tool===tool));
    canvas.classList.toggle('placing',tool!=='select');
    if(tool!=='select'&&matchMedia('(max-width:920px)').matches)$('classicDrawer').hidden=true;
    sync();
  }
  function sync(){
    if(!ready)return;
    const o=current(),valid=!!o&&!o.locked;
    const editable=valid&&['text','counter','logo'].includes(o.type);
    $('classicToolName').textContent=tool==='select'&&o?name(o):names[tool];
    $('classicFont').disabled=$('classicSize').disabled=!editable;
    $('classicFont').value=C.fontName(o?.fontFamily||fontPrefs.labelFont);
    $('classicSize').value=+((o?.font||fontPrefs.textSize)*72/25.4).toFixed(1);
    for(const b of document.querySelectorAll('[data-style],[data-align],[data-classic=bigger],[data-classic=smaller]')){
      b.disabled=!editable;
      if(b.dataset.style)b.setAttribute('aria-pressed',String(!!o?.[b.dataset.style]));
      if(b.dataset.align)b.setAttribute('aria-pressed',String(o?.align===b.dataset.align));
    }
    for(const b of document.querySelectorAll('[data-drawer]'))b.setAttribute('aria-pressed',String(activeTab==='studio'&&!$('classicDrawer').hidden&&$('classicDrawer').dataset.panel===b.dataset.drawer));
    for(const b of document.querySelectorAll('[data-position],[data-classic="delete"],[data-classic="cut"],[data-classic="rotate"]'))b.disabled=!valid;
    for(const b of document.querySelectorAll('[data-classic="copy"]'))b.disabled=!o;
    for(const b of document.querySelectorAll('[data-classic="paste"]'))b.disabled=!clipboard;
    for(const b of document.querySelectorAll('[data-command="duplicateObject"]'))b.disabled=!o||o.type==='counter';
    for(const b of document.querySelectorAll('[data-command="undo"]'))b.disabled=!history.length;
    for(const b of document.querySelectorAll('[data-command="redo"]'))b.disabled=!future.length;
    const index=design.objects.indexOf(o);
    document.querySelector('[data-classic="up"]').disabled=!valid||index===design.objects.length-1;
    document.querySelector('[data-classic="down"]').disabled=!valid||index<=0;
    $('measure').textContent=design.w+' × '+design.h+' mm · '+design.objects.length+' objetos';
    if(activeTab!=='studio')$('designStatus').textContent='';
    refreshViews();
  }
  function edit(key,value){
    const o=current();
    if(!o||o.locked||!['text','counter','logo'].includes(o.type))return;
    backupState();o[key]=value;
    if(key==='font')fitTextBox(o);
    refresh();
  }
  function position(target){
    const o=current();if(!o||o.locked)return;
    const rad=(o.angle||0)*Math.PI/180;
    const dx=(Math.abs(o.w*Math.cos(rad))+Math.abs(o.h*Math.sin(rad))-o.w)/2;
    const dy=(Math.abs(o.h*Math.cos(rad))+Math.abs(o.w*Math.sin(rad))-o.h)/2;
    const targets={left:['x',dx],center:['x',(design.w-o.w)/2],right:['x',design.w-o.w-dx],
                   top:['y',dy],middle:['y',(design.h-o.h)/2],bottom:['y',design.h-o.h-dy]};
    const [axis,value]=targets[target];
    if(value<-.001||value+(axis==='x'?o.w:o.h)>(axis==='x'?design.w:design.h)+.001){
      toast('El objeto gira fuera de su marco. Ajusta el tamaño o el giro para alinearlo.');return;
    }
    backupState();o[axis]=Math.max(0,+value.toFixed(3));refresh();
  }
  function objectCommand(k){
    if(k==='help')return $('helpDialog').showModal();
    if(k==='theme')return $('toggleTheme').click();
    if(activeTab!=='studio')tab('studio');
    const o=current();
    if(k==='paste'){
      if(!clipboard)return toast('Copia un objeto primero.');
      if(clipboard.type==='counter'&&design.objects.some(x=>x.type==='counter'))return toast('Solo se admite un contador por etiqueta.');
      if(clipboard.w>design.w||clipboard.h>design.h)return toast('El objeto no cabe en el formato actual.');
      const paste={...clone(clipboard),id:C.uid(),locked:false};
      paste.x=Math.max(0,Math.min(design.w-paste.w,paste.x+2));paste.y=Math.max(0,Math.min(design.h-paste.h,paste.y+2));
      backupState();design.objects.push(paste);selected=paste.id;clipboard=clone(paste);refresh();return;
    }
    if(!o)return;
    if(k==='copy'){clipboard=clone(o);sync();return;}
    if(o.locked)return;
    if(k==='cut'){clipboard=clone(o);$('delObj').click();return}
    if(k==='bigger'||k==='smaller'){edit('font',Math.max(.5,Math.min(100,o.font+(k==='bigger'?1:-1)*25.4/72)));return}
    if(k==='rotate'){backupState();o.angle=((o.angle||0)+90)%360;refresh();return}
    const id={up:'upObj',down:'downObj',delete:'delObj'}[k];
    if(id)$(id)?.click();
  }
  function click(ev){
    const b=ev.target.closest('button');if(!b||b.disabled)return;
    const d=b.dataset;
    if(d.tool)return setTool(d.tool);
    if(d.drawer)return panel(d.drawer);
    if(d.zoom!==undefined){if(activeTab!=='studio')tab('studio');$('editorZoom').value=d.zoom;renderDesign();return}
    if(d.style)return edit(d.style,!current()?.[d.style]);
    if(d.align)return edit('align',d.align);
    if(d.position)return position(d.position);
    if(d.classic)return objectCommand(d.classic);
    if(d.pref)return setPref(d.pref);
    if(d.config)return settings(d.config);
  }
  function shortcuts(ev){
    if(!LicenseGate.allowed()||ev.defaultPrevented||document.querySelector('dialog[open]')||activeTab==='account'||ev.isComposing)return;
    const modifier=ev.ctrlKey||ev.metaKey,k=ev.key.toLowerCase();
    if(k==='escape'){
      if(tool!=='select')setTool('select');
      else if(!$('classicDrawer').hidden&&activeTab==='studio')panel($('classicDrawer').dataset.panel);
      return;
    }
    if(modifier&&['s','n','o','p'].includes(k)){
      ev.preventDefault();
      if(k==='p')return tab('print');
      return $({s:ev.shiftKey?'saveTemplateAs':'saveTemplate',n:'new',o:'openFormatFile'}[k]).click();
    }
    if(activeTab!=='studio'||['INPUT','SELECT','TEXTAREA'].includes(document.activeElement.tagName))return;
    if(modifier&&(k==='z'||k==='y')){ev.preventDefault();k==='y'||ev.shiftKey?redo():undo();return}
    if(modifier&&['x','c','v'].includes(k)){
      if(k==='c'&&String(window.getSelection()))return;
      ev.preventDefault();objectCommand({x:'cut',c:'copy',v:'paste'}[k]);return;
    }
    if(k==='delete'&&current()&&!current().locked){ev.preventDefault();objectCommand('delete')}
  }
  function place(ev){
    if(tool==='select'||ev.button!==0)return;
    ev.preventDefault();ev.stopImmediatePropagation();
    const t=tool,r=canvas.getBoundingClientRect(),x=(ev.clientX-r.left)/r.width*design.w,y=(ev.clientY-r.top)/r.height*design.h;
    const type=['rect','line','ellipse'].includes(t)?'shape':t;
    const existing=type==='counter'&&design.objects.some(o=>o.type==='counter');
    if(type==='counter')panel('properties',true);
    add(type,t==='line'?{shape:'line',h:1}:t==='ellipse'?{shape:'circle'}:{});
    const o=current();
    if(o&&!existing){
      const snap=v=>$('snap').checked?Math.round(v*2)/2:Math.round(v*10)/10;
      o.x=Math.max(0,Math.min(design.w-o.w,snap(x)));o.y=Math.max(0,Math.min(design.h-o.h,snap(y)));
      refresh();
    }
    setTool('select');
    if(type==='counter')$('props').querySelector('[data-prop="counterStart"]').focus({preventScroll:true});
  }
  function start(){
    ready=true;
    $('newForm').onsubmit=ev=>{
      ev.preventDefault();
      $('newLabel').close();
      setDesign({w:+$('newWidth').value,h:+$('newHeight').value,bg:'#ffffff',objects:[]});
      tab('studio');setTool('select');
    };
    $('newPreset').onchange=()=>{
      const pair=$('newPreset').value.match(/\d+/g);
      if(pair){$('newWidth').value=pair[0];$('newHeight').value=pair[1];}
      else $('newWidth').focus();
      syncOrientationInput('newOrientation','newWidth','newHeight');
    };
    $('newWidth').oninput=$('newHeight').oninput=()=>{$('newPreset').value='Personalizado';syncOrientationInput('newOrientation','newWidth','newHeight');};
    $('newOrientation').onchange=()=>changeOrientationInputs('newOrientation','newWidth','newHeight');
    $('newClose').onclick=$('newCancel').onclick=()=>$('newLabel').close();
    $('askClose').onclick=$('askCancel').onclick=()=>$('question').close('cancel');
    $('helpClose').onclick=()=>$('helpDialog').close();
    $('examplePicker').onchange=previewLogin;
    $('useExample').onclick=()=>openExample($('examplePicker').value);
    $('homeEdit').onclick=()=>openHome('studio');
    $('homePrint').onclick=()=>openHome('print');
    $('homePreview').onclick=()=>openHome('studio');
    $('exampleData').onclick=async()=>{
      if(data.length&&!await confirmAction('¿Reemplazar los registros activos por datos de ejemplo? La copia guardada se conserva.'))return;
      cancelSourceLoad();showFileCatalog(null);
      const rows=[
        ['0001','Café Premium','cafe','2'],['0002','Té Verde','te','3'],['0003','Café de grano','cafe-grano','1'],
        ['0004','Té negro','te-negro','1'],['0005','Cacao en polvo','cacao','4'],['0006','Manzanilla','manzanilla','2']
      ].map(([SKU,Nombre,slug,Copias])=>({SKU,Nombre,QR:'https://example.com/'+slug,Copias}));
      setData(rows,{name:'Productos de ejemplo',kind:'manual'});
      sourceStatus('Ejemplo cargado en memoria. Elige una fila para activar el registro.');
    };
    $('printZoom').onchange=()=>$('printPreview').style.setProperty('--magnify',$('printZoom').value);
    $('fullScreen').hidden=!document.fullscreenEnabled;
    $('fullScreen').onclick=run(async()=>{
      if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();
    });
    document.addEventListener('fullscreenchange',()=>{$('fullScreen').title=document.fullscreenElement?'Salir de pantalla completa':'Pantalla completa'});
    for(const f of Object.keys(C.fonts))$('classicFont').add(new Option(f,f));
    $('classicFont').onchange=()=>edit('fontFamily',$('classicFont').value);
    $('classicSize').onchange=()=>{
      const pt=+$('classicSize').value;if(pt>=1.5&&pt<=283)edit('font',pt*25.4/72);else sync();
    };
    $('closeClassicDrawer').onclick=()=>{$('classicDrawer').hidden=true;sync()};
    document.addEventListener('click',click);
    document.addEventListener('keydown',shortcuts);
    canvas.addEventListener('pointerdown',place,true);
    // The SVG is refreshed on selection. Match the two taps by object ID,
    // because some browsers suppress dblclick after the SVG changes.
    let tap=null;
    canvas.addEventListener('pointerdown',ev=>{
      const id=ev.target.dataset.id;
      if(tool!=='select'||!ev.isPrimary||ev.button!==0||!id||ev.target.dataset.resize){tap=null;return}
      const now=performance.now();
      if(tap&&tap.id===id&&selected===id&&now-tap.time<470&&Math.hypot(ev.clientX-tap.x,ev.clientY-tap.y)<9){
        ev.preventDefault();ev.stopImmediatePropagation();
        tap=null;panel('properties',true);
        $('props').querySelector('textarea, input, select')?.focus({preventScroll:true});
      }else tap={id,time:now,x:ev.clientX,y:ev.clientY};
    },true);
    canvas.addEventListener('pointermove',ev=>{
      if(tap&&Math.hypot(ev.clientX-tap.x,ev.clientY-tap.y)>8)tap=null;
    });
    for(const b of document.querySelectorAll('.example'))b.addEventListener('click',()=>{$('prompt').focus()});
    for(const dialog of document.querySelectorAll('dialog'))dialog.addEventListener('close',()=>{
      if(dialog.contains($('toast')))document.body.append($('toast'));
    });
    setTool('select');onPage();
  }
  return {start,onPage,sync,ask,confirm:confirmAction,newLabel,name,template,openExample,settings,aiNotice,aiView,activeRow,printerStatus,refreshViews,labelDetails};
})();
