/* Private map library. Supabase validates identity and enforces ownership with RLS. */
(()=>{'use strict';
const $=id=>document.getElementById(id),config=window.PrintAccountConfig;
if(!config||!window.supabase)return;
const client=window.supabase.createClient(config.url,config.key,{auth:{storageKey:'pathfindr-prints-auth',detectSessionInUrl:true}});
let user=null,currentId=null,busy=false;
const message=text=>$('account-message').textContent=text;
const returnTarget=new URL('builder',location.href);returnTarget.search=location.search;const returnURL=returnTarget.href;
async function action(fn){if(busy)return;busy=true;try{await fn();}catch(e){message(e.message||'Please try again. Your map is still saved on this device.');}finally{busy=false;}}
async function library(){
 const {data,error}=await client.from('print_designs').select('id,name,updated_at').order('updated_at',{ascending:false}).limit(50);if(error)throw error;
 $('saved-maps').replaceChildren();
 if(!data.length){$('saved-maps').textContent='Your first saved map will appear here.';return;}
 for(const row of data){const line=document.createElement('div');line.className='saved-map-row';const name=document.createElement('span');name.textContent=row.name;const open=document.createElement('button');open.className='text-button';open.textContent='Open';open.onclick=()=>action(async()=>{if(!confirm('Open this saved map? Download or save your current map first if you want to keep both.'))return;const result=await client.from('print_designs').select('design').eq('id',row.id).single();if(result.error)throw result.error;window.PrintBuilder.setDesign(result.data.design);currentId=row.id;$('design-title').value=row.name;$('account-dialog').close();});line.append(name,open);$('saved-maps').append(line);}
}
async function refresh(){const {data,error}=await client.auth.getUser();user=data?.user||null;$('account-signin').hidden=!!user;$('account-library').hidden=!user;$('account-open').textContent=user?'My saved maps':'Save my map';if(user){$('account-identity').textContent='Signed in as '+user.email;const prefs=await client.from('print_email_preferences').select('marketing_opt_in').eq('user_id',user.id).maybeSingle();if(prefs.error)throw prefs.error;$('account-marketing').checked=!!prefs.data?.marketing_opt_in;await library();}}
$('account-open').onclick=()=>{$('account-dialog').showModal();action(refresh);};
$('account-email-form').onsubmit=e=>{e.preventDefault();action(async()=>{const {error}=await client.auth.signInWithOtp({email:$('account-email').value.trim(),options:{emailRedirectTo:returnURL}});if(error)throw error;message('Check your inbox for a sign-in link. Open it to return to your map.');});};
$('account-save').onclick=()=>action(async()=>{if(!user)throw Error('Please sign in first.');const name=$('design-title').value.trim();if(!name)throw Error('Give your map a name first.');const row={user_id:user.id,name,design:window.PrintBuilder.getDesign(),updated_at:new Date().toISOString()};if(currentId)row.id=currentId;const {data,error}=await client.from('print_designs').upsert(row).select('id').single();if(error)throw error;currentId=data.id;message('Your map is saved. Return here from any device.');await library();});
$('account-marketing').onchange=()=>action(async()=>{const checked=$('account-marketing').checked;const {error}=await client.from('print_email_preferences').upsert({user_id:user.id,marketing_opt_in:checked,consent_text:'Email me occasional Pathfindr Prints news and offers.',updated_at:new Date().toISOString()});if(error){$('account-marketing').checked=!checked;throw error;}message(checked?'Email updates are on.':'Email updates are off.');});
$('account-signout').onclick=()=>action(async()=>{const {error}=await client.auth.signOut();if(error)throw error;currentId=null;await refresh();message('Signed out. Your current map is still on this device.');});
fetch(config.url+'/auth/v1/settings',{headers:{apikey:config.key}}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(settings=>{for(const [provider,label]of [['google','Google'],['apple','Apple'],['facebook','Facebook'],['discord','Discord']]){if(!settings.external?.[provider])continue;const button=document.createElement('button');button.className='secondary';button.textContent='Continue with '+label;button.onclick=()=>action(async()=>{const {error}=await client.auth.signInWithOAuth({provider,options:{redirectTo:returnURL}});if(error)throw error;});$('account-providers').append(button);}}).catch(()=>message('Social sign-in is temporarily unavailable.'));
client.auth.onAuthStateChange(()=>{setTimeout(()=>action(refresh),0);});
action(refresh);
})();
