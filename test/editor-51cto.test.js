'use strict';

const test = require('node:test');
const { exercise } = require('./helpers/editor');

test('51CTO keeps Markdown and selects the blog submission button only for sends', async t => {
  await exercise(t, '51cto', '<input id="title"><textarea id="content"></textarea>', {
    markdown: true, save: '存为草稿', send: '发布博文', confirm: '立即发布',
  });
});

test('51CTO can fill a framed rich text body and save it without a public send', async t => {
  const markup = `<input id="blog-title"><iframe id="ueditor_0" srcdoc="<body contenteditable='true'></body>"></iframe>`;
  await exercise(t, '51cto', markup, { save: '保存到草稿箱', send: '发布文章' });
});
