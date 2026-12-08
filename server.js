const express=require('express'),crypto=require('crypto'),fs=require('fs'),path=require('path');
const app=express();app.set('trust proxy',1);app.use(express.json({limit:'20kb'}));
const ADMIN=process.env.ADMIN_KEY;
if(!ADMIN||ADMIN.length<6){console.error('ADMIN_KEY manquant (6 caractères minimum) : à saisir dans Render > Environment');process.exit(1)}
const SECRET=process.env.SESSION_SECRET||crypto.createHash('sha256').update('s:'+ADMIN).digest('hex');
const DB=process.env.DATA_FILE||path.join(__dirname,'data','agents.json');
fs.mkdirSync(path.dirname(DB),{recursive:true});
const load=()=>{try{return JSON.parse(fs.readFileSync(DB))}catch{return[]}};
const save=a=>fs.writeFileSync(DB,JSON.stringify(a,null,1));
const hash=(c,s)=>crypto.scryptSync(c,s,32).toString('hex');
const eq=(a,b)=>a.length===b.length&&crypto.timingSafeEqual(Buffer.from(a),Buffer.from(b));
const sign=p=>{const b=Buffer.from(JSON.stringify(p)).toString('base64url');return b+'.'+crypto.createHmac('sha256',SECRET).update(b).digest('base64url')};
const verify=t=>{if(!t)return;const[b,s]=t.split('.');if(!s)return;const e=crypto.createHmac('sha256',SECRET).update(b).digest('base64url');if(!eq(s,e))return;try{const p=JSON.parse(Buffer.from(b,'base64url'));return p.exp>Date.now()?p:undefined}catch{}};
const cookie=r=>((r.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('s='))||'').slice(2);
const sess=r=>{const p=verify(cookie(r));if(!p)return;if(p.role==='agent'){const a=load().find(x=>x.id===p.id);if(!a||!a.active)return}return p};
const isAdmin=r=>{const s=sess(r);return (s&&s.role==='admin')||eq(String(r.headers['x-admin-key']||''),ADMIN)};
const tries=new Map();
const limited=ip=>{const n=Date.now(),a=(tries.get(ip)||[]).filter(t=>n-t<600e3);tries.set(ip,a);return a.length>=10};
const fail=ip=>{const a=tries.get(ip)||[];a.push(Date.now());tries.set(ip,a)};
app.post('/api/login',(q,r)=>{
  if(limited(q.ip))return r.status(429).json({error:'Trop d’essais. Patientez 10 minutes.'});
  const{id='',code=''}=q.body||{};let role;const L=load();
  if(id==='admin'&&eq(String(code),ADMIN))role='admin';
  else{const a=L.find(x=>x.id===id&&x.active);if(a&&eq(hash(String(code),a.salt),a.hash)){role='agent';a.last=new Date().toISOString();a.count=(a.count||0)+1;save(L)}}
  if(!role){fail(q.ip);return r.status(401).json({error:'Identifiant ou clé incorrect, ou accès désactivé'})}
  tries.delete(q.ip);
  r.setHeader('Set-Cookie','s='+sign({id,role,exp:Date.now()+12*3600e3})+'; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=43200');
  r.json({ok:true,role});
});
app.post('/api/logout',(q,r)=>{r.setHeader('Set-Cookie','s=; Max-Age=0; Path=/');r.json({ok:true})});
app.get('/api/me',(q,r)=>{const s=sess(q);s?r.json({id:s.id,role:s.role}):r.status(401).json({})});
const adm=(q,r,n)=>isAdmin(q)?n():r.status(403).json({error:'Réservé à l’administrateur'});
app.get('/api/agents',adm,(q,r)=>r.json(load().map(({salt,hash,...a})=>a)));
app.post('/api/agents',adm,(q,r)=>{
  const{name,id,site=''}=q.body||{};if(!name||!/^[a-z0-9._-]{3,30}$/i.test(id||''))return r.status(400).json({error:'Nom et identifiant (3 à 30 caractères, sans espace) requis'});
  const L=load();if(id==='admin'||L.some(x=>x.id===id))return r.status(409).json({error:'Identifiant déjà pris'});
  const code=crypto.randomBytes(5).toString('hex').toUpperCase(),salt=crypto.randomBytes(8).toString('hex');
  L.push({id,name:String(name).slice(0,80),site:String(site).slice(0,80),active:true,salt,hash:hash(code,salt),created:new Date().toISOString(),count:0});save(L);
  r.json({id,code});
});
app.patch('/api/agents/:id',adm,(q,r)=>{const L=load(),a=L.find(x=>x.id===q.params.id);if(!a)return r.sendStatus(404);
  if(typeof q.body.active==='boolean')a.active=q.body.active;
  if(q.body.resetCode){const c=crypto.randomBytes(5).toString('hex').toUpperCase();a.salt=crypto.randomBytes(8).toString('hex');a.hash=hash(c,a.salt);save(L);return r.json({code:c})}
  save(L);r.json({ok:true})});
app.delete('/api/agents/:id',adm,(q,r)=>{save(load().filter(x=>x.id!==q.params.id));r.json({ok:true})});
const open=['/login.html','/manifest.webmanifest','/icon.svg'];
app.use((q,r,n)=>open.includes(q.path)||sess(q)?n():(q.path.startsWith('/api/')?r.sendStatus(401):r.redirect('/login.html')));
app.use((q,r,n)=>q.path==='/admin.html'&&sess(q)?.role!=='admin'?r.redirect('/login.html'):n());
const OPS=process.env.OPS_FILE||path.join(path.dirname(DB),'ops.json');
const loadOps=()=>{try{return JSON.parse(fs.readFileSync(OPS))}catch{return[]}};
const day=t=>new Date(new Date(t).getTime()+3600e3).toISOString().slice(0,10);
app.post('/api/ops',(q,r)=>{
  const s=sess(q);if(!s)return r.sendStatus(401);
  const d=(q.body||{}).data;if(!d||typeof d!=='object')return r.status(400).json({error:'Données manquantes'});
  const data={};Object.keys(d).slice(0,20).forEach(k=>{data[String(k).slice(0,60)]=String(d[k]).slice(0,100)});
  const L=loadOps();L.push({id:s.id,t:new Date().toISOString(),type:'test',data});
  fs.writeFileSync(OPS,JSON.stringify(L.slice(-20000)));r.json({ok:true});
});
app.get('/api/ops',adm,(q,r)=>{
  const L=loadOps(),today=day(Date.now()),sum={};
  L.forEach(o=>{const x=sum[o.id]||(sum[o.id]={id:o.id,total:0,today:0,last:null});x.total++;if(day(o.t)===today)x.today++;x.last=o.t});
  const f=String(q.query.agent||'');
  r.json({summary:Object.values(sum),ops:L.filter(o=>!f||o.id===f).slice(-300).reverse()});
});
const PUB=path.join(__dirname,'public');
const ORIGIN=process.env.APP_ORIGIN||'https://animuk-gestion.github.io/IMC_ISTM/';
const rd=f=>{try{return fs.readFileSync(path.join(PUB,f),'utf8')}catch{return''}};
const INJ=rd('inject.js')+'\n'+rd('shortcuts.js');
app.get(['/','/index.html'],async(q,r,n)=>{try{
  let t,base='';const local=path.join(PUB,'app.html');
  if(fs.existsSync(local))t=fs.readFileSync(local,'utf8');
  else{const f=await fetch(ORIGIN,{signal:AbortSignal.timeout(10000)});t=await f.text();base='<base href="'+ORIGIN+'">'}
  if(!/<html/i.test(t))return n();
  const inj=base+'<link rel="manifest" href="'+q.protocol+'://'+q.get('host')+'/manifest.webmanifest"><script>'+INJ+'</script>';
  r.type('html').send(/<head[^>]*>/i.test(t)?t.replace(/<head[^>]*>/i,m=>m+inj):inj+t);
}catch(e){n()}});
app.use(express.static(PUB));
app.listen(process.env.PORT||3000,()=>console.log('JOMATOPFE prêt'));
