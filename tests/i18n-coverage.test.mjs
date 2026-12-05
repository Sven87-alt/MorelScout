import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {languages, loadLanguageCatalog, selectLanguage} from '../i18n.js';
import de from '../locales/de.js';

const read = path => readFileSync(new URL('../'+path,import.meta.url), 'utf8');

test('every catalog has nonempty string messages and no duplicate literal keys', async () => {
  for(const code of Object.keys(languages)){
    const source=read('locales/'+code+'.js');
    const keys=[...source.matchAll(/("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')\s*(:)?/g)]
      .filter(match=>match[2]).map(match=>match[1].slice(1,-1));
    const catalog=await loadLanguageCatalog(code);
    assert.deepEqual(keys.filter((key,i)=>keys.indexOf(key)!==i),[],code+' duplicates');
    assert.equal(keys.length,Object.keys(catalog).length,code+' scanned keys');
    for(const [key,value] of Object.entries(catalog)){
      assert.equal(typeof value,'string',code+' '+key);
      assert.ok(value.trim(),code+' '+key);
    }
  }
});

test('the About page keeps its German wording and translates the six editorial sections', async () => {
  const section=read('index.html').split('<section id="ueber-morelscout"')[1].split('<footer>')[0];
  const headings=[...section.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/g)].map(match=>match[1].match(/data-i18n="([^"]+)"/)?.[1]??null);
  const ownHeading=section.match(/<h2\b[^>]*data-i18n="(about\.approach\.title)"/)?.[1];
  headings[3]=ownHeading;
  assert.deepEqual(headings,['about.new1','about.new4','about.new9','about.approach.title','about.responsibility.title','about.new18']);
  assert.doesNotMatch(section,/\blang="de"|<p>/);
  for(const [,key,text] of section.matchAll(/data-i18n="(about\.[^"]+)">([^<>]+)</g)){
    assert.equal(de[key],text.trim(),key);
    for(const code of Object.keys(languages))assert.ok((await loadLanguageCatalog(code))[key]?.trim(),code+' '+key);
  }
  assert.ok(de['about.europeCount'].includes('{count}'));
});

test('regional language tags and manual selection work for all supported languages', () => {
  for(const [code,{locale}] of Object.entries(languages)){
    assert.equal(selectLanguage('auto',[locale]),code);
    assert.equal(selectLanguage(code,['uk-UA']),code);
  }
  assert.equal(selectLanguage('auto',['ja-JP','ar-EG']),'de');
});
