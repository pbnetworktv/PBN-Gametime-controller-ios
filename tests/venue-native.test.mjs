import test from 'node:test';
import assert from 'node:assert/strict';
import { controllerHarness, deferred, response, settle } from './companion-harness.mjs';

test('native venue uploads send the photo bytes and text to the signed-in field API',async t=>{
  const path='/api/game-time/field-community/field-a/photos';
  const h=await controllerHarness(req=>req.path===path ? response({id:'new-photo'}) : undefined);
  t.after(h.close);
  const form=new h.window.FormData();
  form.append('caption','Friday');
  form.append('photo',new h.window.File([new Uint8Array([0,127,255])],'field.jpg',{type:'image/jpeg'}));
  const answer=await h.window.fetch(path,{method:'POST',body:form});
  assert.deepEqual(await answer.json(),{data:{id:'new-photo'}});
  const req=h.requests.find(item=>item.path===path);
  assert.equal(req.url,'https://www.pbnetwork.tv'+path);
  assert.equal(req.headers.authorization,'Bearer local-test-token');
  assert.equal(req.dataType,'formData');
  assert.deepEqual(JSON.parse(JSON.stringify(req.data)),[
    {key:'caption',type:'string',value:'Friday'},
    {key:'photo',type:'base64File',value:'AH//',fileName:'field.jpg',contentType:'image/jpeg'}
  ]);
});

test('venue requests keep credentials on the PBN origin and discard an earlier account response',async t=>{
  const pending=deferred(),path='/api/fields/hub';
  let hold=false;
  const h=await controllerHarness(req=>hold && req.path===path ? pending.promise : undefined);
  t.after(h.close);
  const before=h.requests.length;
  for(const url of ['https://other.invalid/api/fields/hub','//other.invalid/api/fields/hub','/api/fields/../../external']){
    assert.throws(()=>h.window.fetch(url),/Native requests must use CapacitorHttp/);
  }
  assert.equal(h.requests.length,before);
  hold=true;const started=h.window.fetch(path);await settle();
  h.window.__qa.session=null;pending.resolve(response({privateVenue:true}));
  assert.equal((await started).status,401);
  const count=h.requests.length;
  assert.equal((await h.window.fetch(path)).status,401);
  assert.equal(h.requests.length,count);
});
