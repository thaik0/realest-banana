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

// Synthetic DOM shape from the observed Prompt tab, with original fixture prose.
function promptPage({title = 'Fixture Math', tabName = 'Prompt', duplicate = false, graded = false, ambiguous = false, image = false} = {}) {
  const text = nodeValue => ({nodeType: 3, nodeValue, textContent: nodeValue})
  function element(localName, children = [], {attrs = {}, selectors = [], blocked = false} = {}) {
    const node = {
      localName, nodeType: 1, id: attrs.id, childNodes: children,
      children: children.filter(child => child.nodeType === 1),
      get textContent(){return children.map(child => child.textContent).join('')},
      get innerText(){return this.textContent},
      getAttribute: name => attrs[name] ?? null,
      hasAttribute: name => Object.hasOwn(attrs,name),
      getClientRects: () => [1],
      contains(child){return this === child || this.children.some(node => node.contains(child))},
      matches(selector){return selectors.includes(selector) || blocked && selector.startsWith('[hidden]')},
      closest(selector){return this.matches(selector) ? this : this.parentElement?.closest(selector) ?? null},
      querySelector(selector){return this.querySelectorAll(selector)[0] ?? null},
      querySelectorAll(selector){return this.children.flatMap(child => [
        ...(child.matches(selector) ? [child] : []), ...child.querySelectorAll(selector),
      ])},
    }
    for(const child of children)child.parentElement=node
    return node
  }
  const semanticStatement='.mb-8 > .__Latex__, [data-question-statement]'
  const choiceSelector='[data-answer-choices], [role="radiogroup"][aria-label]'
  const feedbackSelector='[aria-checked="true"], [aria-selected="true"], [checked], [data-correct], [data-correct-answer], [data-answer-key], [data-answer-feedback]'
  const tex=element('annotation',[text('\\frac{1}{2}')],{selectors:['annotation[encoding="application/x-tex"]']})
  const renderedMath=element('span',[tex,text('duplicate glyphs')],{selectors:['.katex, mjx-container, math']})
  const table=element('table',[element('tr',[element('th',[text('Side')]),element('th',[text('Chance')])])])
  const statement=element('div',[element('p',[text('A fair coin shows heads with chance '),renderedMath,text('.')]),
    table,...(ambiguous?[element('p',[text('Hint 1: excluded rationale')])]:[]),...(image?[element('img')]:[])],
    {selectors:[semanticStatement]})
  const choices=element('ol',[element('li',[text('Heads')]),element('li',[text('Tails')],{selectors:graded?[feedbackSelector]:[]})],
    {attrs:{'data-answer-choices':''},selectors:[choiceSelector]})
  const panel=element('div',[statement,choices,element('p',[text('Never capture interactive hints')]),
    ...(duplicate?[element('div',[text('Duplicate prompt')],{selectors:[semanticStatement]})]:[])],
    {attrs:{role:'tabpanel','aria-labelledby':'prompt'}})
  const tab=element('button',[text(tabName)],{attrs:{id:'prompt','aria-controls':'panel'},selectors:['[role="tab"][aria-selected="true"]']})
  const tabs=element('div',[tab],{selectors:['[role="tablist"]']})
  const titleRow=element('div',[element('div',[text(title)],{selectors:['.text-xl, h1, h2, [role="heading"]']})])
  tabs.nextElementSibling=titleRow
  const frame=element('div',[tabs,titleRow,panel])
  return {title:'Stale metadata - QuantGuide', body:{innerText:title},
    querySelectorAll:selector=>frame.querySelectorAll(selector),
    getElementById:id=>id==='panel'?panel:null}
}

function autoCapture(document, path='/questions/fixture-math'){
  const bookmark={}
  vm.runInNewContext(setup,{location:new URL('https://tracker.example/'),$:()=>bookmark})
  let result
  vm.runInNewContext(decodeURIComponent(bookmark.href.slice('javascript:'.length)),{
    URL,location:new URL(path,'https://www.quantguide.io'),document,
    window:{getComputedStyle:()=>({display:'block',visibility:'visible'}),open:url=>{result=new URL(url)}},
  })
  return result
}

test('automatic Prompt capture preserves TeX, table cells and ordered choices in the fragment',()=>{
  const result=autoCapture(promptPage())
  const statement=decodeURIComponent(result.hash.slice('#prompt-v1='.length))
  assert.match(statement,/chance \\\(\\frac\{1\}\{2\}\\\)\./)
  assert.match(statement,/Side\tChance/)
  assert.match(statement,/Answer choices\n+1\. Heads\n+2\. Tails/)
  assert.doesNotMatch(statement,/duplicate glyphs|interactive hints/)
  assert.ok(!result.search.includes('Heads'))
})

test('automatic Prompt capture falls back on an SPA title mismatch, a solution tab or unsafe content',()=>{
  for(const options of [{title:'Previous Question'},{tabName:'Solution'},{duplicate:true},{graded:true},{ambiguous:true},{image:true}]){
    const result=autoCapture(promptPage(options))
    assert.equal(result.hash,'')
    assert.equal(result.searchParams.get('capture'),'manual')
  }
})
