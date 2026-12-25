const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const vm = require('node:vm')

const source = fs.readFileSync(path.join(__dirname, '../public/app.js'), 'utf8')
const setup = source.slice(source.indexOf('function normalizeQuestionTitle('), source.indexOf('const draftKey='))

function capture({slug, title, text, sourceUrl, heading = 'Questions'}) {
  const bookmark = {}
  const tracker = new URL('https://tracker.example/')
  vm.runInNewContext(setup, {location: tracker, $: () => bookmark})
  let opened
  vm.runInNewContext(decodeURIComponent(bookmark.href.slice('javascript:'.length)), {
    URL,
    location: new URL(sourceUrl ?? 'https://www.quantguide.io/questions/' + slug),
    document: {
      title,
      querySelectorAll: () => [{innerText: heading}],
      body: {innerText: text},
    },
    window: {open: url => { opened = new URL(url) }},
  })
  return Object.fromEntries(opened.searchParams)
}

test('captures a brainteaser title and stacked difficulty and topic', () => {
  const result = capture({
    slug: 'repeated-flipper',
    title: 'Repeated Flipper - QuantGuide',
    text: 'Questions\nDifficulty\nHard\nRepeated Flipper\nMedium\nBrainteasers\nQuestion text',
  })
  assert.equal(result.title, 'Repeated Flipper')
  assert.equal(result.category, 'Brainteasers')
  assert.equal(result.difficulty, 'Medium')
})

test('preserves punctuation and reads inline labels', () => {
  const result = capture({
    slug: 'rubiks-cube-stickers',
    title: "Rubik’s Cube Stickers | QuantGuide",
    text: 'Questions\nRubik’s Cube Stickers · Topic: Brain Teaser · Difficulty: EASY\nQuestion text',
  })
  assert.equal(result.title, 'Rubik’s Cube Stickers')
  assert.equal(result.category, 'Brainteasers')
  assert.equal(result.difficulty, 'Easy')
})

test('does not use difficulty from a later section', () => {
  const result = capture({
    slug: 'private-documents',
    title: 'Private Documents - QuantGuide',
    text: 'Private Documents\nBrainteasers\nQuestion text\nRelated questions\nHard',
  })
  assert.equal(result.category, 'Brainteasers')
  assert.equal(result.difficulty, '')
})

test('uses Bridge Crossing metadata when the tab still says Animal Farm', () => {
  const result = capture({
    slug: 'bridge-crossing',
    title: 'Animal Farm - QuantGuide',
    text: 'Animal Farm\nHard\nProbability\nBridge Crossing\nEasy\nBrainteasers',
  })
  assert.equal(result.title, 'Bridge Crossing')
  assert.equal(result.category, 'Brainteasers')
  assert.equal(result.difficulty, 'Easy')
})

test('rejects a mismatched title from an older bookmark and a saved attempt', () => {
  const slugTitle = source.slice(source.indexOf('const slugTitle='), source.indexOf('\n', source.indexOf('const slugTitle=')))
  const context = {URL, location: new URL('https://tracker.example/'), $: () => ({})}
  vm.runInNewContext(slugTitle + '\n' + setup, context)
  assert.equal(
    vm.runInNewContext("quickSaveTitle('https://www.quantguide.io/questions/bridge-crossing', 'Animal Farm', 'Animal Farm')", context),
    'Bridge Crossing',
  )
})

test('captures QuantProf heading, source URL and level', () => {
  const sourceUrl = 'https://quantprof.org/problems/Fixture_ID'
  const result = capture({
    sourceUrl,
    heading: 'Example Problem',
    title: 'QuantProf',
    text: 'Example Problem\nLvl 7/10\nProblem text',
  })
  assert.equal(result.url, sourceUrl)
  assert.equal(result.title, 'Example Problem')
  assert.equal(result.level, '7')
})

test('sends only deliberate selected text in a fragment and strips source query and hash', () => {
  const bookmark = {};
  vm.runInNewContext(setup, {location:new URL('https://tracker.example/'), $:()=>bookmark});
  const location = new URL('https://www.quantguide.io/questions/example?session=private#top');
  const document = {title:'Example - QuantGuide', querySelectorAll:()=>[], body:{innerText:'Example\nEasy\nProbability'}};
  const fragment = {querySelector:()=>null};
  const selection = {
    rangeCount:1, toString:()=> 'Let x = ∑ᵢ aᵢ.\nFind x.',
    getRangeAt:()=>({cloneContents:()=>fragment}),
  };
  let opened;
  const window = {getSelection:()=>selection, open:url=>{opened=new URL(url)}};
  const run=()=>vm.runInNewContext(decodeURIComponent(bookmark.href.slice('javascript:'.length)),
    {URL,location,document,window});
  run();
  assert.equal(opened.searchParams.get('url'),'https://www.quantguide.io/questions/example');
  assert.ok(!opened.search.includes('Find'));
  assert.equal(decodeURIComponent(opened.hash.slice('#selection='.length)),selection.toString());
  selection.toString=()=> 'Question\nSolution: details';
  run();
  assert.equal(opened.hash,'');
  selection.toString=()=> 'x'.repeat(3600);
  run();
  assert.equal(opened.hash,'');
  selection.toString=()=> 'Question plus excluded controls';
  fragment.querySelector=()=>({});
  run();
  assert.equal(opened.hash,'');
});
