import test from 'node:test';
import assert from 'node:assert/strict';
import {indicatorGroups,speciesForFilter} from '../species.js';
import {backToLexicon,lexiconCategories,lexiconHash,navigateLexicon,readForumHistory,readLexiconRoute} from '../view-history.js';

function session(initial) {
  const stack = [{hash:initial,state:null}];
  let index=0, renders=0;
  const location={get hash(){return stack[index].hash;}};
  const render=()=>renders++;
  const history={
    get state(){return stack[index].state;},
    pushState(state,unused,hash){stack.splice(++index,stack.length,{state,hash});},
    replaceState(state,unused,hash){stack[index]={state,hash};},
    back(){if(index>0){index--;render();}},
    forward(){if(index+1<stack.length){index++;render();}},
  };
  return {location,history,render,get renders(){return renders;}};
}

for (const category of [...lexiconCategories,...indicatorGroups]) {
  test('lexicon navigation restores '+category+' in one Back step',()=>{
    const page=session('#arten');
    const {history,location,render}=page;
    const go=(filter,detail)=>navigateLexicon(history,location,render,filter,detail);
    if(indicatorGroups.includes(category))go('plants');
    go(category);
    if(category==='plants'){
      assert.equal(readLexiconRoute(location.hash).filter,'plants');
      go(indicatorGroups[0]);
      backToLexicon(history,render,'plants');
      assert.equal(location.hash,'#arten/plants');
      return;
    }
    const before=location.hash;
    for(const [,detail] of speciesForFilter(category)){
      go(category,detail);
      assert.deepEqual(readLexiconRoute(location.hash),{filter:category,detail});
      history.back();
      assert.equal(location.hash,before);
      assert.equal(readLexiconRoute(location.hash).filter,category);
      history.forward();
      assert.equal(location.hash,lexiconHash(category,detail));
      backToLexicon(history,render,category);
      assert.equal(location.hash,before);
    }
  });
}

test('direct, unknown and legacy lexicon routes safely return to their lists',()=>{
  const {history,location,render}=session('#arten/morelRelatives/thimbleCap');
  backToLexicon(history,render,'morelRelatives');
  assert.equal(location.hash,'#arten/morelRelatives');
  for(const hash of ['#arten/morelRelatives/unknown','#arten/morelRelatives/thimbleCap/extra']){
    assert.deepEqual(readLexiconRoute(hash),{filter:'morelRelatives',detail:undefined});
  }
  assert.equal(readLexiconRoute('#arten-begleitpilze').filter,'companionFungi');
  assert.deepEqual(readLexiconRoute('#arten/companionFungi/stGeorgesMushroom'),{filter:'companionFungi',detail:'stGeorgesMushroom'});
});

test('community snapshots restore the overview, category scope and selected topic',()=>{
  const category={category:4,selected:null,scope:0};
  const topic={...category,selected:'topic-id'};
  assert.deepEqual(readForumHistory({forumView:topic,forumParent:true}),topic);
  assert.deepEqual(readForumHistory({forumView:category,forumParent:true}),category);
  assert.deepEqual(readForumHistory(null),{category:null,selected:null,scope:50});
});
