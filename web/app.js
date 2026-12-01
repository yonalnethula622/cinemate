import { auth, db } from "./firebase.js";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, updateProfile, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { doc, runTransaction, onSnapshot, serverTimestamp, collection, addDoc, query, orderBy, limit, updateDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const $ = id => document.getElementById(id);
let currentUser=null, registering=false, roomCode=null, roomData=null, roomUnsub=null, chatUnsub=null, busy=false, player=null, lastVideoKey="";
const roomRef=()=>doc(db,"rooms",roomCode);
const nameOf=u=>u?.displayName || u?.email?.split("@")[0] || "Movie Lover";
function msg(el,s,error=false){$(el).textContent=s||"";$(el).classList.toggle("error",!!error);$(el).classList.toggle("success",!!s&&!error);}
function errorText(e){const m={"auth/email-already-in-use":"This email is already registered.","auth/invalid-email":"Enter a valid email address.","auth/invalid-credential":"Email or password is incorrect.","auth/weak-password":"Use at least 6 characters for your password.","permission-denied":"Permission denied. Please check the Firestore rules.","unavailable":"Firebase is unavailable. Try again."};return m[e.code]||e.message||"Something went wrong.";}
function codeGen(){const a="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";const n=crypto.getRandomValues(new Uint32Array(6));return [...n].map(x=>a[x%a.length]).join("");}
function stopListeners(){
  roomUnsub?.();chatUnsub?.();roomUnsub=null;chatUnsub=null;
  if(typeof heartbeatTimer!=="undefined"&&heartbeatTimer){clearInterval(heartbeatTimer);heartbeatTimer=null;}
  if(player&&typeof player.destroy==="function"){try{player.destroy();}catch{}}
  if(player instanceof HTMLVideoElement){try{player.pause();player.removeAttribute("src");player.load();}catch{}}
  player=null;
}
function show(which){$("authPanel").hidden=which!=="auth";$("dashboardPanel").hidden=which!=="dashboard";$("roomPanel").hidden=which!=="room";}
function cleanUrl(){const u=new URL(location.href);u.searchParams.delete("room");history.replaceState({},"",u);}
async function copy(s){try{await navigator.clipboard.writeText(s);return true;}catch{return false;}}
function isHost(){return !!roomData&&roomData.hostId===currentUser?.uid;}
function isMember(r){return r.members?.includes(currentUser?.uid);}
function roomName(r,uid,i){return uid===r.hostId?(r.hostName||"Host"):(r.memberNames?.[uid]||`Member ${i+1}`);}

$("authToggle").onclick=()=>{registering=!registering;$("nameFieldWrap").hidden=!registering;$("displayName").required=registering;$("formTitle").textContent=registering?"Create your account":"Sign in";$("formSubtitle").textContent=registering?"Create an account for your movie nights.":"Continue to your private cinema.";$("authSubmit").textContent=registering?"Create account →":"Sign in →";$("switchLabel").textContent=registering?"Already have an account?":"New to CineMate?";$("authToggle").textContent=registering?"Sign in":"Create an account";msg("statusMessage","");};
$("authForm").onsubmit=async e=>{e.preventDefault();$("authSubmit").disabled=true;try{if(registering){const n=$("displayName").value.trim();if(n.length<2)throw Error("Enter a name with at least 2 characters.");const r=await createUserWithEmailAndPassword(auth,$("email").value.trim(),$("password").value);await updateProfile(r.user,{displayName:n});}else await signInWithEmailAndPassword(auth,$("email").value.trim(),$("password").value);}catch(e){msg("statusMessage",errorText(e),true);}finally{$("authSubmit").disabled=false;}};
$("logoutBtn").onclick=async()=>{stopListeners();await signOut(auth);cleanUrl();};
onAuthStateChanged(auth,u=>{currentUser=u;$("logoutBtn").hidden=!u;if(!u){stopListeners();show("auth");$("navUsername").textContent="Welcome";return;}const n=nameOf(u);$("navUsername").textContent=n;$("userName").textContent=n;$("profileInitial").textContent=n[0].toUpperCase();show("dashboard");const c=new URLSearchParams(location.search).get("room");if(c&&/^[A-HJ-NP-Z2-9]{6}$/i.test(c)){$("joinRoomCode").value=c.toUpperCase();msg("dashboardMessage","Invitation found. Join the room.");}});

$("createRoomBtn").onclick=async()=>{if(busy||!currentUser)return;const n=$("newRoomName").value.trim();if(n.length<3){msg("dashboardMessage","Room name needs at least 3 characters.",true);return;}busy=true;$("createRoomBtn").disabled=true;try{let made=false;for(let i=0;i<8&&!made;i++){const c=codeGen(),r=doc(db,"rooms",c);try{await runTransaction(db,async t=>{const s=await t.get(r);if(s.exists())throw Error("COLLISION");t.set(r,{roomName:n,roomCode:c,hostId:currentUser.uid,hostName:nameOf(currentUser),members:[currentUser.uid],memberNames:{[currentUser.uid]:nameOf(currentUser)},status:"open",video:null,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});});made=true;await openRoom(c);}catch(e){if(e.message!=="COLLISION")throw e;}}if(!made)throw Error("Could not create room. Try again.");}catch(e){msg("dashboardMessage",errorText(e),true);}finally{busy=false;$("createRoomBtn").disabled=false;}};
$("joinRoomBtn").onclick=async()=>{if(busy||!currentUser)return;const c=$("joinRoomCode").value.trim().toUpperCase();if(!/^[A-HJ-NP-Z2-9]{6}$/.test(c)){msg("dashboardMessage","Enter a valid 6-character room code.",true);return;}busy=true;$("joinRoomBtn").disabled=true;try{const r=doc(db,"rooms",c);await runTransaction(db,async t=>{const s=await t.get(r);if(!s.exists())throw Error("ROOM_NOT_FOUND");const d=s.data();if(d.status!=="open")throw Error("ROOM_CLOSED");if(!d.members.includes(currentUser.uid)){if(d.members.length>=20)throw Error("ROOM_FULL");t.update(r,{members:[...d.members,currentUser.uid],memberNames:{...(d.memberNames||{}),[currentUser.uid]:nameOf(currentUser)},updatedAt:serverTimestamp()});}});await openRoom(c);}catch(e){const m={ROOM_NOT_FOUND:"Room not found.",ROOM_CLOSED:"This room is closed.",ROOM_FULL:"This room is full."};msg("dashboardMessage",m[e.message]||errorText(e),true);}finally{busy=false;$("joinRoomBtn").disabled=false;}};

async function openRoom(c){stopListeners();roomCode=c;show("room");$("roomTitle").textContent="Loading room…";const u=new URL(location.href);u.searchParams.set("room",c);history.replaceState({},"",u);roomUnsub=onSnapshot(roomRef(),s=>{if(!s.exists()||s.data().status!=="open"||!s.data().members?.includes(currentUser.uid)){stopListeners();show("dashboard");cleanUrl();msg("dashboardMessage","This room is no longer available.",true);return;}roomData=s.data();renderRoom();renderVideo(roomData.video);applyRemotePlayback(roomData.playback);},e=>msg("roomMessage",errorText(e),true));listenChat();}
function renderRoom(){const r=roomData;$("roomTitle").textContent=r.roomName||"Movie night";$("roomCodeDisplay").textContent=$("roomCodeInline").textContent=r.roomCode||roomCode;$("memberCount").textContent=`${r.members.length}/20`;$("hostNameDisplay").textContent=r.hostName||"Host";$("hostVideoTools").hidden=!isHost();$("leaveRoomBtn").hidden=isHost();$("closeRoomBtn").hidden=!isHost();const list=$("membersList");list.replaceChildren();r.members.forEach((uid,i)=>{const el=document.createElement("div");el.className="member";const nm=roomName(r,uid,i);const av=document.createElement("span");av.className="member-avatar";av.textContent=nm[0].toUpperCase();const tx=document.createElement("span");tx.textContent=nm+(uid===currentUser.uid?" (You)":"")+(uid===r.hostId?" · Host":"");el.append(av,tx);list.append(el);});}


let publishing=false, lastRemotePlayback=0, lastPublishAt=0, pendingRemotePlayback=null, heartbeatTimer=null;
let youtubeApiPromise=null;

function parseVideo(raw){
  let u;
  try{u=new URL(raw);}catch{throw Error("Enter a valid video URL.");}
  const host=u.hostname.replace(/^www\./,"");
  let m;
  if(host==="youtu.be") m=u.pathname.slice(1).split("/")[0];
  else if(host==="youtube.com"||host.endsWith(".youtube.com"))
    m=u.searchParams.get("v")||u.pathname.match(/\/embed\/([^/?]+)/)?.[1]||u.pathname.match(/\/shorts\/([^/?]+)/)?.[1];
  if(m&&/^[\w-]{11}$/.test(m))
    return {type:"youtube",id:m,url:`https://www.youtube.com/watch?v=${m}`,original:raw};
  m=u.pathname.match(/\/file\/d\/([^/]+)/)?.[1]||u.searchParams.get("id");
  if(host==="drive.google.com"&&m)
    return {type:"drive",id:m,url:`https://drive.google.com/file/d/${m}/preview`,original:raw};
  if(/\.(mp4|webm|ogg)$/i.test(u.pathname))
    return {type:"mp4",url:raw,original:raw};
  throw Error("Supported links: YouTube, Google Drive sharing links, or direct MP4/WebM video URLs.");
}

function loadYouTubeApi(){
  if(window.YT?.Player) return Promise.resolve(window.YT);
  if(youtubeApiPromise) return youtubeApiPromise;
  youtubeApiPromise=new Promise((resolve,reject)=>{
    const old=window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady=()=>{try{old?.();}catch{} resolve(window.YT);};
    let script=document.querySelector('script[data-cinemate-youtube-api]');
    if(!script){
      script=document.createElement("script");
      script.src="https://www.youtube.com/iframe_api";
      script.dataset.cinemateYoutubeApi="true";
      script.onerror=()=>reject(Error("Could not load the YouTube player API."));
      document.head.appendChild(script);
    }
    setTimeout(()=>{if(window.YT?.Player)resolve(window.YT);},12000);
  });
  return youtubeApiPromise;
}

function stopHeartbeat(){
  if(heartbeatTimer){clearInterval(heartbeatTimer);heartbeatTimer=null;}
}
function startHeartbeat(){
  stopHeartbeat();
  if(!isHost()) return;
  heartbeatTimer=setInterval(()=>{
    if(!player||!isHost()) return;
    if(player instanceof HTMLVideoElement){
      if(!player.paused&&!player.ended) publishPlayback("play",player.currentTime,false);
    }else if(typeof player.getPlayerState==="function"&&player.getPlayerState()===1){
      publishPlayback("play",player.getCurrentTime(),false);
    }
  },5000);
}

$("setVideoBtn").onclick=async()=>{
  if(!isHost())return;
  try{
    const parsed=parseVideo($("videoUrl").value.trim());
    await runTransaction(db,async t=>{
      const s=await t.get(roomRef());
      if(!s.exists()||s.data().hostId!==currentUser.uid)throw Error("Only the host can change the video.");
      t.update(roomRef(),{
        video:{...parsed,title:$("videoName").value.trim()||"Now playing",updatedAt:Date.now()},
        playback:null,
        updatedAt:serverTimestamp()
      });
    });
    $("videoUrl").value="";
    msg("roomMessage","Video added to the room.");
  }catch(e){msg("roomMessage",errorText(e),true);}
};

function renderVideo(v){
  const key=v?`${v.type}:${v.id||v.url}:${v.updatedAt}`:"";
  if(key===lastVideoKey)return;
  lastVideoKey=key;
  stopHeartbeat();
  if(player&&typeof player.destroy==="function"){try{player.destroy();}catch{}}
  player=null;
  pendingRemotePlayback=roomData?.playback||null;
  lastRemotePlayback=0;
  $("videoStage").replaceChildren();
  $("videoControls").hidden=!v;
  $("videoTitle").textContent=v?.title||"Choose a video";
  $("videoSourceLabel").textContent=v?({youtube:"YOUTUBE",drive:"GOOGLE DRIVE",mp4:"MP4 VIDEO"}[v.type]||"VIDEO"):"NO VIDEO";
  $("playPauseBtn").hidden=!v||!isHost()||v.type==="drive";
  $("syncBtn").hidden=!v||isHost()||v.type==="drive";
  if(!v){
    const d=document.createElement("div");
    d.className="empty-screen";
    d.innerHTML='<div class="brand-mark big">C</div><h2>The show starts<br><span>with you.</span></h2><p>The host can add a video below.</p>';
    $("videoStage").append(d);
    $("syncStatus").textContent="Waiting for the host to add a video.";
    return;
  }

  if(v.type==="mp4"){
    const el=document.createElement("video");
    el.id="sharedVideo";
    el.src=v.url;
    el.controls=isHost();
    el.playsInline=true;
    el.preload="auto";
    $("videoStage").append(el);
    player=el;
    el.addEventListener("loadedmetadata",()=>applyRemotePlayback(roomData?.playback,true));
    if(isHost()){
      el.addEventListener("play",()=>publishPlayback("play",el.currentTime,true));
      el.addEventListener("pause",()=>{if(!el.ended)publishPlayback("pause",el.currentTime,true);});
      el.addEventListener("seeked",()=>publishPlayback(el.paused?"pause":"play",el.currentTime,true));
      el.addEventListener("timeupdate",()=>{if(!el.paused&&!el.ended)publishPlayback("play",el.currentTime,false);});
      startHeartbeat();
      $("syncStatus").textContent="You are the host. Playback controls are shared with the room.";
    }else{
      $("syncStatus").textContent="Waiting for the host. If autoplay is blocked, press “Sync to host”.";
    }
    return;
  }

  if(v.type==="youtube"){
    const holder=document.createElement("div");
    holder.id="ytPlayer";
    $("videoStage").append(holder);
    $("syncStatus").textContent=isHost()?"You control playback for everyone.":"Waiting for the host's YouTube playback.";
    loadYouTubeApi().then(YT=>{
      if(!roomData?.video||roomData.video.id!==v.id)return;
      player=new YT.Player("ytPlayer",{
        width:"100%",height:"100%",videoId:v.id,
        playerVars:{autoplay:0,controls:isHost()?1:0,disablekb:isHost()?0:1,rel:0,playsinline:1,origin:location.origin},
        events:{
          onReady:()=>{
            if(isHost())startHeartbeat();
            applyRemotePlayback(roomData?.playback,true);
          },
          onStateChange:event=>{
            if(!isHost())return;
            if(event.data===1)publishPlayback("play",event.target.getCurrentTime(),true);
            if(event.data===2||event.data===0)publishPlayback("pause",event.target.getCurrentTime(),true);
          },
          onError:()=>msg("roomMessage","YouTube could not play this video. Check that embedding is allowed.",true)
        }
      });
    }).catch(e=>msg("roomMessage",e.message,true));
    return;
  }

  // Google Drive preview is intentionally preserved. Google does not expose playback
  // control events for this cross-origin preview iframe, so remote sync is not possible.
  const frame=document.createElement("iframe");
  frame.src=v.url;
  frame.allow="autoplay; encrypted-media; picture-in-picture";
  frame.allowFullscreen=true;
  frame.referrerPolicy="strict-origin-when-cross-origin";
  $("videoStage").append(frame);
  player=frame;
  $("syncStatus").textContent="Google Drive preview: everyone can view it, but Drive does not expose remote play/pause/seek controls.";
}

async function publishPlayback(action,time,force=true){
  if(!isHost()||!roomCode||!["mp4","youtube"].includes(roomData?.video?.type))return;
  const now=Date.now();
  if(!force&&now-lastPublishAt<4500)return;
  lastPublishAt=now;
  const eventAt=now;
  try{
    await updateDoc(roomRef(),{
      playback:{action,time:Number(time)||0,at:eventAt,by:currentUser.uid},
      updatedAt:serverTimestamp()
    });
  }catch(e){msg("roomMessage","Playback sync could not reach Firebase: "+errorText(e),true);}
}

function applyRemotePlayback(p,force=false){
  if(!p||!p.at||p.by===currentUser?.uid)return;
  if(!force&&p.at===lastRemotePlayback)return;
  if(!player){pendingRemotePlayback=p;return;}
  const playing=p.action==="play";
  const elapsed=playing?Math.max(0,(Date.now()-p.at)/1000):0;
  const target=Math.max(0,(Number(p.time)||0)+elapsed);

  if(player instanceof HTMLVideoElement){
    if(player.readyState<1){pendingRemotePlayback=p;return;}
    try{
      if(Math.abs(player.currentTime-target)>1.35)player.currentTime=target;
      if(playing){
        const result=player.play();
        if(result?.catch)result.catch(()=>{$("syncStatus").textContent="Browser blocked autoplay. Press “Sync to host” to start.";});
      }else player.pause();
      lastRemotePlayback=p.at;
      pendingRemotePlayback=null;
    }catch{pendingRemotePlayback=p;}
    return;
  }

  if(typeof player.getCurrentTime==="function"){
    try{
      const state=player.getPlayerState();
      const current=player.getCurrentTime();
      if(!Number.isFinite(current)){pendingRemotePlayback=p;return;}
      if(Math.abs(current-target)>1.5)player.seekTo(target,true);
      if(playing&&state!==1)player.playVideo();
      if(!playing&&state!==2&&state!==0)player.pauseVideo();
      lastRemotePlayback=p.at;
      pendingRemotePlayback=null;
    }catch{pendingRemotePlayback=p;}
  }
}

$("playPauseBtn").onclick=()=>{
  if(!isHost())return;
  if(player instanceof HTMLVideoElement){
    if(player.paused)player.play().catch(()=>msg("roomMessage","The browser could not start this video.",true));
    else player.pause();
  }else if(typeof player?.getPlayerState==="function"){
    const state=player.getPlayerState();
    if(state===1)player.pauseVideo();else player.playVideo();
  }
};
$("syncBtn").onclick=()=>{
  if(isHost())return;
  const p=roomData?.playback;
  if(!p){msg("roomMessage","The host has not started playback yet.");return;}
  applyRemotePlayback(p,true);
  if(player instanceof HTMLVideoElement&&player.paused&&p.action==="play"){
    player.play().catch(()=>msg("roomMessage","Playback was blocked. Try pressing Sync again.",true));
  }
  msg("roomMessage","Requested synchronization with the host.");
};

function listenChat(){chatUnsub?.();const q=query(collection(db,"rooms",roomCode,"messages"),orderBy("createdAt","asc"),limit(100));chatUnsub=onSnapshot(q,s=>{const box=$("chatMessages");box.replaceChildren();if(s.empty){const p=document.createElement("p");p.className="muted";p.textContent="No messages yet. Say hello!";box.append(p);return;}s.forEach(d=>{const m=d.data(),row=document.createElement("div");row.className="chat-message";const meta=document.createElement("div");meta.className="chat-meta";meta.textContent=(m.name||"Member")+" · "+(m.createdAt?.toDate?m.createdAt.toDate().toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}):"now");const body=document.createElement("div");body.textContent=m.text||"";row.append(meta,body);box.append(row);});box.scrollTop=box.scrollHeight;},e=>msg("roomMessage",errorText(e),true));}
$("chatForm").onsubmit=async e=>{e.preventDefault();const text=$("chatInput").value.trim();if(!text||!roomCode||!isMember(roomData))return;const b=e.submitter;b.disabled=true;try{await addDoc(collection(db,"rooms",roomCode,"messages"),{uid:currentUser.uid,name:nameOf(currentUser),text,createdAt:serverTimestamp()});$("chatInput").value="";}catch(e){msg("roomMessage",errorText(e),true);}finally{b.disabled=false;}};
$("copyCodeBtn").onclick=async()=>msg("roomMessage",await copy(roomCode)?"Room code copied.":"Could not copy the code.",false);
$("copyInviteBtn").onclick=async()=>{const u=new URL(location.href);u.searchParams.set("room",roomCode);msg("roomMessage",await copy(u.href)?"Invitation link copied.":"Could not copy the link.",false);};
async function leave(close){if(!roomCode||busy)return;busy=true;try{await runTransaction(db,async t=>{const s=await t.get(roomRef());if(!s.exists())return;const r=s.data();if(close){if(r.hostId!==currentUser.uid)throw Error("Only the host can close the room.");t.update(roomRef(),{status:"closed",updatedAt:serverTimestamp()});}else{if(r.hostId===currentUser.uid)throw Error("The host must close the room.");const members=r.members.filter(x=>x!==currentUser.uid),names={...(r.memberNames||{})};delete names[currentUser.uid];t.update(roomRef(),{members,memberNames:names,updatedAt:serverTimestamp()});}});stopListeners();roomCode=null;roomData=null;show("dashboard");cleanUrl();msg("dashboardMessage",close?"Room closed for everyone.":"You left the room.");}catch(e){msg("roomMessage",errorText(e),true);}finally{busy=false;}}
$("leaveRoomBtn").onclick=()=>leave(false);$("closeRoomBtn").onclick=()=>{if(confirm("Close this room for everyone?"))leave(true);};$("backDashboardBtn").onclick=()=>{if(isHost()){if(confirm("Close this room for everyone before returning to the lobby?"))leave(true);}else leave(false);};
