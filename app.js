if(typeof supabase==="undefined")document.getElementById("msg").textContent="Could not load the database library. Reload.";
const db=supabase.createClient("https://xifwlykyvjztfmljhfmk.supabase.co","sb_publishable_GuW8g4hwoVAhYIxbrZNp0g__PXN5xpc");
const MODEL_URL="https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.12/model/",FACE_LIMIT=0.55;
const $=id=>document.getElementById(id);
const h=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e;};
let signupMode=false,me=null,session=null,timer=null,clock=null,codeAt=0,hasFace=false,verified=null,busy=false;
let modelsReady=false,modelsLoading=null,camStream=null,camCancel=false;

function say(t,ok){$("msg").textContent=t;$("msg").style.color=ok?"#1b7f3b":"#c00";}
function getLoc(){return new Promise((res,rej)=>{
if(!navigator.geolocation){rej(new Error("This phone cannot share its location."));return;}
navigator.geolocation.getCurrentPosition(p=>res({lat:p.coords.latitude,lng:p.coords.longitude,acc:p.coords.accuracy}),
e=>rej(new Error(e.code===1?"Location is blocked. Allow location for this site and try again.":"Could not get your location. Move near a window and try again.")),
{enableHighAccuracy:true,timeout:20000,maximumAge:0});});}

/* ---------- Menu and pages ---------- */
function buildMenu(L){
const items=L?[["dash","\u{1F3E0} Dashboard"],["courses","\u{1F4DA} Courses"],["attend","\u2705 Attendance"],["pw","\u{1F511} Change password"]]
:[["dash","\u{1F3E0} Dashboard"],["mark","\u2705 Mark attendance"],["join","\u2795 Join a course"],["pw","\u{1F511} Change password"]];
const m=$("menu");m.innerHTML="";
items.forEach(i=>{const b=h("button",null,i[1]);b.onclick=()=>go(i[0]);m.appendChild(b);});
const o=h("button",null,"\u{1F6AA} Log out");o.onclick=logout;m.appendChild(o);}
function go(p){say("");document.querySelectorAll(".page").forEach(x=>x.classList.toggle("hidden",x.id!==p));
$("menu").classList.add("hidden");
if(p==="dash")loadDash();if(p==="courses"||p==="attend")loadCourses();}
$("dots").onclick=()=>$("menu").classList.toggle("hidden");
document.addEventListener("click",e=>{if(!e.target.closest("#menu")&&e.target.id!=="dots")$("menu").classList.add("hidden");});

/* ---------- Sign up / log in ---------- */
$("toggleBtn").onclick=()=>{signupMode=!signupMode;$("signupFields").classList.toggle("hidden",!signupMode);
$("mainBtn").textContent=signupMode?"Create account":"Log in";
$("toggleBtn").textContent=signupMode?"Have an account? Log in":"No account? Sign up";say("");};

$("mainBtn").onclick=async()=>{
say("");const email=$("email").value.trim(),password=$("password").value;
if(!email||!password){say("Enter email and password.");return;}
say("Please wait...",true);
try{
if(signupMode){
const fullName=$("fullName").value.trim(),role=$("role").value,matric=$("matric").value.trim();
if(!fullName){say("Enter your full name.");return;}
if(role==="student"&&!matric){say("Students must enter a matric number.");return;}
const{data,error}=await db.auth.signUp({email,password,options:{emailRedirectTo:location.origin+location.pathname,
data:{full_name:fullName,role:role,matric_no:role==="student"?matric:""}}});
if(error){say(error.message);return;}
if(!data.session){say("Account created. Open the link we emailed you, then come back here and log in.",true);return;}
say("");await showHome();
}else{
const{error}=await db.auth.signInWithPassword({email,password});
if(error){say(error.message);return;}
say("");await showHome();}
}catch(e){say("Problem: "+(e&&e.message?e.message:e));}};

async function showHome(){
const{data:{user}}=await db.auth.getUser();if(!user)return;
let{data:profile}=await db.from("profiles").select("*").eq("id",user.id).maybeSingle();
if(!profile){const m=user.user_metadata||{};
if(!m.full_name||!m.role){say("This account has no profile details. Please sign up with a new email.");await db.auth.signOut();return;}
const{error:pe}=await db.from("profiles").insert({id:user.id,full_name:m.full_name,role:m.role,matric_no:m.matric_no?m.matric_no:null});
if(pe){say("Profile error: "+pe.message);return;}
profile=(await db.from("profiles").select("*").eq("id",user.id).single()).data;}
me=profile;
$("authBox").classList.add("hidden");$("top").classList.remove("hidden");$("app").classList.remove("hidden");
buildMenu(me.role==="lecturer");go("dash");
if(me.role==="student")checkEnrolled();}

async function logout(){
camCancel=true;verified=null;await closeCam();stopLive();$("rep").classList.add("hidden");
await db.auth.signOut();me=null;
$("app").classList.add("hidden");$("top").classList.add("hidden");$("menu").classList.add("hidden");
$("authBox").classList.remove("hidden");say("");}

/* ---------- Dashboard ---------- */
async function renderMine(box){
const{data,error}=await db.rpc("my_courses");box.innerHTML="";
if(error){box.textContent=error.message;return;}
if(!data||!data.length){box.textContent="You have not joined any course yet. Open the menu and tap Join a course.";return;}
data.forEach(c=>{const d=h("div","box");d.style.margin="8px 0";d.style.boxShadow="none";d.style.border="1px solid #e3e8ef";
d.appendChild(h("b",null,c.code+(c.title?" - "+c.title:"")));
const pct=Number(c.total)>0?Math.round(Number(c.attended)/Number(c.total)*100):0;
d.appendChild(h("div","small","Attended "+c.attended+" of "+c.total+" ("+pct+"%)"));
const b=h("div","bar");const i=document.createElement("i");i.style.width=pct+"%";b.appendChild(i);d.appendChild(b);box.appendChild(d);});}

async function loadDash(){
$("welcome").textContent="Welcome, "+me.full_name;
$("roleText").textContent=me.role==="lecturer"?"Lecturer":("Student"+(me.matric_no?" \u00B7 "+me.matric_no:""));
const b=$("dashBody");b.innerHTML="";
if(me.role==="lecturer"){
const{data}=await db.from("courses").select("id").eq("lecturer_id",me.id);
const t=h("div","tile");t.appendChild(h("div","num",String((data||[]).length)));t.appendChild(h("div","small","Courses"));b.appendChild(t);
const s=h("button",null,"Start a class");s.onclick=()=>go("attend");b.appendChild(s);
}else{b.appendChild(h("h3",null,"My courses"));const w=h("div");b.appendChild(w);await renderMine(w);}}

/* ---------- Lecturer: courses ---------- */
async function loadCourses(){
const{data,error}=await db.from("courses").select("*").eq("lecturer_id",me.id).order("created_at");
if(error){say(error.message);return;}
const cl=$("courseList"),al=$("attList");cl.innerHTML="";al.innerHTML="";al.appendChild(h("h3",null,"Choose a course"));
if(!data||!data.length){cl.textContent="No courses yet.";al.appendChild(h("p","small","Add a course first (menu, then Courses)."));return;}
data.forEach(c=>{
const name=c.code+(c.title?" - "+c.title:"");
const d=h("div");d.style.cssText="border:1px solid #e3e8ef;border-radius:10px;padding:10px;margin:8px 0";
d.appendChild(h("b",null,name));
const j=h("div","small","Join code for students: ");j.appendChild(h("span","jc",c.join_code||"(run the database update)"));d.appendChild(j);cl.appendChild(d);
const e=h("div");e.style.cssText=d.style.cssText;e.appendChild(h("b",null,name));
const b=h("button",null,"Start class");b.onclick=()=>startSession(c);
const r=h("button","g","View report");r.onclick=()=>showReport(c);
e.appendChild(b);e.appendChild(r);al.appendChild(e);});}

$("addCourse").onclick=async()=>{
say("");const code=$("courseCode").value.trim(),title=$("courseTitle").value.trim();
if(!code){say("Enter a course code.");return;}
const{error}=await db.from("courses").insert({lecturer_id:me.id,code:code,title:title});
if(error){say(error.message);return;}
$("courseCode").value="";$("courseTitle").value="";say("Course added.",true);loadCourses();};

/* ---------- Lecturer: live class ---------- */
async function startSession(course){
say("Getting your location...",true);let loc;
try{loc=await getLoc();}catch(e){say(e.message);return;}
if(loc.acc>1000){say("Your location is too weak (about "+Math.round(loc.acc)+" m). Move near a window or outside and try again.");return;}
const{data:sid,error}=await db.rpc("start_session",{p_course:course.id,p_lat:loc.lat,p_lng:loc.lng,p_acc:loc.acc});
if(error){say(error.message);return;}
session={id:sid};say("");
$("qrTitle").textContent=course.code;$("attList").classList.add("hidden");$("rep").classList.add("hidden");$("live").classList.remove("hidden");
await makeCode();refreshCount();timer=setInterval(refreshCount,5000);clock=setInterval(tick,1000);}

async function makeCode(){
if(!session)return;
const{data,error}=await db.rpc("new_board_code",{p_session:session.id});
if(error){say(error.message);return;}
$("boardCode").textContent=data;codeAt=Date.now();tick();}

function tick(){
if(!codeAt)return;const left=600-Math.floor((Date.now()-codeAt)/1000);
$("codeTimer").textContent=left>0?"This code works for "+Math.floor(left/60)+":"+String(left%60).padStart(2,"0")+" more":"Code expired. Tap New code.";}

$("newCodeBtn").onclick=()=>{say("");makeCode();};

async function refreshCount(){
if(!session)return;
const{count}=await db.from("attendance").select("id",{count:"exact",head:true}).eq("session_id",session.id);
$("count").textContent=count||0;}

function stopLive(){
clearInterval(timer);clearInterval(clock);timer=null;clock=null;session=null;codeAt=0;
$("boardCode").textContent="------";$("codeTimer").textContent="";$("count").textContent="0";
$("live").classList.add("hidden");$("attList").classList.remove("hidden");}

$("endBtn").onclick=async()=>{
if(session)await db.from("class_sessions").update({is_open:false}).eq("id",session.id);
stopLive();};

/* ---------- Lecturer: report ---------- */
function cell(v){let s=String(v==null?"":v);if(/^[=+\-@]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}
function showReport(course){
say("");const box=$("rep");box.innerHTML="";box.classList.remove("hidden");$("attList").classList.add("hidden");
box.appendChild(h("h3",null,course.code+" attendance"));
const holder=h("div",null,"Loading...");box.appendChild(holder);
const csv=h("button",null,"Download CSV");csv.className="hidden";box.appendChild(csv);
const back=h("button","g","Back");back.onclick=()=>{box.classList.add("hidden");$("attList").classList.remove("hidden");};box.appendChild(back);
db.rpc("course_report",{p_course:course.id}).then(({data,error})=>{
if(error){holder.textContent="";say(error.message);return;}
if(!data||!data.length){holder.textContent="No students have joined yet. Share the join code "+course.join_code+" with your class.";return;}
const total=data[0].total;holder.innerHTML="";
holder.appendChild(h("p",null,"Students joined: "+data.length+" | Classes held: "+total));
const wrap=h("div");wrap.style.overflowX="auto";
const tb=h("table");tb.style.cssText="width:100%;border-collapse:collapse;font-size:14px";
const hd=h("tr");["Name","Matric","Attended","%"].forEach(x=>{const th=h("th",null,x);th.style.cssText="text-align:left;border-bottom:2px solid #ccc;padding:6px 4px";hd.appendChild(th);});tb.appendChild(hd);
const lines=[["Name","Matric","Attended","Total","Percent"]];
data.forEach(r=>{const pct=total>0?Math.round(Number(r.attended)/Number(total)*100):0;const tr=h("tr");
[r.full_name,r.matric_no||"",r.attended+"/"+total,pct+"%"].forEach(x=>{const td=h("td",null,x);td.style.cssText="border-bottom:1px solid #eee;padding:6px 4px";if(Number(r.attended)===0)td.style.color="#c62828";tr.appendChild(td);});
tb.appendChild(tr);lines.push([r.full_name,r.matric_no||"",r.attended,total,pct+"%"]);});
wrap.appendChild(tb);holder.appendChild(wrap);csv.classList.remove("hidden");
csv.onclick=()=>{const t=lines.map(l=>l.map(cell).join(",")).join("\n");
const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([t],{type:"text/csv"}));
a.download=course.code.replace(/\s+/g,"_")+"_attendance.csv";document.body.appendChild(a);a.click();a.remove();};});}

/* ---------- Face check ---------- */
function loadModels(){
if(modelsReady)return Promise.resolve();
if(!modelsLoading){modelsLoading=Promise.all([faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL)])
.then(()=>{modelsReady=true;}).catch(e=>{modelsLoading=null;throw e;});}
return modelsLoading;}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const ear=e=>(dist(e[1],e[5])+dist(e[2],e[4]))/(2*dist(e[0],e[3]));
async function closeCam(){if(camStream){camStream.getTracks().forEach(t=>t.stop());camStream=null;}$("cam").srcObject=null;$("camBox").classList.add("hidden");}
$("camCancel").onclick=()=>{camCancel=true;};

async function faceCapture(){
camCancel=false;$("camBox").classList.remove("hidden");$("camMsg").textContent="Loading face check...";
try{await loadModels();camStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:"user"},audio:false});}
catch(e){await closeCam();say("Could not start face check. Allow camera permission and check your internet.");return null;}
const v=$("cam");v.srcObject=camStream;await v.play();
const opts=new faceapi.TinyFaceDetectorOptions({inputSize:320,scoreThreshold:0.4});
const end=Date.now()+40000;let maxE=0,closed=false,live=false;
$("camMsg").textContent="Looking for your face...";
while(Date.now()<end&&!camCancel){
const r=await faceapi.detectSingleFace(v,opts).withFaceLandmarks();
if(!r){$("camMsg").textContent="No face found. Hold the phone at eye level, facing the light.";}
else{const lm=r.landmarks,e=(ear(lm.getLeftEye())+ear(lm.getRightEye()))/2,info=" (eye openness "+e.toFixed(2)+")";
if(!closed){if(e>maxE)maxE=e;
if(maxE>0.2&&e<maxE*0.8){closed=true;$("camMsg").textContent="Good. Now open your eyes."+info;}
else $("camMsg").textContent="Face found. Close your eyes for 1 second, then open."+info;}
else if(e>maxE*0.88){live=true;break;}
else $("camMsg").textContent="Now open your eyes."+info;}
await new Promise(r=>setTimeout(r,60));}
let desc=null;
if(live){$("camMsg").textContent="Hold still...";
for(let i=0;i<4&&!desc&&!camCancel;i++){const r2=await faceapi.detectSingleFace(v,opts).withFaceLandmarks().withFaceDescriptor();if(r2)desc=r2.descriptor;}}
await closeCam();
if(!desc)say(camCancel?"Cancelled.":"Face check failed. Face the light, remove sunglasses, and try again.");
return desc;}

async function checkEnrolled(){
const{data}=await db.from("face_templates").select("student_id").eq("student_id",me.id).maybeSingle();
hasFace=!!data;$("enrolBox").classList.toggle("hidden",hasFace);$("scanArea").classList.toggle("hidden",!hasFace);
loadModels().catch(()=>{});}

$("enrolBtn").onclick=async()=>{
say("");const d=await faceCapture();if(!d)return;
const{error}=await db.from("face_templates").upsert({student_id:me.id,descriptor:Array.from(d)});
if(error){say(error.message);return;}
say("Face registered. You can now mark attendance.",true);checkEnrolled();};

/* ---------- Student ---------- */
$("joinBtn").onclick=async()=>{
const v=$("joinCode").value.trim();
if(v.length!==6){say("Enter the 6-character join code.");return;}
say("");const{data,error}=await db.rpc("join_course",{p_code:v});
if(error){say(error.message);return;}
$("joinCode").value="";go("dash");say("You joined "+data+".",true);};

$("verifyBtn").onclick=async()=>{
if(busy)return;busy=true;say("");$("codeStep").classList.add("hidden");verified=null;
try{
const{data:t,error:te}=await db.from("face_templates").select("descriptor").eq("student_id",me.id).single();
if(te){say(te.message);return;}
say("Getting your location...",true);let loc;
try{loc=await getLoc();}catch(e){say(e.message);return;}
say("");const desc=await faceCapture();if(!desc)return;
const d=faceapi.euclideanDistance(desc,new Float32Array(t.descriptor));
if(d>FACE_LIMIT){say("Face does not match your registered face. Try again in better light.");return;}
verified={loc:loc,at:Date.now()};$("codeStep").classList.remove("hidden");
say("Verified. Enter the code from the board within 3 minutes.",true);
}finally{busy=false;}};

$("codeBtn").onclick=async()=>{
const v=$("codeInput").value.trim();
if(v.length!==6){say("Enter the 6-character code.");return;}
if(!verified||Date.now()-verified.at>180000){verified=null;$("codeStep").classList.add("hidden");say("Verification expired. Tap Start again.");return;}
say("");
const{data,error}=await db.rpc("mark_attendance",{p_mode:"code",p_value:v,p_lat:verified.loc.lat,p_lng:verified.loc.lng,p_acc:verified.loc.acc});
if(error){say(error.message);return;}
verified=null;$("codeStep").classList.add("hidden");$("codeInput").value="";
const i=data.indexOf(":"),st=data.substring(0,i),code=data.substring(i+1);
say(st==="OK"?"Attendance marked for "+code+".":"You already marked attendance for "+code+".",true);};

/* ---------- Change password ---------- */
$("pwBtn").onclick=async()=>{
const a=$("np1").value,b=$("np2").value;
if(a.length<6){say("Password must be at least 6 characters.");return;}
if(a!==b){say("The two passwords do not match.");return;}
const{error}=await db.auth.updateUser({password:a});
if(error){say(error.message);return;}
$("np1").value="";$("np2").value="";say("Password changed.",true);};

window.appLoaded=true;
showHome().catch(e=>say("Problem: "+(e&&e.message?e.message:e)));
(function(){
var src="images%20(25).jpeg?v=1";
function mk(css){var i=new Image();i.src=src;i.alt="Logo";i.style.cssText=css;i.onerror=function(){i.remove();};return i;}
var t=document.querySelector("#top b");
if(t){t.style.display="flex";t.style.alignItems="center";t.prepend(mk("height:34px;width:auto;margin-right:10px;background:#fff;border-radius:8px;padding:2px"));}
var a=document.querySelector("#authBox h1");
if(a){a.parentNode.insertBefore(mk("display:block;margin:0 auto 10px;height:90px;width:auto;max-width:100%"),a);}
})();
(function(){
var l=document.createElement("link");l.rel="stylesheet";l.href="style.css?v=1";document.head.appendChild(l);
var sc=document.createElement("div");sc.id="scrim";document.body.appendChild(sc);
var menu=$("menu");
new MutationObserver(function(){
  sc.classList.toggle("show",!menu.classList.contains("hidden"));
  if(!menu.querySelector(".dhead")&&me){
    var hd=h("div","dhead"),tx=h("div");
    tx.appendChild(h("b",null,me.full_name));
    tx.appendChild(h("div","small",me.role==="lecturer"?"Lecturer":"Student"));
    hd.appendChild(h("div","av",(me.full_name||"?").trim().charAt(0).toUpperCase()));
    hd.appendChild(tx);menu.prepend(hd);
  }
  menu.querySelectorAll("button").forEach(function(b){
    if(b.dataset.d)return;b.dataset.d="1";
    var t=b.textContent,i=t.indexOf(" ");if(i<1)return;
    b.textContent="";b.appendChild(h("span","ic",t.slice(0,i)));b.appendChild(h("span",null,t.slice(i+1)));
  });
}).observe(menu,{attributes:true,attributeFilter:["class"],childList:true});
var _go=go;
go=function(p){_go(p);
  var a=(me&&me.role==="lecturer")?["dash","courses","attend","pw"]:["dash","mark","join","pw"];
  menu.querySelectorAll("button").forEach(function(b,i){b.classList.toggle("on",a[i]===p);});
};
})();
(function(){var s=document.createElement("script");s.src="extras.js?v=1";document.body.appendChild(s);})();
(function(){
var dp=null;
if(window.matchMedia("(display-mode: standalone)").matches||navigator.standalone)return;
var bar=document.createElement("div");
bar.style.cssText="position:fixed;left:12px;right:12px;bottom:14px;z-index:50;display:none;align-items:center;gap:10px;padding:12px 14px;border-radius:22px;background:rgba(255,255,255,.88);-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px);box-shadow:0 8px 28px rgba(20,40,80,.28)";
var t=document.createElement("div");
t.style.cssText="flex:1;font-weight:600;font-size:14px;color:#16263a";
t.textContent="Install the Class Attendance app on your phone";
var b=document.createElement("button");b.textContent="Install";b.style.cssText="width:auto;margin:0;padding:10px 18px";
var x=document.createElement("button");x.textContent="\u2715";x.style.cssText="width:auto;margin:0;padding:8px 12px;background:none;color:#667;box-shadow:none";
bar.appendChild(t);bar.appendChild(b);bar.appendChild(x);document.body.appendChild(bar);
window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();dp=e;bar.style.display="flex";});
b.onclick=async function(){if(!dp)return;dp.prompt();await dp.userChoice;dp=null;bar.style.display="none";};
x.onclick=function(){bar.style.display="none";};
window.addEventListener("appinstalled",function(){bar.style.display="none";});
})();
setTimeout(function(){
var d=[].slice.call(document.querySelectorAll("div")).filter(function(e){return e.style.position==="fixed"&&e.textContent.indexOf("Install the Class")===0;})[0];
if(d){d.style.bottom="auto";d.style.top="12px";}
},500);
(function(){var s=document.createElement("script");s.src="fingerprint.js?v=1";document.body.appendChild(s);})();
