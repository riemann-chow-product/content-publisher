// Keys match the CLI's --platform values. Keep credentials off the page.
const english = document.documentElement.lang === 'en';
const localize = (zh, en) => english ? en : zh;
const chromium = 'npx playwright install chromium';
const browserSetup = id => [
  chromium,
  'content-publisher account setup --platform ' + id + ' --browser',
  'content-publisher config verify ' + id
];
const platforms = {
  wechat: {
    name: localize('微信公众号', 'WeChat'), result: localize('公众号草稿箱', 'Official Account drafts'),
    note: localize(
      '准备好 AppID 和 AppSecret，按提示完成授权。已有 cover.png 时，跳过安装浏览器和生成封面两步。原创标记、合集和群发在公众号后台完成。',
      'Enter your WeChat Official Account AppID and AppSecret. If you already have cover.png, skip the Chromium install and cover generation steps. Manage originality claims, collections and broadcasts in WeChat.'
    ),
    setup: ['content-publisher account setup --platform wechat', chromium,
      `content-publisher generate cover "${localize('第一篇发布笔记', 'My first draft')}" --out cover.png`],
    args: ' --cover ./cover.png'
  },
  zhihu: {
    name: localize('知乎', 'Zhihu'), result: localize('知乎专栏草稿', 'Column draft'),
    note: localize(
      '在独立浏览器中登录知乎，进入专栏写作页。默认保存文章草稿。正式发布时可用 --send --interactive 选择话题和专栏。',
      'Sign in to Zhihu in the separate browser window and open the column editor. The CLI saves a draft by default. To publish, use --send --interactive to choose topics and a column.'
    ),
    setup: browserSetup('zhihu')
  },
  juejin: {
    name: localize('稀土掘金', 'Juejin'), result: localize('平台草稿箱', 'Platform drafts'),
    note: localize(
      '登录掘金并打开写文章页面。正文直接写入 Markdown 编辑器，等待自动保存。正式投稿时用 --send --interactive 选择分类和标签。',
      'Sign in to Juejin and open the article editor. Wait for the Markdown editor to save the draft. To publish, use --send --interactive to choose a category and tags.'
    ),
    setup: browserSetup('juejin')
  },
  csdn: {
    name: 'CSDN', browser: true,
    note: localize(
      '配置登录后的 Cookie，安装 Chromium。CLI 会打开 Markdown 编辑器并尝试保存草稿，请到 CSDN 文章管理中确认。',
      'Set your session cookie and install Chromium. The CLI opens the Markdown editor and tries to save your draft. Check your article list in CSDN to confirm.'
    )
  },
  x: {
    name: 'X', result: localize('本地 JSON 草稿', 'Local JSON draft'),
    note: localize(
      '默认只在本地生成串帖，无需凭证。正式发送需配置 x.bearer-token（OAuth 2.0 用户访问令牌），并显式加上 --send。',
      'Save a thread locally without credentials. To post, configure x.bearer-token with an OAuth 2.0 user access token and explicitly add --send.'
    ),
    setup: []
  },
  weibo: {
    name: localize('微博', 'Weibo'), result: localize('本地 JSON 草稿', 'Local JSON draft'),
    note: localize(
      '默认在本机保存草稿。正式分享时，先运行 account setup --platform weibo 配置 UID 和 OAuth 令牌，再加 --send、--source-url 和 --digest。链接必须属于应用安全域名，标题、摘要和链接共限 140 字。',
      'Drafts stay on your machine. To share a post, run account setup --platform weibo with your UID and OAuth token, then add --send, --source-url and --digest. Use a URL on an approved domain for your app. The title, summary and URL must fit within 140 characters.'
    ),
    setup: []
  },
  jianshu: {
    name: localize('简书', 'Jianshu'), result: localize('简书文集草稿', 'Notebook draft'),
    note: localize(
      '登录后在写作页选择文集。默认新建文章，可将 jianshu.notebook 设为文集名。请先在简书创建至少一个文集。',
      'Create at least one notebook on Jianshu. Sign in and choose a notebook in the editor. The CLI creates a new article by default. Set jianshu.notebook to choose a notebook by name.'
    ),
    setup: browserSetup('jianshu')
  },
  toutiao: {
    name: localize('今日头条', 'Toutiao'), result: localize('头条号草稿', 'Creator drafts'),
    note: localize(
      '进入头条号的图文创作页，保存富文本草稿。--send 会提交审核。需要设置封面、声明或完成手机验证时，请使用 --send --interactive。',
      'Open the article editor in the Toutiao creator portal to save a rich text draft. The --send flag submits the post for review. Use --send --interactive to set a cover, add disclosures or complete phone verification.'
    ),
    setup: browserSetup('toutiao')
  },
  yuque: {
    name: localize('语雀', 'Yuque'), result: localize('非公开文档', 'Private document'),
    note: localize(
      '输入语雀个人令牌和知识库路径（如 team/book）。默认创建私密文档，--send 会申请公开。正文图片请使用可访问的 HTTPS 地址。',
      'Enter a personal token and a knowledge base path such as team/book. Documents are private by default. Use --send to request public access. Use publicly accessible HTTPS URLs for images.'
    ),
    setup: ['content-publisher account setup --platform yuque']
  },
  '51cto': {
    name: '51CTO', result: localize('博客草稿', 'Blog draft'),
    note: localize(
      '登录 51CTO 博客，打开写博文页面。支持 Markdown 和富文本。正式发布前若需选文章类型或分类，可用 --send --interactive 在页面补充。',
      'Sign in and open the 51CTO blog editor. You can use Markdown or rich text. To publish, use --send --interactive if you need to select an article type or category.'
    ),
    setup: browserSetup('51cto')
  },
  sifou: {
    name: 'SegmentFault', result: localize('思否文章草稿', 'Article draft'),
    note: localize(
      '首次写作请在浏览器完成社区引导。平台名支持 segmentfault 和原有的 sifou。使用 --send --interactive 可在投稿前设置标签。',
      'Complete the community onboarding in the browser before writing your first article. Both segmentfault and sifou work as platform IDs. Use --send --interactive to choose tags before submitting.'
    ),
    setup: browserSetup('sifou')
  },
  oschina: {
    name: localize('开源中国', 'OSChina'), result: localize('博客草稿', 'Blog draft'),
    note: localize(
      '在独立窗口登录开源中国，然后进入写博客页面。新版入口不可用时，可设置 oschina.space 为个人空间名或 u/数字 ID。选分类时用 --send --interactive。',
      'Sign in to OSChina in the separate window and open the blog editor. If the new editor URL fails, set oschina.space to your space name or u/ followed by your numeric ID. Use --send --interactive to choose a category.'
    ),
    setup: browserSetup('oschina')
  },
  tencentcloud: {
    name: localize('腾讯云开发者社区', 'Tencent Cloud Developer Community'), browser: true,
    note: localize(
      '配置 cloud.tencent.com 的登录 Cookie，安装 Chromium。正文至少 140 字，代码块需标注语言。CLI 通过官方 Markdown 编辑器存草稿。',
      'Set your cloud.tencent.com session cookie and install Chromium. Use at least 140 characters and specify a language for each code block. The CLI saves a draft in the official Markdown editor.'
    )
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
    <a class="text-link" href="https://github.com/riemann-chow-product/content-publisher/blob/main/src/platforms/${id}.js">${localize('查看适配器源码', 'View adapter source')} <svg class="icon" aria-hidden="true"><use href="#out"/></svg></a>`;
  guide.querySelector('h3').textContent = platform.name;
  guide.querySelector('span').textContent = platform.result || localize('平台草稿箱', 'Platform drafts');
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
  button.setAttribute('aria-label', localize('复制代码', 'Copy to clipboard'));
  button.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#copy"/></svg>';
  button.addEventListener('click', async () => {
    const block = pre.querySelector('code');
    try {
      await navigator.clipboard.writeText(block.textContent);
      const icon = button.querySelector('use');
      icon.setAttribute('href', '#check');
      setTimeout(() => icon.setAttribute('href', '#copy'), 1800);
      notify(localize('已复制', 'Copied'));
    } catch {
      const selection = window.getSelection();
      selection.selectAllChildren(block);
      notify(localize('已选中代码，请手动复制', 'Text selected. Copy it manually.'));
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
  button.addEventListener('click', () => {
    showPlatform(id);
    updateLanguageLinks('#platforms');
  });
  list.append(button);
}

document.querySelectorAll('[data-target]').forEach(link => {
  link.addEventListener('click', () => {
    showPlatform(link.dataset.target);
    updateLanguageLinks('#platforms');
  });
});

const clients = {
  codex: {
    directory: '.agents/skills', invoke: '$content-publisher',
    help: localize('找不到 Skill 时，重启 Codex 后重试。', 'If the Skill is missing, restart Codex.'),
    docs: 'https://developers.openai.com/codex/skills/'
  },
  claude: {
    directory: '.claude/skills', invoke: '/content-publisher',
    help: localize('输入 /content-publisher 检查是否能找到这个技能。', 'Type /content-publisher to check that Claude Code can find the Skill.'),
    docs: 'https://code.claude.com/docs/en/skills'
  },
  openclaw: {
    directory: '.openclaw/skills', invoke: localize('请用 content-publisher', 'Use content-publisher.'),
    help: localize('在终端运行 openclaw skills list 检查是否已加载。', 'Run openclaw skills list in your terminal to check that the Skill is loaded.'),
    docs: 'https://docs.openclaw.ai/tools/skills'
  }
};

const clientPicker = document.querySelector('.clients');
function showClient(button) {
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
    localize(
      `${client.invoke} 把 article.md 保存为 X 本地草稿，返回路径，不要公开发布。`,
      `${client.invoke} Save article.md as a local draft for X and return the file path. Do not publish it.`
    );
  document.querySelector('#skill-help').textContent = client.help;
  document.querySelector('#skill-docs').href = client.docs;
}
for (const button of clientPicker.children) {
  button.addEventListener('click', () => {
    showClient(button);
    updateLanguageLinks('#skill');
  });
}
clientPicker.hidden = false;

// Only carry known guide choices and in-page anchors to the other locale.
const query = new URLSearchParams(location.search);
const requestedPlatform = query.get('platform');
showPlatform(Object.hasOwn(platforms, requestedPlatform) ? requestedPlatform : 'wechat');
const requestedClient = [...clientPicker.children].find(button => button.value === query.get('client'));
if (requestedClient) showClient(requestedClient);

function updateLanguageLinks(hash) {
  const platform = list.querySelector('[aria-pressed="true"]').value;
  const client = clientPicker.querySelector('[aria-pressed="true"]').value;
  const params = new URLSearchParams();
  if (platform !== 'wechat') params.set('platform', platform);
  if (client !== 'codex') params.set('client', client);
  for (const link of document.querySelectorAll('a.language')) {
    link.search = params.toString();
    link.hash = document.getElementById(hash.slice(1)) ? hash : '';
  }
}

document.querySelector('.hero a[download]').addEventListener('click', () => {
  notify(localize('下载后，在「安装 Skill」中选择你的助手', 'Next, choose your assistant under Install the Skill.'));
});

// Open linked reference entries before the browser scrolls to the anchor.
function revealCommand(hash) {
  const target = document.getElementById(hash.slice(1));
  if (target instanceof HTMLDetailsElement) target.open = true;
}
function syncAnchor() {
  revealCommand(location.hash);
  updateLanguageLinks(location.hash);
}
syncAnchor();
window.addEventListener('hashchange', syncAnchor);
document.querySelectorAll('.features a').forEach(link => {
  link.addEventListener('click', () => revealCommand(link.hash));
});

// Manually expanding a command does not change the URL fragment.
for (const entry of document.querySelectorAll('#commands details')) {
  entry.addEventListener('toggle', () => {
    if (entry.open) updateLanguageLinks('#' + entry.id);
    else if (document.querySelector('a.language').hash === '#' + entry.id) updateLanguageLinks('#commands');
  });
}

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
