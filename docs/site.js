// Keys match the CLI's --platform values. Keep credentials off the page.
const chromium = 'npx playwright install chromium';
const browserSetup = id => [
  chromium,
  'content-publisher account setup --platform ' + id + ' --browser',
  'content-publisher config verify ' + id
];
const platforms = {
  wechat: {
    name: '微信公众号', result: '公众号草稿箱',
    note: '准备好 AppID 和 AppSecret，按提示完成授权。已有 cover.png 时，跳过安装浏览器和生成封面两步。原创标记、合集和群发在公众号后台完成。',
    setup: ['content-publisher account setup --platform wechat', chromium,
      'content-publisher generate cover "第一篇发布笔记" --out cover.png'],
    args: ' --cover ./cover.png'
  },
  zhihu: {
    name: '知乎', result: '知乎专栏草稿',
    note: '在独立浏览器中登录知乎，进入专栏写作页。默认保存文章草稿。正式发布时可用 --send --interactive 选择话题和专栏。',
    setup: browserSetup('zhihu')
  },
  juejin: {
    name: '稀土掘金', result: '平台草稿箱',
    note: '登录掘金并打开写文章页面。正文直接写入 Markdown 编辑器，等待自动保存。正式投稿时用 --send --interactive 选择分类和标签。',
    setup: browserSetup('juejin')
  },
  csdn: {
    name: 'CSDN', browser: true,
    note: '配置登录后的 Cookie，安装 Chromium。CLI 会打开 Markdown 编辑器并尝试保存草稿，请到 CSDN 文章管理中确认。'
  },
  x: {
    name: 'X', result: '本地 JSON 草稿',
    note: '默认只在本地生成串帖，无需凭证。正式发送需配置 x.bearer-token（OAuth 2.0 用户访问令牌），并显式加上 --send。',
    setup: []
  },
  weibo: {
    name: '微博', result: '本地 JSON 草稿',
    note: '默认在本机保存草稿。正式分享时，先运行 account setup --platform weibo 配置 UID 和 OAuth 令牌，再加 --send、--source-url 和 --digest。链接必须属于应用安全域名，标题、摘要和链接共限 140 字。',
    setup: []
  },
  jianshu: {
    name: '简书', result: '简书文集草稿',
    note: '登录后在写作页选择文集。默认新建文章，可将 jianshu.notebook 设为文集名。请先在简书创建至少一个文集。',
    setup: browserSetup('jianshu')
  },
  toutiao: {
    name: '今日头条', result: '头条号草稿',
    note: '进入头条号的图文创作页，保存富文本草稿。--send 会提交审核。需要设置封面、声明或完成手机验证时，请使用 --send --interactive。',
    setup: browserSetup('toutiao')
  },
  yuque: {
    name: '语雀', result: '非公开文档',
    note: '输入语雀个人令牌和知识库路径（如 team/book）。默认创建私密文档，--send 会申请公开。正文图片请使用可访问的 HTTPS 地址。',
    setup: ['content-publisher account setup --platform yuque']
  },
  '51cto': {
    name: '51CTO', result: '博客草稿',
    note: '登录 51CTO 博客，打开写博文页面。支持 Markdown 和富文本。正式发布前若需选文章类型或分类，可用 --send --interactive 在页面补充。',
    setup: browserSetup('51cto')
  },
  sifou: {
    name: 'SegmentFault', result: '思否文章草稿',
    note: '首次写作请在浏览器完成社区引导。平台名支持 segmentfault 和原有的 sifou。使用 --send --interactive 可在投稿前设置标签。',
    setup: browserSetup('sifou')
  },
  oschina: {
    name: '开源中国', result: '博客草稿',
    note: '在独立窗口登录开源中国，然后进入写博客页面。新版入口不可用时，可设置 oschina.space 为个人空间名或 u/数字 ID。选分类时用 --send --interactive。',
    setup: browserSetup('oschina')
  },
  tencentcloud: {
    name: '腾讯云开发者社区', browser: true,
    note: '配置 cloud.tencent.com 的登录 Cookie，安装 Chromium。正文至少 140 字，代码块需标注语言。CLI 通过官方 Markdown 编辑器存草稿。'
  }
};

const list = document.querySelector('.platform-list');
const guide = document.querySelector('#guide');
const menu = document.querySelector('.menu');
const nav = document.querySelector('#nav');

function showPlatform(id) {
  const platform = platforms[id];
  for (const button of list.children) {
    button.setAttribute('aria-pressed', button.value === id);
  }
  const setup = platform.setup ?? [
    ...(platform.browser ? [chromium] : []),
    'content-publisher config set ' + id + '.cookie "<COOKIE>"'
  ];
  const publish = 'content-publisher publish ./article.md --platform ' + id + (platform.args || '');
  guide.innerHTML = `
    <div class="guide-title"><h3></h3><span></span></div>
    <p></p>
    <div class="guide-code"></div>
    <a class="text-link" href="https://github.com/riemann-chow-product/content-publisher/blob/main/src/platforms/${id}.js">查看适配器源码 <svg class="icon" aria-hidden="true"><use href="#out"/></svg></a>`;
  guide.querySelector('h3').textContent = platform.name;
  guide.querySelector('span').textContent = platform.result || '平台草稿箱';
  guide.querySelector('p').textContent = platform.note;
  for (const line of [...setup, publish]) {
    const pre = document.createElement('pre');
    const code = document.createElement('code');
    code.textContent = line;
    pre.append(code);
    addCopyButton(pre);
    guide.querySelector('.guide-code').append(pre);
  }
}

function addCopyButton(pre) {
  const button = document.createElement('button');
  button.className = 'copy';
  button.type = 'button';
  button.setAttribute('aria-label', '复制代码');
  button.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#copy"/></svg>';
  button.addEventListener('click', async () => {
    const block = pre.querySelector('code');
    try {
      await navigator.clipboard.writeText(block.textContent);
      const icon = button.querySelector('use');
      icon.setAttribute('href', '#check');
      setTimeout(() => icon.setAttribute('href', '#copy'), 1800);
      notify('已复制');
    } catch {
      const selection = window.getSelection();
      selection.selectAllChildren(block);
      notify('已选中代码，请手动复制');
    }
  });
  pre.append(button);
}

let notificationTimer;
function notify(text) {
  const toast = document.querySelector('.toast');
  toast.textContent = text;
  clearTimeout(notificationTimer);
  notificationTimer = setTimeout(() => { toast.textContent = ''; }, 2200);
}

document.querySelectorAll('pre').forEach(addCopyButton);
for (const [id, platform] of Object.entries(platforms)) {
  const button = document.createElement('button');
  button.value = id;
  button.type = 'button';
  button.textContent = platform.name;
  button.setAttribute('aria-controls', 'guide');
  button.addEventListener('click', () => showPlatform(id));
  list.append(button);
}
showPlatform('wechat');

document.querySelectorAll('[data-target]').forEach(link => {
  link.addEventListener('click', () => showPlatform(link.dataset.target));
});

const clients = {
  codex: {
    directory: '.agents/skills', invoke: '$content-publisher',
    help: '找不到 Skill 时，重启 Codex 后重试。',
    docs: 'https://developers.openai.com/codex/skills/'
  },
  claude: {
    directory: '.claude/skills', invoke: '/content-publisher',
    help: '输入 /content-publisher 检查是否能找到这个技能。',
    docs: 'https://code.claude.com/docs/en/skills'
  },
  openclaw: {
    directory: '.openclaw/skills', invoke: '请用 content-publisher',
    help: '在终端运行 openclaw skills list 检查是否已加载。',
    docs: 'https://docs.openclaw.ai/tools/skills'
  }
};

const clientPicker = document.querySelector('.clients');
for (const button of clientPicker.children) {
  button.addEventListener('click', () => {
    const client = clients[button.value];
    for (const item of clientPicker.children) {
      item.setAttribute('aria-pressed', item === button);
    }
    const folder = `"$HOME/${client.directory}"`;
    document.querySelector('#client-name').textContent = button.textContent;
    document.querySelector('#skill-command').textContent =
      `mkdir -p ${folder}\nunzip -n content-publisher.zip -d ${folder}`;
    document.querySelector('#skill-path').textContent = `~/${client.directory}/content-publisher/SKILL.md`;
    document.querySelector('#skill-prompt').textContent =
      `${client.invoke} 把 article.md 保存为 X 本地草稿，返回路径，不要公开发布。`;
    document.querySelector('#skill-help').textContent = client.help;
    document.querySelector('#skill-docs').href = client.docs;
  });
}
clientPicker.hidden = false;

document.querySelector('.hero a[download]').addEventListener('click', () => {
  notify('下载后，在「安装 Skill」中选择你的助手');
});

// Open linked reference entries before the browser scrolls to the anchor.
function revealCommand(hash) {
  const target = document.getElementById(hash.slice(1));
  if (target instanceof HTMLDetailsElement) target.open = true;
}
revealCommand(location.hash);
window.addEventListener('hashchange', () => revealCommand(location.hash));
document.querySelectorAll('.features a').forEach(link => {
  link.addEventListener('click', () => revealCommand(link.hash));
});

function toggleMenu(open) {
  menu.setAttribute('aria-expanded', open);
  nav.classList.toggle('open', open);
}
menu.hidden = false;
menu.addEventListener('click', () => toggleMenu(!nav.classList.contains('open')));
document.addEventListener('click', event => {
  if (!menu.contains(event.target)) toggleMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && nav.classList.contains('open')) {
    toggleMenu(false);
    menu.focus();
  }
});
