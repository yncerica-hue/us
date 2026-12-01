import { createClient } from '@supabase/supabase-js';

const el=(tag,text,attrs={})=>Object.assign(document.createElement(tag),attrs,text==null?{}:{textContent:text});
export async function startCloud({onReady,onUpdate,idle}){
 const root=document.querySelector('#cloud'),app=document.querySelector('#app'),nav=document.querySelector('#nav');
 const note=el('p','連線中…',{className:'mute',role:'status'});
 const url=import.meta.env.VITE_SUPABASE_URL,key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key){root.append(el('p','缺少 Supabase 設定，請依 README 設定後重新建置。'));return;}
 const client=createClient(url,key,{global:{fetch:(input,options={})=>fetch(input,{...options,signal:options.signal?AbortSignal.any([options.signal,AbortSignal.timeout(15000)]):AbortSignal.timeout(15000)})}});
 let user,room,version,timer,busy=false,saveFailed=false;
 const errorText=e=>{
  if(e.code==='PGRST202'||e.code==='42P01')return '資料庫尚未初始化，請在 Supabase SQL Editor 執行 supabase/schema.sql。';
  if(e.message?.includes('VERSION_CONFLICT'))return '另一位成員已更新資料。為避免覆蓋，請下載這次的內容後重新載入，再補上變更。';
  if(e.message?.includes('ROOM_UNAVAILABLE'))return '邀請碼無效或空間已滿。';
  if(e.message?.includes('Invalid login credentials'))return 'Email 或密碼不正確，或信箱尚未驗證。';
  if(e.message?.includes('INVALID_NICKNAME'))return '暱稱請輸入 1 至 30 個字元。';
  if(e.code==='same_password')return '新密碼不能與目前密碼相同。';
  if(e.code==='weak_password')return '密碼強度不足，請使用更長的密碼。';
  if(e.code==='reauthentication_needed'||e.code==='reauthentication_not_valid')return '請重新登入後再修改密碼。';
  return '操作失敗：'+(e.message||'請檢查網路後再試。');
 };
 async function rpc(name,args){const {data,error}=await client.rpc(name,args);if(error)throw error;return data;}
 const button=(text,fn)=>{const b=el('button',text,{className:'btn',type:'button'});b.onclick=()=>run(fn);return b;};
 async function run(fn){if(busy)return;busy=true;root.querySelectorAll('button').forEach(b=>b.disabled=true);note.textContent='處理中…';try{await fn();}catch(e){note.textContent=errorText(e);}finally{busy=false;root.querySelectorAll('button').forEach(b=>b.disabled=false);}}
 function shell(title,mode='welcome'){if(mode==='welcome')document.body.insertBefore(root,app);root.hidden=false;root.className=mode;root.replaceChildren(el('div','OUR LITTLE DAYS',{className:'eyebrow'}),el('h1',title),note);}
 function input(label,type='text'){const wrap=el('label',label),i=el('input',null,{type,required:true});wrap.style.display='block';wrap.style.margin='10px 0';wrap.append(i);return [wrap,i];}
 function backup(data){const a=el('a','下載未儲存的資料');const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});const u=URL.createObjectURL(blob);a.href=u;a.download='我們的小日子-未儲存備份.json';root.append(a);a.onclick=()=>setTimeout(()=>URL.revokeObjectURL(u),1000);}
 function authScreen(){
  app.hidden=nav.hidden=true;shell('我們的小日子');note.textContent='收支、日常，還有想一起完成的事。';
  const intro=el('div',null,{className:'welcome-story'});
  intro.append(el('span','A SHARED LIFE, WELL LIVED',{className:'eyebrow'}),el('h2','日子很小，\n有你就好。'),el('p','把每天的小事好好收起來，\n陪彼此走向下一個想去的地方。'));
  const art=el('div',null,{className:'journal-art',ariaHidden:'true'});
  art.innerHTML='<svg viewBox="0 0 320 180" fill="none"><circle cx="235" cy="58" r="35" fill="#e6c5a4"/><path d="M35 154h250" stroke="#c6bdab"/><path d="m68 56 90-13 16 108-90 13Z" fill="#faf8f0" stroke="#b9b49d"/><path d="m158 43 87 15-17 108-54-15Z" fill="#eee9dc" stroke="#b9b49d"/><path d="m158 43 16 108M90 80l44-6m-41 20 44-6m-41 20 44-6m46-20 34 6m-37 8 34 6" stroke="#c0b99f" stroke-linecap="round"/><path d="M252 154c-8-32-5-66 10-91m-13 65c-21-1-25-15-25-15 16-3 23 5 25 15Zm2-26c-13-2-18-16-18-16 17 0 22 11 18 16Zm4-15c18-1 25-17 25-17-18-1-23 8-25 17Zm-6 43c19 0 29-12 29-12-16-6-26 3-29 12Z" stroke="#6f795b" fill="#d3d8c4" stroke-linejoin="round"/><path d="m149 128 16 2-4 29-14-2Z" fill="#ab735d"/></svg>';
  intro.append(art);root.append(intro);
  const form=el('form'),[ew,email]=input('Email','email'),[pw,password]=input('密碼（至少 8 個字元）','password');
  email.autocomplete='email';password.autocomplete='current-password';password.minLength=8;
  const login=button('登入',()=>authenticate(false)),signup=button('註冊帳號',()=>authenticate(true));
  form.className='auth-form';login.classList.add('full');signup.className='ghost full';
  const formTitle=el('h2','歡迎回到我們的小日子');const hint=el('p','登入你的雙人生活手帳，接著寫下今天。',{className:'mute'});
  email.placeholder='you@example.com';password.placeholder='輸入你的密碼';
  form.append(formTitle,hint,ew,pw,login,signup);root.append(form,el('p','兩個人的日常，一點一滴，都是收藏。',{className:'welcome-footer'}));
  form.onsubmit=e=>{e.preventDefault();run(()=>authenticate(false));};
  async function authenticate(signup){
   if(!form.reportValidity())return;
   const credentials={email:email.value.trim(),password:password.value};
   const {data,error}=signup?await client.auth.signUp(credentials):await client.auth.signInWithPassword(credentials);
   if(error)throw error;
   if(data.session){user=data.session.user;await loadRoom();}
   else note.textContent='註冊完成，請到信箱點驗證連結，再回到這裡登入。';
  }
 }
 function accountBar(){root.append(el('div',user.email,{className:'mute'}),button('登出',async()=>{if(!idle()&&room)throw Error('請先處理尚未儲存的內容再登出。');const {error}=await client.auth.signOut();if(error)throw error;location.reload();}));}
 function roomScreen(){
  shell('建立你們的小空間');note.textContent='先填暱稱，建立空間或輸入另一半給你的邀請碼。每個帳號只能加入一個空間。';
  const form=el('form'),[nw,nick]=input('你的暱稱'),[cw,code]=input('邀請碼（加入時填寫）');code.required=false;nick.maxLength=30;code.autocomplete='off';
  form.append(nw,cw,button('建立空間',async()=>{if(!form.reportValidity())return;await rpc('create_space',{nickname:nick.value.trim()});await loadRoom();}),document.createTextNode(' '),button('加入空間',async()=>{if(!form.reportValidity()||!code.value.trim())throw Error('請填寫暱稱與邀請碼。');await rpc('join_space',{invite:code.value.trim(),nickname:nick.value.trim()});await loadRoom();}));
  form.onsubmit=e=>e.preventDefault();root.append(form);accountBar();
 }
 async function loadRoom(){
  clearInterval(timer);const data=await rpc('get_space',{});
  if(!data){room=null;roomScreen();return;}
  room=data.id;version=data.version;shell('我們的共用空間','connected');note.textContent='已載入雲端資料';
  accountBar();
  app.hidden=nav.hidden=false;
  onReady(user.id,{
   inviteCode:data.invite_code,
   mountSpace(container,statusContainer){
    root.hidden=!container&&!saveFailed;
    if(container)container.append(root);else document.body.insertBefore(root,app);
    if(container||saveFailed)root.append(note);else if(statusContainer)statusContainer.replaceChildren(note);
   },
   status(text){note.textContent=text;},
   async set(state){const result=await rpc('save_space',{space_id:room,expected_version:version,new_state:state});version=result.version;},
   async updateNickname(nickname){
    try{const result=await rpc('update_nickname',{nickname,expected_version:version});version=result.version;return result.state;}
    catch(e){if(e.code==='PGRST202')throw Error('暱稱功能尚未啟用，請先在 Supabase 執行 supabase/account-management.sql。');if(e.message?.includes('VERSION_CONFLICT'))throw Error('另一位成員已更新資料，請返回設定並重新載入頁面後再試。');throw Error(errorText(e));}
   },
   async updatePassword(password){const {error}=await client.auth.updateUser({password});if(error)throw Error(errorText(error));},
   failed(state,e){saveFailed=true;note.textContent=errorText(e)+' 本次修改尚未存入雲端。';backup(state);root.append(button('重新載入雲端資料',()=>{if(confirm('確定重新載入？未儲存修改將捨棄，請先下載備份。'))location.reload();}));}
  },data.state);
  timer=setInterval(async()=>{
   if(!idle()||busy||document.hidden)return;
   const polledVersion=version;
   try{const next=await rpc('get_space',{});if(!idle()||version!==polledVersion)return;if(!next||next.id!==room)throw Error('空間已變更，請重新登入。');if(next.version!==version){version=next.version;onUpdate(next.state);}note.textContent='已與雲端核對';}
   catch(e){note.textContent=errorText(e)+' 尚未取得最新資料。';}
  },5000);
 }
 shell('我們的小日子');
 try{const {data,error}=await client.auth.getSession();if(error)throw error;if(data.session){user=data.session.user;await loadRoom();}else authScreen();}
 catch(e){note.textContent=errorText(e);root.append(button('重試',()=>location.reload()));}
 client.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'&&user){clearInterval(timer);user=null;room=null;authScreen();}});
}
