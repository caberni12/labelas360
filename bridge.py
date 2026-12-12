"""AS Label360 local print bridge. Python 3.9+, no external dependencies."""
import base64, hashlib, sys, ctypes, ipaddress, json, os, re, secrets, socket, subprocess, tempfile, webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError
ROOT = Path(__file__).resolve().parent
HOST, PORT = '127.0.0.1', 17360
ORIGIN = f'http://{HOST}:{PORT}'
VERSION = "1.1.5"
TOKEN = secrets.token_urlsafe(32)
MAX = 18 * 1024 * 1024
PROTOCOLS = {'zpl','tspl','epl','cpcl'}
STATIC = {'index.html','license-config.js','license.js','style.css','classic.js','theme.js','scanner.js','core.js','format.js','designer-menu.js','raw-print.js','app.js','agent.js','cloud.js','xlsx.js','data-sources.js','manifest.webmanifest','sw.js','icon.svg','icon-192.png','icon-512.png','vendor/qr.js','vendor/patterns.js','vendor/zxing.js','vendor/sql-asm.js'}
def build_id():
    digest=hashlib.sha256(str(ROOT).encode('utf-8'))
    for name in sorted(STATIC | {'bridge.py'}):
        digest.update(name.encode()); digest.update((ROOT/name).read_bytes())
    return digest.hexdigest()
def powershell(code, env=None):
    if os.name != 'nt': raise ValueError('Esta conexión requiere Windows.')
    result = subprocess.run(['powershell.exe','-NoProfile','-NonInteractive','-Command',code],env={**os.environ,**(env or {})},capture_output=True,timeout=40)
    if result.returncode: raise OSError(result.stderr.decode('utf-8','replace').strip()[:500] or 'Error de Windows.')
    return result.stdout.decode('utf-8-sig','replace').strip()
def devices():
    out=powershell("[Console]::OutputEncoding=[Text.Encoding]::UTF8; $ErrorActionPreference='Stop'; $q=@(Get-CimInstance Win32_Printer | ForEach-Object {$_.Name}); $p=@([System.IO.Ports.SerialPort]::GetPortNames()); @{queues=$q;ports=$p}|ConvertTo-Json -Compress")
    return json.loads(out)
def target(p):
    if p.get('protocol') not in PROTOCOLS: raise ValueError('Lenguaje RAW no admitido.')
    c=p.get('connection')
    if c=='tcp':
        ip=ipaddress.IPv4Address(p.get('ip','')); port=int(p.get('port',9100))
        if not any(ip in ipaddress.IPv4Network(n) for n in ('10.0.0.0/8','172.16.0.0/12','192.168.0.0/16','169.254.0.0/16')): raise ValueError('Usa la IPv4 privada de una impresora de la red local.')
        if not 1<=port<=65535: raise ValueError('Puerto inválido.')
        return c,(str(ip),port)
    if c=='usb':
        q=p.get('queue','');
        if not isinstance(q,str) or not q or len(q)>250: raise ValueError('Cola inválida.')
        return c,q
    if c=='com':
        port=p.get('com',''); baud=p.get('baud'); bits=p.get('bits'); parity=p.get('parity'); stop=p.get('stop'); flow=p.get('flow')
        if not isinstance(port,str) or not re.fullmatch(r'COM[1-9][0-9]{0,3}',port) or baud not in (9600,19200,38400,57600,115200) or bits not in (7,8) or parity not in ('None','Even','Odd') or stop not in ('One','Two') or flow not in ('None','XOnXOff','RequestToSend'): raise ValueError('Configuración serial inválida.')
        return c,(port,baud,bits,parity,stop,flow)
    raise ValueError('Conexión directa inválida.')
def spool(queue,data):
    if os.name!='nt': raise ValueError('La cola RAW requiere Windows.')
    from ctypes import wintypes as W
    dll=ctypes.WinDLL('winspool.drv',use_last_error=True)
    class DOC(ctypes.Structure): _fields_=[('name',W.LPWSTR),('output',W.LPWSTR),('datatype',W.LPWSTR)]
    signatures={'OpenPrinterW':([W.LPWSTR,ctypes.POINTER(W.HANDLE),ctypes.c_void_p],W.BOOL),'StartDocPrinterW':([W.HANDLE,W.DWORD,ctypes.POINTER(DOC)],W.DWORD),'StartPagePrinter':([W.HANDLE],W.BOOL),'WritePrinter':([W.HANDLE,ctypes.c_void_p,W.DWORD,ctypes.POINTER(W.DWORD)],W.BOOL),'EndPagePrinter':([W.HANDLE],W.BOOL),'EndDocPrinter':([W.HANDLE],W.BOOL),'AbortPrinter':([W.HANDLE],W.BOOL),'ClosePrinter':([W.HANDLE],W.BOOL)}
    for name,(args,ret) in signatures.items(): f=getattr(dll,name); f.argtypes=args; f.restype=ret
    def check(v):
        if not v: raise ctypes.WinError(ctypes.get_last_error())
    handle=W.HANDLE(); check(dll.OpenPrinterW(queue,ctypes.byref(handle),None)); started=False
    try:
        doc=DOC('AS Label360',None,'RAW');check(dll.StartDocPrinterW(handle,1,ctypes.byref(doc)));started=True;check(dll.StartPagePrinter(handle));written=W.DWORD();buf=ctypes.create_string_buffer(data);check(dll.WritePrinter(handle,buf,len(data),ctypes.byref(written)))
        if written.value!=len(data): raise OSError('Envío parcial; comprueba la cola antes de reintentar.')
        check(dll.EndPagePrinter(handle));check(dll.EndDocPrinter(handle));started=False
    finally:
        if started: dll.AbortPrinter(handle)
        dll.ClosePrinter(handle)
def serial_send(args,data=None):
    port,baud,bits,parity,stop,flow=args
    env=dict(zip(('ASL_COM','ASL_BAUD','ASL_BITS','ASL_PARITY','ASL_STOP','ASL_FLOW'),map(str,args)))
    path=None
    try:
        if data is not None:
            with tempfile.NamedTemporaryFile(delete=False) as f: f.write(data);path=f.name
            env['ASL_FILE']=path
        code="$ErrorActionPreference='Stop'; $s=New-Object System.IO.Ports.SerialPort; $s.PortName=$env:ASL_COM; $s.BaudRate=[int]$env:ASL_BAUD; $s.DataBits=[int]$env:ASL_BITS; $s.Parity=$env:ASL_PARITY; $s.StopBits=$env:ASL_STOP; $s.Handshake=$env:ASL_FLOW; $s.WriteTimeout=30000; try {$s.Open();" + ("$b=[IO.File]::ReadAllBytes($env:ASL_FILE); $s.Write($b,0,$b.Length);" if data is not None else '') + "} finally {$s.Dispose()}"
        powershell(code,env)
    finally:
        if path: os.unlink(path)
def execute(action,p,data=None):
    if action=='devices': return devices()
    c,d=target(p)
    if action=='test':
        if c=='tcp':
            with socket.create_connection(d,timeout=5): pass
        elif c=='usb':
            if d not in devices()['queues']: raise ValueError('No se encontró la cola Windows.')
        else: serial_send(d)
        return {'message':'Conexión disponible. No confirma el lenguaje ni el estado físico de impresión.'}
    if action!='print' or not data: raise ValueError('Solicitud inválida.')
    if c=='tcp':
        with socket.create_connection(d,timeout=8) as sock: sock.settimeout(30);sock.sendall(data)
    elif c=='usb': spool(d,data)
    else: serial_send(d,data)
    return {'message':'Datos enviados al destino. Comprueba la impresión física; no se confirma salida de papel.'}
def generate_design(req):
    key=os.environ.get('OPENAI_API_KEY','').strip()
    model=os.environ.get('ASL_AI_MODEL','').strip()
    if not key or not model: raise ValueError('Configura OPENAI_API_KEY y ASL_AI_MODEL en el entorno de Windows antes de iniciar el puente.')
    prompt=req.get('prompt','')
    if not isinstance(prompt,str) or not 0<len(prompt)<=3000: raise ValueError('Instrucción inválida.')
    context={k:req.get(k) for k in ('prompt','operation','columns','design')}
    if len(json.dumps(context))>80000: raise ValueError('Contexto demasiado grande.')
    rules=('Eres un diseñador de etiquetas impresas. Devuelve exclusivamente un objeto JSON con w,h,bg,objects. '
           'Dimensiones en mm, w,h de 10 a 300. Cada objeto tiene type (text,barcode,qr,shape,logo,counter), x,y,w,h, '
           'value (texto), font (mm), color,bg (hex), bold (boolean), align (left,center,right), angle (0), bind (nombre de columna o vacío). '
           'Los códigos barcode usan format CODE128, CODE39, CODE93, EAN13, EAN8, UPCA, ITF o ITF14. Usa valores válidos; '
           'si no se proporcionan usa ejemplos explícitos en los valores, no inventes datos reales. QR usa value como texto. '
           'Counter usa counterStart y counterEnd enteros, solo uno. Todos los objetos deben caber en el papel y no superponerse. '
           'No incluyas HTML, SVG, scripts, imágenes ni claves. Usa textos breves legibles, contraste alto y espacio para códigos. '
           'En revisión conserva geometría y estructura no afectadas; el contexto incluye textos fijos pero no imágenes ni registros externos, '
           'no añadas imágenes. Usa las instrucciones explícitas del usuario. Devuelve únicamente JSON.')
    body={'model':model,'instructions':rules,'input':json.dumps(context,ensure_ascii=False),'text':{'format':{'type':'json_object'}},'max_output_tokens':6000,'store':False}
    try:
        r=Request('https://api.openai.com/v1/responses',data=json.dumps(body).encode(),headers={'Authorization':'Bearer '+key,'Content-Type':'application/json'},method='POST')
        with urlopen(r,timeout=100) as response: result=json.load(response)
    except HTTPError as err: raise ValueError('Servicio IA: HTTP '+str(err.code)+'. Revisa modelo, permisos y saldo.') from None
    except (URLError,TimeoutError): raise ValueError('No se pudo conectar al servicio IA.') from None
    parts=[c['text'] for item in result.get('output',[]) if item.get('type')=='message' for c in item.get('content',[]) if c.get('type')=='output_text']
    if not parts: raise ValueError('El servicio IA no devolvió un diseño.')
    design=json.loads(''.join(parts))
    if not isinstance(design,dict) or not isinstance(design.get('objects'),list) or len(design['objects'])>100: raise ValueError('Diseño IA inválido.')
    return design
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*a,**kw): super().__init__(*a,directory=str(ROOT),**kw)
    def json_response(self,status,obj):
        body=json.dumps(obj,ensure_ascii=False).encode();self.send_response(status);self.send_header('Content-Type','application/json; charset=utf-8');self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body)
    def end_headers(self):
        if not urlsplit(self.path).path.startswith('/api/'):
            self.send_header('Cache-Control','no-store, no-cache, must-revalidate')
            self.send_header('X-Content-Type-Options','nosniff')
        super().end_headers()
    def valid_host(self): return self.headers.get('Host')==f'{HOST}:{PORT}'
    def do_GET(self):
        if not self.valid_host(): return self.json_response(403,{'error':'Host no permitido'})
        path=urlsplit(self.path).path
        if path=='/api/version':
            return self.json_response(200,{'app':'ASLabel360','version':VERSION,'build':BUILD_ID})
        if path=='/api/session':
            if self.headers.get('Sec-Fetch-Site') not in (None,'same-origin','none') or self.headers.get('Origin') not in (None,ORIGIN): return self.json_response(403,{'error':'Origen no permitido'})
            return self.json_response(200,{'token':TOKEN})
        if path=='/': self.path='/index.html'
        elif path[1:] not in STATIC: return self.json_response(404,{'error':'Archivo no disponible'})
        if 'If-Modified-Since' in self.headers: del self.headers['If-Modified-Since']
        return super().do_GET()
    def do_HEAD(self): self.send_error(405)
    def do_POST(self):
        if not self.valid_host() or self.headers.get('Origin')!=ORIGIN or not secrets.compare_digest(self.headers.get('X-ASL-Token',''),TOKEN): return self.json_response(403,{'error':'Origen o sesión no permitidos'})
        try:
            action=urlsplit(self.path).path.removeprefix('/api/')
            if action not in ('devices','test','print','design'): raise ValueError('Acción no disponible')
            n=int(self.headers.get('Content-Length','0'))
            if not 0<n<=MAX or self.headers.get('Content-Type')!='application/json': raise ValueError('Solicitud demasiado grande o inválida.')
            req=json.loads(self.rfile.read(n));
            if action=='design': return self.json_response(200,generate_design(req))
            p=req.get('profile',{});data=base64.b64decode(req['data'],validate=True) if action=='print' else None
            if data is not None and len(data)>12*1024*1024: raise ValueError('Lote demasiado grande.')
            self.json_response(200,execute(action,p,data))
        except Exception as e: self.json_response(400,{'error':str(e)[:500]+' Verifica el destino antes de reintentar.'})
class LocalServer(ThreadingHTTPServer):
    allow_reuse_address = os.name != 'nt'
    def server_bind(self):
        if os.name == 'nt':
            self.socket.setsockopt(socket.SOL_SOCKET,socket.SO_EXCLUSIVEADDRUSE,1)
        super().server_bind()

def launch_url():
    return ORIGIN+'/?v=115&launch='+secrets.token_hex(8)

def same_build_running():
    try:
        with urlopen(Request(ORIGIN+'/api/version',headers={'Cache-Control':'no-cache'}),timeout=2) as response:
            info=json.loads(response.read(4096))
        return info.get('app')=='ASLabel360' and info.get('version')==VERSION and info.get('build')==BUILD_ID
    except Exception:
        return False

def open_current():
    url=launch_url()
    print('ASLabel360 PRO AI '+VERSION+' | '+url,flush=True)
    if '--no-browser' not in sys.argv and not webbrowser.open(url):
        print('Abre la direccion indicada en Chrome o Edge.',flush=True)

def main():
    global BUILD_ID
    if sys.version_info < (3,9):
        print('ERROR: Se requiere Python 3.9 o superior.'); return 1
    try: BUILD_ID=build_id()
    except OSError as error:
        print('ERROR: Proyecto incompleto: '+str(error)); return 1
    print('ASLabel360 PRO AI '+VERSION+'\nCarpeta: '+str(ROOT),flush=True)
    while True:
        try: server=LocalServer((HOST,PORT),Handler); break
        except OSError as error:
            if same_build_running():
                print('Esta misma version y carpeta ya estan en ejecucion.',flush=True)
                open_current(); return 0
            print('ERROR: El puerto 17360 esta ocupado o no esta disponible. No se abrira una version antigua.\nCierra la ventana CMD de la version anterior (Ctrl+C) y sus pestanas. No se cerraran procesos automaticamente.\nDetalle: '+str(error),flush=True)
            if '--no-browser' in sys.argv or not sys.stdin.isatty(): return 2
            try:
                if input('Presiona ENTER para reintentar, o escribe S para salir: ').strip().lower()=='s': return 2
            except (EOFError,KeyboardInterrupt): return 2
    with server:
        open_current()
        print('Manten esta ventana abierta. Ctrl+C para finalizar.',flush=True)
        try: server.serve_forever()
        except KeyboardInterrupt: pass
    return 0

if __name__=='__main__':
    sys.exit(main())
