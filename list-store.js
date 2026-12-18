/* Local lists are private to a device account scope. The cloud copy is optional.
   A failed pull never means an empty account. Only write after a complete pull, with
   a Firestore precondition so a newer cloud edit can't be overwritten. */
(function(root){
'use strict';
var PREFIX='cz_mylists_v2_';
function blank(){return {lists:[],pending:Object.create(null),versions:Object.create(null),hidden:Object.create(null)}}
function dict(v){return Object.assign(Object.create(null),v&&typeof v==='object'?v:{})}
function key(owner){return PREFIX+encodeURIComponent(owner)}
function listValue(v){return {t:String(v.t||''),d:String(v.d||''),items:Array.isArray(v.items)?v.items.slice():[]}}
function same(a,b){return JSON.stringify(listValue(a))===JSON.stringify(listValue(b))}
function validId(v){return typeof v==='string'&&/^[a-zA-Z0-9_-]{1,120}$/.test(v)}
function read(storage,k){try{return storage.getItem(k)}catch(e){return null}}
function load(storage,owner){
  var out=blank(), s; try{s=JSON.parse(read(storage,key(owner))||'null')}catch(e){}
  if(s&&Array.isArray(s.lists)){
    out.lists=s.lists.filter(function(l){return l&&validId(l.id)});
    out.pending=dict(s.pending);out.versions=dict(s.versions);out.hidden=dict(s.hidden);
    return out;
  }
  /* No legacy owner means we can't bind the data to a signed-in account. Leave that
     storage untouched. Only a confirmed legacy owner can import to its device scope. */
  if(read(storage,'cz_lists_owner')!==owner) return out;
  try{
    var raw=JSON.parse(read(storage,'cz_mylists_v1')||'[]');
    if(Array.isArray(raw)) out.lists=raw.filter(function(l){return l&&validId(l.id)});
  }catch(e){}
  if(owner!=='local')out.lists.forEach(function(l){out.pending[l.id]={base:null}});
  return out;
}
function create(storage,changed){
  var owner=null,state=blank(),epoch=0,phase='hidden',adapter=null,remote=dict(),timer=null,inflight=null,warning=false;
  function persist(){if(!owner)return false;try{storage.setItem(key(owner),JSON.stringify(state));return true}catch(e){return false}}
  function visible(){return state.lists.filter(function(l){return !state.hidden[l.id]})}
  function hiddenCount(){return Object.keys(state.hidden).length}
  function notify(){if(changed)changed(visible(),phase,warning)}
  function fresh(e){return epoch===e&&owner&&owner!=='local'&&adapter&&adapter.current(owner)}
  function open(next){
    next=next||null;if(owner===next)return;
    clearTimeout(timer);epoch++;owner=next;state=next?load(storage,next):blank();adapter=null;remote=dict();inflight=null;warning=false;
    phase=!next?'hidden':next==='local'?'local':'loading';notify();
  }
  function update(changedList){
    var id=changedList&&changedList.id;
    if(!owner||!validId(id))return false;
    if(owner!=='local'&&!state.pending[id])state.pending[id]={base:state.versions[id]||null};
    var ok=persist(); if(!ok){warning=true;notify();return false;}
    if(owner!=='local'&&(phase==='ready'||phase==='synced'||phase==='pending'||phase==='conflict')){
      phase='pending';notify();clearTimeout(timer);timer=setTimeout(flush,350);
    } else if(owner!=='local') notify();
    return true;
  }
  function add(l){
    if(!owner||!l||!validId(l.id))return false;
    state.lists.unshift(l);var ok=update(l);notify();return ok;
  }
  function hide(id){
    if(!owner||!validId(id)||!state.lists.some(function(l){return l.id===id}))return false;
    state.hidden[id]=true;
    var ok=persist();if(!ok){delete state.hidden[id];warning=true;}
    notify();return ok;
  }
  function reveal(){
    if(!owner||!hiddenCount())return false;
    var old=state.hidden;state.hidden=dict();
    var ok=persist();if(!ok){state.hidden=old;warning=true;}
    notify();return ok;
  }
  function forget(uid){
    if(!uid||uid==='local')return;
    try{storage.removeItem(key(uid));if(read(storage,'cz_lists_owner')===uid){storage.removeItem('cz_lists_owner');storage.removeItem('cz_mylists_v1')}}catch(e){}
    if(owner===uid)open(null);
  }
  async function pull(uid,service){
    if(!uid||uid==='local')return;
    open(uid); if(!service.current(uid))return;
    adapter=service;var e=++epoch;
    clearTimeout(timer);inflight=null;phase='loading';notify();
    try{
      var token='', rows=dict(), seen=new Set();
      do{
        if(seen.has(token)||seen.size>=20)throw Error('incomplete list');seen.add(token);
        var page=await service.read(uid,token); if(!fresh(e))return;
        if(!page||typeof page!=='object'||(page.documents&&!Array.isArray(page.documents)))throw Error('invalid list');
        (page.documents||[]).forEach(function(d){
          var id=String(d.name||'').split('/').pop();if(!validId(id)||!d.fields)return;
          var f=service.decode(d.fields);rows[id]=Object.assign(listValue(f),{id:id,ts:+f.ts||0,version:d.updateTime||null});
        });
        token=page.nextPageToken||'';
      }while(token);
      remote=rows;
      var byId=dict();state.lists.forEach(function(l){byId[l.id]=l});
      Object.keys(rows).forEach(function(id){
        var srv=rows[id], own=byId[id];
        if(state.pending[id]&&own&&!same(own,srv))return;
        if(!own)state.lists.push({id:id,t:srv.t,d:srv.d,items:srv.items,ts:srv.ts});
        else Object.assign(own,listValue(srv),{ts:srv.ts});
        if(srv.version)state.versions[id]=srv.version;
        delete state.pending[id];
      });
      warning=!persist();phase=warning?'local-only':'ready';notify();
      if(!warning)await flush();
    }catch(ex){if(fresh(e)){phase='local-only';notify();}}
  }
  async function flush(){
    if(inflight||!adapter||!owner||!['ready','pending','synced','conflict'].includes(phase))return;
    var e=epoch, uid=owner, op={};inflight=op;
    var conflict=false;
    try{
      while(fresh(e)){
        var did=false;
        for(var id of Object.keys(state.pending)){
          var p=state.pending[id],l=state.lists.find(function(x){return x.id===id}),srv=remote[id];
          if(!l||!p||state.hidden[id])continue;
          if((srv&&(!p.base||!srv.version||p.base!==srv.version))||(!srv&&p.base)){conflict=true;continue;}
          var sent=Object.assign(listValue(l),{ts:+l.ts||0});
          phase='pending';notify();did=true;
          var resp=await adapter.write(uid,id,sent,p.base);
          if(!fresh(e))return;
          if(!resp||!resp.updateTime)throw Error('missing write receipt');
          state.versions[id]=resp.updateTime;remote[id]=Object.assign({id:id,version:resp.updateTime},sent);
          if(state.pending[id]){
            if(same(l,sent)&&l.ts===sent.ts)delete state.pending[id];
            else state.pending[id]={base:resp.updateTime};
          }
          warning=!persist();
        }
        if(!did)break;
      }
      if(fresh(e)){
        var unseen=visible().some(function(l){return !remote[l.id]});
        phase=(conflict||unseen)?'conflict':'synced';notify();
      }
    }catch(ex){if(fresh(e)){phase='local-only';notify();}}
    finally{if(inflight===op)inflight=null;}
  }
  return {open:open,owner:function(){return owner},lists:visible,hiddenCount:hiddenCount,add:add,reveal:reveal,phase:function(){return phase},warning:function(){return warning},update:update,hide:hide,forget:forget,pull:pull};
}
root.CzListStore={create:create,key:key,prefix:PREFIX};
})(typeof module==='object'&&module.exports?module.exports:window);
