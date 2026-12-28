'use strict';

const MarkdownIt = require('markdown-it');
const renderer = new MarkdownIt({ html: false });

function imageSources(markdown) {
  return renderer.parse(markdown, {}).flatMap(block => block.children || [])
    .filter(token => token.type === 'image').map(token => token.attrGet('src'));
}

function renderBody(markdown) {
  return renderer.render(markdown);
}

module.exports = { imageSources, renderBody };
