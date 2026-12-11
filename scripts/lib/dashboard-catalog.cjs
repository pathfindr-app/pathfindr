'use strict';
// Evidence-backed starting inventory. Targets are not measurements of capacity.
const areas=[['game','Game'],['maps','Maps & cities'],['marketing','Marketing'],['players','Players & rankings'],['operations','Infrastructure'],['privacy','Privacy & policies'],['prints','Print shop']].map(([id,name])=>({id,name}));
const refs={
 game:{path:'game.js',line:7598,label:'Game and city loading'},
 cinema:{path:'engine/cinema-game.js',label:'Cinematic renderer'},
 performance:{path:'engine/PERFORMANCE_TARGETS_20261031.md',label:'Performance findings'},
 tests:{path:'output/performance-targets-20261031/game-tests.tap',label:'156 game checks'},
 pack:{path:'data/cities/miami.js',label:'Prepared Miami package'},
 city:{path:'engine/city-scene.js',label:'City scenery loading'},
 sharing:{path:'engine/share-ui.js',label:'Challenge sharing'},
 shared:{path:'engine/share-game.js',label:'Shared-game entry'},
 auth:{path:'auth.js',label:'Accounts and usernames'},
 callback:{path:'auth-callback.html',label:'Local authentication callback'},
 ranks:{path:'supabase/migrations/007_challenges.sql',label:'Challenge submissions'},
 analytics:{path:'analytics.js',label:'Existing analytics'},
 facts:{path:'supabase/functions/get-city-facts/index.ts',label:'City information API'},
 audit:{path:'output/launch-readiness-20261031/launch-plan.json',label:'Launch audit and decisions'},
 apis:{path:'output/launch-readiness-20261031/api-audit.json',label:'Live API audit'},
 supabaseAudit:{path:'output/launch-readiness-20261031/supabase-dashboard-audit.json',label:'Verified database and email settings'},
 privacy:{path:'website/privacy.html',label:'Existing privacy policy'},
 terms:{path:'website/terms.html',label:'Existing terms'},
 production:{path:'engine/PRODUCTION_RELEASE_20261031.md',label:'Production release evidence'},
 rules:{path:'AGENTS.md',label:'Project release requirements'},
 labelRules:{path:'prints/CARTOGRAPHIC_LABELING.md',label:'Map labeling requirements'},
 scheduler:{path:'.github/workflows/hourly-challenge.yml',label:'Existing challenge scheduler'},
 agentDocs:{url:'https://learn.chatgpt.com/docs/app-server',label:'Codex integration documentation'},
 liveGame:{url:'https://www.pathfindr.world/game',label:'Live game'},
 liveShop:{url:'https://www.pathfindr.world/prints',label:'Live print shop'},
 supabase:{url:'https://supabase.com/dashboard/project/wxlglepsypmpnupxexoc',label:'Supabase project'},
 vercel:{url:'https://vercel.com/pathfindr-apps-projects/pathfindralpha',label:'Vercel project'},
 printWorkspace:{url:'http://localhost:4175/studio/',label:'Existing print workspace (local server required)'}
};
function seed(){
 const tasks=[];
 const add=(id,area,title,summary,status,checks,links,deps=[])=>tasks.push({id,area,title,summary,status,priority:'launch',checks:checks.map((label,i)=>({id:`${id}-${i}`,label,done:status==='done'})),refs:links,dependencies:deps,notes:[],messages:[],approval:null,updatedAt:null});
 add('prepared-catalog','maps','Serve prepared maps, every time','Miami is packaged. Other cities still depend on live map queries. Build and approve a versioned catalog.','next',['Publish immutable package manifest','Validate roads, coastline, names and boundaries','Verify a fresh visitor makes zero Overpass requests'],['pack','city','audit']);
 add('city-pipeline','maps','Build the next 299 cities','Use the existing 227,989-city directory to prepare playable districts. A directory entry is not a ready map.','next',['Make ingestion resumable with bounded retries','Record source date, license and package hash','Review a representative batch before expansion'],['audit','labelRules'],['prepared-catalog']);
 add('challenge-link','maps','Open the exact challenge from the video','Pin map version, endpoints and rules behind a short permanent link.','next',['Guest arrives directly at the featured challenge','Old links retain their original map and endpoints','Test a cold mobile social-browser visit'],['sharing','shared','game'],['prepared-catalog']);
 add('timing','game','Finish the performance handoff','Local build57 has 156 passing game checks. Actual recorder and physical-phone performance remain unverified.','review',['Review the recorded before/after evidence','Check 1080p recording and a physical phone','Verify cold load and round transitions'],['performance','tests','cinema']);
 add('shared-readiness','game','Wait for shared-game readiness','The local shared-game loader needs to join async graph and scene preparation before input starts.','next',['Await graph and scene readiness','Exercise share, restart and next-round entry','Reject stale city loads after leaving'],['shared','game']);
 add('mobile-framing','game','Keep both endpoints comfortably in view','Resized phone captures crowd the endpoint circles. Resolve framing before campaign capture.','next',['Test 390px, 320px and landscape','Keep endpoint circles clear of the screen edges','Preserve manual camera movement'],['performance','game']);
 add('compact-ui','game','Compact shared interface is live','The Cosmic interface and compact mobile recap were deployed at /game. Later performance work is still local.','done',['Production release recorded','Shared print shop retained'],['production','liveGame']);
 add('guest-sharing','players','Share a challenge without signing in','A featured challenge can reuse its canonical link. Guests should never need to upload its map or create an account to share.','next',['Copy and native-share the same public challenge','Keep the final solution out of challenge links','Open the link in a fresh signed-out browser'],['sharing','shared'],['challenge-link']);
 add('claim-score','players','Keep the score through free signup','Finish as a guest, choose a username, then claim the existing attempt. No replay after signing in.','next',['Preserve attempt through Google and email confirmation','Claim a username atomically','Submit once and return to the same result'],['auth','callback','ranks'],['challenge-link']);
 add('verified-ranks','players','Make official ranks trustworthy','Existing clients supply efficiency. Official promotional challenges need server-side route validation and scoring.','next',['Validate path against the pinned graph','Recompute score and reject assisted entries','Define ties, repeats and challenge-specific ranking'],['ranks','analytics'],['prepared-catalog']);
 add('return-loop','players','Give players a reason to come back','After claiming a rank, show more prepared cities and the next challenge.','next',['Show official rank with its challenge','Offer other ready cities','Preserve saved results and returning-player context'],['analytics','auth'],['claim-score','verified-ranks']);
 add('video-worker','marketing','Render previews with a script','Use our existing renderer, Playwright and FFmpeg. Local rendering needs no video-generation service.','next',['Capture a deterministic real A* trace','Export portrait and landscape without the final route','Attach exact playable link and visual review'],['cinema','audit'],['challenge-link']);
 add('daily-campaigns','marketing','Keep ten approved cities ready each day','Ten city campaigns per day is the target. Maintain a seven-day buffer of approved material.','next',['Prepare a 70-campaign buffer','Approve the exact video, copy and destination','Pause publication if the linked challenge fails'],['audit'],['video-worker']);
 add('community-rules','marketing','Check where each post belongs','Track community-specific rules and permitted publishing access. No blanket cross-posting approval.','next',['Save destination and current rules','Record permission where needed','Connect supported publishing or record manual posts'],['audit']);
 add('attribution','marketing','Measure players, not just views','Connect each post to successful game starts, account claims and returning players.','next',['Record campaign and placement on arrival','Track playable, completed, shared and claimed events','Show unknown social metrics as unknown'],['analytics'],['challenge-link']);
 add('localization','marketing','Prepare names and language support','Keep interface translations separate from sourced geographic names and campaign copy.','next',['Extract user-facing strings','Preserve verified local names and diacritics','Review each published language'],['labelRules','sharing']);
 add('commercial-hosting','operations','Move beyond Hobby hosting','Vercel confirms Hobby. Its commercial-use restriction and usage ceilings must be resolved before the campaign.','blocked',['Select and authorize commercial hosting','Record usage alerts and spending limit','Preserve the game, homepage and print APIs'],['vercel','audit','rules']);
 add('database-capacity','operations','Size the database for the launch','Supabase is Free / Nano with no scheduled backups shown. Recorded organization usage:108/500MB database and0.52/1GB file storage. Burst capacity remains untested.','blocked',['Record actual database, egress and storage usage','Choose production compute and backup policy','Test the expected burst and connection limits'],['supabaseAudit','supabase','apis']);
 add('signup-email','operations','Make signup emails reliable','Custom Resend SMTP is already enabled. Confirm the hourly sending allowance and real confirmation/recovery delivery before a surge.','next',['Verify current SMTP configuration','Check sender domain and sending allowance','Exercise confirmation and password recovery'],['supabaseAudit','supabase','auth']);
 add('million-player-test','operations','Prove the traffic scenario','300 cities and 1M players are planning targets. A peak-concurrency load test has not run.','next',['Define visitors, signup rate and peak concurrency','Test CDN delivery and bounded submission traffic','Record cold-start p95 and failure rate under load'],['audit'],['prepared-catalog','database-capacity']);
 add('recovery','operations','Have a recovery and incident path','Record monitoring, backups, restoration and an owner-visible pause control.','next',['Test restoration from a backup','Alert on challenge-load and signup failures','Document rollback without losing the print shop'],['rules','production','supabase']);
 add('privacy-policy','privacy','Update the privacy policy to match reality','The existing policy is dated January2025. Review accounts, routes, analytics, ads, processors and retention against the live implementation.','next',['Inventory collected data and processors','Review retention, consent and user rights for launch regions','Approve and publish accurate wording'],['privacy','analytics','auth']);
 add('terms-policy','privacy','Review terms and game disclaimers','Existing terms need a beta-launch review, including rankings, fair play and the game’s map-data limitations.','next',['Review beta terms and fair-play rules','Verify map attribution and data-license notices','Approve wording for intended launch regions'],['terms','labelRules']);
 add('data-controls','privacy','Provide account and data controls','Make data access, export and deletion understandable and test their effect across connected systems.','next',['Document data location and retention','Exercise export and deletion','Publish the support and request process'],['auth','privacy']);
 add('press-release','marketing','Prepare the public beta announcement','Assemble a press package tied to a tested public challenge and a clear feedback destination.','next',['Approve screenshots, description and video','Verify press and support contact links','Publish only after required launch checks pass'],['liveGame','audit'],['prepared-catalog','claim-score','verified-ranks','privacy-policy','terms-policy','million-player-test']);
 add('shop-preservation','prints','Keep the live print shop intact','Every game release must retain the print shop, APIs and mandatory physical-order review hold.','done',['Preservation checks recorded for the latest game deployment','Physical-order review hold retained'],['production','rules','liveShop']);
 add('print-review-queue','prints','Continue the existing print reviews','The print workspace and its saved board remain separate and intact. Game-release preservation is not approval of unfinished print artwork.','next',['Review the existing saved work and unresolved feedback','Keep all print artwork and fulfillment approval gates','Link completed print evidence here when it is ready'],['printWorkspace','rules']);
 return {version:3,revision:1,updatedAt:new Date().toISOString(),areas,refs,tasks,activity:[],requests:[],targets:{cities:300,players:1000000,campaignsPerDay:10,buffer:70},audit:{supabasePlan:'Free',compute:'Nano',backups:'No scheduled backups shown',vercelPlan:'Hobby',verifiedLocalDate:'2026-10-31',cloudSync:false},capacity:{monthlyVisitors:1000000,playsPerVisitor:2,signupPercent:10,peakConcurrent:10000,mapBytes:580280}};
}
module.exports={seed,areas,refs};
