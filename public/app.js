import { createInitialState, legalTurns, applyOne, rollDice, chooseAiTurn, getWinner } from "./game.js";

const $ = id => document.getElementById(id);
const tg = window.Telegram?.WebApp;
tg?.ready(); tg?.expand();
const socket = window.io ? io({ auth: { initData: tg?.initData || "" } }) : null;

const translations = {
  fa: {
    subtitle:"بازی کلاسیک آنلاین",welcome:"به تخته‌نرد خوش آمدید",tagline:"یک بازی کلاسیک، همین‌جا در تلگرام",
    playAi:"بازی با هوش مصنوعی",createRoom:"ساخت اتاق آنلاین",join:"ورود",hint:"برای بازی آنلاین، کد اتاق را با دوستتان به اشتراک بگذارید.",
    roll:"ریختن تاس",rollFirst:"ابتدا تاس بریزید",exit:"خروج",footer:"بازی دوستانه، بدون نیاز به Premium",
    sound:"صدا",timeLimit:"زمان هر نوبت (ثانیه)",rollTimeLimit:"مهلت ریختن تاس (ثانیه)",touchMove:"دست به مهره بازی",yes:"بله",no:"خیر",on:"روشن",off:"خاموش",starterRule:"شروع بازی با تاس",higher:"بیشتر",lower:"کمتر",lang:"زبان",barBtn:"زده",offBtn:"بره",matchWins:"تعداد برد",theme:"تم",highlight:"نمایش حرکات مجاز",aiDifficulty:"سختی هوش مصنوعی",easy:"آسان",medium:"متوسط",hard:"سخت",doubling:"کیوب دوبل",chat:"چت داخل بازی",notify:"اعلان نوبت",volume:"بلندی صدا",double:"دوبل",accept:"پذیرش",decline:"رد",send:"ارسال",cube:"کیوب",undo:"برگشت",confirm:"تأیید",
    yourTurn:"نوبت شما",opponentTurn:"نوبت حریف",waiting:"در انتظار بازیکن دوم…",select:"مهره مبدأ را انتخاب کنید",
    noMoves:"حرکت مجازی وجود ندارد؛ نوبت رد شد.",youWin:"شما برنده شدید!",youLose:"حریف برنده شد.",share:"کد اتاق برای دعوت دوست:",
    copied:"کد کپی شد",copy:"کپی",invalid:"حرکت مجاز نیست",ai:"هوش مصنوعی",you:"شما",opponent:"حریف",room:"اتاق"
  },
  en: {
    subtitle:"Classic online board game",welcome:"Welcome to Backgammon",tagline:"A classic board game, right inside Telegram",
    playAi:"Play vs AI",createRoom:"Create online room",join:"Join",hint:"Share your room code with a friend to play online.",
    roll:"Roll dice",rollFirst:"Roll the dice first",exit:"Exit",footer:"Friendly game, no Premium required",
    sound:"Sound",timeLimit:"Turn time (seconds)",rollTimeLimit:"Roll time (seconds)",touchMove:"Touch to move",yes:"Yes",no:"No",on:"On",off:"Off",starterRule:"Starting roll",higher:"Higher",lower:"Lower",lang:"Language",barBtn:"Bar",offBtn:"Off",matchWins:"Wins to win",theme:"Theme",highlight:"Show legal moves",aiDifficulty:"AI difficulty",easy:"Easy",medium:"Medium",hard:"Hard",doubling:"Doubling cube",chat:"In-game chat",notify:"Turn notify",volume:"Sound volume",double:"Double",accept:"Accept",decline:"Decline",send:"Send",cube:"Cube",undo:"Undo",confirm:"Confirm",
    yourTurn:"Your turn",opponentTurn:"Opponent's turn",waiting:"Waiting for a second player…",select:"Select a checker to move",
    noMoves:"No legal move. Turn passed.",youWin:"You win!",youLose:"Opponent wins.",share:"Invite a friend with this room code:",
    copied:"Room code copied",copy:"Copy",invalid:"Illegal move",ai:"Computer",you:"You",opponent:"Opponent",room:"Room"
  }
};
let lang = localStorage.getItem('lang') || ((tg?.initDataUnsafe?.user?.language_code || "").startsWith("fa") ? "fa" : "en");
let soundEnabled = localStorage.getItem('sound') !== 'off';
let timeLimit = Math.min(300, Math.max(30, Number(localStorage.getItem('timeLimit')) || 120));
let rollTimeLimit = Math.min(300, Math.max(30, Number(localStorage.getItem('rollTimeLimit')) || 30));
let starterRule = localStorage.getItem('starterRule') === 'lower' ? 'lower' : 'higher';
let matchWins = Math.min(7, Math.max(1, Number(localStorage.getItem('matchWins')) || 1));
let theme = localStorage.getItem('theme') || 'classic';
let touchMove = localStorage.getItem('touchMove') === 'yes';
let highlightMoves = localStorage.getItem('highlightMoves') !== 'no';
let aiDifficulty = localStorage.getItem('aiDifficulty') || 'medium';
let doublingCubeEnabled = localStorage.getItem('doublingCube') === 'yes';
let chatEnabled = localStorage.getItem('chat') !== 'no';
let notifyEnabled = localStorage.getItem('notify') !== 'no';
let soundVolume = Math.min(1, Math.max(0, Number(localStorage.getItem('soundVolume')) || 0.5));
const playerToken = localStorage.getItem('playerToken') || (() => { const v = (crypto?.randomUUID?.() || Math.random().toString(36).slice(2)); localStorage.setItem('playerToken', v); return v; })();
function updateSettingsDisabled(){
  const inGame = mode === "ai" || mode === "online";
  const gameplayIds = ["starterRuleSel","timeLimitSel","rollTimeLimitSel","touchMoveSel","matchWinsSel","doublingSel","aiDifficultySel"];
  for (const id of gameplayIds) {
    const el = $(id);
    if (el) el.disabled = inGame;
  }
}
function applyTheme(){
  const app = document.querySelector('.app');
  if(!app) return;
  app.classList.remove('theme-ocean','theme-forest','theme-dark','theme-girly');
  document.body.classList.remove('theme-ocean','theme-forest','theme-dark','theme-girly');
  if(theme !== 'classic'){
    app.classList.add('theme-' + theme);
    document.body.classList.add('theme-' + theme);
  }
}
let matchTarget = 1;
let matchScore = { me:0, opp:0 };
let deadline = null;
let openingInfo = null;
let gameOverShown = false;
let gameFinished = false;
function playRollSound() {
  if (!soundEnabled) return;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  try {
    const ctx = new AudioContext();
    const duration = 0.7;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.22));
    for (let k = 0; k < 9; k++) {
      const start = Math.floor(Math.random() * bufferSize * 0.6);
      const len = Math.floor(ctx.sampleRate * 0.025);
      for (let j = 0; j < len && start + j < bufferSize; j++) data[start + j] += (Math.random() * 2 - 1) * 0.9 * Math.exp(-j / (ctx.sampleRate * 0.008));
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass"; filter.frequency.value = 700;
    const gain = ctx.createGain();
    gain.gain.value = 0.45 * soundVolume;
    src.connect(filter); filter.connect(gain); gain.connect(ctx.destination);
    src.start();
    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = "sine"; thud.frequency.value = 110;
    thudGain.gain.setValueAtTime(0.35 * soundVolume, ctx.currentTime);
    thudGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
    thud.connect(thudGain); thudGain.connect(ctx.destination);
    thud.start(); thud.stop(ctx.currentTime + 0.18);
    src.onended = () => ctx.close();
  } catch (e) {}
}
let state = null, mode = null, myColor = 1, roomCode = null, roomState = null, selected = null;
let pendingState = null, pendingMoves = [], turnDice = [];
let previewState = null;
let rolling = false, animating = false;
function cloneState(s){ return s ? { points:[...s.points], bar:{...s.bar}, off:{...s.off}, turn:s.turn, dice:[...s.dice] } : null; }
function applyMove(st, move, player){
  const next = applyOne(st, move, player);
  const idx = next.dice.indexOf(move.die);
  if (idx >= 0) next.dice.splice(idx, 1);
  return next;
}
function sleep(ms){ return new Promise(resolve => setTimeout(resolve, ms)); }
function startMoveTimer(){ if (mode==="ai") { deadline = Date.now() + timeLimit*1000; } }
function startRollTimer(){ if (mode==="ai") { deadline = Date.now() + rollTimeLimit*1000; } }
function clearTurnTimer(){ deadline = null; }
function fmtTime(ms){ if (ms < 0) ms = 0; const s = Math.ceil(ms/1000); const m = Math.floor(s/60); return `${m}:${String(s%60).padStart(2,"0")}`; }
async function animateMove(from, to, player){
  const board = document.querySelector('.board');
  if(!board) return;
  const srcEl = from === 'bar' ? document.querySelector('.bar') : document.querySelector(`.point[data-point="${from}"]`);
  let dstEl = null;
  if (to === 'off') dstEl = document.getElementById('offBtn');
  else if (typeof to === 'number') dstEl = document.querySelector(`.point[data-point="${to}"]`);
  if(!srcEl || !dstEl) return;
  const boardRect = board.getBoundingClientRect();
  const sRect = srcEl.getBoundingClientRect();
  const dRect = dstEl.getBoundingClientRect();
  const size = 24;
  const token = document.createElement('div');
  token.className = `move-token ${player === 1 ? 'white' : 'black'}`;
  token.style.width = size + 'px';
  token.style.height = size + 'px';
  token.style.left = (sRect.left - boardRect.left + sRect.width/2 - size/2) + 'px';
  token.style.top = (sRect.top - boardRect.top + sRect.height/2 - size/2) + 'px';
  board.appendChild(token);
  void token.offsetWidth;
  token.style.left = (dRect.left - boardRect.left + dRect.width/2 - size/2) + 'px';
  token.style.top = (dRect.top - boardRect.top + dRect.height/2 - size/2) + 'px';
  await sleep(500);
  token.remove();
}

function playIntroMusic() {
  if (!soundEnabled) return;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  try {
    const ctx = new AudioContext();
    const notes = [523.25, 659.25, 783.99, 523.25, 659.25, 783.99, 1046.5, 783.99];
    const step = 0.16;
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "square";
      osc.frequency.value = freq;
      const start = i * step;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.18 * soundVolume, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.13);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(start); osc.stop(start + 0.14);
    });
    setTimeout(() => ctx.close(), 1400);
  } catch (e) {}
}
function t(key){ return translations[lang][key] || key; }
function setLanguage(next) {
  lang = next; document.documentElement.lang = lang; document.documentElement.dir = lang === "fa" ? "rtl" : "ltr";
  document.querySelectorAll("[data-i18n]").forEach(el => el.textContent = t(el.dataset.i18n));
  $("subtitle").textContent = t("subtitle");
  const brand = $("brandText"); if (brand) brand.textContent = lang === "fa" ? "تخته‌نرد" : "BACKGAMMON";
  if($("langSel")) $("langSel").value = lang;
  const roomInput = $("roomInput"); if (roomInput) roomInput.placeholder = lang === "fa" ? "کد اتاق" : "Room code";
  render();
}
function toast(msg) { const el=$("toast"); el.textContent=msg; el.classList.remove("hidden"); setTimeout(()=>el.classList.add("hidden"),2200); }
function showGame(){ $("home").classList.add("hidden"); $("game").classList.remove("hidden"); if($("soundBtn")) $("soundBtn").style.display=""; if($("settingsToggle")) $("settingsToggle").style.display=""; updateSettingsDisabled(); }
function showHome(){ $("game").classList.add("hidden"); $("home").classList.remove("hidden"); if($("soundBtn")) $("soundBtn").style.display="none"; if($("settingsToggle")) $("settingsToggle").style.display=""; const panel=$("settingsPanel"); if(panel) panel.classList.add("hidden"); const home=$("home"); if(home) home.classList.remove("settings-mode"); const tog=$("settingsToggle"); if(tog) tog.textContent="⚙"; mode=null; state=null; roomCode=null; roomState=null; selected=null; pendingState=null; pendingMoves=[]; turnDice=[]; awaitingTurn=false; deadline=null; openingInfo=null; gameFinished=false; gameOverShown=false; previewState=null; updateSettingsDisabled(); }

async function startAi(){
  mode="ai"; myColor=1; state=createInitialState(); deadline=null; openingInfo={white:null,black:null}; gameOverShown=false; gameFinished=false;
  matchTarget = matchWins; matchScore = { me:0, opp:0 };
  state.turn=0; state.dice=[]; turnDice=[];
  showGame(); $("roomLabel").textContent=t("ai"); $("whiteName").textContent=t("you"); $("blackName").textContent=t("ai");
  render();
}
function startOnline(){ mode="online"; socket?.emit("createRoom",{ timeLimit, rollTimeLimit, touchMove, starterRule, matchWins, doublingCube: doublingCubeEnabled, token: playerToken }); }
function joinOnline(){ mode="online"; const code = $("roomInput").value; socket?.emit("joinRoom",{ code, token: playerToken }); }

function activeState(){
  if (mode==="online") {
    if (previewState) return previewState;
    return (pendingState && roomState?.state?.turn===myColor && !awaitingTurn) ? pendingState : roomState?.state;
  }
  if (mode==="ai") return (pendingState && state?.turn===myColor) ? pendingState : state;
  return state;
}
function myTurn(){ if (mode==="ai") return state.turn===myColor; return roomState?.state?.turn===myColor && !awaitingTurn; }
function touchMoveEnabled(){ return mode==="online" ? !!roomState?.touchMove : touchMove; }

function render(){
  const whiteWinsEl=$("whiteWins"), blackWinsEl=$("blackWins");
  if(whiteWinsEl){
    if(mode==="ai"){ whiteWinsEl.textContent=String(myColor===1?matchScore.me:matchScore.opp); blackWinsEl.textContent=String(myColor===1?matchScore.opp:matchScore.me); }
    else if(mode==="online" && roomState){ whiteWinsEl.textContent=String(roomState.scores?.[0]??0); blackWinsEl.textContent=String(roomState.scores?.[1]??0); }
  }
  const s=activeState(); if(!s)return;
  $("whiteOff").textContent=`${s.off["1"]}/15`; $("blackOff").textContent=`${s.off["-1"]}/15`;
  $("barCount").textContent=`${lang==="fa"?"بار":"BAR"}  ${s.bar["1"]} | ${s.bar["-1"]}`;
  $("turnText").textContent = t(myTurn() ? "yourTurn" : "opponentTurn");
  const matchEl = $("matchLabel");
  if (matchEl) {
    if (mode === "ai") matchEl.textContent = `${matchScore.me}-${matchScore.opp} / ${matchTarget}`;
    else if (mode === "online" && roomState) matchEl.textContent = `${roomState.scores?.[0] ?? 0}-${roomState.scores?.[1] ?? 0} / ${roomState.matchTarget ?? 1}`;
    else matchEl.textContent = "";
  }
  const op = mode==="online" ? roomState?.opening : openingInfo;
  const dl = mode==="online" ? roomState?.deadline : deadline;
  const timerEl = $("timer");
  const showTimer = !!dl;
  if (timerEl) timerEl.textContent = showTimer ? fmtTime(dl - Date.now()) : "";
  if (op && op.white !== null && op.black !== null && !s.dice.length && !s.off["1"] && !s.off["-1"] && !s.bar["1"] && !s.bar["-1"] && s.points[23]===2 && s.points[0]===-2) {
    const me = myColor===1 ? (op.white ?? "–") : (op.black ?? "–");
    const them = myColor===1 ? (op.black ?? "–") : (op.white ?? "–");
    $("status").textContent = lang==="fa" ? `تاس شروع: شما ${me} — حریف ${them}` : `Opening roll: you ${me} — opponent ${them}`;
  } else if (!myTurn()) $("status").textContent = lang==="fa" ? "نوبت حریف" : "Opponent's turn";
  else if (pendingMoves.length) $("status").textContent = lang==="fa" ? "تأیید یا برگشت" : "Confirm or undo";
  else $("status").textContent=s.dice.length ? t("select") : t("rollFirst");
  const aiOpening = mode==="ai" && openingPending() && ((myColor===1 && openingInfo?.white===null) || (myColor===-1 && openingInfo?.black===null));
  const onlineOpening = mode==="online" && roomState?.status==="playing" && roomState?.opening && ((myColor===1 && roomState.opening.white===null) || (myColor===-1 && roomState.opening.black===null));
  $("rollBtn").disabled = gameFinished || (mode==="online"
    ? (roomState?.status!=="playing" || s.dice.length>0 || (!myTurn() && !onlineOpening))
    : (!aiOpening && (s.turn!==myColor || s.dice.length>0)));
  const turnsForBtns = legalTurns(s, s.turn);
  const canAct = myTurn() && !gameFinished && !animating && !rolling;
  $("barBtn").disabled = !canAct || !turnsForBtns.some(seq => seq[0]?.from === "bar");
  $("offBtn").disabled = !canAct || selected === null || !turnsForBtns.some(seq => seq[0]?.from === selected && seq[seq.length - 1]?.to === "off");
  const undoBtnEl = $("undoBtn");
  if (undoBtnEl) undoBtnEl.disabled = !canAct || pendingMoves.length === 0 || animating || rolling;
  const confirmBtnEl = $("confirmBtn");
  if (confirmBtnEl) confirmBtnEl.disabled = !canAct || pendingMoves.length === 0 || animating || rolling;
  const initialDice = turnDice.length ? turnDice : (s.dice.length ? s.dice : []);
  const remainingDice = [...s.dice];
  $("dice").className = rolling ? "dice-pair rolling" : "dice-pair";
  $("dice").innerHTML = rolling
    ? `<span class="die">–</span><span class="die">–</span>`
    : (initialDice.length
      ? initialDice.map(d => {
          const idx = remainingDice.indexOf(d);
          if (idx >= 0) { remainingDice.splice(idx, 1); return `<span class="die">${d}</span>`; }
          return `<span class="die used">${d}</span>`;
        }).join("")
      : `<span class="die">–</span><span class="die">–</span>`);
  const cubeLabel = $("cubeLabel");
  if (cubeLabel) {
    if (mode === "online" && roomState) cubeLabel.textContent = `${t("cube")} ${roomState.cubeValue || 1}`;
    else cubeLabel.textContent = `${t("cube")} 1`;
  }
  const doubleBtn = $("doubleBtn");
  if (doubleBtn) {
    const canDouble = mode === "online" && roomState?.status === "playing" && !!roomState?.doublingCube && myTurn() && !(roomState?.state?.dice?.length) && !gameFinished && (roomState?.cubeOwner === null || roomState?.cubeOwner === myColor) && !roomState?.doubleOffer;
    doubleBtn.classList.toggle("hidden", !canDouble);
  }
  const acceptBtn = $("acceptDoubleBtn");
  const declineBtn = $("declineDoubleBtn");
  if (acceptBtn && declineBtn) {
    const offered = mode === "online" && !!roomState?.doubleOffer && roomState.doubleOffer === -myColor;
    acceptBtn.classList.toggle("hidden", !offered);
    declineBtn.classList.toggle("hidden", !offered);
  }
  const chatPanel = $("chatPanel");
  const hasOpponent = mode === "online" && roomState?.status === "playing";
  if (chatPanel) chatPanel.classList.toggle("hidden", !(chatEnabled && hasOpponent));
  renderBoard(s);
  const boardEl = $("board");
  if (boardEl) boardEl.classList.toggle("preview", !!previewState && mode === "online");
  if(mode==="online" && roomState){
    $("whiteName").textContent=roomState.players[0]?.name || "White";
    $("blackName").textContent=roomState.players[1]?.name || "Black";
  }
}
function pointElement(index, half, s){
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
  const top=$("topHalf"), bottom=$("bottomHalf");
  top.innerHTML=""; bottom.innerHTML="";
  const topPts=[]; for(let i=12;i<=23;i++) topPts.push(pointElement(i,"top",s));
  topPts.forEach((el,idx)=>{ el.style.gridColumn = String(idx<6 ? idx+1 : idx+2); top.append(el); });
  const botPts=[]; for(let i=11;i>=0;i--) botPts.push(pointElement(i,"bottom",s));
  botPts.forEach((el,idx)=>{ el.style.gridColumn = String(idx<6 ? idx+1 : idx+2); bottom.append(el); });
  top.style.gridTemplateColumns="repeat(6,1fr) 22px repeat(6,1fr)";
  bottom.style.gridTemplateColumns="repeat(6,1fr) 22px repeat(6,1fr)";
  if (highlightMoves) {
    const turns = s.dice.length ? legalTurns(s,s.turn) : [];
    const possible = new Set(turns.flatMap(seq => seq.length ? [seq[0].from] : []).filter(x => typeof x === "number"));
    document.querySelectorAll(".point").forEach(el => {
      const i = Number(el.dataset.point);
      if (possible.has(i)) el.classList.add("target");
    });
  }
}
async function onPoint(index){
  const s=activeState(); if(gameFinished || !s || !myTurn() || !s.dice.length || animating || rolling)return;
  const turns=legalTurns(s,s.turn);
  if(selected===null){
    const fromChoices=new Set(turns.map(seq=>seq[0]?.from));
    if(fromChoices.has(index)){selected=index;render();}
    return;
  }
  const candidate = turns.find(seq => seq[0]?.from === selected && seq[0]?.to === index);
  if (candidate) {
    const move = candidate[0];
    animating = true;
    await animateMove(move.from, move.to, s.turn);
    animating = false;
    let st = s;
    st = applyMove(st, move, s.turn);
    pendingMoves.push(move);
    pendingState = st;
    selected = null;
    render();
    if (mode === "online") socket?.emit("movePreview", pendingState);
    return;
  }
  const selectedHasMove = turns.some(seq => seq[0]?.from === selected);
  if (touchMoveEnabled() && selected !== null && selectedHasMove) { render(); return; }
  if(turns.some(seq=>seq[0]?.from===index)){selected=index;render();}else{selected=null;render();}
}
function startNextGame(winnerColor){
  state = createInitialState();
  state.turn = winnerColor;
  state.dice = []; turnDice = []; pendingState = null; pendingMoves = []; selected = null; deadline = null; openingInfo = null;
  render();
  if (state.turn !== myColor) setTimeout(aiMove, 700); else startRollTimer();
}
async function endTurn(){
  if(mode==="online"){ awaitingTurn=true; socket.emit("playTurn",pendingMoves); }
  else {
    let next=cloneState(state);
    for(const m of pendingMoves) next=applyOne(next,m,state.turn);
    next.dice=[]; next.turn=-state.turn;
    state=next; clearTurnTimer();
    render();
    const winner=getWinner(state);
    if(winner){
      if(winner===myColor) matchScore.me++; else matchScore.opp++;
      if(matchScore.me>=matchTarget || matchScore.opp>=matchTarget){
        gameFinished=true; deadline=null;
        toast(winner===myColor?t("youWin"):t("youLose"));
      } else {
        toast((winner===myColor?t("youWin"):t("youLose")) + ` (${matchScore.me}-${matchScore.opp})`);
        startNextGame(winner);
      }
    }
    else if(state.turn!==myColor) setTimeout(aiMove,650);
    else startRollTimer();
  }
  pendingState=null; pendingMoves=[]; selected=null; turnDice=[];
  render();
}
async function aiMove(){
  if(gameFinished || !state || state.turn===myColor)return;
  clearTurnTimer();
  if(!state.dice.length){ state.dice=rollDice(); turnDice=[...state.dice]; playRollSound();
    rolling=true; render(); await sleep(500); rolling=false; render();
  }
  const turn=chooseAiTurn(state, aiDifficulty);
  if(turn.length){
    for(const move of turn){
      animating=true;
      await animateMove(move.from, move.to, state.turn);
      animating=false;
      state=applyMove(state, move, state.turn);
      render();
    }
    state.dice=[]; state.turn=-state.turn;
  } else { state.dice=[]; state.turn=-state.turn; }
  turnDice=[];
  render();
  const winner=getWinner(state);
  if(winner){
    if(winner===myColor) matchScore.me++; else matchScore.opp++;
    if(matchScore.me>=matchTarget || matchScore.opp>=matchTarget){
      gameFinished=true; deadline=null;
      toast(winner===myColor?t("youWin"):t("youLose"));
    } else {
      toast((winner===myColor?t("youWin"):t("youLose")) + ` (${matchScore.me}-${matchScore.opp})`);
      startNextGame(winner);
    }
  } else if(state.turn===myColor) startRollTimer();
}
function openingPending(){
  return !!openingInfo && (openingInfo.white===null || openingInfo.black===null);
}
function resolveOpening(){
  if(!openingInfo || openingInfo.white===null || openingInfo.black===null) return;
  if(openingInfo.white===openingInfo.black){
    openingInfo.white=null; openingInfo.black=null;
    toast(lang==="fa"?"تساوی! دوباره بیندازید":"Tie! Roll again");
    render();
    return;
  }
  state.turn = (starterRule==="higher" ? openingInfo.white > openingInfo.black : openingInfo.white < openingInfo.black) ? 1 : -1;
  state.dice=[]; turnDice=[]; deadline=null;
  render();
  if(state.turn!==myColor) setTimeout(aiMove,700); else startRollTimer();
}
function aiOpeningRoll(){
  if(myColor===1) openingInfo.black = 1 + Math.floor(Math.random()*6);
  else openingInfo.white = 1 + Math.floor(Math.random()*6);
  playRollSound();
  resolveOpening();
  render();
}
function rollOpeningLocal(){
  if(rolling || animating || !openingPending()) return;
  if(myColor===1 && openingInfo.white!==null) return;
  if(myColor===-1 && openingInfo.black!==null) return;
  rolling=true; render();
  setTimeout(()=>{
    if(myColor===1) openingInfo.white = 1 + Math.floor(Math.random()*6);
    else openingInfo.black = 1 + Math.floor(Math.random()*6);
    playRollSound();
    rolling=false;
    render();
    const oppMissing = (myColor===1 && openingInfo.black===null) || (myColor===-1 && openingInfo.white===null);
    if(oppMissing) setTimeout(aiOpeningRoll, 600);
    else resolveOpening();
  },500);
}
function rollLocal(){
  if(!state || state.turn!==myColor || state.dice.length || rolling || animating)return;
  openingInfo=null; clearTurnTimer();
  state.dice=rollDice(); turnDice=[...state.dice]; pendingState=cloneState(state); pendingMoves=[]; selected=null; playRollSound();
  rolling=true; render();
  setTimeout(()=>{
    rolling=false; render();
    if(!legalTurns(pendingState,pendingState.turn).length){ pendingState.dice=[]; pendingState.turn=-pendingState.turn; state.dice=[]; state.turn=-state.turn; pendingState=null; pendingMoves=[]; turnDice=[]; awaitingTurn=false; render(); setTimeout(aiMove,500); if(state.turn===myColor) startRollTimer(); }
    else if(state.turn===myColor) startMoveTimer();
  },500);
}

const langSel = $("langSel");
if (langSel) {
  langSel.value = lang;
  langSel.onchange = () => { lang = langSel.value === "fa" ? "fa" : "en"; localStorage.setItem('lang', lang); setLanguage(lang); };
}
$("aiBtn").onclick=startAi; $("createBtn").onclick=startOnline; $("joinBtn").onclick=joinOnline;
const acceptJoinBtn = $("acceptJoinBtn");
if (acceptJoinBtn) acceptJoinBtn.onclick = () => {
  if (!pendingOfferCode) return;
  socket?.emit("acceptJoin", { code: pendingOfferCode, token: playerToken });
  pendingOfferCode = null;
  const box = $("joinOffer"); if (box) box.classList.add("hidden");
};
const rejectJoinBtn = $("rejectJoinBtn");
if (rejectJoinBtn) rejectJoinBtn.onclick = () => {
  if (!pendingOfferCode) return;
  socket?.emit("rejectJoin", { code: pendingOfferCode });
  pendingOfferCode = null;
  const box = $("joinOffer"); if (box) box.classList.add("hidden");
  toast(lang === "fa" ? "دعوت رد شد" : "Invitation declined");
};
$("rollBtn").onclick=()=>{
  if(rolling || animating) return;
  if(mode==="ai"){
    if(openingPending()) rollOpeningLocal();
    else if(state.turn===myColor) rollLocal();
  } else socket?.emit("roll");
};
const doubleBtnEl = $("doubleBtn");
if (doubleBtnEl) doubleBtnEl.onclick = () => socket?.emit("doubleOffer");
const acceptDoubleBtnEl = $("acceptDoubleBtn");
if (acceptDoubleBtnEl) acceptDoubleBtnEl.onclick = () => socket?.emit("doubleResponse", true);
const declineDoubleBtnEl = $("declineDoubleBtn");
if (declineDoubleBtnEl) declineDoubleBtnEl.onclick = () => socket?.emit("doubleResponse", false);
const chatSendBtn = $("chatSend");
if (chatSendBtn) chatSendBtn.onclick = () => {
  const input = $("chatInput");
  if (!input) return;
  const text = input.value.trim();
  if (!text) return;
  socket?.emit("chat", text);
  input.value = "";
};
$("homeBtn").onclick=()=>{
  if(mode && !gameFinished && !confirm(lang==="fa" ? "از بازی خارج می‌شوید؟" : "Exit the game?")) return;
  if(mode==="online" && !gameFinished) socket?.emit("leaveGame");
  localStorage.removeItem('lastRoomCode');
  showHome();
};
$("barBtn").onclick=()=>{
  const s=activeState(); if(!s || !myTurn() || !s.dice.length || animating || rolling)return;
  if(touchMoveEnabled() && selected !== null) return;
  if(legalTurns(s,s.turn).some(seq=>seq[0]?.from==="bar")){ selected="bar"; toast(lang==="fa"?"مهره روی بار انتخاب شد":"Bar selected"); }
};
$("offBtn").onclick=async()=>{
  const s=activeState(); if(!s || selected===null || !myTurn() || animating || rolling)return;
  const candidate = legalTurns(s,s.turn).find(seq => seq[0]?.from === selected && seq[0]?.to === "off");
  if(candidate){
    const move = candidate[0];
    animating=true;
    await animateMove(move.from, move.to, s.turn);
    animating=false;
    let st=s;
    st=applyMove(st,move,s.turn);
    pendingMoves.push(move);
    pendingState=st; selected=null;
    render();
    if (mode === "online") socket?.emit("movePreview", pendingState);
  } else toast(t("invalid"));
};
$("undoBtn").onclick = () => {
  if (!pendingMoves.length || animating || rolling || !myTurn()) return;
  pendingMoves.pop();
  if (pendingMoves.length === 0) pendingState = null;
  else {
    let st = cloneState(state);
    for (const m of pendingMoves) st = applyMove(st, m, state.turn);
    pendingState = st;
  }
  selected = null;
  render();
  if (mode === "online") socket?.emit("movePreview", pendingMoves.length ? pendingState : null);
};
$("confirmBtn").onclick = async () => {
  if (!pendingMoves.length || animating || rolling || !myTurn()) return;
  await endTurn();
};

function getRoomCodeFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    for (const key of ["room", "code", "startapp", "tgWebAppStartParam"]) {
      const v = params.get(key);
      if (v) return String(v).trim();
    }
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    for (const key of ["room", "code", "startapp"]) {
      const v = hash.get(key);
      if (v) return String(v).trim();
    }
  } catch (e) {}
  return null;
}
function getStartParam() {
  try { if (tg?.initDataUnsafe?.start_param) return String(tg.initDataUnsafe.start_param).trim(); } catch (e) {}
  return getRoomCodeFromUrl();
}
let pendingJoinCode = getStartParam();
let pendingOfferCode = null;
let awaitingTurn = false;
let attemptingLastRoom = false;
function attemptJoin() {
  const startParam = getStartParam();
  const lastRoom = localStorage.getItem('lastRoomCode');
  const code = pendingJoinCode || startParam || lastRoom;
  if (!code || !socket) return;
  attemptingLastRoom = !pendingJoinCode && !startParam && !!lastRoom;
  pendingJoinCode = code;
  mode = "online";
  socket.emit("joinRoom", { code, token: playerToken });
}
if (socket) {
  if (socket.connected) attemptJoin();
  else socket.once("connect", attemptJoin);
  socket.on("connect", () => { if (pendingJoinCode && !roomState) attemptJoin(); });
  setTimeout(() => { if (pendingJoinCode && !roomState) attemptJoin(); }, 600);
}
// clear pending code once joined
if(socket){
  socket.on("connect_error",err=>toast(err.message));
  socket.on("roomCreated",code=>{
    roomCode=code; localStorage.setItem('lastRoomCode', code); $("roomLabel").textContent=`${t("room")} ${code}`;
    $("roomShare").classList.remove("hidden");
    const link = `https://t.me/backgomman_bot?start=${encodeURIComponent(code)}`;
    $("roomShare").innerHTML=`${t("share")} <strong>${code}</strong> <button id="copyCode" class="ghost">${t("copy")}</button> <button id="sendCode" class="ghost">${t("send")}</button>`;
    const copyBtn = $("copyCode");
    if (copyBtn) copyBtn.onclick=()=>navigator.clipboard?.writeText(link).then(()=>toast(t("copied")));
    const sendBtn = $("sendCode");
    if (sendBtn) sendBtn.onclick=()=>{
      const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(link)}`;
      if (tg?.openTelegramLink) tg.openTelegramLink(shareUrl); else window.open(shareUrl, "_blank");
    };
  });
  socket.on("roomState",room=>{
    pendingJoinCode = null;
    attemptingLastRoom = false;
    previewState = null;
    gameOverShown = false;
    if (room.status === "finished") gameFinished = true;
    if (room.status === "playing") gameFinished = false;
    awaitingTurn = false;
    const jo = $("joinOffer"); if (jo) jo.classList.add("hidden");
    const hadDice = roomState?.state?.dice?.length;
    const prevTurn = roomState?.state?.turn;
    roomState=room; state=room.state; myColor=room.players.findIndex(p=>p?.id===socket.id)===0?1:-1;
    if (notifyEnabled && room.status === "playing" && room.state.turn === myColor && prevTurn !== myColor) {
      if (soundEnabled) playRollSound();
      try { tg?.HapticFeedback?.impactOccurred?.("medium"); } catch (e) {}
    }
    if(!hadDice && room.state.dice?.length){
      turnDice=[...room.state.dice]; openingInfo=room.opening; playRollSound();
      if(room.state.turn===myColor){ pendingState=cloneState(room.state); pendingMoves=[]; selected=null; }
      rolling=true; render();
      setTimeout(()=>{ rolling=false; render(); },500);
    }
    if(room.state.turn!==myColor){ pendingState=null; pendingMoves=[]; selected=null; turnDice=[]; }
    if(!roomCode)roomCode=room.code;
    localStorage.setItem('lastRoomCode', room.code);
    if (room.status === "playing" && $("roomShare")) $("roomShare").classList.add("hidden");
    showGame(); $("roomLabel").textContent=`${t("room")} ${room.code}`;
    if(room.status==="waiting")$("status").textContent=t("waiting");
    render();
  });
  socket.on("gameError",msg=>{ awaitingTurn=false; if (attemptingLastRoom) { localStorage.removeItem('lastRoomCode'); attemptingLastRoom=false; pendingJoinCode=null; mode=null; return; } toast(msg); if (pendingJoinCode) { $("roomInput") && ($("roomInput").value = pendingJoinCode); } });
  socket.on("joinOffer", data => {
    pendingOfferCode = data?.code;
    const box = $("joinOffer");
    const text = $("joinOfferText");
    if (box) box.classList.remove("hidden");
    if (text) {
      const s = data?.settings || {};
      text.textContent = `${lang === "fa" ? "دعوت از" : "Invite from"} ${data?.creator || ""}: TL ${s.timeLimit}, RL ${s.rollTimeLimit}, touch ${s.touchMove ? "yes" : "no"}, starter ${s.starterRule}, wins ${s.matchTarget}, cube ${s.doublingCube ? "yes" : "no"}`;
    }
  });
  socket.on("inviteRejected", () => { toast(lang === "fa" ? "دعوت شده رد کرد" : "Invitee declined"); });
  socket.on("gameOver",winner=>{ gameFinished=true; deadline=null; localStorage.removeItem('lastRoomCode'); toast(winner===myColor?t("youWin"):t("youLose")); if($("status")) $("status").textContent = winner===myColor?t("youWin"):t("youLose"); render(); });
  socket.on("chatMessage", msg => {
    if (!chatEnabled) return;
    const box = $("chatMessages");
    if (!box) return;
    const line = document.createElement("div");
    line.className = "chat-line";
    line.textContent = `${msg?.name || ""}: ${msg?.text || ""}`;
    box.insertBefore(line, box.firstChild);
    box.scrollTop = 0;
  });
  socket.on("doubleOffered", color => {
    if (color !== myColor) toast(lang === "fa" ? "حریف دوبل پیشنهاد داد" : "Opponent offered a double");
    render();
  });
  socket.on("movePreview", st => {
    if (!st) { previewState = null; render(); return; }
    previewState = st;
    render();
  });
}
const soundBtn = $("soundBtn");
function updateSoundBtn(){ if(soundBtn) soundBtn.textContent = soundEnabled ? "🔊" : "🔇"; }
const soundBtnHome = $("soundBtnHome");
function updateSoundBtnHome(){ if(soundBtnHome) soundBtnHome.textContent = soundEnabled ? "🔊" : "🔇"; }
if(soundBtn){
  soundBtn.onclick = () => { soundEnabled = !soundEnabled; localStorage.setItem('sound', soundEnabled ? 'on' : 'off'); updateSoundBtn(); updateSoundBtnHome(); if(soundEnabled) playRollSound(); };
  updateSoundBtn();
  soundBtn.style.display = "none";
}
const settingsToggle = $("settingsToggle");
if(settingsToggle){
  settingsToggle.onclick = () => {
    const panel = $("settingsPanel");
    const home = $("home");
    if(!panel) return;
    const open = panel.classList.contains("hidden");
    panel.classList.toggle("hidden", !open);
    if (home) home.classList.toggle("settings-mode", open);
    settingsToggle.textContent = open ? "←" : "⚙";
  };
}
if(soundBtnHome){
  soundBtnHome.onclick = () => { soundEnabled = !soundEnabled; localStorage.setItem('sound', soundEnabled ? 'on' : 'off'); updateSoundBtn(); updateSoundBtnHome(); if(soundEnabled) playRollSound(); };
  updateSoundBtnHome();
}
const timeLimitSel = $("timeLimitSel");
if(timeLimitSel){
  timeLimitSel.value = String(timeLimit);
  timeLimitSel.onchange = () => { timeLimit = Math.min(300, Math.max(30, Number(timeLimitSel.value)||90)); localStorage.setItem('timeLimit', String(timeLimit)); };
}
const starterRuleSel = $("starterRuleSel");
if(starterRuleSel){
  starterRuleSel.value = starterRule;
  starterRuleSel.onchange = () => { starterRule = starterRuleSel.value === 'lower' ? 'lower' : 'higher'; localStorage.setItem('starterRule', starterRule); };
}
const matchWinsSel = $("matchWinsSel");
if(matchWinsSel){
  matchWinsSel.value = String(matchWins);
  matchWinsSel.onchange = () => { matchWins = Math.min(7, Math.max(1, Number(matchWinsSel.value)||1)); localStorage.setItem('matchWins', String(matchWins)); };
}
const rollTimeLimitSel = $("rollTimeLimitSel");
if(rollTimeLimitSel){
  rollTimeLimitSel.value = String(rollTimeLimit);
  rollTimeLimitSel.onchange = () => { rollTimeLimit = Math.min(300, Math.max(30, Number(rollTimeLimitSel.value)||30)); localStorage.setItem('rollTimeLimit', String(rollTimeLimit)); };
}
const touchMoveSel = $("touchMoveSel");
if(touchMoveSel){
  touchMoveSel.value = touchMove ? "yes" : "no";
  touchMoveSel.onchange = () => { touchMove = touchMoveSel.value === "yes"; localStorage.setItem('touchMove', touchMove ? "yes" : "no"); };
}
const themeSel = $("themeSel");
if(themeSel){
  themeSel.value = theme;
  themeSel.onchange = () => { theme = themeSel.value; localStorage.setItem('theme', theme); applyTheme(); };
}
const soundSel = $("soundSel");
if(soundSel){
  soundSel.value = soundEnabled ? "on" : "off";
  soundSel.onchange = () => { soundEnabled = soundSel.value === "on"; localStorage.setItem('sound', soundEnabled ? 'on' : 'off'); updateSoundBtn(); if (soundEnabled) playRollSound(); };
}
const highlightSel = $("highlightSel");
if (highlightSel) { highlightSel.value = highlightMoves ? "yes" : "no"; highlightSel.onchange = () => { highlightMoves = highlightSel.value === "yes"; localStorage.setItem('highlightMoves', highlightMoves ? "yes" : "no"); render(); };
}
const aiDifficultySel = $("aiDifficultySel");
if (aiDifficultySel) { aiDifficultySel.value = aiDifficulty; aiDifficultySel.onchange = () => { aiDifficulty = aiDifficultySel.value; localStorage.setItem('aiDifficulty', aiDifficulty); };
}
const doublingSel = $("doublingSel");
if (doublingSel) { doublingSel.value = doublingCubeEnabled ? "yes" : "no"; doublingSel.onchange = () => { doublingCubeEnabled = doublingSel.value === "yes"; localStorage.setItem('doublingCube', doublingCubeEnabled ? "yes" : "no"); };
}
const chatSel = $("chatSel");
if (chatSel) { chatSel.value = chatEnabled ? "yes" : "no"; chatSel.onchange = () => { chatEnabled = chatSel.value === "yes"; localStorage.setItem('chat', chatEnabled ? "yes" : "no"); render(); };
}
const notifySel = $("notifySel");
if (notifySel) { notifySel.value = notifyEnabled ? "yes" : "no"; notifySel.onchange = () => { notifyEnabled = notifySel.value === "yes"; localStorage.setItem('notify', notifyEnabled ? "yes" : "no"); };
}
const volumeSel = $("volumeSel");
if (volumeSel) { volumeSel.value = String(Math.round(soundVolume * 100)); volumeSel.oninput = () => { soundVolume = Math.min(1, Math.max(0, Number(volumeSel.value) / 100)); localStorage.setItem('soundVolume', String(soundVolume)); }; }
setInterval(() => {
  const dl = mode === "online" ? roomState?.deadline : deadline;
  const timerEl = $("timer");
  if (timerEl) timerEl.textContent = dl ? fmtTime(dl - Date.now()) : "";
  if (dl && Date.now() >= dl && !gameOverShown) {
    if (mode === "ai" && state && state.turn === myColor) {
      gameOverShown = true; gameFinished = true; deadline = null;
      toast(t("youLose"));
    } else if (mode === "online" && roomState?.status === "playing" && roomState?.state?.turn === myColor) {
      gameOverShown = true; socket?.emit("forfeit");
    }
  }
}, 250);
setLanguage(lang);
applyTheme();
if (tg?.initData) setTimeout(playIntroMusic, 400);
