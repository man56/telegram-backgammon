import { createInitialState, legalTurns, applyTurn, rollDice, chooseAiTurn, getWinner } from "./game.js";

const $ = id => document.getElementById(id);
const tg = window.Telegram?.WebApp;
tg?.ready(); tg?.expand();
const socket = window.io ? io({ auth: { initData: tg?.initData || "" } }) : null;

const translations = {
  fa: {
    subtitle:"بازی کلاسیک آنلاین",welcome:"به تخته‌نرد خوش آمدید",tagline:"یک بازی کلاسیک، همین‌جا در تلگرام",
    playAi:"بازی با هوش مصنوعی",createRoom:"ساخت اتاق آنلاین",join:"ورود",hint:"برای بازی آنلاین، کد اتاق را با دوستتان به اشتراک بگذارید.",
    roll:"ریختن تاس",rollFirst:"ابتدا تاس بریزید",exit:"خروج",footer:"بازی دوستانه، بدون نیاز به Premium",
    yourTurn:"نوبت شما",opponentTurn:"نوبت حریف",waiting:"در انتظار بازیکن دوم…",select:"مهره مبدأ را انتخاب کنید",
    noMoves:"حرکت مجازی وجود ندارد؛ نوبت رد شد.",youWin:"شما برنده شدید!",youLose:"حریف برنده شد.",share:"کد اتاق برای دعوت دوست:",
    copied:"کد کپی شد",invalid:"حرکت مجاز نیست",ai:"هوش مصنوعی",you:"شما",opponent:"حریف",room:"اتاق"
  },
  en: {
    subtitle:"Classic online board game",welcome:"Welcome to Backgammon",tagline:"A classic board game, right inside Telegram",
    playAi:"Play vs AI",createRoom:"Create online room",join:"Join",hint:"Share your room code with a friend to play online.",
    roll:"Roll dice",rollFirst:"Roll the dice first",exit:"Exit",footer:"Friendly game, no Premium required",
    yourTurn:"Your turn",opponentTurn:"Opponent's turn",waiting:"Waiting for a second player…",select:"Select a checker to move",
    noMoves:"No legal move. Turn passed.",youWin:"You win!",youLose:"Opponent wins.",share:"Invite a friend with this room code:",
    copied:"Room code copied",invalid:"Illegal move",ai:"Computer",you:"You",opponent:"Opponent",room:"Room"
  }
};
let lang = (tg?.initDataUnsafe?.user?.language_code || "").startsWith("fa") ? "fa" : "fa";
let state = null, mode = null, myColor = 1, roomCode = null, roomState = null, selected = null, chosenTurn = null;
let playerNames = null;

function t(key){ return translations[lang][key] || key; }
function setLanguage(next) {
  lang = next; document.documentElement.lang = lang; document.documentElement.dir = lang === "fa" ? "rtl" : "ltr";
  document.querySelectorAll("[data-i18n]").forEach(el => el.textContent = t(el.dataset.i18n));
  $("subtitle").textContent = t("subtitle"); $("langBtn").textContent = lang === "fa" ? "EN" : "فا";
  render();
}
function toast(msg) { const el=$("toast"); el.textContent=msg; el.classList.remove("hidden"); setTimeout(()=>el.classList.add("hidden"),2200); }
function showGame(){ $("home").classList.add("hidden"); $("game").classList.remove("hidden"); }
function showHome(){ $("game").classList.add("hidden"); $("home").classList.remove("hidden"); mode=null; state=null; roomCode=null; roomState=null; selected=null; chosenTurn=null; }
function cloneState(s){ return JSON.parse(JSON.stringify(s)); }

function startAi(){
  mode="ai"; myColor=1; state=createInitialState(); state.dice=rollDice();
  showGame(); $("roomLabel").textContent=t("ai"); $("whiteName").textContent=t("you"); $("blackName").textContent=t("ai");
  render();
}
function startOnline(){ mode="online"; socket?.emit("createRoom"); }
function joinOnline(){ mode="online"; socket?.emit("joinRoom",$("roomInput").value); }

function activeState(){ return mode==="online" ? roomState?.state : state; }
function myTurn(){ return mode==="ai" ? state.turn===myColor : roomState?.state?.turn===myColor; }

function render(){
  const s=activeState(); if(!s)return;
  $("whiteOff").textContent=`${s.off["1"]}/15`; $("blackOff").textContent=`${s.off["-1"]}/15`;
  $("barCount").textContent=`${lang==="fa"?"بار":"BAR"}  ${s.bar["1"]} | ${s.bar["-1"]}`;
  const player=s.turn===1 ? $("whiteName").textContent : $("blackName").textContent;
  $("turnText").textContent=mode==="ai" ? (s.turn===myColor?t("yourTurn"):t("opponentTurn")) : (s.turn===myColor?t("yourTurn"):t("opponentTurn"));
  $("status").textContent=s.dice.length ? t("select") : t("rollFirst");
  $("rollBtn").disabled=mode==="online" ? (!myTurn() || s.dice.length>0 || roomState?.status!=="playing") : (s.turn!==myColor || s.dice.length>0);
  $("dice").innerHTML=(s.dice.length ? s.dice : [0,0]).map(d=>`<span class="die">${d||"–"}</span>`).join("");
  renderBoard(s);
  if(mode==="online" && roomState){
    $("whiteName").textContent=roomState.players[0]?.name || "White";
    $("blackName").textContent=roomState.players[1]?.name || "Black";
  }
}
function pointElement(index, half, visualIndex, s){
  const el=document.createElement("div"); el.className="point"; el.dataset.point=index;
  const tri=document.createElement("div"); tri.className="triangle";
  const stack=document.createElement("div"); stack.className="stack";
  const n=s.points[index], count=Math.abs(n);
  for(let i=0;i<Math.min(count,5);i++){
    const c=document.createElement("div"); c.className=`checker ${n>0?"white":"black"}`;
    if(selected===index && i===count-1)c.classList.add("selected");
    stack.append(c);
  }
  if(count>5){const label=document.createElement("span");label.className="count";label.textContent=count;stack.append(label);}
  if(half==="top"){el.append(tri,stack);}else{el.append(stack,tri);}
  el.addEventListener("click",()=>onPoint(index));
  return el;
}
function renderBoard(s){
  const top=$("topHalf"), bottom=$("bottomHalf"); top.innerHTML="";bottom.innerHTML="";
  // Top row is points 12..17 from left-to-right, bottom 11..6 from left-to-right.
  for(let i=12;i<=17;i++)top.append(pointElement(i,"top",i-12,s));
  for(let i=11;i>=6;i--)bottom.append(pointElement(i,"bottom",11-i,s));
  // right half is rendered with CSS direction reversal using second half rows
  // Put remaining points into mirrored sub-board slots by replacing with 12-column grid.
  top.style.gridTemplateColumns="repeat(6,1fr)";
  // Add lower/right points as a compact second board segment via point mapping.
  // Standard visual mapping: top-left 12..17, top-right 18..23; bottom-left 11..6, bottom-right 5..0.
  // Rebuild using 12 columns in each row; central bar is an overlay.
  top.innerHTML="";bottom.innerHTML="";
  for(let i=12;i<=23;i++)top.append(pointElement(i,"top",i-12,s));
  for(let i=11;i>=0;i--)bottom.append(pointElement(i,"bottom",11-i,s));
  top.style.gridTemplateColumns="repeat(12,1fr)"; bottom.style.gridTemplateColumns="repeat(12,1fr)";
  const turns=s.dice.length ? legalTurns(s,s.turn) : [];
  const possible=new Set(turns.flatMap(seq=>seq.length?[seq[0].from]:[]).filter(x=>x!=="bar"));
  document.querySelectorAll(".point").forEach(el=>{
    const i=Number(el.dataset.point);
    if(possible.has(i))el.classList.add("target");
  });
}
function onPoint(index){
  const s=activeState(); if(!s || !myTurn() || !s.dice.length)return;
  const turns=legalTurns(s,s.turn);
  if(selected===null){
    const fromChoices=new Set(turns.map(seq=>seq[0]?.from));
    if(fromChoices.has(index)){selected=index;render();}
    return;
  }
  const options=turns.filter(seq=>seq[0]?.from===selected && seq[0]?.to===index);
  if(options.length){
    chosenTurn=options.sort((a,b)=>b.length-a.length)[0];
    commitTurn(chosenTurn); selected=null; chosenTurn=null; return;
  }
  if(turns.some(seq=>seq[0]?.from===index)){selected=index;render();}else{selected=null;render();}
}
function commitTurn(sequence){
  if(mode==="online"){socket.emit("playTurn",sequence);return;}
  state=applyTurn(state,sequence,state.turn); render();
  if(getWinner(state)){toast(t("youWin"));return;}
  if(state.turn!==myColor) setTimeout(aiMove,650);
}
function aiMove(){
  if(!state || state.turn===myColor)return;
  if(!state.dice.length) state.dice=rollDice();
  const turn=chooseAiTurn(state);
  if(turn.length) state=applyTurn(state,turn,state.turn); else {state.dice=[];state.turn=-state.turn;}
  render();
  const winner=getWinner(state);
  if(winner)toast(winner===myColor?t("youWin"):t("youLose"));
}
function rollLocal(){
  if(!state || state.turn!==myColor || state.dice.length)return;
  state.dice=rollDice(); render();
  if(!legalTurns(state,state.turn).length){state.dice=[];state.turn=-state.turn;render();setTimeout(aiMove,500);}
}
function copyRoom(){
  const url=`https://t.me/${tg?.initDataUnsafe?.bot?.username || ""}`;
  navigator.clipboard?.writeText(roomCode || url).then(()=>toast(t("copied"))).catch(()=>toast(roomCode));
}

$("langBtn").onclick=()=>setLanguage(lang==="fa"?"en":"fa");
$("aiBtn").onclick=startAi; $("createBtn").onclick=startOnline; $("joinBtn").onclick=joinOnline;
$("rollBtn").onclick=()=>{
  if(mode==="ai"){
    if(state.turn===myColor)rollLocal();
  } else socket?.emit("roll");
};
$("homeBtn").onclick=showHome;
$("barBtn").onclick=()=>{
  const s=activeState(); if(!s || !myTurn() || !s.dice.length)return;
  if(legalTurns(s,s.turn).some(seq=>seq[0]?.from==="bar")){ selected="bar"; toast(lang==="fa"?"مهره روی بار انتخاب شد":"Bar selected"); }
};
$("offBtn").onclick=()=>{
  const s=activeState(); if(!s || selected===null || !myTurn())return;
  const options=legalTurns(s,s.turn).filter(seq=>seq[0]?.from===selected && seq[0]?.to==="off");
  if(options.length){commitTurn(options.sort((a,b)=>b.length-a.length)[0]);selected=null;}
  else toast(t("invalid"));
};

if(socket){
  socket.on("connect_error",err=>toast(err.message));
  socket.on("roomCreated",code=>{
    roomCode=code; $("roomLabel").textContent=`${t("room")} ${code}`;
    $("roomShare").classList.remove("hidden");
    $("roomShare").innerHTML=`${t("share")} <strong>${code}</strong> <button id="copyCode" class="ghost">Copy</button>`;
    $("copyCode").onclick=()=>navigator.clipboard?.writeText(code).then(()=>toast(t("copied")));
  });
  socket.on("roomState",room=>{
    roomState=room; state=room.state; myColor=room.players.findIndex(p=>p?.id===socket.id)===0?1:-1;
    if(!roomCode)roomCode=room.code;
    showGame(); $("roomLabel").textContent=`${t("room")} ${room.code}`;
    if(room.status==="waiting")$("status").textContent=t("waiting");
    render();
  });
  socket.on("gameError",msg=>toast(msg));
  socket.on("gameOver",winner=>toast(winner===myColor?t("youWin"):t("youLose")));
}
setLanguage(lang);
