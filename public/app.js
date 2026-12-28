import { createInitialState, legalTurns, applyOne, rollDice, chooseAiTurn, getWinner } from "./game.js";

const $ = id => document.getElementById(id);
const tg = window.Telegram?.WebApp;
tg?.ready(); tg?.expand();
const socket = window.io ? io({ auth: { initData: tg?.initData || "" } }) : null;

const translations = {
  fa: {
    subtitle:"بازی کلاسیک آنلاین",welcome:"به تخته‌نرد خوش آمدید",tagline:"یک بازی کلاسیک، همین‌جا در تلگرام",
    playAi:"بازی با هوش مصنوعی",createRoom:"ساخت اتاق آنلاین",join:"ورود",hint:"برای بازی آنلاین، کد اتاق را با دوستتان به اشتراک بگذارید.",
    roll:"ریختن تاس",rollFirst:"ابتدا تاس بریزید",exit:"خروج",    footer:"بازی دوستانه، بدون نیاز به پریمیوم",gameName:"تخته‌نرد",history:"تاریخچه",
    sound:"صدا",timeLimit:"زمان هر نوبت (ثانیه)",rollTimeLimit:"مهلت ریختن تاس (ثانیه)",touchMove:"دست به مهره بازی",yes:"بله",no:"خیر",on:"روشن",off:"خاموش",starterRule:"شروع بازی با تاس",higher:"بیشتر",lower:"کمتر",lang:"زبان",barBtn:"زده",offBtn:"بیرون",matchWins:"تعداد برد",theme:"تم",highlight:"نمایش حرکات مجاز",aiDifficulty:"سختی هوش مصنوعی",easy:"آسان",medium:"متوسط",hard:"سخت",doubling:"کیوب دوبل",gameStyle:"سبک بازی",gameStyle1:"آزاد",gameStyle2:"محدود",gameStyle3:"محدود به زدن",chat:"چت داخل بازی",notify:"اعلان نوبت",volume:"بلندی صدا",low:"کم",high:"زیاد",max:"حداکثر",double:"دوبل",accept:"پذیرش",decline:"رد",send:"ارسال",cube:"کیوب",undo:"برگشت",confirm:"تأیید",confirmTime:"مهلت تأیید (ثانیه)",rematch:"بازی دوباره",
    yourTurn:"نوبت شما",opponentTurn:"نوبت حریف",waiting:"در انتظار بازیکن دوم…",select:"مهره مبدأ را انتخاب کنید",
    noMoves:"حرکت مجازی وجود ندارد؛ نوبت رد شد.",    youWin:"شما بردید",youLose:"شما باختید",share:"کد اتاق برای دعوت دوست:",
    copied:"کد کپی شد",copy:"کپی",invalid:"حرکت مجاز نیست",ai:"هوش مصنوعی",you:"شما",opponent:"حریف",room:"اتاق",globalSettings:"تنظیمات کلی",gameSettings:"قوانین بازی",gameRules:"قوانین بازی",inGameSettings:"تنظیمات هنگام بازی",themeClassic:"کلاسیک",themeOcean:"اقیانوس",themeForest:"جنگل",themeDark:"تاریک",themeGirly:"دخترانه"
  },
  en: {
    subtitle:"Classic online board game",welcome:"Welcome to Backgammon",tagline:"A classic board game, right inside Telegram",
    playAi:"Play vs AI",createRoom:"Create online room",join:"Join",hint:"Share your room code with a friend to play online.",
    roll:"Roll dice",rollFirst:"Roll the dice first",exit:"Exit",    footer:"Friendly game, no Premium required",gameName:"Backgammon",history:"History",
    sound:"Sound",timeLimit:"Turn time (seconds)",rollTimeLimit:"Roll time (seconds)",touchMove:"Touch to move",yes:"Yes",no:"No",on:"On",off:"Off",starterRule:"Starting roll",higher:"Higher",lower:"Lower",lang:"Language",barBtn:"Bar",offBtn:"Off",matchWins:"Wins to win",theme:"Theme",highlight:"Show legal moves",aiDifficulty:"AI difficulty",easy:"Easy",medium:"Medium",hard:"Hard",doubling:"Doubling cube",gameStyle:"Game style",gameStyle1:"Free",gameStyle2:"Restricted",gameStyle3:"Restricted to hitting",chat:"In-game chat",notify:"Turn notify",volume:"Sound volume",low:"Low",high:"High",max:"Max",double:"Double",accept:"Accept",decline:"Decline",send:"Send",cube:"Cube",undo:"Undo",confirm:"Confirm",confirmTime:"Confirm time (s)",rematch:"Rematch",
    yourTurn:"Your turn",opponentTurn:"Opponent's turn",waiting:"Waiting for a second player…",select:"Select a checker to move",
    noMoves:"No legal move. Turn passed.",    youWin:"You win!",youLose:"You lose.",share:"Invite a friend with this room code:",
    copied:"Room code copied",copy:"Copy",invalid:"Illegal move",ai:"Computer",you:"You",opponent:"Opponent",room:"Room",globalSettings:"Global settings",gameSettings:"Game rules",gameRules:"Game rules",inGameSettings:"In-game settings",themeClassic:"Classic",themeOcean:"Ocean",themeForest:"Forest",themeDark:"Dark",themeGirly:"Girly"
  }
};
let lang = localStorage.getItem('lang') || ((tg?.initDataUnsafe?.user?.language_code || "").startsWith("fa") ? "fa" : "en");
let soundLevel = localStorage.getItem('soundLevel') || (localStorage.getItem('sound') === 'off' ? 'off' : 'medium');
let timeLimit = Math.min(300, Math.max(30, Number(localStorage.getItem('timeLimit')) || 120));
let rollTimeLimit = Math.min(60, Math.max(10, Number(localStorage.getItem('rollTimeLimit')) || 30));
let starterRule = localStorage.getItem('starterRule') === 'lower' ? 'lower' : 'higher';
let matchWins = Math.min(7, Math.max(1, Number(localStorage.getItem('matchWins')) || 1));
let theme = localStorage.getItem('theme') || 'classic';
let touchMove = localStorage.getItem('touchMove') === 'yes';
let highlightMoves = localStorage.getItem('highlightMoves') !== 'no';
let aiDifficulty = localStorage.getItem('aiDifficulty') || 'medium';
let gameStyle = Math.min(3, Math.max(1, Number(localStorage.getItem('gameStyle')) || 1));
let doublingCubeEnabled = localStorage.getItem('doublingCube') === 'yes';
let chatEnabled = localStorage.getItem('chat') !== 'no';
let notifyEnabled = localStorage.getItem('notify') !== 'no';
const SOUND_LEVELS = { off: { enabled: false, volume: 0 }, low: { enabled: true, volume: 0.25 }, medium: { enabled: true, volume: 0.5 }, high: { enabled: true, volume: 0.75 }, max: { enabled: true, volume: 1.0 } };
function applySoundLevel(level){ const l = SOUND_LEVELS[level] || SOUND_LEVELS.medium; soundEnabled = l.enabled; soundVolume = l.volume; }
let soundEnabled = true;
let soundVolume = 0.5;
applySoundLevel(soundLevel);
let confirmTimeLimit = Math.min(10, Math.max(0, Number(localStorage.getItem('confirmTimeLimit')) || 10));
const playerToken = localStorage.getItem('playerToken') || (() => { const v = (crypto?.randomUUID?.() || Math.random().toString(36).slice(2)); localStorage.setItem('playerToken', v); return v; })();
function updateSettingsDisabled(){
  const inGame = mode === "ai" || mode === "online";
  for (const id of ["starterRuleSel","timeLimitSel","rollTimeLimitSel","touchMoveSel","matchWinsSel","doublingSel","aiDifficultySel","confirmTimeLimitSel","gameStyleSel"]) {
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
    const duration = 0.62;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Rolling on wood: many small wooden taps tumbling over time.
    const tapCount = 14;
    for (let t = 0; t < tapCount; t++) {
      const start = Math.floor((t / tapCount) * bufferSize * 0.85 + Math.random() * (bufferSize * 0.12));
      const len = Math.floor(ctx.sampleRate * (0.006 + Math.random() * 0.012));
      const amp = 0.35 + Math.random() * 0.5;
      for (let j = 0; j < len && start + j < bufferSize; j++) {
        data[start + j] += (Math.random() * 2 - 1) * amp * Math.exp(-j / (ctx.sampleRate * 0.004));
      }
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass"; filter.frequency.value = 2200;
    const gain = ctx.createGain();
    gain.gain.value = 0.4 * soundVolume;
    src.connect(filter); filter.connect(gain); gain.connect(ctx.destination);
    src.start();
    // Soft wooden thuds accompanying the roll.
    for (let t = 0; t < 4; t++) {
      const thud = ctx.createOscillator();
      const thudGain = ctx.createGain();
      thud.type = "sine"; thud.frequency.value = 120 + Math.random() * 60;
      const ts = t * 0.14 + Math.random() * 0.05;
      thudGain.gain.setValueAtTime(0.18 * soundVolume, ts);
      thudGain.gain.exponentialRampToValueAtTime(0.001, ts + 0.09);
      thud.connect(thudGain); thudGain.connect(ctx.destination);
      thud.start(ts); thud.stop(ts + 0.1);
    }
    src.onended = () => ctx.close();
  } catch (e) {}
}
function playMoveSound() {
  if (!soundEnabled) return;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  try {
    const ctx = new AudioContext();
    const duration = 0.09;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.012));
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass"; filter.frequency.value = 1800;
    const gain = ctx.createGain();
    gain.gain.value = 0.55 * soundVolume;
    src.connect(filter); filter.connect(gain); gain.connect(ctx.destination);
    src.start();
    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = "sine"; thud.frequency.value = 160;
    thudGain.gain.setValueAtTime(0.4 * soundVolume, ctx.currentTime);
    thudGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
    thud.connect(thudGain); thudGain.connect(ctx.destination);
    thud.start(); thud.stop(ctx.currentTime + 0.06);
    src.onended = () => ctx.close();
  } catch (e) {}
}
let state = null, mode = null, myColor = 1, roomCode = null, roomState = null, selected = null;
let pendingState = null, pendingMoves = [], turnDice = [];
let previewState = null;
let previewMoves = [];
let rolling = false, animating = false, rolledByMe = false;
function cloneState(s){ return s ? { points:[...s.points], bar:{...s.bar}, off:{...s.off}, turn:s.turn, dice:[...s.dice] } : null; }
function dieFaceDots(n){
  const patterns = {1:[4],2:[0,8],3:[0,4,8],4:[0,2,6,8],5:[0,2,4,6,8],6:[0,2,3,5,6,8]};
  const set = new Set(patterns[n]||[]);
  let html = '<div class="dots">';
  for (let i = 0; i < 9; i++) html += `<span class="dot${set.has(i)?' on':''}"></span>`;
  html += '</div>';
  return html;
}
function dieCubeHTML(value, used, rolling){
  const faces = [{cls:'front',n:1},{cls:'back',n:6},{cls:'right',n:2},{cls:'left',n:5},{cls:'top',n:3},{cls:'bottom',n:4}];
  let cls = `die-3d show-${value}${used?' used':''}${rolling?' rolling':''}`;
  let html = `<div class="die die-wrap"><div class="${cls}">`;
  for (const f of faces) html += `<div class="face ${f.cls}">${dieFaceDots(f.n)}</div>`;
  html += '</div></div>';
  return html;
}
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
  let srcChecker = null;
  if (from === 'bar') {
    const stackSel = player === 1 ? '.bar-stack.top' : '.bar-stack.bottom';
    srcChecker = document.querySelector(stackSel + ' .checker:last-child');
  } else {
    srcChecker = srcEl?.querySelector('.stack .checker:last-child');
  }
  let dstEl = null;
  if (to === 'off') dstEl = document.getElementById('offBtn');
  else if (typeof to === 'number') dstEl = document.querySelector(`.point[data-point="${to}"]`);
  if(!srcEl || !dstEl) return;
  if (srcChecker) srcChecker.style.visibility = 'hidden';
  setTimeout(() => playMoveSound(), 205);
  const boardRect = board.getBoundingClientRect();
  const startRect = srcChecker ? srcChecker.getBoundingClientRect() : srcEl.getBoundingClientRect();
  const size = 24;
  // Destination slot: where the checker will sit after the move.
  let endCenterX, endCenterY;
  if (to === 'off') {
    const r = dstEl.getBoundingClientRect();
    endCenterX = r.left + r.width/2;
    endCenterY = r.top + r.height/2;
  } else {
    const stack = dstEl.querySelector('.stack');
    const lastChecker = stack?.querySelector('.checker:last-child');
    if (lastChecker) {
      const r = lastChecker.getBoundingClientRect();
      const isTop = !!dstEl.closest('.half.top');
      const step = (size - 3); // checker height minus overlap
      endCenterX = r.left + r.width/2;
      endCenterY = isTop ? (r.top + r.height/2 + step) : (r.top + r.height/2 - step);
    } else {
      const r = dstEl.getBoundingClientRect();
      endCenterX = r.left + r.width/2;
      endCenterY = r.top + r.height/2;
    }
  }
  const token = document.createElement('div');
  token.className = `move-token ${player === 1 ? 'white' : 'black'}`;
  token.style.width = size + 'px';
  token.style.height = size + 'px';
  token.style.left = (startRect.left - boardRect.left + startRect.width/2 - size/2) + 'px';
  token.style.top = (startRect.top - boardRect.top + startRect.height/2 - size/2) + 'px';
  board.appendChild(token);
  void token.offsetWidth;
  token.style.left = (endCenterX - boardRect.left - size/2) + 'px';
  token.style.top = (endCenterY - boardRect.top - size/2) + 'px';
  await sleep(250);
  token.remove();
}

function playIntroMusic() {
  if (!soundEnabled) return false;
  try {
    const audio = new Audio('intro.mp3');
    audio.volume = Math.max(0.05, Math.min(1, soundVolume));
    const p = audio.play();
    if (p && typeof p.then === 'function') {
      return p.then(() => true).catch(() => false);
    }
    return true;
  } catch (e) { return false; }
}
function playEndMusic(won) {
  if (!soundEnabled) return;
  try {
    const audio = new Audio(won ? 'win.mp3' : 'lose.mp3');
    audio.volume = Math.max(0.05, Math.min(1, soundVolume));
    const p = audio.play();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch (e) {}
}
function launchFireworks(){
  const container=document.createElement('div');
  container.className='fireworks';
  document.body.appendChild(container);
  const colors=['#f5d16e','#ff6b6b','#4ecdc4','#ffe66d','#a29bfe','#fd79a8'];
  for(let b=0;b<3;b++){
    setTimeout(()=>{
      const cx=Math.random()*window.innerWidth;
      const cy=Math.random()*window.innerHeight*0.6+40;
      for(let i=0;i<24;i++){
        const p=document.createElement('div');
        p.className='firework';
        p.style.left=cx+'px';
        p.style.top=cy+'px';
        p.style.background=colors[Math.floor(Math.random()*colors.length)];
        const ang=Math.random()*Math.PI*2;
        const dist=60+Math.random()*80;
        p.style.setProperty('--dx',Math.cos(ang)*dist+'px');
        p.style.setProperty('--dy',Math.sin(ang)*dist+'px');
        container.appendChild(p);
      }
    },b*350);
  }
  setTimeout(()=>container.remove(),2200);
}
function t(key){ return translations[lang][key] || key; }
function formatRules(s){
  const yesNo = (v) => (v ? t('yes') : t('no'));
  const lines = [];
  lines.push(`${t('rollTimeLimit')}: ${s.rollTimeLimit ?? s.settings?.rollTimeLimit}`);
  lines.push(`${t('timeLimit')}: ${s.timeLimit ?? s.settings?.timeLimit}`);
  const tm = s.touchMove ?? s.settings?.touchMove;
  lines.push(`${t('touchMove')}: ${yesNo(tm)}`);
  const sr = s.starterRule ?? s?.settings?.starterRule;
  lines.push(`${t('starterRule')}: ${sr === 'lower' ? t('lower') : t('higher')}`);
  lines.push(`${t('matchWins')}: ${s.matchTarget ?? s.settings?.matchTarget}`);
  const dc = s.doublingCube ?? s.settings?.doublingCube;
  lines.push(`${t('doubling')}: ${yesNo(dc)}`);
  const gs = s.gameStyle ?? s.settings?.gameStyle;
  const gsLabel = gs == 1 ? t('gameStyle1') : gs == 2 ? t('gameStyle2') : t('gameStyle3');
  lines.push(`${t('gameStyle')}: ${gsLabel}`);
  return lines.join('\n');
}
function setLanguage(next) {
  lang = next; document.documentElement.lang = lang; document.documentElement.dir = lang === "fa" ? "rtl" : "ltr";
  document.querySelectorAll("[data-i18n]").forEach(el => el.textContent = t(el.dataset.i18n));
  $("subtitle").textContent = t("subtitle");
  const brand = $("brandText"); if (brand) brand.textContent = lang === "fa" ? "تختــــه نــــرد" : "BACKGAMMON";
  if($("langSel")) $("langSel").value = lang;
  const roomInput = $("roomInput"); if (roomInput) roomInput.placeholder = lang === "fa" ? "کد اتاق" : "Room code";
  render();
}
function toast(msg) { const el=$("toast"); el.textContent=msg; el.classList.remove("hidden"); setTimeout(()=>el.classList.add("hidden"),2200); }
function showGameResult(won){
  const el=$("gameResult"); if(!el) return;
  const rollBtnEl=$("rollBtn"); if(rollBtnEl) rollBtnEl.classList.add("hidden");
  const confirmBtnEl=$("confirmBtn"); if(confirmBtnEl) confirmBtnEl.classList.add("hidden");
  const diceEl=$("dice"); if(diceEl) diceEl.classList.add("hidden");
  const diceOverlay=document.querySelector('.dice-overlay'); if(diceOverlay) diceOverlay.classList.add("hidden");
  el.classList.remove("hidden","win","lose","left","right");
  el.textContent = won ? t("youWin") : t("youLose");
  el.classList.add(won?"win":"lose");
  playEndMusic(won);
  if (won) launchFireworks();
  const offBtnEl=$("offBtn"); if(offBtnEl) offBtnEl.classList.add("hidden");
  const undoBtnEl=$("undoBtn"); if(undoBtnEl) undoBtnEl.classList.add("hidden");
  // restart animation
  el.style.animation='none'; void el.offsetWidth; el.style.animation='';
  roomCode = null;
  localStorage.removeItem('lastRoomCode');
  const ri=$("roomInput"); if(ri) ri.value="";
  const rb=$("rematchBtn"); if(rb) rb.classList.remove("hidden");
  try { render(); } catch (e) {}
}
function showGame(){ tryIntro(); $("home").classList.add("hidden"); $("game").classList.remove("hidden"); const appEl = document.querySelector('.app'); if (appEl) appEl.classList.add('in-game'); if($("settingsToggle")) $("settingsToggle").style.display=""; const gr=$("gameResult"); if(gr){ gr.classList.add("hidden"); gr.classList.remove("win","lose","left","right"); } const offBtnEl=$("offBtn"); if(offBtnEl) offBtnEl.classList.remove("hidden"); const undoBtnEl=$("undoBtn"); if(undoBtnEl) undoBtnEl.classList.remove("hidden"); const rb=$("rematchBtn"); if(rb) rb.classList.add("hidden"); updateSettingsDisabled(); }
function showHome(){ $("game").classList.add("hidden"); $("home").classList.remove("hidden"); const appEl = document.querySelector('.app'); if (appEl) appEl.classList.remove('in-game'); if($("settingsToggle")) $("settingsToggle").style.display=""; const panel=$("settingsPanel"); if(panel) panel.classList.add("hidden"); const home=$("home"); if(home) home.classList.remove("settings-mode"); const gr=$("gameResult"); if(gr){ gr.classList.add("hidden"); gr.classList.remove("win","lose","left","right"); } const rb=$("rematchBtn"); if(rb) rb.classList.add("hidden"); const tog=$("settingsToggle"); if(tog) tog.textContent="⚙"; mode=null; state=null; roomCode=null; roomState=null; selected=null; const rs=$("roomShare"); if(rs) rs.classList.add("hidden"); const ri=$("roomInput"); if(ri) ri.value=""; pendingState=null; pendingMoves=[]; turnDice=[]; awaitingTurn=false; deadline=null; openingInfo=null; gameFinished=false; gameOverShown=false; previewState=null; previewMoves=[]; pendingOfferCode=null; pendingRulesCode=null; myAccepted=false; chatRoomCode=null; const chatBox=$("chatMessages"); if(chatBox) chatBox.innerHTML=""; cancelConfirm(); updateSettingsDisabled(); }

async function startAi(){
  mode="ai"; myColor=1; state=createInitialState(); state.gameStyle=gameStyle; deadline=null; openingInfo={white:null,black:null}; gameOverShown=false; gameFinished=false; previewState=null; previewMoves=[]; pendingState=null; pendingMoves=[]; selected=null; turnDice=[]; awaitingTurn=false;
  matchTarget = matchWins; matchScore = { me:0, opp:0 };
  state.turn=0; state.dice=[]; turnDice=[];
  roomCode=null; roomState=null; const rs=$("roomShare"); if(rs) rs.classList.add("hidden"); showGame(); $("roomLabel").textContent=t("ai"); $("whiteName").textContent=t("you"); $("blackName").textContent=t("ai");
  render();
}
function startOnline(){ mode="online"; socket?.emit("createRoom",{ timeLimit, rollTimeLimit, touchMove, starterRule, matchWins, doublingCube: doublingCubeEnabled, gameStyle, token: playerToken }); }
function joinOnline(){ mode="online"; const code = $("roomInput").value; socket?.emit("joinRoom",{ code, token: playerToken }); const ri=$("roomInput"); if(ri) ri.value=""; }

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
function currentGameStyle(){ return mode==="online" ? (Number(roomState?.gameStyle ?? roomState?.settings?.gameStyle) || gameStyle) : gameStyle; }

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
  $("rollBtn").disabled = gameFinished || rolling || pendingMoves.length > 0 || (mode==="online"
    ? (roomState?.status!=="playing" || s.dice.length>0 || (!myTurn() && !onlineOpening))
    : (!aiOpening && (s.turn!==myColor || s.dice.length>0)));
  const rollBtnEl = $("rollBtn");
  if (rollBtnEl) rollBtnEl.classList.toggle("hidden", rollBtnEl.disabled);
  const diceEl = $("dice");
  if (diceEl) diceEl.classList.toggle("hidden", gameFinished);
  const diceOverlay = document.querySelector('.dice-overlay');
  if (diceOverlay) diceOverlay.classList.toggle("hidden", gameFinished);
  const turnsForBtns = legalTurns(s, s.turn, currentGameStyle());
  const canAct = myTurn() && !gameFinished && !animating && !rolling;
  $("offBtn").disabled = !canAct || selected === null || !turnsForBtns.some(seq => seq[0]?.from === selected && seq[seq.length - 1]?.to === "off");
  const offBtnEl2 = $("offBtn"); if (offBtnEl2) offBtnEl2.classList.toggle("hidden", offBtnEl2.disabled);
  const undoBtnEl = $("undoBtn");
  if (undoBtnEl) undoBtnEl.disabled = !canAct || pendingMoves.length === 0 || animating || rolling;
  const confirmBtnEl = $("confirmBtn");
  if (confirmBtnEl) confirmBtnEl.disabled = !canAct || pendingMoves.length === 0 || animating || rolling;
  if (confirmBtnEl) confirmBtnEl.classList.toggle("hidden", !(pendingMoves.length > 0 && isTurnComplete(pendingState)));

  const initialDice = turnDice.length ? turnDice : (s.dice.length ? s.dice : []);
  const remainingDice = [...s.dice];
  $("dice").className = "dice-pair";
  $("dice").innerHTML = rolling
    ? dieCubeHTML(1, false, true) + dieCubeHTML(1, false, true)
    : (initialDice.length
      ? initialDice.map(d => {
          const idx = remainingDice.indexOf(d);
          if (idx >= 0) { remainingDice.splice(idx, 1); return dieCubeHTML(d, false); }
          return dieCubeHTML(d, true);
        }).join("")
      : ``);
  const cubeLabel = $("cubeLabel");
  if (cubeLabel) {
    const cubeEnabled = mode === "online" ? !!roomState?.doublingCube : doublingCubeEnabled;
    cubeLabel.classList.toggle("hidden", !cubeEnabled);
    if (cubeEnabled) {
      if (mode === "online" && roomState) cubeLabel.textContent = `${t("cube")} ${roomState.cubeValue || 1}`;
      else cubeLabel.textContent = `${t("cube")} 1`;
    }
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
  renderBar(s);
  const boardEl = $("board");
  if (boardEl) boardEl.classList.toggle("preview", !!previewState && mode === "online");
  const frameEl = document.querySelector('.wood-frame');
  if (frameEl) frameEl.classList.toggle("dimmed", !!gameFinished);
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
    if(selected===index && i===Math.min(count,5)-1)c.classList.add("selected");
    if(i===Math.min(count,5)-1)c.classList.add("toppiece");
    stack.append(c);
  }
  if(count>5){const label=document.createElement("span");label.className="count";label.textContent=count;stack.append(label);}
  if (previewMoves.length && previewState) {
    const moverColor = previewState.turn;
    const colorClass = moverColor > 0 ? 'white' : 'black';
    let fromCount=0,toCount=0;
    for (const m of previewMoves) { if (m.from === index) fromCount++; if (m.to === index) toCount++; }
    for (let i=0;i<fromCount;i++){ const g=document.createElement('div'); g.className=`checker ${colorClass} ghost`; stack.append(g); }
    for (let i=0;i<toCount;i++){ const g=document.createElement('div'); g.className=`checker ${colorClass} ghost`; stack.append(g); }
  }
  if(half==="top"){el.append(tri,stack);}else{el.append(stack,tri);}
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
  if (!top.dataset.bound) {
    const bind = (container) => {
      container.addEventListener('click', (e) => {
        const pts = [...container.querySelectorAll('.point')];
        if (!pts.length) return;
        let best = null, bestDist = Infinity;
        for (const p of pts) {
          const r = p.getBoundingClientRect();
          const cx = r.left + r.width/2, cy = r.top + r.height/2;
          const d = Math.hypot(e.clientX - cx, e.clientY - cy);
          if (d < bestDist) { bestDist = d; best = p; }
        }
        if (best) onPoint(Number(best.dataset.point));
      });
    };
    bind(top); bind(bottom);
    top.dataset.bound = '1'; bottom.dataset.bound = '1';
  }
  if (highlightMoves && myTurn() && !gameFinished) {
    const turns = s.dice.length ? legalTurns(s,s.turn,currentGameStyle()) : [];
    if (selected === null) {
      const possible = new Set(turns.flatMap(seq => seq.length ? [seq[0].from] : []).filter(x => typeof x === "number"));
      document.querySelectorAll(".point").forEach(el => {
        const i = Number(el.dataset.point);
        if (possible.has(i)) el.classList.add("target");
      });
    } else {
      const dests = new Set();
      for (const seq of turns) {
        if (seq[0]?.from !== selected) continue;
        let pos = selected;
        for (let i = 0; i < seq.length; i++) {
          if (seq[i].from !== pos) break;
          if (typeof seq[i].to === "number") { dests.add(seq[i].to); pos = seq[i].to; }
          else break;
        }
      }
      document.querySelectorAll(".point").forEach(el => {
        const i = Number(el.dataset.point);
        if (dests.has(i)) el.classList.add("move-target");
      });
    }
  }
}
function renderBar(s){
  const barEl = document.querySelector('.bar');
  if(!barEl) return;
  // remove previous stacks
  barEl.querySelectorAll('.bar-stack').forEach(e=>e.remove());
  const colorFor = (v) => v>0 ? 'white' : 'black';
  const stacks = [
    { color: 1, count: s.bar["1"], top: true },
    { color: -1, count: s.bar["-1"], top: false }
  ];
  for (const st of stacks) {
    let ghostFrom=0, ghostTo=0;
    if (previewMoves.length && previewState && st.color === previewState.turn) {
      for (const m of previewMoves) { if (m.from === 'bar') ghostFrom++; if (m.to === 'bar') ghostTo++; }
    }
    if (!st.count && !ghostFrom && !ghostTo) continue;
    const stack = document.createElement('div');
    stack.className = 'bar-stack ' + (st.top ? 'top' : 'bottom');
    const possibleFromBar = !gameFinished && legalTurns(s, s.turn, currentGameStyle()).some(seq => seq[0]?.from === 'bar') && s.turn === st.color;
    if (possibleFromBar && selected === null) stack.classList.add('target');
    if (selected === 'bar' && s.turn === st.color) stack.classList.add('selected-stack');
    const n = Math.min(st.count, 5);
    for (let i = 0; i < n; i++) {
      const c = document.createElement('div');
      c.className = `checker ${st.color>0?'white':'black'}`;
      if (selected === 'bar' && s.turn === st.color && i === n-1) c.classList.add('selected');
      if (i === n-1) c.classList.add('toppiece');
      stack.append(c);
    }
    if (st.count > 5) { const label = document.createElement('span'); label.className='count'; label.textContent = st.count; stack.append(label); }
    else if (st.count > 1) { const label = document.createElement('span'); label.className='count bar-num'; label.textContent = st.count; stack.append(label); }
    if (previewMoves.length && previewState) {
      const moverColor = previewState.turn;
      const colorClass = moverColor > 0 ? 'white' : 'black';
      if (st.color === moverColor) {
        let fromCount=0,toCount=0;
        for (const m of previewMoves) { if (m.from === 'bar') fromCount++; if (m.to === 'bar') toCount++; }
        for (let i=0;i<fromCount;i++){ const g=document.createElement('div'); g.className=`checker ${colorClass} ghost`; stack.append(g); }
        for (let i=0;i<toCount;i++){ const g=document.createElement('div'); g.className=`checker ${colorClass} ghost`; stack.append(g); }
      }
    }
    stack.addEventListener('click', (e) => { e.stopPropagation(); onBarClick(); });
    barEl.append(stack);
  }
}
function onBarClick(){
  const s=activeState(); if(!s || !myTurn() || !s.dice.length || animating || rolling)return;
  if(touchMoveEnabled() && selected !== null) return;
  if(legalTurns(s,s.turn,currentGameStyle()).some(seq=>seq[0]?.from==="bar")){ selected="bar"; render(); }
}
async function onPoint(index){
  const s=activeState(); if(gameFinished || !s || !myTurn() || !s.dice.length || animating || rolling)return;
  const turns=legalTurns(s,s.turn,currentGameStyle());
  if(selected===null){
    const fromChoices=new Set(turns.map(seq=>seq[0]?.from));
    if(fromChoices.has(index)){selected=index;render();}
    return;
  }
  // Single-die move first.
  let movesToApply = null;
  let candidate = turns.find(seq => seq[0]?.from === selected && seq[0]?.to === index);
  if (candidate) movesToApply = [candidate[0]];
  else {
    // Sum of consecutive dice for the same checker.
    const seq = turns.find(sq => {
      if (sq[0]?.from !== selected) return false;
      let pos = selected;
      for (let i = 0; i < sq.length; i++) {
        if (sq[i].from !== pos) break;
        pos = sq[i].to;
        if (pos === index) return true;
        if (typeof pos !== "number") break;
      }
      return false;
    });
    if (seq) {
      const prefix = [];
      let pos = selected;
      for (let i = 0; i < seq.length; i++) {
        if (seq[i].from !== pos) break;
        prefix.push(seq[i]);
        pos = seq[i].to;
        if (pos === index) break;
        if (typeof pos !== "number") break;
      }
      movesToApply = prefix;
    }
  }
  // Adjacent-destination snapping (single die or sum).
  if (!movesToApply) {
    const allDests = new Set();
    for (const seq of turns) {
      if (seq[0]?.from !== selected) continue;
      let pos = selected;
      for (let i = 0; i < seq.length; i++) {
        if (seq[i].from !== pos) break;
        if (typeof seq[i].to === "number") { allDests.add(seq[i].to); pos = seq[i].to; }
        else break;
      }
    }
    const near = [...allDests].find(d => Math.abs(d - index) === 1);
    if (near !== undefined) {
      const seq = turns.find(sq => {
        if (sq[0]?.from !== selected) return false;
        let pos = selected;
        for (let i = 0; i < sq.length; i++) {
          if (sq[i].from !== pos) break;
          pos = sq[i].to;
          if (pos === near) return true;
          if (typeof pos !== "number") break;
        }
        return false;
      });
      if (seq) {
        const prefix = [];
        let pos = selected;
        for (let i = 0; i < seq.length; i++) {
          if (seq[i].from !== pos) break;
          prefix.push(seq[i]);
          pos = seq[i].to;
          if (pos === near) break;
          if (typeof pos !== "number") break;
        }
        movesToApply = prefix;
      }
    }
  }
  if (movesToApply && movesToApply.length) {
    let st = s;
    for (const move of movesToApply) {
      animating = true;
      await animateMove(move.from, move.to, s.turn);
      animating = false;
      st = applyMove(st, move, s.turn);
      pendingMoves.push(move);
    }
    pendingState = st;
    selected = null;
    render();
    if (mode === "online") socket?.emit("movePreview", pendingMoves.length ? { state: pendingState, moves: pendingMoves } : null);
    if (isTurnComplete(pendingState)) scheduleConfirm(); else cancelConfirm();
    return;
  }
  if (index === selected) { selected = null; render(); return; }
  const selectedHasMove = turns.some(seq => seq[0]?.from === selected);
  if (touchMoveEnabled() && selected !== null && selectedHasMove) { render(); return; }
  if(turns.some(seq=>seq[0]?.from===index)){selected=index;render();}else{render();}
}
async function replayHistory(){
  const hist = (mode === "online" ? roomState?.history : null);
  if (!hist || !hist.length) { toast(lang === "fa" ? "تاریخچه‌ای نیست" : "No history"); return; }
  const savedState = cloneState(state);
  const savedFinished = gameFinished;
  gameFinished = false;
  state = createInitialState();
  state.gameStyle = gameStyle;
  render();
  await sleep(300);
  for (const turn of hist) {
    const player = turn.turn;
    for (const move of (turn.moves || [])) {
      animating = true;
      await animateMove(move.from, move.to, player);
      animating = false;
      state = applyMove(state, move, player);
      render();
      await sleep(150);
    }
    state.turn = -player;
    state.dice = [];
    render();
    await sleep(250);
  }
  state = savedState || state;
  gameFinished = savedFinished;
  render();
}
function startNextGame(winnerColor){
  const gr=$("gameResult"); if(gr){ gr.classList.add("hidden"); gr.classList.remove("win","lose","left","right"); }
  state = createInitialState();
  state.gameStyle = gameStyle;
  state.turn = winnerColor;
  state.dice = []; turnDice = []; pendingState = null; pendingMoves = []; selected = null; deadline = null; openingInfo = null;
  render();
  if (state.turn !== myColor) setTimeout(aiMove, 700); else startRollTimer();
}
async function endTurn(){
  cancelConfirm();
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
        showGameResult(winner===myColor);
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
    rolling=true; render(); await sleep(350); rolling=false; render();
  }
  const turn=chooseAiTurn(state, aiDifficulty, currentGameStyle());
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
  },350);
}
function rollLocal(){
  if(!state || state.turn!==myColor || state.dice.length || rolling || animating)return;
  openingInfo=null; clearTurnTimer(); cancelConfirm();
  state.dice=rollDice(); turnDice=[...state.dice]; pendingState=cloneState(state); pendingMoves=[]; selected=null; playRollSound();
  rolling=true; render();
  setTimeout(()=>{
    rolling=false; render();
    if(!legalTurns(pendingState,pendingState.turn,currentGameStyle()).length){ pendingState.dice=[]; pendingState.turn=-pendingState.turn; state.dice=[]; state.turn=-state.turn; pendingState=null; pendingMoves=[]; turnDice=[]; awaitingTurn=false; render(); setTimeout(aiMove,500); if(state.turn===myColor) startRollTimer(); }
    else if(state.turn===myColor) startMoveTimer();
  },350);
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
const acceptRulesBtn = $("acceptRulesBtn");
if (acceptRulesBtn) acceptRulesBtn.onclick = () => {
  if (pendingOfferCode) {
    if (!pendingOfferCode) return;
    socket?.emit("acceptJoin", { code: pendingOfferCode, token: playerToken });
    pendingOfferCode = null;
    const box = $("rulesModal"); if (box) box.classList.add("hidden");
    return;
  }
  const code = pendingRulesCode || roomCode;
  if (!code) return;
  socket?.emit("acceptRules", { code });
  pendingRulesCode = null;
  myAccepted = true;
  const box = $("rulesModal"); if (box) box.classList.add("hidden");
};
const declineRulesBtn = $("declineRulesBtn");
if (declineRulesBtn) declineRulesBtn.onclick = () => {
  if (pendingOfferCode) {
    socket?.emit("rejectJoin", { code: pendingOfferCode });
    pendingOfferCode = null;
    const box = $("rulesModal"); if (box) box.classList.add("hidden");
    toast(lang === "fa" ? "دعوت رد شد" : "Invitation declined");
    return;
  }
  const code = pendingRulesCode || roomCode;
  if (!code) return;
  socket?.emit("leaveGame");
  pendingRulesCode = null;
  const box = $("rulesModal"); if (box) box.classList.add("hidden");
  toast(lang === "fa" ? "دعوت رد شد" : "Invitation declined");
};
$("rollBtn").onclick=()=>{
  if(rolling || animating) return;
  if(mode==="ai"){
    if(openingPending()) rollOpeningLocal();
    else if(state.turn===myColor) rollLocal();
  } else { rolling=true; rolledByMe=true; playRollSound(); render(); socket?.emit("roll"); setTimeout(()=>{ if(rolling){ rolling=false; render(); } rolledByMe=false; },3000); }
};
const doubleBtnEl = $("doubleBtn");
if (doubleBtnEl) doubleBtnEl.onclick = () => socket?.emit("doubleOffer");
const acceptDoubleBtnEl = $("acceptDoubleBtn");
if (acceptDoubleBtnEl) acceptDoubleBtnEl.onclick = () => socket?.emit("doubleResponse", true);
const declineDoubleBtnEl = $("declineDoubleBtn");
if (declineDoubleBtnEl) declineDoubleBtnEl.onclick = () => socket?.emit("doubleResponse", false);
const chatSendBtn = $("chatSend");
const sendChat = () => {
  const input = $("chatInput");
  if (!input) return;
  const text = input.value.trim();
  if (!text) return;
  socket?.emit("chat", text);
  input.value = "";
};
if (chatSendBtn) chatSendBtn.onclick = sendChat;
const chatInputEl = $("chatInput");
if (chatInputEl) chatInputEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); sendChat(); } });
const rematchBtnEl = $("rematchBtn");
if (rematchBtnEl) rematchBtnEl.onclick = () => {
  if (mode === "ai") {
    const gr = $("gameResult"); if (gr) { gr.classList.add("hidden"); gr.classList.remove("win","lose","left","right"); }
    rematchBtnEl.classList.add("hidden"); rematchBtnEl.disabled = false; rematchBtnEl.textContent = t("rematch");
    startAi();
    return;
  }
  rematchBtnEl.disabled = true; rematchBtnEl.textContent = lang === "fa" ? "در انتظار حریف…" : "Waiting for opponent…"; socket?.emit("rematch");
};
const historyBtnEl = $("historyBtn");
if (historyBtnEl) historyBtnEl.onclick = () => { replayHistory(); };
$("homeBtn").onclick=()=>{
  if(mode && !gameFinished && !confirm(lang==="fa" ? "از بازی خارج می‌شوید؟" : "Exit the game?")) return;
  if(mode==="online" && !gameFinished) socket?.emit("leaveGame");
  localStorage.removeItem('lastRoomCode');
  showHome();
};
$("offBtn").onclick=async()=>{
  const s=activeState(); if(!s || selected===null || !myTurn() || animating || rolling)return;
  const candidate = legalTurns(s,s.turn,currentGameStyle()).find(seq => seq[0]?.from === selected && seq[0]?.to === "off");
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
    if (mode === "online") socket?.emit("movePreview", pendingMoves.length ? { state: pendingState, moves: pendingMoves } : null);
    if (isTurnComplete(pendingState)) scheduleConfirm(); else cancelConfirm();
  } else toast(t("invalid"));
};
$("undoBtn").onclick = () => {
  if (!pendingMoves.length || animating || rolling || !myTurn()) return;
  pendingMoves.pop();
  if (pendingMoves.length === 0) { pendingState = null; cancelConfirm(); }
  else {
    let st = cloneState(state);
    for (const m of pendingMoves) st = applyMove(st, m, state.turn);
    pendingState = st;
    if (isTurnComplete(pendingState)) scheduleConfirm(); else cancelConfirm();
  }
  selected = null;
  render();
  if (mode === "online") socket?.emit("movePreview", pendingMoves.length ? { state: pendingState, moves: pendingMoves } : null);
};
$("confirmBtn").onclick = async () => {
  if (!pendingMoves.length || animating || rolling || !myTurn()) return;
  cancelConfirm();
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
let pendingRulesCode = null;
let chatRoomCode = null;
let myAccepted = false;
let awaitingTurn = false;
let attemptingLastRoom = false;
let confirmTimer = null;
let confirmCountdownInterval = null;
function updateConfirmBtnLabel(){ const btn = $("confirmBtn"); if (!btn) return; btn.textContent = t("confirm"); }
function isTurnComplete(st){ if(!st) return false; if(st.dice && st.dice.length) return legalTurns(st, st.turn, st.gameStyle || currentGameStyle()).length === 0; return true; }
function scheduleConfirm(){
  if (confirmTimer) clearTimeout(confirmTimer);
  if (confirmCountdownInterval) clearInterval(confirmCountdownInterval);
  if (confirmTimeLimit <= 0) { updateConfirmBtnLabel(); return; }
  const started = Date.now();
  const tick = () => {
    const btn = $("confirmBtn");
    if (!btn) return;
    const remaining = Math.max(0, Math.ceil((confirmTimeLimit * 1000 - (Date.now() - started)) / 1000));
    btn.textContent = `${t("confirm")} (${remaining})`;
  };
  tick();
  confirmCountdownInterval = setInterval(tick, 250);
  confirmTimer = setTimeout(() => {
    confirmTimer = null;
    if (confirmCountdownInterval) { clearInterval(confirmCountdownInterval); confirmCountdownInterval = null; }
    updateConfirmBtnLabel();
    if (!pendingMoves.length || !myTurn() || animating || rolling || gameFinished) return;
    endTurn();
  }, confirmTimeLimit * 1000);
}
function cancelConfirm(){
  if (confirmTimer) { clearTimeout(confirmTimer); confirmTimer = null; }
  if (confirmCountdownInterval) { clearInterval(confirmCountdownInterval); confirmCountdownInterval = null; }
  updateConfirmBtnLabel();
}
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
  socket.on("connect", () => {
    if (pendingJoinCode && !roomState) attemptJoin();
    else if (roomState?.code) socket.emit("joinRoom", { code: roomState.code, token: playerToken });
  });
  socket.on("disconnect", () => { toast(lang === "fa" ? "اتصال قطع شد" : "Connection lost"); });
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
    if (copyBtn) copyBtn.onclick=()=>navigator.clipboard?.writeText(code).then(()=>toast(t("copied")));
    const sendBtn = $("sendCode");
    if (sendBtn) sendBtn.onclick=()=>{
      const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(link)}`;
      if (tg?.openTelegramLink) tg.openTelegramLink(shareUrl); else window.open(shareUrl, "_blank");
    };
  });
  socket.on("roomState",room=>{
    pendingJoinCode = null;
    attemptingLastRoom = false;
    if (chatRoomCode !== room.code) { chatRoomCode = room.code; const cb=$("chatMessages"); if (cb) cb.innerHTML=""; }
    previewState = null;
    gameOverShown = false;
    if (room.status === "finished") gameFinished = true;
    if (room.status === "playing") gameFinished = false;
    awaitingTurn = false;
    const jo = $("joinOffer"); if (jo) jo.classList.add("hidden");
    const rm = $("rulesModal");
    const isCreator = room.players?.[0]?.id === socket.id;
    if (rm) rm.classList.add("hidden");
    if (room.status === "playing" || room.status === "finished") { myAccepted = true; if (room.status === "playing") { gameFinished = false; const gr=$("gameResult"); if(gr) gr.classList.add("hidden"); const rb=$("rematchBtn"); if(rb) rb.classList.add("hidden"); const offBtnEl=$("offBtn"); if(offBtnEl) offBtnEl.classList.remove("hidden"); const undoBtnEl=$("undoBtn"); if(undoBtnEl) undoBtnEl.classList.remove("hidden"); } }
    else if (room.status === "waiting" && isCreator && !room.players?.[0]?.accepted) {
      pendingRulesCode = room.code;
      const rt = $("rulesText");
      const declineBtn = $("declineRulesBtn");
      if (declineBtn) declineBtn.classList.remove("hidden");
      if (rt) {
        const head = `${t("room")} ${room.code}`;
        rt.textContent = head + "\n" + formatRules(room);
      }
      if (rm) rm.classList.remove("hidden");
    }
    const hadDice = roomState?.state?.dice?.length;
    const prevTurn = roomState?.state?.turn;
    roomState=room; state=room.state; if(state) state.gameStyle = Number(room.gameStyle ?? room.settings?.gameStyle) || gameStyle; roomState.gameStyle = Number(room.gameStyle ?? room.settings?.gameStyle) || gameStyle; myColor=room.players.findIndex(p=>p?.id===socket.id)===0?1:-1; cancelConfirm();
    if (notifyEnabled && room.status === "playing" && room.state.turn === myColor && prevTurn !== myColor) {
      if (soundEnabled) playRollSound();
      try { tg?.HapticFeedback?.impactOccurred?.("medium"); } catch (e) {}
    }
    if(!hadDice && room.state.dice?.length){
      turnDice=[...room.state.dice]; openingInfo=room.opening;
      if (rolledByMe) { rolledByMe = false; } else { playRollSound(); }
      if(room.state.turn===myColor){ pendingState=cloneState(room.state); pendingMoves=[]; selected=null; }
      rolling=true; render();
      setTimeout(()=>{ rolling=false; render(); },350);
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
    const jo = $("joinOffer"); if (jo) jo.classList.add("hidden");
    const box = $("rulesModal");
    const text = $("rulesText");
    const declineBtn = $("declineRulesBtn");
    if (declineBtn) declineBtn.classList.remove("hidden");
    if (box) box.classList.remove("hidden");
    if (text) {
      const s = data?.settings || {};
      const head = `${lang === "fa" ? "دعوت از" : "Invite from"}: ${data?.creator || ""} (${t('room')} ${data?.code || ""})`;
      text.textContent = head + "\n" + formatRules(s);
    }
  });
  socket.on("inviteRejected", () => { toast(lang === "fa" ? "دعوت شده رد کرد" : "Invitee declined"); });
  socket.on("rematchOffered", () => { toast(lang === "fa" ? "حریف درخواست بازی دوباره داد" : "Opponent requested a rematch"); });
  socket.on("rematchStarted", () => {
    gameFinished = false;
    const gr = $("gameResult"); if (gr) gr.classList.add("hidden");
    const rb = $("rematchBtn"); if (rb) { rb.classList.add("hidden"); rb.disabled = false; rb.textContent = t("rematch"); }
    const offBtnEl=$("offBtn"); if(offBtnEl) offBtnEl.classList.remove("hidden");
    const undoBtnEl=$("undoBtn"); if(undoBtnEl) undoBtnEl.classList.remove("hidden");
    pendingMoves = []; pendingState = null; selected = null; turnDice = [];
    render();
  });
  socket.on("roomCancelled", () => { pendingOfferCode=null; pendingRulesCode=null; toast(lang === "fa" ? "بازی بدون برنده تمام شد" : "Game ended without a winner"); showHome(); });
  socket.on("gameOver",winner=>{ gameFinished=true; deadline=null; localStorage.removeItem('lastRoomCode'); toast(winner===myColor?t("youWin"):t("youLose")); if($("status")) $("status").textContent = winner===myColor?t("youWin"):t("youLose"); showGameResult(winner===myColor); render(); });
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
    if (!st) { previewState = null; previewMoves = []; render(); return; }
    previewState = st.state || st;
    previewMoves = Array.isArray(st.moves) ? st.moves : [];
    render();
  });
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
    settingsToggle.textContent = open ? "✓" : "⚙";
  };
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
  rollTimeLimitSel.onchange = () => { rollTimeLimit = Math.min(60, Math.max(10, Number(rollTimeLimitSel.value)||30)); localStorage.setItem('rollTimeLimit', String(rollTimeLimit)); };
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
  soundSel.value = soundLevel;
  soundSel.onchange = () => { soundLevel = soundSel.value; localStorage.setItem('soundLevel', soundLevel); applySoundLevel(soundLevel); localStorage.setItem('sound', soundEnabled ? 'on' : 'off'); if (soundEnabled) playRollSound(); render(); };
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
const gameStyleSel = $("gameStyleSel");
if (gameStyleSel) { gameStyleSel.value = String(gameStyle); gameStyleSel.onchange = () => { gameStyle = Math.min(3, Math.max(1, Number(gameStyleSel.value)||1)); localStorage.setItem('gameStyle', String(gameStyle)); };
}
const chatSel = $("chatSel");
if (chatSel) { chatSel.value = chatEnabled ? "yes" : "no"; chatSel.onchange = () => { chatEnabled = chatSel.value === "yes"; localStorage.setItem('chat', chatEnabled ? "yes" : "no"); render(); };
}
const notifySel = $("notifySel");
if (notifySel) { notifySel.value = notifyEnabled ? "yes" : "no"; notifySel.onchange = () => { notifyEnabled = notifySel.value === "yes"; localStorage.setItem('notify', notifyEnabled ? "yes" : "no"); };
}
const confirmTimeLimitSel = $("confirmTimeLimitSel");
if (confirmTimeLimitSel) {
  confirmTimeLimitSel.value = String(confirmTimeLimit);
  confirmTimeLimitSel.onchange = () => { confirmTimeLimit = Math.min(10, Math.max(0, Number(confirmTimeLimitSel.value)||0)); localStorage.setItem('confirmTimeLimit', String(confirmTimeLimit)); };
}
setInterval(() => {
  const dl = mode === "online" ? roomState?.deadline : deadline;
  const timerEl = $("timer");
  if (timerEl) timerEl.textContent = dl ? fmtTime(dl - Date.now()) : "";
  if (dl && Date.now() >= dl && !gameOverShown) {
    // If all moves are complete, auto-confirm instead of forfeiting.
    if (pendingMoves.length > 0 && isTurnComplete(pendingState)) {
      if (mode === "ai" && state && state.turn === myColor) {
        deadline = null; endTurn();
      } else if (mode === "online" && roomState?.status === "playing" && roomState?.state?.turn === myColor && !awaitingTurn) {
        awaitingTurn = true; socket?.emit("playTurn", pendingMoves);
      }
      return;
    }
    if (mode === "ai" && state && state.turn === myColor) {
      gameOverShown = true; gameFinished = true; deadline = null;
      toast(t("youLose"));
      showGameResult(false);
    } else if (mode === "online" && roomState?.status === "playing" && roomState?.state?.turn === myColor && !awaitingTurn) {
      gameOverShown = true; socket?.emit("forfeit");
    }
  }
}, 250);
setLanguage(lang);
applyTheme();
let introPlayed = false;
function tryIntro(){ if (introPlayed) return; const r = playIntroMusic(); if (r && typeof r.then === 'function') { r.then(ok => { if (ok) introPlayed = true; }); } else if (r) { introPlayed = true; } }
if (tg?.initData) setTimeout(tryIntro, 400);
window.addEventListener('pointerdown', () => { if (!introPlayed) { tryIntro(); } }, { once: true });
