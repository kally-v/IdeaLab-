/* IdeaLab frontend. All shared records are stored in Supabase; no local demo data is presented as shared data. */
const cfg = window.IDEALAB_CONFIG || {};
const configured = cfg.supabaseUrl && cfg.supabaseAnonKey &&
  !cfg.supabaseUrl.includes("YOUR_") && !cfg.supabaseAnonKey.includes("YOUR_");
const db = configured && window.supabase ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;
let user=null, profile=null, page="dashboard", authMode="signin", cache={};
let currentTheme=["light","dark","lavender","sage","baby-blue","dusty-rose","cream"].includes(localStorage.getItem("idealab-theme"))?localStorage.getItem("idealab-theme"):"light";
document.documentElement.dataset.theme=currentTheme;
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const initials=s=>(s||"?").trim().split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase();
const dateStr=d=>d?new Date(d+"T00:00:00").toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"}):"—";
const minsLabel=n=>{n=Number(n||0);return `${Math.floor(n/60)}h ${n%60}m`};
function toast(s){const t=$("#toast");t.textContent=s;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),2600)}
function setAuthMessage(s){$("#authMessage").textContent=s||""}
function showAuth(){ $("#authView").classList.remove("hidden");$("#appView").classList.add("hidden"); }
function showApp(){ $("#authView").classList.add("hidden");$("#appView").classList.remove("hidden"); }
function closeMobileNav(){const side=$("#sidebar");side?.classList.remove("open");$("#navBackdrop")?.classList.remove("show");$("#mobileMenu")?.setAttribute("aria-expanded","false");}
function openMobileNav(){const side=$("#sidebar");side?.classList.add("open");$("#navBackdrop")?.classList.add("show");$("#mobileMenu")?.setAttribute("aria-expanded","true");}
function setPage(p){page=p;const search=$("#globalSearch");if(search){search.value="";search.classList.remove("show");search.setAttribute("aria-hidden","true");applyPageSearch("");}$("#searchToggle")?.setAttribute("aria-expanded","false");$$ ("[data-page]").forEach(b=>b.classList.toggle("active",b.dataset.page===p));$("#accountMenu")?.classList.remove("show");$("#accountButton")?.setAttribute("aria-expanded","false");$("#pageTitle").textContent=({dashboard:"Dashboard",schedule:"Study schedule",teaching:"Peer teaching",tracker:"Study tracker",members:"Members",resources:"Resources",discussion:"Discussion",statistics:"Statistics",settings:"Settings"})[p]||"IdeaLab";closeMobileNav();render();}
function setTheme(theme){currentTheme=["light","dark","lavender","sage","baby-blue","dusty-rose","cream"].includes(theme)?theme:"light";document.documentElement.dataset.theme=currentTheme;localStorage.setItem("idealab-theme",currentTheme);const select=$("#themeSelect");if(select)select.value=currentTheme;}
function isAdmin(){return profile?.role==="admin"||profile?.role==="owner"}
function today(){return new Date().toISOString().slice(0,10)}
function startWeek(){let d=new Date();d.setDate(d.getDate()-((d.getDay()+6)%7));return d.toISOString().slice(0,10)}
async function load(table, query){if(!db)return [];let q=db.from(table).select(query||"*");const {data,error}=await q;if(error)throw error;return data||[]}
async function getData(){
  if(!db)return;
  const tables=["profiles","subjects","study_plans","presentation_sessions","study_sessions","resources","announcements","chat_messages","questions","answers"];
  const results=await Promise.all(tables.map(async t=>[t,await load(t)]));
  cache=Object.fromEntries(results);
  // Realtime subscription keeps other members' pages fresh.
}
function canManageRow(row){return isAdmin()||row.user_id===user.id}
function btn(label,action,kind="primary"){return `<button class="${kind}" data-action="${action}">${label}</button>`}
function pageIntro(title,desc="",action="",label="Add"){return `<div class="page-intro"><h3>${title}</h3>${action?btn(label,action):""}</div>`}
function empty(msg){return `<div class="empty">${msg}</div>`}
function table(headers,rows){return `<div class="panel table-wrap"><table><thead><tr>${headers.map(x=>`<th>${x}</th>`).join("")}</tr></thead><tbody>${rows||`<tr><td colspan="${headers.length}">${empty("Nothing here yet.")}</td></tr>`}</tbody></table></div>`}
function stat(label,value,note){return `<div class="stat-card"><span class="stat-label">${label}</span><strong>${value}</strong><small>${note}</small></div>`}
function subjectName(id){return (cache.subjects||[]).find(x=>x.id===id)?.name||"General"}
function memberName(id){return (cache.profiles||[]).find(x=>x.id===id)?.full_name||"Member"}
function formField(label,name,type="text",opts={}){let req=opts.required===false?"":"required";if(type==="select")return `<label>${label}<select name="${name}" ${req}>${(opts.options||[]).map(o=>`<option value="${esc(o.value)}">${esc(o.label)}</option>`).join("")}</select></label>`;return `<label>${label}<input name="${name}" type="${type}" ${req} ${opts.min?`min="${opts.min}"`:""} ${opts.placeholder?`placeholder="${opts.placeholder}"`:""}></label>`}
function subjectOptions(){return (cache.subjects||[]).map(s=>({value:s.id,label:s.name}))}
function memberOptions(){return (cache.profiles||[]).map(s=>({value:s.id,label:s.full_name}))}
function openModal(title,html,onSubmit){
  $("#modalTitle").textContent=title;
  $("#modalBody").innerHTML=html;
  const d=$("#modal");
  d.showModal();
  const form=$("#modalBody form");
  if(!form)return;
  form.addEventListener("submit",async e=>{
    e.preventDefault();
    if(form.dataset.saving==="1")return;
    form.dataset.saving="1";
    const submitButton=form.querySelector('button[type="submit"]');
    const errorBox=form.querySelector("[data-form-error]");
    if(submitButton){submitButton.disabled=true;submitButton.dataset.originalLabel=submitButton.textContent;submitButton.textContent="Saving…";}
    if(errorBox){errorBox.textContent="";errorBox.classList.remove("show");}
    const data=Object.fromEntries(new FormData(form).entries());
    try{
      if(typeof onSubmit!=="function")throw new Error("This form is missing its save action. Please reopen it.");
      await onSubmit(data);
      d.close();
      await refresh();
      toast("Saved successfully");
    }catch(err){
      const message=err?.message||"Could not save. Check your connection and try again.";
      if(errorBox){errorBox.textContent=message;errorBox.classList.add("show");}
      toast(message);
    }finally{
      form.dataset.saving="0";
      if(submitButton){submitButton.disabled=false;submitButton.textContent=submitButton.dataset.originalLabel||"Save";}
    }
  });
}

async function insert(table,data){
 const {error}=await db.from(table).insert(data);
 if(error){
  const parts=[error.message||"Save failed",error.details,error.hint,error.code?`Code: ${error.code}`:""] .filter(Boolean);
  throw new Error(parts.join(" · "));
 }
}
async function update(table,id,data){const {error}=await db.from(table).update(data).eq("id",id);if(error)throw error}
async function remove(table,id){const {error}=await db.from(table).delete().eq("id",id);if(error)throw error}
async function removeAnswersForQuestion(questionId){const {error}=await db.from("answers").delete().eq("question_id",questionId);if(error)throw error}
function canEditOwn(row){return isAdmin()||row.user_id===user.id}
function renderDashboard(){
 const sessions=cache.study_sessions||[], plans=cache.study_plans||[], teachings=cache.presentation_sessions||[];
 const mine=sessions.filter(x=>x.user_id===user.id), myPlans=plans.filter(x=>x.user_id===user.id);
 const weekSessions=mine.filter(x=>x.study_date>=startWeek());
 const total=weekSessions.reduce((a,x)=>a+Number(x.duration_minutes||0),0);
 const todayPlans=myPlans.filter(x=>x.plan_date===today());
 const next=teachings.filter(x=>x.session_date>=today()).sort((a,b)=>a.session_date.localeCompare(b.session_date))[0];
 const recent=[...sessions].sort((a,b)=>b.created_at.localeCompare(a.created_at)).slice(0,5);
 return `<div class="welcome"><div><p class="eyebrow">WELCOME BACK</p><h3>Let's make today count, ${esc(profile.full_name.split(" ")[0])}.</h3></div><div class="welcome-art">✳</div></div>
 <div class="grid">${stat("YOUR STUDY THIS WEEK",minsLabel(total),"Your submitted study time")}${stat("YOUR PLANS THIS WEEK",myPlans.filter(x=>x.plan_date>=startWeek()).length,"Only your private study plans")}${stat("TODAY'S PLAN",todayPlans.length,String(todayPlans.length)+" topics on your personal plan")}${stat("GROUP MEMBERS",(cache.profiles||[]).filter(x=>x.status==="active").length,"Active member accounts")}</div>
 <div class="grid two" style="margin-top:18px">
 <section class="panel"><div class="panel-head"><h3>Today's study plan</h3><span class="tag">${dateStr(today())}</span></div>${todayPlans.length?todayPlans.map(x=>`<div class="list-row"><div><strong>${esc(subjectName(x.subject_id))} · ${esc(x.topic)}</strong><small>${esc(x.unit||"")} ${x.notes?"· "+esc(x.notes):""}</small></div><span class="tag">${esc(x.status)}</span></div>`).join(""):empty("No personal topics planned for today. Add one in your Study Schedule.")}</section>
 <section class="panel"><div class="panel-head"><h3>Next peer-teaching session</h3><span class="tag">TWO PRESENTERS</span></div>${next?`<div class="list-row"><div><strong>${dateStr(next.session_date)} · ${esc(next.topic)}</strong><small>${esc(subjectName(next.subject_id))}</small></div><div><strong>${esc(memberName(next.presenter_one))}</strong><small>${esc(memberName(next.presenter_two))}</small></div></div>`:empty("No upcoming teaching session scheduled.")}</section>
 </div>
 <div class="section-head"><div><h3>Recent group study activity</h3></div><button class="secondary" data-page="tracker" type="button">View tracker</button></div>
 <section class="panel">${recent.length?recent.map(x=>`<div class="list-row"><div class="profile-box"><div class="avatar">${initials(memberName(x.user_id))}</div><div><strong>${esc(memberName(x.user_id))} studied ${esc(subjectName(x.subject_id))}</strong><small>${esc(x.topic)} · ${dateStr(x.study_date)}</small></div></div><span class="tag">${minsLabel(x.duration_minutes)}</span></div>`).join(""):empty("Study entries will appear here when members log a session.")}</section>`;
}

function renderSchedule(){
 const rows=(cache.study_plans||[]).filter(x=>x.user_id===user.id).sort((a,b)=>a.plan_date.localeCompare(b.plan_date));
 const html=rows.map(x=>`<tr><td>${dateStr(x.plan_date)}</td><td><strong>${esc(subjectName(x.subject_id))}</strong></td><td>${esc(x.topic)}</td><td>${esc(x.unit||"—")}</td><td><span class="tag">${esc(x.status)}</span></td><td><button class="small-btn" data-edit-plan="${x.id}" type="button">Edit</button> <button class="small-btn delete" data-delete="study_plans" data-id="${x.id}" type="button">Delete</button></td></tr>`).join("");
 return `${pageIntro("My study schedule","Your private plan. Other members cannot see your study schedule.","add-plan","Add to my plan")}${table(["Date","Subject","Topic / concept","Unit","Status",""],html)}`;
}

function renderTeaching(){
 const rows=(cache.presentation_sessions||[]).sort((a,b)=>a.session_date.localeCompare(b.session_date)).map(x=>`<tr><td>${dateStr(x.session_date)}</td><td><strong>${esc(subjectName(x.subject_id))}</strong><br>${esc(x.topic)}<small class="duration-note">${Number(x.duration_one_minutes||30)} minutes</small></td><td><strong>${esc(memberName(x.presenter_one))}</strong></td><td><strong>${esc(subjectName(x.subject_two_id))}</strong><br>${esc(x.topic_two||"Second topic not set")}<small class="duration-note">${Number(x.duration_two_minutes||30)} minutes</small></td><td><strong>${esc(memberName(x.presenter_two))}</strong></td><td><span class="tag">${esc(x.status)}</span></td><td>${isAdmin()?`<button class="small-btn" data-edit-teaching="${x.id}">Edit</button> <button class="small-btn delete" data-delete="presentation_sessions" data-id="${x.id}">Delete</button>`:"—"}</td></tr>`).join("");
 return `${pageIntro("Peer teaching","",isAdmin()?"add-teaching":"","Schedule session")}${table(["Date","Presenter 1 · 30 min","Presenter 1","Presenter 2 · 30 min","Presenter 2","Status",""],rows)}`;
}
function renderTracker(){
 const statusLabel={planned:"Planned",in_progress:"In progress",completed:"Completed"};
 const rows=(cache.study_sessions||[]).sort((a,b)=>b.study_date.localeCompare(a.study_date)).map(x=>`<tr><td><strong>${esc(memberName(x.user_id))}</strong></td><td>${dateStr(x.study_date)}</td><td>${esc(subjectName(x.subject_id))}</td><td>${esc(x.topic)}</td><td>${minsLabel(x.duration_minutes)}</td><td><span class="status-control"><select aria-label="Study status" data-status-session="${x.id}" ${canEditOwn(x)?"":"disabled"}><option value="planned" ${(x.status||"planned")==="planned"?"selected":""}>Planned</option><option value="in_progress" ${x.status==="in_progress"?"selected":""}>In progress</option><option value="completed" ${x.status==="completed"?"selected":""}>Completed</option></select></span></td><td>${esc(x.notes||"—")}</td><td>${canEditOwn(x)?`<button class="small-btn" data-edit-session="${x.id}">Edit</button> <button class="small-btn delete" data-delete="study_sessions" data-id="${x.id}">Delete</button>`:"—"}</td></tr>`).join("");
 return `${pageIntro("Study tracker","Log what you studied, then update its progress: planned, in progress or completed.","add-session","Log study session")}${table(["Member","Date","Subject","Topic","Duration","Progress","Notes",""],rows)}`;
}
function renderMembers(){
 const rows=(cache.profiles||[]).filter(x=>x.status==="active").sort((a,b)=>(a.full_name||"").localeCompare(b.full_name||"")).map(x=>`<div class="list-row member-name-row"><div class="profile-box"><div class="avatar">${initials(x.full_name)}</div><strong>${esc(x.full_name)}</strong></div></div>`).join("");
 return `${pageIntro("Members") }<section class="panel members-list">${rows||empty("No members to display yet.")}</section>`;
}
function renderResources(){
 const rows=(cache.resources||[]).map(x=>`<div class="list-row resource-row"><div class="resource-details"><strong>${esc(x.title)}</strong><small><span class="tag">${esc((x.resource_type||"link").replaceAll("_"," "))}</span> · ${esc(x.subject_id?subjectName(x.subject_id):"General")} · shared by ${esc(memberName(x.user_id))}</small>${x.description?`<small>${esc(x.description)}</small>`:""}</div><div class="resource-actions"><a class="small-btn" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">Open ↗</a>${canEditOwn(x)?`<button class="small-btn delete" data-delete="resources" data-id="${x.id}" type="button">Delete</button>`:""}</div></div>`).join("");
 return `${pageIntro("Resource library","Share helpful notes, PDFs, past papers and learning links with the group.","add-resource","Share resource")}<section class="panel">${rows||empty("No resources shared yet. Be the first to share one!")}</section>`;
}

function renderDiscussion(){
 const messages=(cache.chat_messages||[]).sort((a,b)=>a.created_at.localeCompare(b.created_at)).slice(-100);
 const qs=(cache.questions||[]).sort((a,b)=>b.created_at.localeCompare(a.created_at));
 return `${pageIntro("Discussion","Chat with your group or ask an academic question.")}<div class="grid two discussion-layout"><section class="panel chat-panel"><div class="panel-head"><div><h3>IdeaLab group chat</h3></div><span class="tag">GROUP</span></div><div class="chat-scroll" id="chatMessages">${messages.map(m=>`<div class="chat-message ${m.user_id===user.id?"mine":"theirs"}"><div class="chat-message-top"><div class="chat-meta"><strong>${esc(memberName(m.user_id))}</strong><small>${new Date(m.created_at).toLocaleString()}</small></div>${m.user_id===user.id?`<div class="post-menu-wrap"><button class="post-menu-trigger" type="button" data-post-menu aria-label="Message options" aria-expanded="false">⋯</button><div class="post-menu" hidden><button class="post-delete" type="button" data-delete="chat_messages" data-id="${esc(m.id)}">Delete message</button></div></div>`:""}</div><div class="chat-bubble">${esc(m.message).replace(/\n/g,"<br>")}</div></div>`).join("")||empty("Start the conversation.")}</div><form id="chatForm" class="chat-compose"><textarea name="message" required maxlength="2000" rows="2" placeholder="Write a message…"></textarea><button class="primary" type="submit" aria-label="Send message">Send ➤</button></form></section><section class="panel qa-panel"><div class="panel-head"><div><h3>Academic Q&amp;A</h3></div><span class="tag">Q&amp;A</span></div><button class="secondary ask-question-btn" data-action="ask-question" type="button">＋ Ask a question</button>${qs.map(q=>`<article class="question"><div class="question-top"><div class="question-content"><strong>${esc(q.title)}</strong><p>${esc(q.body)}</p><small class="muted">Asked by ${esc(memberName(q.user_id))}</small></div>${q.user_id===user.id?`<div class="post-menu-wrap"><button class="post-menu-trigger" type="button" data-post-menu aria-label="Question options" aria-expanded="false">⋯</button><div class="post-menu" hidden><button class="post-delete" type="button" data-delete-question="${esc(q.id)}">Delete question</button></div></div>`:""}</div><div class="answers-list">${(cache.answers||[]).filter(a=>a.question_id===q.id).sort((a,b)=>a.created_at.localeCompare(b.created_at)).map(a=>`<div class="answer"><strong>${esc(memberName(a.user_id))}</strong><p>${esc(a.body)}</p></div>`).join("")}</div><div class="question-actions"><span class="muted">${(cache.answers||[]).filter(a=>a.question_id===q.id).length} answers</span><button class="small-btn answer-btn" data-answer="${q.id}" type="button">Answer</button></div></article>`).join("")||empty("No questions yet. Ask the first one!")}</section></div>`;
}

function renderStats(){
 const sessions=cache.study_sessions||[], totals={};sessions.forEach(x=>totals[x.user_id]=(totals[x.user_id]||0)+Number(x.duration_minutes||0));
 const rows=Object.entries(totals).sort((a,b)=>b[1]-a[1]).map(([id,n],i)=>`<tr><td>${i+1}</td><td><strong>${esc(memberName(id))}</strong></td><td>${minsLabel(n)}</td><td>${sessions.filter(x=>x.user_id===id).length}</td></tr>`).join("");
 const bySub={};sessions.forEach(x=>bySub[subjectName(x.subject_id)]=(bySub[subjectName(x.subject_id)]||0)+Number(x.duration_minutes||0));
 return `${pageIntro("Group statistics","A snapshot of shared effort. Study time is one signal, not the whole story.")}<div class="grid">${stat("TOTAL STUDY TIME",minsLabel(sessions.reduce((a,x)=>a+Number(x.duration_minutes||0),0)),"All submitted sessions")}${stat("STUDY SESSIONS",sessions.length,"Across all members")}${stat("TEACHING SESSIONS",(cache.presentation_sessions||[]).filter(x=>x.status==="completed").length,"Marked completed")}${stat("SHARED RESOURCES",(cache.resources||[]).length,"In the group library")}</div><div class="section-head"><div><h3>Member activity</h3></div></div>${table(["Rank","Member","Study time","Sessions"],rows)}<div class="panel"><h3>Subjects studied</h3>${Object.entries(bySub).map(([s,n])=>`<div class="list-row"><strong>${esc(s)}</strong><span class="tag">${minsLabel(n)}</span></div>`).join("")||empty("No study data yet.")}</div>`;
}
function renderSettings(){
 return `${pageIntro("Settings","Your account and application preferences.")}<section class="panel"><div class="profile-box"><div class="avatar">${initials(profile.full_name)}</div><div><h3>${esc(profile.full_name)}</h3><p class="muted">${esc(user.email)} · ${isAdmin()?"Owner / Admin":"Member"}</p></div></div></section><section class="panel"><h3>Appearance</h3><label class="theme-choice">Theme<select id="themeSelect"><option value="light" ${currentTheme==="light"?"selected":""}>Light</option><option value="dark" ${currentTheme==="dark"?"selected":""}>Dark</option><option value="lavender" ${currentTheme==="lavender"?"selected":""}>Pastel lavender</option><option value="sage" ${currentTheme==="sage"?"selected":""}>Pastel sage</option><option value="baby-blue" ${currentTheme==="baby-blue"?"selected":""}>Baby blue</option><option value="dusty-rose" ${currentTheme==="dusty-rose"?"selected":""}>Dusty rose</option><option value="cream" ${currentTheme==="cream"?"selected":""}>Cream</option></select></label></section><section class="panel"><h3>Connection</h3></section>`;
}
function applyPageSearch(value){
 const root=$("#pageContent");if(!root)return;
 const q=String(value||"").trim().toLowerCase();
 root.querySelectorAll(".table-wrap tbody tr,.list-row,.question,.message,.chat-message,.stat-card").forEach(el=>{
  el.hidden=!!q&&!el.textContent.toLowerCase().includes(q);
 });
}
function render(){
 if(!db){showAuth();$("#authMessage").textContent="Setup needed: add your Supabase project URL and anon key to config.js. See README.md.";return}
 if(!user||!profile)return;
 const renderers={dashboard:renderDashboard,schedule:renderSchedule,teaching:renderTeaching,tracker:renderTracker,members:renderMembers,resources:renderResources,discussion:renderDiscussion,statistics:renderStats,settings:renderSettings};
 $("#pageContent").innerHTML=(renderers[page]||renderDashboard)();
 const chatScroll=$("#chatMessages");if(chatScroll)chatScroll.scrollTop=chatScroll.scrollHeight;
 $$('[data-page]').forEach(b=>b.classList.toggle('active',b.dataset.page===page));
 const search=$("#globalSearch");if(search){search.setAttribute("aria-hidden",String(!search.classList.contains("show")));applyPageSearch(search.value);}
 $("#sideName").textContent=profile.full_name;$("#sideRole").textContent=isAdmin()?"OWNER / ADMIN":"MEMBER";$("#sideAvatar").textContent=$("#topAvatar").textContent=initials(profile.full_name);
 $("#todayLabel").textContent=new Date().toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric"}).toUpperCase();
 $("#connectionState").textContent="● Connected";
 $("#themeSelect")?.addEventListener("change",e=>setTheme(e.target.value));
 const searchToggle=$("#searchToggle"),searchInput=$("#globalSearch");
 if(searchToggle)searchToggle.onclick=()=>{const opening=!searchInput.classList.contains("show");searchInput.classList.toggle("show",opening);searchInput.setAttribute("aria-hidden",String(!opening));searchToggle.setAttribute("aria-expanded",String(opening));if(opening){searchInput.focus();}else{searchInput.value="";applyPageSearch("");}};
 if(searchInput)searchInput.oninput=e=>applyPageSearch(e.target.value);
 $("#chatForm")?.addEventListener("submit",async e=>{e.preventDefault();const form=e.currentTarget;const message=String(new FormData(form).get("message")||"").trim();const button=form.querySelector('button[type="submit"]');if(!message)return;if(button){button.disabled=true;button.textContent="Sending…";}try{await insert("chat_messages",{user_id:user.id,message});form.reset();await refresh();toast("Message sent");}catch(err){toast(err.message||"Message could not be sent");}finally{if(button){button.disabled=false;button.textContent="Send ➤";}}});
}
async function refresh(){try{await getData();render()}catch(e){toast(e.message||"Could not load group data")}}
function modalForm(fields,submitText,callback){return {html:`<form>${fields}<button class="primary" type="submit" data-label="${submitText}">${submitText}</button></form>`,submit:callback}}
function addPlan(id){
 const old=(cache.study_plans||[]).find(x=>x.id===id);
 if(old&&old.user_id!==user.id)return toast("You can only edit your own private plan.");
 const fields=`<div class="form-grid">${formField("Date","plan_date","date")}${formField("Subject","subject_id","select",{options:subjectOptions()})}${formField("Topic / concept","topic","text",{placeholder:"e.g. Circular motion"})}${formField("Unit (optional)","unit","text",{required:false})}${formField("Status","status","select",{options:[{value:"planned",label:"Planned"},{value:"in_progress",label:"In progress"},{value:"completed",label:"Completed"}]})}<label class="wide">Notes (optional)<textarea name="notes" maxlength="2000"></textarea></label></div><p class="form-error" data-form-error role="alert"></p>`;
 const save=d=>old?update("study_plans",id,{...d,user_id:user.id}):insert("study_plans",{...d,user_id:user.id,status:d.status||"planned"});
 const formSpec=modalForm(fields,old?"Save changes":"Save to my plan",save);openModal(old?"Edit my study plan":"Add to my private plan",formSpec.html,formSpec.submit);
 const f=$("#modalBody form");if(old){Object.entries(old).forEach(([k,v])=>{if(f.elements[k])f.elements[k].value=v??""})}else{$("#modalBody [name=plan_date]").value=today()}
}

function addTeaching(id){
 if(!isAdmin())return toast("Your account does not have owner/admin permission to schedule peer teaching.");
 const old=(cache.presentation_sessions||[]).find(x=>x.id===id);
 const members=(cache.profiles||[]).filter(x=>x.status==="active");
 const subjects=cache.subjects||[];
 if(!members.length)return toast("No active members were loaded. Refresh the page and try again.");
 if(!subjects.length)return toast("No subjects were loaded. Add subjects in Supabase before scheduling.");
 const fields=`<div class="form-grid">${formField("Date","session_date","date")}${formField("First presenter","presenter_one","select",{options:members.map(x=>({value:x.id,label:x.full_name}))})}${formField("Subject for presenter 1","subject_id","select",{options:subjectOptions()})}${formField("Topic for presenter 1","topic","text")}${formField("Second presenter","presenter_two","select",{options:members.map(x=>({value:x.id,label:x.full_name}))})}${formField("Subject for presenter 2","subject_two_id","select",{options:subjectOptions()})}${formField("Topic for presenter 2","topic_two","text")}${formField("Status","status","select",{options:[{value:"upcoming",label:"Upcoming"},{value:"completed",label:"Completed"},{value:"cancelled",label:"Cancelled"}]})}</div><p class="form-error" data-form-error role="alert"></p>`;
 const save=async d=>{
   const required=["session_date","presenter_one","subject_id","topic","presenter_two","subject_two_id","topic_two"];
   const missing=required.filter(key=>!String(d[key]||"").trim());
   if(missing.length)throw new Error("Complete all fields before saving: "+missing.join(", "));
   if(!/^\d{4}-\d{2}-\d{2}$/.test(d.session_date)||Number.isNaN(Date.parse(d.session_date+"T00:00:00")))throw new Error("Choose a valid teaching date.");
   const memberIds=new Set(members.map(x=>x.id)),subjectIds=new Set(subjects.map(x=>x.id));
   if(!memberIds.has(d.presenter_one)||!memberIds.has(d.presenter_two))throw new Error("One of the selected presenters is no longer an active member. Refresh and choose again.");
   if(!subjectIds.has(d.subject_id)||!subjectIds.has(d.subject_two_id))throw new Error("One of the selected subjects is no longer available. Refresh and choose again.");
   if(!["upcoming","completed","cancelled"].includes(d.status))throw new Error("Choose a valid session status.");
   const payload={session_date:d.session_date,presenter_one:d.presenter_one,subject_id:d.subject_id,topic:d.topic.trim(),presenter_two:d.presenter_two,subject_two_id:d.subject_two_id,topic_two:d.topic_two.trim(),status:d.status,duration_one_minutes:30,duration_two_minutes:30};
   if(old){await update("presentation_sessions",id,payload);}
   else {await insert("presentation_sessions",{...payload,created_by:user.id});}
 };
 const formSpec=modalForm(fields,old?"Save changes":"Save session",save);openModal(old?"Edit teaching session":"Schedule peer teaching",formSpec.html,formSpec.submit);
 const f=$("#modalBody form");
 if(old){Object.entries(old).forEach(([k,v])=>{if(f.elements[k])f.elements[k].value=v??""});}
 else {
   f.elements.session_date.value=today();
   f.elements.presenter_one.value=user.id;
   f.elements.presenter_two.value=user.id;
   const subs=subjectOptions();if(subs.length){f.elements.subject_id.value=subs[0].value;f.elements.subject_two_id.value=subs[0].value;}
   f.elements.status.value="upcoming";
 }
}
function addSession(id){
 const old=(cache.study_sessions||[]).find(x=>x.id===id);
 if(old&&!canEditOwn(old))return toast("You can only edit your own study entries.");
 const fields=`<div class="form-grid">${formField("Study date","study_date","date")}${formField("Subject","subject_id","select",{options:subjectOptions()})}${formField("Topic studied","topic")}${formField("Duration (minutes)","duration_minutes","number",{min:1})}${formField("Progress","status","select",{options:[{value:"planned",label:"Planned"},{value:"in_progress",label:"In progress"},{value:"completed",label:"Completed"}]})}<label class="wide">Notes (optional)<textarea name="notes" maxlength="2000" placeholder="What did you learn?"></textarea></label></div>`;
 const formSpec=modalForm(fields+`<p class="form-error" data-form-error role="alert"></p>`,old?"Save changes":"Save study session",d=>{const minutes=Number(d.duration_minutes);if(!Number.isInteger(minutes)||minutes<1||minutes>1440)throw new Error("Duration must be a whole number from 1 to 1440 minutes.");if(!d.study_date||!d.subject_id||!d.topic.trim())throw new Error("Please complete the date, subject, and topic.");return old?update("study_sessions",id,{...d,duration_minutes:minutes}):insert("study_sessions",{...d,user_id:user.id,duration_minutes:minutes,status:d.status||"planned"});});openModal(old?"Edit study session":"Log a study session",formSpec.html,formSpec.submit);
 const f=$("#modalBody form");if(old){Object.entries(old).forEach(([k,v])=>{if(f.elements[k])f.elements[k].value=v??""})}else{$("#modalBody [name=study_date]").value=today()}
}
function addResource(){
 const formSpec=modalForm(`<div class="form-grid">${formField("Title","title")}${formField("Resource type","resource_type","select",{options:[{value:"link",label:"Website / link"},{value:"pdf",label:"PDF / document"},{value:"video",label:"Video / lesson"},{value:"notes",label:"Notes"},{value:"past_paper",label:"Past paper"},{value:"other",label:"Other"}]})}${formField("Subject","subject_id","select",{required:false,options:[{value:"",label:"General"},...subjectOptions()]})}${formField("Resource URL","url","url",{placeholder:"https://…"})}<label class="wide">Description (optional)<textarea name="description" maxlength="2000"></textarea></label></div><p class="form-error" data-form-error role="alert"></p>`,"Share resource",d=>{let parsed;try{parsed=new URL(d.url)}catch{throw new Error("Enter a valid resource link.")}if(!["https:","http:"].includes(parsed.protocol))throw new Error("Resource links must start with http:// or https://.");if(!d.title.trim())throw new Error("Please add a resource title.");return insert("resources",{...d,url:parsed.href,user_id:user.id,subject_id:d.subject_id||null,resource_type:d.resource_type||"link"});});openModal("Share a resource",formSpec.html,formSpec.submit);
}
function askQuestion(){
 const formSpec=modalForm(`${formField("Question title","title")}<label>Details<textarea name="body" required maxlength="4000"></textarea></label><p class="form-error" data-form-error role="alert"></p>`,"Post question",d=>{if(!d.title.trim()||!d.body.trim())throw new Error("Add both a question title and details.");return insert("questions",{...d,user_id:user.id});});openModal("Ask an academic question",formSpec.html,formSpec.submit);
}
function answerQuestion(id){
 const formSpec=modalForm(`<label>Your explanation<textarea name="body" required maxlength="4000" placeholder="Explain your answer…"></textarea></label><p class="form-error" data-form-error role="alert"></p>`,"Post answer",d=>{if(!d.body.trim())throw new Error("Write an explanation before posting.");return insert("answers",{...d,user_id:user.id,question_id:id});});openModal("Write an answer",formSpec.html,formSpec.submit);
}
document.addEventListener("change",async e=>{
 const status=e.target.closest("[data-status-session]");
 if(status){const id=status.dataset.statusSession;const value=status.value;status.disabled=true;try{await update("study_sessions",id,{status:value});const row=(cache.study_sessions||[]).find(x=>x.id===id);if(row)row.status=value;toast("Progress updated");}catch(err){toast(err.message||"Could not update progress");await refresh();}finally{status.disabled=false;}}
});
document.addEventListener("click",async e=>{
 if(!e.target.closest(".post-menu-wrap")){document.querySelectorAll(".post-menu").forEach(x=>x.hidden=true);document.querySelectorAll("[data-post-menu]").forEach(x=>x.setAttribute("aria-expanded","false"));}
 const account=e.target.closest("#accountButton");
 if(account){const menu=$("#accountMenu");menu?.classList.toggle("show");account.setAttribute("aria-expanded",menu?.classList.contains("show")?"true":"false");return;}
 if(!e.target.closest("#accountMenu")){ $("#accountMenu")?.classList.remove("show");$("#accountButton")?.setAttribute("aria-expanded","false"); }
 const nav=e.target.closest("[data-page]");if(nav){setPage(nav.dataset.page);return}
 const menuTrigger=e.target.closest("[data-post-menu]");
 if(menuTrigger){const wrap=menuTrigger.closest(".post-menu-wrap");const menu=wrap?.querySelector(".post-menu");const willOpen=!!menu?.hidden;document.querySelectorAll(".post-menu").forEach(x=>x.hidden=true);document.querySelectorAll("[data-post-menu]").forEach(x=>x.setAttribute("aria-expanded","false"));if(menu){menu.hidden=!willOpen;menuTrigger.setAttribute("aria-expanded",String(willOpen));}return;}
 const deleteQuestion=e.target.closest("[data-delete-question]");
 if(deleteQuestion){const id=deleteQuestion.dataset.deleteQuestion;const row=(cache.questions||[]).find(x=>x.id===id);if(!row||row.user_id!==user.id){toast("You can only delete a question you asked.");return;}if(!confirm("Delete your question and its answers? This cannot be undone."))return;try{await removeAnswersForQuestion(id);await remove("questions",id);await refresh();toast("Question deleted");}catch(err){toast(err.message||"Could not delete question");}return;}
 const action=e.target.closest("[data-action]")?.dataset.action;
 if(action){if(action==="add-plan")addPlan();else if(action==="add-teaching")addTeaching();else if(action==="add-session")addSession();else if(action==="add-resource")addResource();else if(action==="ask-question")askQuestion();return;}
 const editPlan=e.target.closest("[data-edit-plan]");if(editPlan){addPlan(editPlan.dataset.editPlan);return;}
 const ans=e.target.closest("[data-answer]");if(ans){answerQuestion(ans.dataset.answer);return;}
 const editSession=e.target.closest("[data-edit-session]");if(editSession)addSession(editSession.dataset.editSession);
 const activate=e.target.closest("[data-activate-member]");if(activate&&isAdmin()){try{await update("profiles",activate.dataset.activateMember,{status:"active"});await refresh();toast("Member activated")}catch(err){toast(err.message)}}
 const del=e.target.closest("[data-delete]");if(del){const tableName=del.dataset.delete;const id=del.dataset.id;const row=(cache[tableName]||[]).find(x=>x.id===id);if(!row||row.user_id!==user.id){toast("You can only delete your own message.");return;}if(confirm("Delete this message? This cannot be undone.")){try{await remove(tableName,id);await refresh();toast("Message deleted")}catch(err){toast(err.message||"Could not delete message");}}return;}
 const edit=e.target.closest("[data-edit-teaching]");if(edit)addTeaching(edit.dataset.editTeaching);
 const rm=e.target.closest("[data-remove-member]");if(rm&&confirm("Remove this member from IdeaLab? Their past study records will remain attributed to them.")){try{await update("profiles",rm.dataset.removeMember,{status:"inactive"});await refresh()}catch(err){toast(err.message)}}
});
$$("[data-auth-tab]").forEach(b=>b.addEventListener("click",()=>{authMode=b.dataset.authTab;$$("[data-auth-tab]").forEach(x=>x.classList.toggle("active",x===b));$("#nameLabel").classList.toggle("hidden",authMode!=="signup");$("#authSubmit").textContent=authMode==="signup"?"Create account":"Sign in";$("#password").autocomplete=authMode==="signup"?"new-password":"current-password";setAuthMessage("")}));
$("#authForm").addEventListener("submit",async e=>{
 e.preventDefault();if(!db){setAuthMessage("Configure Supabase first. See README.md.");return}
 const email=$("#email").value.trim(),password=$("#password").value,full_name=$("#fullName").value.trim();
 try{
  $("#authSubmit").disabled=true;
  if(authMode==="signup"){
   if(!full_name)throw new Error("Please enter your name.");
   const {data,error}=await db.auth.signUp({email,password,options:{data:{full_name}}});if(error)throw error;
   setAuthMessage(data.session?"Account created. Loading your workspace…":"Account created. Check your email to confirm, then sign in. The owner must approve your membership.");
  }else{const {error}=await db.auth.signInWithPassword({email,password});if(error)throw error;}
 }catch(err){setAuthMessage(err.message)}finally{$("#authSubmit").disabled=false}
});
async function signOut(){await db.auth.signOut();user=null;profile=null;showAuth();$("#accountMenu")?.classList.remove("show");}
$("#signOut").addEventListener("click",signOut);
$("#mobileSignOut").addEventListener("click",signOut);
$("#mobileMenu").addEventListener("click",()=>$("#sidebar").classList.contains("open")?closeMobileNav():openMobileNav());
$("#navBackdrop").addEventListener("click",closeMobileNav);
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeMobileNav();});
document.addEventListener("click",e=>{if(window.matchMedia("(max-width: 650px)").matches&&$("#sidebar")?.classList.contains("open")&&!e.target.closest("#sidebar")&&!e.target.closest("#mobileMenu"))closeMobileNav();});
async function init(){
  setTheme(currentTheme);
  document.documentElement.classList.add("auth-checking");
  if(!db){document.documentElement.classList.remove("auth-checking");showAuth();setAuthMessage("Add Supabase project URL and anon key to config.js to connect IdeaLab.");return;}
  try{
    const {data:{session},error}=await db.auth.getSession();
    if(error)throw error;
    if(session?.user){
      user=session.user;
      const {data,error:profileError}=await db.from("profiles").select("*").eq("id",user.id).single();
      if(profileError)throw profileError;
      if(data?.status!=="active")throw new Error("Your account is awaiting owner approval or has been deactivated.");
      profile=data;
      showApp();
      await refresh();
      setPage("dashboard");
    }else{user=null;profile=null;showAuth();}
  }catch(err){user=null;profile=null;showAuth();setAuthMessage(err.message||"Could not restore your session. Please sign in again.");}
  finally{document.documentElement.classList.remove("auth-checking");}
  db.auth.onAuthStateChange((_event,session)=>{
    if(!session?.user){user=null;profile=null;showAuth();return;}
    // The initial session is handled above. A new sign-in is loaded here.
    if(user?.id===session.user.id&&profile)return;
    user=session.user;
    (async()=>{try{const {data,error}=await db.from("profiles").select("*").eq("id",user.id).single();if(error)throw error;if(data?.status!=="active")throw new Error("Your account is awaiting owner approval or has been deactivated.");profile=data;showApp();await refresh();setPage("dashboard");}catch(e){await db.auth.signOut();user=null;profile=null;showAuth();setAuthMessage(e.message);}})();
  });
  ["profiles","subjects","study_plans","presentation_sessions","study_sessions","resources","announcements","chat_messages","questions","answers"].forEach(t=>{
    db.channel("idealab-v2-"+t).on("postgres_changes",{event:"*",schema:"public",table:t},()=>{if(user)refresh()}).subscribe();
  });
}
if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
init();
