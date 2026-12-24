<?php
declare(strict_types=1);
ini_set('display_errors','0');
header('Content-Type: application/json; charset=UTF-8');
header('Cache-Control: private, no-store');
header('X-Content-Type-Options: nosniff');
function responder($data,int $code=200): void {
    http_response_code($code);
    echo json_encode($data,JSON_UNESCAPED_UNICODE);
    exit;
}
function errorCliente(string $msg,int $code=400): void { responder(['error'=>$msg],$code); }
set_exception_handler(function(Throwable $error){
    errorCliente('Servicio temporalmente no disponible. Inténtalo de nuevo más tarde.',503);
});
$accion=$_GET['accion']??'';
$method=$_SERVER['REQUEST_METHOD'];
if ($method==='POST') {
    if(($_SERVER['HTTP_X_LINEA']??'')!=='1'||($_SERVER['HTTP_SEC_FETCH_SITE']??'same-origin')!=='same-origin')errorCliente('Solicitud inválida.',403);
    $raw=file_get_contents('php://input',false,null,0,8193);
    if(strlen($raw)>8192)errorCliente('Solicitud demasiado grande.',413);
    $input=json_decode($raw,true);
    if(!is_array($input))errorCliente('Solicitud inválida.');
} elseif($method!=='GET'||!in_array($accion,['publicas','lista'],true))errorCliente('Método inválido.',405);
umask(0077);
$dir=dirname(__DIR__,2).'/.linea-melodica';
if(!is_dir($dir)&&!mkdir($dir,0700)&&!is_dir($dir))errorCliente('No se pudo abrir la bandeja.',503);
$db=new PDO('sqlite:'.$dir.'/opiniones.sqlite',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
$db->exec("PRAGMA busy_timeout=3000;
 CREATE TABLE IF NOT EXISTS opiniones(id INTEGER PRIMARY KEY,artista TEXT,rol TEXT,cancion TEXT,opinion TEXT,estado TEXT,permiso INTEGER,creada INTEGER);
 CREATE TABLE IF NOT EXISTS limites(clave TEXT PRIMARY KEY,n INTEGER,vence INTEGER)");
if($accion==='publicas'){
 responder($db->query("SELECT artista,rol,cancion,opinion FROM opiniones WHERE estado='aprobada' AND permiso=1 ORDER BY id DESC")->fetchAll());
}
function limite(int $cantidad):void{
 global $db,$accion;
 $ahora=time();
 $db->exec("DELETE FROM limites WHERE vence<$ahora");
 $key=hash('sha256',$accion.'|'.($_SERVER['REMOTE_ADDR']??''));
 $db->prepare('INSERT INTO limites VALUES(?,1,?) ON CONFLICT(clave) DO UPDATE SET n=n+1')->execute([$key,$ahora+600]);
 $q=$db->prepare('SELECT n FROM limites WHERE clave=?');
 $q->execute([$key]);
 if($q->fetchColumn()>$cantidad)errorCliente('Espera unos minutos antes de volver a intentarlo.',429);
}
if($accion==='enviar'){
 limite(6);
 $datos=[];
 foreach(['artista'=>90,'rol'=>20,'cancion'=>100,'opinion'=>450] as $key=>$max){
    if(!is_string($input[$key]??''))errorCliente('Revisa los datos.');
    $v=trim($input[$key]??'');
    if(($key!=='cancion'&&$v==='')||preg_match_all('/./us',$v)>$max)errorCliente('Revisa los campos del formulario.');
    $datos[]=$v;
 }
 if(!in_array($datos[1],['Artista','Banda','Productor','Productora','Representante'],true))errorCliente('Selecciona tu rol.');
 $consent=($input['permiso']??false)===true;
 $db->prepare('INSERT INTO opiniones(artista,rol,cancion,opinion,estado,permiso,creada) VALUES(?,?,?,?,?,?,?)')
    ->execute(array_merge($datos,[$consent?'pendiente':'privada',(int)$consent,time()]));
 if(function_exists('mail'))@mail('teomusicrecords@gmail.com','Nueva opinion en Linea Melodica','Revisa la bandeja privada en https://lineamelodica.cl/admin/');
 responder(['ok'=>true],201);
}
session_set_cookie_params(['secure'=>true,'httponly'=>true,'samesite'=>'Strict','path'=>'/api/']);
ini_set('session.use_strict_mode','1');
session_start();
if($accion==='salir'){session_destroy();responder(['ok'=>true]);}
$hash=getenv('OPINIONES_HASH')?:trim((string)@file_get_contents($dir.'/admin.sha256'));
if(!preg_match('/^[0-9a-f]{64}$/D',$hash))errorCliente('Falta configurar la clave de administración.',503);
if($accion==='entrar'){
 limite(10);
 if(!is_string($input['clave']??null)||!hash_equals($hash,hash('sha256',$input['clave'])))errorCliente('Clave incorrecta.',401);
 session_regenerate_id(true);
 $_SESSION=['hash'=>$hash,'hasta'=>time()+3600];
}
if(($_SESSION['hash']??'')!==$hash||($_SESSION['hasta']??0)<time())errorCliente('Vuelve a iniciar sesión.',401);
if($accion==='moderar'){
 $estado=$input['estado']??'';
 if(!in_array($estado,['aprobada','rechazada'],true)||!is_int($input['id']??null))errorCliente('Decisión inválida.');
 $q=$db->prepare('UPDATE opiniones SET estado=? WHERE id=? AND permiso=1');
 $q->execute([$estado,$input['id']]);
 if(!$q->rowCount())errorCliente('Esta opinión no se puede publicar.',403);
}
responder($db->query('SELECT id,artista,rol,cancion,opinion,estado FROM opiniones ORDER BY id DESC')->fetchAll());
