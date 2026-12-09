(function(){
var hasFp=false,fpId=null,vMethod="face";
var supported=!!(window.PublicKeyCredential&&navigator.credentials&&window.isSecureContext);
function b64e(u){var s="";for(var i=0;i<u.length;i++)s+=String.fromCharCode(u[i]);return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");}
function b64d(s){s=s.replace(/-/g,"+").replace(/_/g,"/");while(s.length%4)s+="=";var b=atob(s),u=new Uint8Array(b.length);for(var i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u;}
function fpErr(e){
 if(e&&e.name==="NotAllowedError")return "The fingerprint check was cancelled or timed out. Try again.";
 return "The fingerprint check did not work on this phone. Use the face check instead.";}

var box=h("div","box");box.id="fpBox";
box.innerHTML='<h3>Fingerprint (backup option)</h3><p class="small" id="fpNote"></p><button id="fpRegBtn">Register fingerprint</button>';
$("scanArea").parentNode.insertBefore(box,$("scanArea"));
$("verifyBtn").textContent="Verify with face";
var fv=h("button",null,"Verify with fingerprint");fv.id="fpVerifyBtn";fv.className="hidden";
$("verifyBtn").parentNode.insertBefore(fv,$("verifyBtn").nextSibling);
var sm=$("scanArea").querySelector("p.small");
if(sm)sm.textContent="You will be asked for your location, then a face or fingerprint check, then you enter the code from the board.";

checkEnrolled=async function(){
 var f=await db.from("face_templates").select("student_id").eq("student_id",me.id).maybeSingle();
 var c=await db.from("device_credentials").select("credential_id").eq("student_id",me.id).maybeSingle();
 hasFace=!!f.data;hasFp=!!c.data;fpId=c.data?c.data.credential_id:null;
 $("enrolBox").classList.toggle("hidden",hasFace);
 $("scanArea").classList.toggle("hidden",!(hasFace||hasFp));
 $("verifyBtn").classList.toggle("hidden",!hasFace);
 fv.classList.toggle("hidden",!hasFp);
 box.classList.toggle("hidden",!supported);
 $("fpNote").textContent=hasFp?"A fingerprint is registered. Register again if you change phones.":"Use this if your camera is not working. First set up a fingerprint or screen lock in your phone settings.";
 $("fpRegBtn").textContent=hasFp?"Register again":"Register fingerprint";
 loadModels().catch(function(){});};

$("fpRegBtn").onclick=async function(){
 say("");
 try{
  var ok=PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable&&await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  if(!ok){say("This phone has no fingerprint or screen lock set up. Set one up in your phone settings first.");return;}
  say("Follow the prompt on your phone...",true);
  var cred=await navigator.credentials.create({publicKey:{
   challenge:crypto.getRandomValues(new Uint8Array(32)),
   rp:{name:"Class Attendance",id:location.hostname},
   user:{id:new TextEncoder().encode(me.id),name:me.matric_no||me.id,displayName:me.full_name},
   pubKeyCredParams:[{type:"public-key",alg:-7},{type:"public-key",alg:-257}],
   authenticatorSelection:{authenticatorAttachment:"platform",userVerification:"required",residentKey:"discouraged"},
   timeout:60000,attestation:"none"}});
  var r=await db.from("device_credentials").upsert({student_id:me.id,credential_id:b64e(new Uint8Array(cred.rawId))});
  if(r.error){say(r.error.message);return;}
  say("Fingerprint registered on this phone.",true);checkEnrolled();
 }catch(e){say(fpErr(e));}};

var _fv=$("verifyBtn").onclick;
$("verifyBtn").onclick=async function(){vMethod="face";return _fv.apply(this,arguments);};

fv.onclick=async function(){
 if(busy)return;busy=true;say("");$("codeStep").classList.add("hidden");verified=null;
 try{
  say("Getting your location...",true);var loc;
  try{loc=await getLoc();}catch(e){say(e.message);return;}
  say("Touch the fingerprint sensor when your phone asks...",true);
  try{
   var cred=await navigator.credentials.get({publicKey:{
    challenge:crypto.getRandomValues(new Uint8Array(32)),rpId:location.hostname,
    allowCredentials:[{type:"public-key",id:b64d(fpId),transports:["internal"]}],
    userVerification:"required",timeout:60000}});
   if(!cred){say("The fingerprint check did not complete.");return;}
  }catch(e){say(fpErr(e));return;}
  verified={loc:loc,at:Date.now()};vMethod="fingerprint";
  $("codeStep").classList.remove("hidden");
  say("Verified. Enter the code from the board within 3 minutes.",true);
 }finally{busy=false;}};

$("codeBtn").onclick=async function(){
 var v=$("codeInput").value.trim();
 if(v.length!==6){say("Enter the 6-character code.");return;}
 if(!verified||Date.now()-verified.at>180000){verified=null;$("codeStep").classList.add("hidden");say("Verification expired. Tap Verify again.");return;}
 say("");
 var r=await db.rpc("mark_attendance",{p_mode:"code",p_value:v,p_lat:verified.loc.lat,p_lng:verified.loc.lng,p_acc:verified.loc.acc,p_method:vMethod});
 if(r.error){say(r.error.message);return;}
 verified=null;$("codeStep").classList.add("hidden");$("codeInput").value="";
 var d=r.data,i=d.indexOf(":"),st=d.substring(0,i),code=d.substring(i+1);
 say(st==="OK"?"Attendance marked for "+code+".":"You already marked attendance for "+code+".",true);};

if(me&&me.role==="student")checkEnrolled();
})();
