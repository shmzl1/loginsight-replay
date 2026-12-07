const form=document.querySelector('form'),input=document.querySelector('#prompt'),answer=document.querySelector('#answer');
form.onsubmit=async e=>{e.preventDefault();const r=await fetch('/submit',{method:'POST',headers:{'Content-Type':'application/json','X-Classroom':'local'},body:JSON.stringify({prompt:input.value.trim()})});answer.textContent=await r.text();if(r.ok)form.querySelector('button').disabled=true;};
input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();form.requestSubmit();}};
document.querySelector('#return').onclick=()=>window.close();
