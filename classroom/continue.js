const form = document.querySelector('form');
const input = document.querySelector('#prompt');
const answer = document.querySelector('#answer');
const submit = form.querySelector('button');

async function waitForResult() {
  try {
    const status = await (await fetch('/health')).json();
    if (status.busy) {
      setTimeout(waitForResult, 750);
      return;
    }
    answer.textContent = status.result;
  } catch {
    answer.textContent = '无法读取续轮结果，请返回看板查看或使用本地回放。';
  }
  submit.disabled = false;
}

form.onsubmit = async event => {
  event.preventDefault();
  if (submit.disabled) return;
  submit.disabled = true;
  try {
    const response = await fetch('/submit', {method:'POST',
      headers:{'Content-Type':'application/json','X-Classroom':'local'},
      body:JSON.stringify({prompt:input.value.trim()})});
    answer.textContent = await response.text();
    if (response.ok) {
      setTimeout(waitForResult, 750);
      return;
    }
  } catch {
    answer.textContent = '续轮请求失败，请返回看板使用本地回放。';
  }
  submit.disabled = false;
};
input.onkeydown = event => {
  if (event.key==='Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    form.requestSubmit();
  }
};
document.querySelector('#return').onclick=()=>window.close();
