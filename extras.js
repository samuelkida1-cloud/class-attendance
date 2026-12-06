(function(){
var myAvUrl=null,avFor=null;
var GREEN="#2e9e5b",AMBER="#e69500",RED="#d93025",GREY="#8895a7";

function stat(a,t){a=Number(a);t=Number(t);
 if(t<3)return{c:GREY,s:"Too early to tell",m:"Fewer than 3 classes have been held so far.",p:t>0?Math.round(a/t*100):0};
 var r=a/t*100,p=Math.round(r);
 if(r>=75)return{c:GREEN,s:"On track",m:"Keep it up, good job!",p:p};
 if(r>=50)return{c:AMBER,s:"Slipping",m:"You are slipping. Attend more classes.",p:p};
 return{c:RED,s:"Warning",m:"Your attendance is bad. Attend more classes now.",p:p};}

function ring(p,c,sz){
 var d=h("div");d.style.cssText="width:"+sz+"px;height:"+sz+"px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex:none;background:conic-gradient("+c+" "+p+"%,#e5e9f0 0)";
 var i=h("div",null,p+"%");i.style.cssText="width:"+(sz-16)+"px;height:"+(sz-16)+"px;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:"+(sz>80?22:14)+"px";
 d.appendChild(i);return d;}

function zoom(url){
 var o=h("div");o.style.cssText="position:fixed;inset:0;z-index:99;background:rgba(0,0,0,.8);display:flex;align-items:center;justify-content:center";
 var i=new Image();i.src=url;i.style.cssText="max-width:90%;max-height:80%;border-radius:16px";
 o.appendChild(i);o.onclick=function(){o.remove();};document.body.appendChild(o);}

/* ---------- Menu ---------- */
buildMenu=function(L){
 var items=L?[["dash","\u{1F3E0} Dashboard"],["courses","\u{1F4DA} Courses"],["attend","\u2705 Attendance"],["profile","\u{1F464} Profile"],["pw","\u{1F511} Change password"]]
 :[["dash","\u{1F3E0} Dashboard"],["mark","\u2705 Mark attendance"],["join","\u2795 Join a course"],["profile","\u{1F464} Profile"],["pw","\u{1F511} Change password"]];
 var m=$("menu");m.innerHTML="";
 items.forEach(function(i){var b=h("button",null,i[1]);b.onclick=function(){go(i[0]);};m.appendChild(b);});
 var o=h("button",null,"\u{1F6AA} Log out");o.onclick=logout;m.appendChild(o);};

/* ---------- Avatars ---------- */
async function loadMyAvatar(){
 myAvUrl=null;
 try{var r=await db.storage.from("avatars").createSignedUrl(me.id+"/avatar.jpg",3600);
  if(r&&r.data&&r.data.signedUrl)myAvUrl=r.data.signedUrl;}catch(e){}}

function paintAvatars(){
 var ini=(me&&me.full_name)?me.full_name.trim().charAt(0).toUpperCase():"?";
 document.querySelectorAll(".av").forEach(function(e){
  if(myAvUrl){e.style.backgroundImage="url("+myAvUrl+")";e.style.backgroundSize="cover";e.style.backgroundPosition="center";e.textContent="";}
  else{e.style.backgroundImage="";e.textContent=ini;}});
 var dh=document.querySelector("#menu .dhead");
 if(dh&&!dh.dataset.p){dh.dataset.p="1";dh.style.cursor="pointer";dh.onclick=function(){go("profile");};}}

async function ensureAv(){
 if(me&&avFor!==me.id){avFor=me.id;await loadMyAvatar();}
 paintAvatars();}

/* ---------- Profile page ---------- */
var pg=h("div","page hidden");pg.id="profile";
pg.innerHTML='<div class="box" style="text-align:center"><div id="pAv" class="av" style="width:112px;height:112px;margin:6px auto;font-size:46px"></div><h2 id="pName"></h2><p class="small" id="pSub"></p><input id="pFile" type="file" accept="image/*" style="display:none"><button id="pBtn">Change photo</button><p class="small" id="pNote"></p></div>';
$("app").appendChild(pg);
$("pBtn").onclick=function(){$("pFile").click();};
$("pFile").onchange=async function(e){var f=e.target.files[0];e.target.value="";
 try{await pickPhoto(f);}catch(err){say((err&&err.message)||"Upload failed.");}};

function fillProfile(){
 $("pName").textContent=me.full_name;
 $("pSub").textContent=me.role==="lecturer"?"Lecturer":("Student"+(me.matric_no?" \u00B7 "+me.matric_no:""));
 $("pNote").textContent=me.role==="lecturer"?"Your photo is private. Only you can see it.":"Your photo is private. Only you and your lecturers can see it.";
 paintAvatars();}

async function pickPhoto(file){
 if(!file)return;
 say("Uploading photo...",true);
 var img=new Image(),u=URL.createObjectURL(file);
 await new Promise(function(res,rej){img.onload=res;img.onerror=function(){rej(new Error("Could not read that image."));};img.src=u;});
 var s=Math.min(img.width,img.height),c=document.createElement("canvas");c.width=300;c.height=300;
 c.getContext("2d").drawImage(img,(img.width-s)/2,(img.height-s)/2,s,s,0,0,300,300);
 URL.revokeObjectURL(u);
 var blob=await new Promise(function(r){c.toBlob(r,"image/jpeg",0.8);});
 var r2=await db.storage.from("avatars").upload(me.id+"/avatar.jpg",blob,{upsert:true,contentType:"image/jpeg"});
 if(r2.error){say(r2.error.message);return;}
 await loadMyAvatar();paintAvatars();say("Photo updated.",true);}

/* ---------- Navigation hook ---------- */
var _g=go;
go=function(p){_g(p);
 var a=(me&&me.role==="lecturer")?["dash","courses","attend","profile","pw"]:["dash","mark","join","profile","pw"];
 $("menu").querySelectorAll("button").forEach(function(b,i){b.classList.toggle("on",a[i]===p);});
 if(p==="profile")fillProfile();
 ensureAv();setTimeout(paintAvatars,80);};

var _ld=loadDash;
loadDash=async function(){await _ld();
 if(!$("dAv")){var a=h("div","av");a.id="dAv";a.style.marginBottom="8px";$("welcome").parentNode.insertBefore(a,$("welcome"));}
 paintAvatars();};

var _lo=logout;
logout=async function(){myAvUrl=null;avFor=null;await _lo();};

/* ---------- Student: Attendance Radar ---------- */
renderMine=async function(box){
 var res=await db.rpc("my_courses");box.innerHTML="";
 if(res.error){box.textContent=res.error.message;return;}
 var data=res.data;
 if(!data||!data.length){box.textContent="You have not joined any course yet. Open the menu and tap Join a course.";return;}
 var A=0,T=0;data.forEach(function(c){A+=Number(c.attended);T+=Number(c.total);});
 var o=stat(A,T),card=h("div","box");card.style.margin="8px 0";
 var row=h("div");row.style.cssText="display:flex;align-items:center;gap:16px";
 row.appendChild(ring(o.p,o.c,96));
 var tx=h("div");tx.appendChild(h("div","small","ATTENDANCE RADAR"));
 var st=h("b",null,o.s);st.style.cssText="font-size:20px;color:"+o.c;tx.appendChild(st);
 tx.appendChild(h("div",null,o.m));row.appendChild(tx);card.appendChild(row);box.appendChild(card);
 data.forEach(function(c){
  var s=stat(c.attended,c.total),missed=Number(c.total)-Number(c.attended);
  var d=h("div","box");d.style.margin="8px 0";
  var r=h("div");r.style.cssText="display:flex;align-items:center;gap:14px";
  r.appendChild(ring(s.p,s.c,64));
  var t=h("div");t.appendChild(h("b",null,c.code+(c.title?" - "+c.title:"")));
  t.appendChild(h("div","small","Attended "+c.attended+" of "+c.total+" \u00B7 missed "+missed));
  var m=h("div",null,s.m);m.style.cssText="color:"+s.c+";font-weight:600;font-size:14px";t.appendChild(m);
  r.appendChild(t);d.appendChild(r);box.appendChild(d);});};

/* ---------- Lecturer: report with photos and status ---------- */
showReport=function(course){
 say("");var box=$("rep");box.innerHTML="";box.classList.remove("hidden");$("attList").classList.add("hidden");
 box.appendChild(h("h3",null,course.code+" attendance"));
 var holder=h("div",null,"Loading...");box.appendChild(holder);
 var csv=h("button",null,"Download CSV");csv.className="hidden";box.appendChild(csv);
 var back=h("button","g","Back");back.onclick=function(){box.classList.add("hidden");$("attList").classList.remove("hidden");};box.appendChild(back);
 db.rpc("course_report",{p_course:course.id}).then(async function(res){
  if(res.error){holder.textContent="";say(res.error.message);return;}
  var data=res.data;
  if(!data||!data.length){holder.textContent="No students have joined yet. Share the join code "+course.join_code+" with your class.";return;}
  var total=Number(data[0].total),urls={};
  try{var r=await db.storage.from("avatars").createSignedUrls(data.map(function(x){return x.student_id+"/avatar.jpg";}),3600);
   (r.data||[]).forEach(function(o){if(o&&o.signedUrl&&!o.error)urls[o.path]=o.signedUrl;});}catch(e){}
  holder.innerHTML="";
  holder.appendChild(h("p",null,"Students joined: "+data.length+" | Classes held: "+total));
  holder.appendChild(h("p","small","\u{1F7E2} 75%+   \u{1F7E0} 50-74%   \u{1F534} below 50%   \u26AA fewer than 3 classes"));
  var wrap=h("div");wrap.style.overflowX="auto";
  var tb=h("table");tb.style.cssText="width:100%;border-collapse:collapse;font-size:14px";
  var hd=h("tr");["Student","Matric","Attended","Status"].forEach(function(x){var th=h("th",null,x);th.style.cssText="text-align:left;border-bottom:2px solid #ccc;padding:6px 4px";hd.appendChild(th);});tb.appendChild(hd);
  var lines=[["Name","Matric","Attended","Total","Percent","Status"]];
  data.forEach(function(r){
   var s=stat(r.attended,total),tr=h("tr"),url=urls[r.student_id+"/avatar.jpg"];
   var c1=h("td");c1.style.cssText="border-bottom:1px solid #eee;padding:6px 4px;display:flex;align-items:center;gap:8px";
   var av=h("div","av",(r.full_name||"?").trim().charAt(0).toUpperCase());av.style.cssText="width:34px;height:34px;font-size:15px;flex:none";
   if(url){av.textContent="";av.style.backgroundImage="url("+url+")";av.style.backgroundSize="cover";av.style.backgroundPosition="center";av.style.cursor="pointer";av.onclick=function(){zoom(url);};}
   c1.appendChild(av);c1.appendChild(h("span",null,r.full_name));tr.appendChild(c1);
   var c2=h("td",null,r.matric_no||"");c2.style.cssText="border-bottom:1px solid #eee;padding:6px 4px";tr.appendChild(c2);
   var c3=h("td",null,r.attended+"/"+total);c3.style.cssText="border-bottom:1px solid #eee;padding:6px 4px";tr.appendChild(c3);
   var c4=h("td",null,s.p+"%");c4.style.cssText="border-bottom:1px solid #eee;padding:6px 4px;font-weight:700;color:"+s.c;tr.appendChild(c4);
   tb.appendChild(tr);lines.push([r.full_name,r.matric_no||"",r.attended,total,s.p+"%",s.s]);});
  wrap.appendChild(tb);holder.appendChild(wrap);csv.classList.remove("hidden");
  csv.onclick=function(){var t=lines.map(function(l){return l.map(cell).join(",");}).join("\n");
   var a=document.createElement("a");a.href=URL.createObjectURL(new Blob([t],{type:"text/csv"}));
   a.download=course.code.replace(/\s+/g,"_")+"_attendance.csv";document.body.appendChild(a);a.click();a.remove();};});};

if(me){buildMenu(me.role==="lecturer");go("dash");}
})();
