const {createClient}=require('@supabase/supabase-js');let client;
function db(){return client ||= createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}})}
async function user(req){const token=(req.headers.authorization||'').replace(/^Bearer /,'');if(!token)throw Object.assign(Error('Sign in to continue.'),{status:401});const {data,error}=await db().auth.getUser(token);if(error||!data.user)throw Object.assign(Error('Sign in to continue.'),{status:401});return data.user;}
async function pro(req){const u=await user(req);if(u.email_confirmed_at&&require('./entitlements.json').adminEmails.includes(String(u.email||'').toLowerCase()))return u;const {data,error}=await db().from('users').select('has_purchased').eq('id',u.id).single();if(error||!data?.has_purchased)throw Object.assign(Error('Custom locations are a Pro feature. Prepared maps are ready to play.'),{status:403});return u;}
module.exports={db,user,pro};
