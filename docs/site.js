// Keys match the CLI's --platform values. Keep credentials off the page.
const chromium = 'npx playwright install chromium';
const platforms = {
  wechat: {
    name: '微信公众号', result: '公众号草稿箱',
    note: '准备好 AppID 和 AppSecret，按提示完成授权。已有 cover.png 时，跳过安装浏览器和生成封面两步。原创标记、合集和群发在公众号后台完成。',
    setup: ['content-publisher account setup --platform wechat', chromium,
      'content-publisher generate cover "第一篇发布笔记" --out cover.png'],
    args: ' --cover ./cover.png'
  },
  zhihu: {
    name: '知乎', result: '知乎草稿',
    note: '使用知乎 Access Token。默认创建文章草稿，可通过 zhihu.default-column 指定目标专栏 ID。',
    setup: ['content-publisher config set zhihu.token "<TOKEN>"']
  },
  juejin: {
    name: '稀土掘金',
    note: '配置登录后的 Cookie。可以在文章的 YAML 中填写 categoryId 指定文章分类，保存后前往创作者中心检查。'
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
    name: '微博', result: '直接发送',
    note: '当前适配器即使带 --draft 也会尝试直接发布。请确认可以公开后再操作。下面只展示凭证配置，发送命令请查阅源码。',
    setup: ['content-publisher config set weibo.uid "<UID>"', 'content-publisher config set weibo.access_token "<ACCESS_TOKEN>"'],
    direct: true
  },
  jianshu: {
    name: '简书', result: '非公开文章',
    note: '配置登录后的 Cookie。适配器将正文转为 Markdown，以非公开状态创建文章。'
  },
  toutiao: {
    name: '今日头条',
    note: '配置头条号的登录 Cookie。默认存入草稿箱，带 --send 则提交平台审核。'
  },
  yuque: {
    name: '语雀', result: '非公开文档',
    note: '填写语雀 Token 和目标知识库路径。也可以在文章的 YAML 中用 repoPath 覆盖默认知识库。',
    setup: ['content-publisher config set yuque.token "<TOKEN>"', 'content-publisher config set yuque.default-repo "<团队或用户标识>/<知识库标识>"']
  },
  '51cto': {
    name: '51CTO',
    note: '配置博客账号的登录 Cookie。适配器将正文和标签一起提交，默认保存为草稿。'
  },
  sifou: {
    name: 'SegmentFault',
    note: '配置思否的登录 Cookie。平台标识为 sifou，默认创建文章草稿。'
  },
  oschina: {
    name: '开源中国',
    note: '配置开源中国的登录 Cookie。默认保存为博客草稿，发布前请在个人后台核对。'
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
  for (const line of platform.direct ? setup : [...setup, publish]) {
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
