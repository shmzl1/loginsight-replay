const status = document.getElementById('agent-status');
const directory = document.getElementById('agents');

try {
  const response = await fetch('/api/agents');
  if (!response.ok) throw new Error('读取 Agent 列表失败');
  const { agents } = await response.json();
  if (agents.length) {
    for (const agent of agents) {
      const link = document.createElement('a');
      link.className = 'agent-link';
      link.href = '/board?' + new URLSearchParams({ agent: agent.id });
      const name = document.createElement('strong');
      name.textContent = agent.name;
      const action = document.createElement('span');
      action.textContent = '进入看板 →';
      link.append(name, action);
      directory.append(link);
    }
    status.hidden = true;
  } else {
    status.textContent = '尚未加载 Agent 插件。请加入插件 JAR 后重启应用。';
  }
} catch {
  status.textContent = '无法读取已安装的 Agent，请确认本地服务正在运行后刷新页面。';
}
