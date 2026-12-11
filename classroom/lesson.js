const frame=document.querySelector('#scene'), quick=document.querySelector('#quick'), msg=document.querySelector('#msg');
let view, live, busy=false;
const loaded={basic:new Set(),plugin:new Set()};
function button(text,fn){const b=document.createElement('button');b.textContent=text;b.onclick=async()=>{try{await fn();}catch(e){msg.textContent=e.message;}};quick.append(b);return b;}
async function post(path){const r=await fetch(path,{method:'POST',headers:{'X-Classroom':'local'}});if(!r.ok)throw Error('课堂窗口未就绪');}
function importButton(label, names) {
 const b=button(label,()=>imports(names));
 b.disabled=true;
 const expected='/'+view;
 const enable=()=>{
   if(frame.contentWindow.location.pathname===expected && frame.contentDocument.readyState==='complete'){
     b.disabled=false;frame.removeEventListener('load',enable);
   }
 };
 frame.addEventListener('load',enable);
}
function show(v){
 if(busy)return;view=v;msg.textContent='';quick.replaceChildren();
 document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)));
 const headings={board:'任务在做什么？用了多少 Token？上次的要求在哪里？',basic:'基础实例 · 仅内置文本解析器',plugin:'扩展实例 · 同一宿主加载独立 JSONL JAR',contributions:'A 主讲 · 四人实际贡献',requirements:'课程要求与本地证据',guide:'A 单人十分钟操作单'};
 document.querySelector('#lead').textContent=headings[v];
 if(v==='board'){
   frame.src='/board?agent=codex&session=class-b'+(live?'':'&mode=demo');
   button('继续会话 B',()=>window.open('/continue','classB','popup,width=880,height=550')).disabled=!live;
   button('本地回放',()=>{frame.src='/board?agent=codex&mode=demo&session=class-b';});
   button('粘贴到空白记事本',()=>post('/window/pad'));
   button('打开导出',()=>{window.open('/exported','_blank','noopener');});
 }else if(v==='basic'||v==='plugin'){
   frame.src='/'+v;importButton(v==='basic'?'导入 campus.txt':'导入两份样例',v==='basic'?['campus.txt']:['campus.txt','quota.jsonl']);
   if(v==='plugin')importButton('导入坏行文件',['bad.txt']);
 }else frame.src=v==='guide'?'/guide.html':'/evidence/'+v+'.html';
}
async function imports(names){
 if(busy)return;busy=true;
 try{
  for(const name of names){
   if(loaded[view].has(name))continue;
   const d=frame.contentDocument,form=d.getElementById('upload'),file=d.getElementById('file'),status=d.getElementById('status');
   if(!form)throw Error('页面正在加载，请稍后再点');
   const r=await fetch('/samples/'+name);if(!r.ok)throw Error('样例读取失败');
   const transfer=new DataTransfer();transfer.items.add(new File([await r.arrayBuffer()],name));file.files=transfer.files;file.dispatchEvent(new Event('change'));form.requestSubmit();
   for(let i=0;i<100&&form.querySelector('button').disabled;i++)await new Promise(a=>setTimeout(a,50));
   if(status.dataset.error==='true'){msg.textContent=status.textContent;return;}
   if(!status.textContent.includes('已导入'))throw Error('文件尚未完成导入');
   loaded[view].add(name);
  }
  msg.textContent='样例已导入，点错误时段并选 R-17';
 }finally{busy=false;}
}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>show(b.dataset.view));
async function updateStatus() {
 try {
  const status=await (await fetch('/health')).json();
  if(live===undefined){live=status.live;show('board');}
  const output=document.querySelector('#resume-result');
  output.textContent=status.result;
  output.hidden=!status.result;
 } catch { msg.textContent='课堂服务连接失败，请重新启动课堂入口。'; }
}
updateStatus();
setInterval(updateStatus,1000);
