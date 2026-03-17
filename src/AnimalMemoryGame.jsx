import { useState, useEffect, useRef, useCallback } from "react";

// ══════════════════════════════════════════════════════════════
// CONSTANTS
// ══════════════════════════════════════════════════════════════
const LEVELS = [
  { level:1, label:"Explorer",   animals:3, timer:12, accent:"#22c55e", soft:"#f0fdf4", icon:"🌱" },
  { level:2, label:"Adventurer", animals:4, timer:9,  accent:"#3b82f6", soft:"#eff6ff", icon:"🌟" },
  { level:3, label:"Champion",   animals:5, timer:7,  accent:"#a855f7", soft:"#faf5ff", icon:"🏆" },
];

const ALL_ANIMALS = [
  {emoji:"🐱",name:"Cat"},   {emoji:"🐶",name:"Dog"},
  {emoji:"🦁",name:"Lion"},  {emoji:"🐘",name:"Elephant"},
  {emoji:"🐸",name:"Frog"},  {emoji:"🦊",name:"Fox"},
  {emoji:"🐧",name:"Penguin"},{emoji:"🦋",name:"Butterfly"},
  {emoji:"🐼",name:"Panda"}, {emoji:"🦒",name:"Giraffe"},
];

const SHOW_DURATION      = 2200;
const BETWEEN_DELAY      = 380;
const CORRECT_DELAY      = 1500;
const FLIP_LOCK          = 700;
const MAX_CHANCES        = 2;
const ROUNDS_PER_SESSION = 5;

const PHASE = {
  WELCOME   : "welcome",
  SEQUENCE  : "sequence",
  QUESTION  : "question",
  ROUND_END : "round_end",
  DASHBOARD : "dashboard",
};

function shuffle(arr){
  const a=[...arr];
  for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}
  return a;
}
function calcStars(correct,total,avgTime,timerSecs){
  const acc=correct/total;
  const spd=avgTime<timerSecs*0.45?1:avgTime<timerSecs*0.75?0.5:0;
  const s=acc+spd*0.35;
  return s>=1.15?3:s>=0.6?2:1;
}

// ══════════════════════════════════════════════════════════════
// GESTURE GLOBALS (imperative — outside React)
// ══════════════════════════════════════════════════════════════
let gestureDetector   = null;
let preloadedDetector = null;
let gestureRunning    = false;
let countBuffer       = [];
const BUFFER_SIZE     = 6;
const CONFIRM_RATIO   = 0.65;
let stableCount       = -1;
let stableStart       = null;
const HOLD_MS         = 1400;

// ══════════════════════════════════════════════════════════════
// CSS
// ══════════════════════════════════════════════════════════════
const CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;700;900&family=Poppins:wght@600;700&display=swap');

  *,*::before,*::after{box-sizing:border-box;margin:0;padding:0;}
  html,body,#root{height:100%;width:100%;}
  body{
    font-family:'Nunito',sans-serif;
    background:linear-gradient(135deg,#fdf4ff 0%,#eff6ff 50%,#f0fdf4 100%);
    overflow:hidden;
  }

  /* ── WELCOME SCREEN ── */
  .welcome{
    width:100%;height:100vh;display:flex;flex-direction:column;
    align-items:center;justify-content:center;gap:0;
    position:relative;overflow:hidden;
  }
  .welcome-bg-video{
    position:absolute;inset:0;width:100%;height:100%;
    object-fit:cover;z-index:0;pointer-events:none;
    filter:brightness(0.35) saturate(1.2);
  }
  .welcome-overlay{
    position:relative;z-index:1;
    display:flex;flex-direction:column;align-items:center;gap:28px;
    padding:40px 32px;
    background:rgba(255,255,255,0.12);
    backdrop-filter:blur(18px);
    border-radius:32px;
    border:1.5px solid rgba(255,255,255,0.25);
    box-shadow:0 24px 64px rgba(0,0,0,0.25);
    max-width:520px;width:90%;
  }
  .welcome-badge{
    background:linear-gradient(135deg,#a855f7,#3b82f6);
    color:#fff;font-family:'Poppins',sans-serif;
    font-size:11px;font-weight:700;letter-spacing:2.5px;text-transform:uppercase;
    padding:6px 18px;border-radius:20px;
  }
  .welcome-title{
    font-family:'Poppins',sans-serif;font-size:clamp(26px,5vw,42px);
    font-weight:700;color:#fff;text-align:center;line-height:1.2;
  }
  .welcome-title span{
    background:linear-gradient(90deg,#f9a8d4,#c084fc,#93c5fd);
    -webkit-background-clip:text;-webkit-text-fill-color:transparent;
  }
  .welcome-sub{
    font-size:clamp(13px,2vw,16px);color:rgba(255,255,255,0.75);
    text-align:center;line-height:1.6;max-width:380px;
  }
  .level-cards{display:flex;gap:12px;width:100%;}
  .level-card{
    flex:1;padding:14px 8px;border-radius:18px;
    border:2.5px solid transparent;cursor:pointer;
    background:rgba(255,255,255,0.1);
    transition:all 0.25s ease;text-align:center;
  }
  .level-card:hover{background:rgba(255,255,255,0.2);transform:translateY(-3px);}
  .level-card.selected{
    background:rgba(255,255,255,0.22);
    border-color:rgba(255,255,255,0.6);
    transform:translateY(-4px);
    box-shadow:0 8px 24px rgba(0,0,0,0.2);
  }
  .level-card-icon{font-size:26px;display:block;margin-bottom:4px;}
  .level-card-name{font-size:13px;font-weight:700;color:#fff;}
  .level-card-detail{font-size:11px;color:rgba(255,255,255,0.6);margin-top:2px;}
  .start-btn{
    width:100%;padding:18px;border-radius:20px;border:none;
    background:linear-gradient(135deg,#a855f7,#3b82f6);
    color:#fff;font-family:'Poppins',sans-serif;
    font-size:clamp(16px,2.5vw,20px);font-weight:700;
    cursor:pointer;letter-spacing:1px;
    box-shadow:0 8px 32px rgba(168,85,247,0.4);
    transition:transform 0.2s,box-shadow 0.2s;
  }
  .start-btn:hover{transform:translateY(-2px);box-shadow:0 12px 40px rgba(168,85,247,0.5);}
  .start-btn:disabled{opacity:0.5;cursor:not-allowed;transform:none;}

  /* ── GAME AREA ── */
  .game-area{
    width:100%;height:100vh;position:relative;overflow:hidden;
    background-image:url('bg2.jpg');background-size:cover;background-position:center;
  }
  .game-area::before{
    content:'';position:absolute;inset:0;
    background:linear-gradient(180deg,rgba(0,0,0,0.25) 0%,rgba(0,0,0,0.05) 50%,rgba(0,0,0,0.2) 100%);
    pointer-events:none;z-index:1;
  }

  /* ── TOP BAR ── */
  .top-bar{
    position:absolute;top:0;left:0;right:0;z-index:20;
    display:flex;align-items:center;justify-content:space-between;
    padding:14px 20px;
    background:rgba(255,255,255,0.15);
    backdrop-filter:blur(12px);
    border-bottom:1px solid rgba(255,255,255,0.2);
  }
  .top-bar-left{display:flex;align-items:center;gap:10px;}
  .player-chip{
    display:flex;align-items:center;gap:8px;
    background:rgba(255,255,255,0.2);
    padding:6px 14px;border-radius:20px;
  }
  .player-avatar{
    width:28px;height:28px;border-radius:50%;
    background:linear-gradient(135deg,#a855f7,#3b82f6);
    display:flex;align-items:center;justify-content:center;
    font-size:13px;font-weight:900;color:#fff;
  }
  .player-name{font-size:13px;font-weight:700;color:#fff;}
  .level-chip{
    display:flex;align-items:center;gap:6px;
    background:rgba(255,255,255,0.2);
    padding:6px 14px;border-radius:20px;
    font-size:13px;font-weight:700;color:#fff;
  }
  .top-bar-center{display:flex;flex-direction:column;align-items:center;gap:2px;}
  .round-label{font-size:11px;color:rgba(255,255,255,0.7);font-weight:600;letter-spacing:1px;}
  .round-dots{display:flex;gap:6px;}
  .round-dot{
    width:10px;height:10px;border-radius:50%;
    background:rgba(255,255,255,0.3);
    transition:all 0.3s ease;
  }
  .round-dot.done{background:#22c55e;}
  .round-dot.active{background:#fff;box-shadow:0 0 8px rgba(255,255,255,0.8);}
  .top-bar-right{display:flex;align-items:center;gap:10px;}
  .score-chip{
    background:rgba(255,255,255,0.2);
    padding:6px 14px;border-radius:20px;
    font-size:13px;font-weight:700;color:#fff;
  }
  .timer-chip{
    background:rgba(255,255,255,0.2);
    padding:6px 16px;border-radius:20px;
    font-size:15px;font-weight:900;color:#fff;
    transition:background 0.3s;min-width:60px;text-align:center;
  }
  .timer-chip.urgent{background:rgba(239,68,68,0.6);}
  .sound-btn{
    width:34px;height:34px;border-radius:50%;border:none;
    background:rgba(255,255,255,0.2);cursor:pointer;
    font-size:16px;display:flex;align-items:center;justify-content:center;
    transition:background 0.2s;
  }
  .sound-btn:hover{background:rgba(255,255,255,0.35);}

  /* ── QUESTION LABEL ── */
  .question-label{
    position:absolute;left:50%;transform:translateX(-50%);
    top:84px;z-index:20;
    background:rgba(255,255,255,0.9);
    backdrop-filter:blur(8px);
    padding:10px 32px;border-radius:24px;
    font-family:'Poppins',sans-serif;
    font-size:clamp(20px,4vw,36px);font-weight:700;
    color:#1e1b4b;
    box-shadow:0 4px 20px rgba(0,0,0,0.12);
    white-space:nowrap;
    animation:popIn 0.4s cubic-bezier(0.34,1.5,0.64,1);
  }
  @keyframes popIn{from{transform:translateX(-50%) scale(0.7);opacity:0;}to{transform:translateX(-50%) scale(1);opacity:1;}}

  /* ── ANIMALS ── */
  .animal{
    position:absolute;top:38%;
    transform:translateY(-50%);
    text-align:center;z-index:10;
    width:clamp(110px,20vw,190px);
    transition:left 0.75s cubic-bezier(0.34,1.4,0.64,1);
  }
  /* Animal positions — p1=leftmost, p5=rightmost */
  /* 3 animals use p1,p2,p3 | 4 use p1-p4 | 5 use p1-p5 */
  .animal.pos-p1{left:20%;margin-left:calc(clamp(110px,20vw,190px)/-2);}
  .animal.pos-p2{left:38%;margin-left:calc(clamp(110px,20vw,190px)/-2);}
  .animal.pos-p3{left:50%;margin-left:calc(clamp(110px,20vw,190px)/-2);}
  .animal.pos-p4{left:62%;margin-left:calc(clamp(110px,20vw,190px)/-2);}
  .animal.pos-p5{left:80%;margin-left:calc(clamp(110px,20vw,190px)/-2);}

  .animal.pos-spawn{left:50%;margin-left:calc(clamp(110px,20vw,190px)/-2);}

  /* Cards positioned absolutely — same left% as animals but lower on screen */
  .card{
    position:absolute;top:62%;transform:translateY(-50%);
    pointer-events:all;
  }
  .card.pos-p1{left:20%;margin-left:calc(clamp(100px,15vw,170px)/-2);}
  .card.pos-p2{left:38%;margin-left:calc(clamp(100px,15vw,170px)/-2);}
  .card.pos-p3{left:50%;margin-left:calc(clamp(100px,15vw,170px)/-2);}
  .card.pos-p4{left:62%;margin-left:calc(clamp(100px,15vw,170px)/-2);}
  .card.pos-p5{left:80%;margin-left:calc(clamp(100px,15vw,170px)/-2);}
  .animal-emoji{
    display:block;font-size:clamp(64px,11vw,140px);
    animation:float 3s infinite ease-in-out;line-height:1;
    filter:drop-shadow(0 8px 16px rgba(0,0,0,0.2));
  }
  @keyframes float{
    0%,100%{transform:translateY(0) scale(1);}
    50%{transform:translateY(-12px) scale(1.05);}
  }
  .animal-name{
    display:block;margin-top:6px;
    font-size:clamp(14px,2.5vw,26px);font-weight:700;
    color:#fff;text-shadow:0 2px 8px rgba(0,0,0,0.5);
    background:rgba(0,0,0,0.25);backdrop-filter:blur(4px);
    padding:4px 14px;border-radius:12px;display:inline-block;
  }

  /* ── CARDS ── */
  .card-container{
    position:absolute;top:0;left:0;
    width:100%;height:100%;
    pointer-events:none;
    z-index:20;
  }
  .card{
    width:clamp(100px,15vw,170px);height:clamp(136px,20vw,228px);
    background:linear-gradient(145deg,#dbeafe,#bfdbfe);
    border-radius:clamp(18px,2.5vw,30px);
    display:flex;align-items:center;justify-content:center;
    font-size:clamp(42px,7vw,84px);cursor:pointer;
    transition:transform 0.35s ease,background 0.35s,box-shadow 0.35s;
    box-shadow:0 8px 24px rgba(0,0,0,0.18),0 2px 6px rgba(0,0,0,0.1);
    user-select:none;flex-shrink:0;
    border:2.5px solid rgba(255,255,255,0.6);
    position:absolute;overflow:hidden;
    pointer-events:all;
    top:55%;transform:translateY(-50%);
  }

  .card::before{
    content:'';position:absolute;inset:0;
    background:linear-gradient(135deg,rgba(255,255,255,0.4) 0%,transparent 60%);
    pointer-events:none;
  }
  .card:hover{transform:translateY(calc(-50% - 6px)) scale(1.04);box-shadow:0 16px 36px rgba(0,0,0,0.25);}
  .card.flipped{background:linear-gradient(145deg,#fff,#f8fafc);}
  .card.correct{
    background:linear-gradient(145deg,#bbf7d0,#86efac);
    border-color:#22c55e;
    animation:correctPop 0.6s ease;
  }
  @keyframes correctPop{
    0%{transform:scale(1);}40%{transform:scale(1.15);}70%{transform:scale(0.96);}100%{transform:scale(1);}
  }
  .card.wrong{
    background:linear-gradient(145deg,#fecaca,#fca5a5);
    border-color:#ef4444;
    animation:wrongShake 0.45s ease;
  }
  @keyframes wrongShake{
    0%,100%{transform:translateY(-50%) translateX(0);}20%{transform:translateY(-50%) translateX(-8px);}40%{transform:translateY(-50%) translateX(8px);}60%{transform:translateY(-50%) translateX(-6px);}80%{transform:translateY(-50%) translateX(6px);}
  }

  /* ── GESTURE HINT ── */
  .gesture-hint{
    position:absolute;bottom:18px;left:50%;transform:translateX(-50%);
    z-index:20;display:flex;gap:24px;
    background:rgba(0,0,0,0.4);backdrop-filter:blur(8px);
    padding:8px 24px;border-radius:20px;
  }
  .gesture-hint-item{
    display:flex;align-items:center;gap:6px;
    font-size:12px;color:rgba(255,255,255,0.8);font-weight:600;
  }
  .gesture-hint-finger{
    width:22px;height:22px;border-radius:50%;
    background:rgba(255,235,59,0.3);border:1.5px solid #ffeb3b;
    display:flex;align-items:center;justify-content:center;
    font-size:10px;font-weight:900;color:#ffeb3b;
  }

  /* ── BIG CORRECT ── */
  .big-correct{
    position:absolute;top:50%;left:50%;
    transform:translate(-50%,-50%) scale(0.5);
    opacity:0;text-align:center;z-index:50;pointer-events:none;
    transition:transform 0.4s cubic-bezier(0.34,1.5,0.64,1),opacity 0.3s ease;
  }
  .big-correct.visible{transform:translate(-50%,-50%) scale(1);opacity:1;}
  .big-correct-emoji{
    display:block;font-size:clamp(110px,20vw,200px);line-height:1;
    filter:drop-shadow(0 0 40px rgba(255,215,0,0.8));
    animation:pulse 0.5s ease infinite alternate;
  }
  @keyframes pulse{from{transform:scale(1);}to{transform:scale(1.07);}}
  .big-correct-name{
    font-family:'Poppins',sans-serif;
    font-size:clamp(24px,4.5vw,48px);font-weight:700;color:#fff;
    text-shadow:0 0 20px rgba(255,165,0,0.8),0 2px 8px rgba(0,0,0,0.4);
    margin-top:8px;
  }

  /* ── STARS ── */
  .star{
    position:absolute;font-size:clamp(22px,3.5vw,36px);
    animation:starRise 2.5s ease-out forwards;
    pointer-events:none;z-index:60;
  }
  @keyframes starRise{
    0%{transform:translateY(0) scale(0.4) rotate(0deg);opacity:0;}
    15%{opacity:1;}
    100%{transform:translateY(-220px) scale(1.2) rotate(20deg);opacity:0;}
  }

  /* ── ROUND END ── */
  .round-end{
    position:absolute;inset:0;z-index:100;
    display:flex;align-items:center;justify-content:center;
    background:rgba(15,15,35,0.65);backdrop-filter:blur(12px);
  }
  .round-end-card{
    background:#fff;border-radius:32px;padding:40px 36px;
    max-width:420px;width:90%;text-align:center;
    box-shadow:0 32px 80px rgba(0,0,0,0.35);
    animation:slideUp 0.5s cubic-bezier(0.34,1.4,0.64,1);
  }
  @keyframes slideUp{from{transform:translateY(60px);opacity:0;}to{transform:translateY(0);opacity:1;}}
  .round-end-emoji{font-size:64px;display:block;margin-bottom:12px;}
  .round-end-title{
    font-family:'Poppins',sans-serif;font-size:26px;font-weight:700;
    color:#1e1b4b;margin-bottom:4px;
  }
  .round-end-sub{font-size:15px;color:#64748b;margin-bottom:24px;}
  .stars-row{display:flex;justify-content:center;gap:8px;margin-bottom:24px;}
  .star-icon{font-size:40px;transition:transform 0.3s;animation:starPop 0.4s ease both;}
  @keyframes starPop{from{transform:scale(0) rotate(-30deg);}to{transform:scale(1) rotate(0deg);}}
  .star-icon.earned{filter:drop-shadow(0 0 8px rgba(251,191,36,0.8));}
  .star-icon.empty{filter:grayscale(1);opacity:0.3;}
  .round-stats{
    display:grid;grid-template-columns:1fr 1fr 1fr;
    gap:12px;margin-bottom:28px;
  }
  .round-stat{
    background:#f8fafc;border-radius:16px;padding:14px 8px;
  }
  .round-stat-val{
    font-family:'Poppins',sans-serif;font-size:22px;font-weight:700;color:#1e1b4b;
  }
  .round-stat-lbl{font-size:11px;color:#94a3b8;font-weight:600;margin-top:2px;}
  .effort-msg{
    background:linear-gradient(135deg,#fdf4ff,#eff6ff);
    border-radius:16px;padding:14px 18px;margin-bottom:24px;
    font-size:14px;color:#6b21a8;font-weight:600;line-height:1.5;
    border:1.5px solid #e9d5ff;
  }
  .round-end-btns{display:flex;gap:12px;}
  .btn-primary{
    flex:1;padding:16px;border-radius:18px;border:none;
    background:linear-gradient(135deg,#a855f7,#3b82f6);
    color:#fff;font-family:'Poppins',sans-serif;
    font-size:16px;font-weight:700;cursor:pointer;
    box-shadow:0 6px 20px rgba(168,85,247,0.35);
    transition:transform 0.2s,box-shadow 0.2s;
  }
  .btn-primary:hover{transform:translateY(-2px);box-shadow:0 10px 28px rgba(168,85,247,0.45);}
  .btn-secondary{
    flex:1;padding:16px;border-radius:18px;border:2px solid #e2e8f0;
    background:#fff;color:#475569;
    font-family:'Poppins',sans-serif;font-size:16px;font-weight:700;cursor:pointer;
    transition:background 0.2s,transform 0.2s;
  }
  .btn-secondary:hover{background:#f8fafc;transform:translateY(-2px);}

  /* ── DASHBOARD ── */
  .dashboard{
    width:100%;height:100vh;overflow-y:auto;
    background:linear-gradient(135deg,#fdf4ff 0%,#eff6ff 50%,#f0fdf4 100%);
    display:flex;flex-direction:column;align-items:center;
    padding:32px 20px 40px;gap:20px;
  }
  .dash-header{text-align:center;}
  .dash-title{
    font-family:'Poppins',sans-serif;font-size:clamp(24px,4vw,36px);
    font-weight:700;color:#1e1b4b;
  }
  .dash-sub{font-size:15px;color:#64748b;margin-top:4px;}
  .dash-hero{
    background:#fff;border-radius:28px;padding:28px;
    width:100%;max-width:540px;
    box-shadow:0 8px 32px rgba(0,0,0,0.08);
    text-align:center;
  }
  .dash-score-ring{
    width:130px;height:130px;border-radius:50%;
    background:conic-gradient(var(--accent) calc(var(--pct)*1%),#e2e8f0 0);
    display:flex;align-items:center;justify-content:center;
    margin:0 auto 16px;position:relative;
  }
  .dash-score-ring::before{
    content:'';position:absolute;inset:14px;
    border-radius:50%;background:#fff;
  }
  .dash-score-inner{
    position:relative;z-index:1;text-align:center;
  }
  .dash-score-num{
    font-family:'Poppins',sans-serif;font-size:28px;font-weight:700;color:#1e1b4b;
  }
  .dash-score-lbl{font-size:11px;color:#94a3b8;font-weight:600;}
  .dash-stars-total{font-size:32px;margin-bottom:4px;}
  .dash-stars-lbl{font-size:13px;color:#64748b;}
  .dash-grid{
    display:grid;grid-template-columns:1fr 1fr;
    gap:14px;width:100%;max-width:540px;
  }
  .dash-stat-card{
    background:#fff;border-radius:20px;padding:20px 16px;
    box-shadow:0 4px 16px rgba(0,0,0,0.06);text-align:center;
  }
  .dash-stat-icon{font-size:28px;margin-bottom:6px;}
  .dash-stat-val{
    font-family:'Poppins',sans-serif;font-size:26px;font-weight:700;color:#1e1b4b;
  }
  .dash-stat-lbl{font-size:12px;color:#94a3b8;font-weight:600;margin-top:2px;}
  .dash-chart-card{
    background:#fff;border-radius:24px;padding:24px;
    width:100%;max-width:540px;
    box-shadow:0 4px 16px rgba(0,0,0,0.06);
  }
  .dash-chart-title{
    font-family:'Poppins',sans-serif;font-size:16px;font-weight:700;
    color:#1e1b4b;margin-bottom:20px;
  }
  .chart-bars{display:flex;gap:10px;align-items:flex-end;height:120px;}
  .chart-bar-wrap{flex:1;display:flex;flex-direction:column;align-items:center;gap:6px;}
  .chart-bar{
    width:100%;border-radius:8px 8px 0 0;
    transition:height 0.6s cubic-bezier(0.34,1.2,0.64,1);
    min-height:4px;
  }
  .chart-bar.correct-bar{background:linear-gradient(180deg,#86efac,#22c55e);}
  .chart-bar.wrong-bar{background:linear-gradient(180deg,#fca5a5,#ef4444);}
  .chart-bar-lbl{font-size:11px;color:#94a3b8;font-weight:600;}
  .chart-legend{display:flex;gap:16px;margin-top:12px;justify-content:center;}
  .chart-legend-item{display:flex;align-items:center;gap:6px;font-size:12px;color:#64748b;font-weight:600;}
  .chart-legend-dot{width:10px;height:10px;border-radius:50%;}
  .dash-effort-card{
    background:linear-gradient(135deg,#fdf4ff,#eff6ff);
    border-radius:24px;padding:22px 24px;
    width:100%;max-width:540px;
    border:2px solid #e9d5ff;
  }
  .dash-effort-title{
    font-family:'Poppins',sans-serif;font-size:15px;font-weight:700;
    color:#6b21a8;margin-bottom:8px;
  }
  .dash-effort-text{font-size:14px;color:#7c3aed;line-height:1.6;}
  .dash-btns{display:flex;gap:12px;width:100%;max-width:540px;}

  /* ── RESPONSIVE ── */
  @media(max-width:480px){
    .card{border-radius:16px;}
    .animal.pos-left{left:12%;}
    .animal.pos-right{left:78%;}
    .round-stats{grid-template-columns:1fr 1fr 1fr;}
    .dash-grid{grid-template-columns:1fr 1fr;}
  }
`;

// ══════════════════════════════════════════════════════════════
// COMPONENT
// ══════════════════════════════════════════════════════════════
export default function AnimalMemoryGame() {
  // ── UI state ────────────────────────────────────────────────
  const [phase,           setPhase]          = useState(PHASE.WELCOME);
  const [selectedLevel,   setSelectedLevel]  = useState(0);
  const [sequenceOrder,   setSequenceOrder]  = useState([]);
  const [animalPositions, setAnimalPositions]= useState([]);
  const [randomAnswer,    setRandomAnswer]   = useState(null);
  const [flipped,         setFlipped]        = useState([]);
  const [cardState,       setCardState]      = useState([]);
  const [timer,           setTimer]          = useState(12);
  const [soundOn,         setSoundOn]        = useState(true);
  const [stars,           setStars]          = useState([]);
  const [bigCorrect,      setBigCorrect]     = useState(null);
  const [bigVisible,      setBigVisible]     = useState(false);
  const [roundEndData,    setRoundEndData]   = useState(null);
  const [gestureEnabled,  setGestureEnabled] = useState(false);

  // ── Session tracking ────────────────────────────────────────
  const [currentRound,    setCurrentRound]   = useState(1);
  const [sessionScore,    setSessionScore]   = useState(0);
  const [sessionHistory,  setSessionHistory] = useState([]); // [{correct,time,stars}]

  // ── Refs ────────────────────────────────────────────────────
  const bgMusicRef       = useRef(null);
  const successRef       = useRef(null);
  const wrongRef         = useRef(null);
  const sparkleRef       = useRef(null);
  const countdownRef     = useRef(null);
  const isFlippingRef    = useRef(false);
  const selectedVoiceRef = useRef(null);
  const voiceLoadedRef   = useRef(false);
  const sequenceOrderRef = useRef([]);
  const randomAnswerRef  = useRef(null);
  const chancesRef       = useRef(MAX_CHANCES);
  const soundOnRef       = useRef(true);
  const gestureVideoRef  = useRef(null);
  const gestureCanvasRef = useRef(null);
  const gameIsActiveRef  = useRef(false);
  const roundStartTimeRef= useRef(null);
  const levelRef         = useRef(LEVELS[0]);

  useEffect(()=>{ soundOnRef.current = soundOn; },[soundOn]);

  // ── Inject CSS ──────────────────────────────────────────────
  useEffect(()=>{
    const s=document.createElement("style");
    s.textContent=CSS;
    document.head.appendChild(s);
    return ()=>document.head.removeChild(s);
  },[]);

  // ── Load voice ──────────────────────────────────────────────
  useEffect(()=>{
    function load(){
      const vs=speechSynthesis.getVoices();
      if(!vs.length) return;
      let found=null;
      for(const v of vs){
        const n=v.name.toLowerCase();
        if(n.includes("female")||n.includes("zira")||n.includes("samantha")||n.includes("google uk english female")){found=v;break;}
      }
      selectedVoiceRef.current=found||vs[0];
      voiceLoadedRef.current=true;
    }
    load();
    speechSynthesis.onvoiceschanged=()=>{if(!voiceLoadedRef.current)load();};
  },[]);

  // ── Preload TF model ────────────────────────────────────────
  useEffect(()=>{
    if(!window.tf||!window.handPoseDetection) return;
    window.tf.setBackend("webgl")
      .then(()=>window.tf.ready())
      .then(()=>window.handPoseDetection.createDetector(
        window.handPoseDetection.SupportedModels.MediaPipeHands,
        {runtime:"tfjs",modelType:"full",maxHands:1,scoreThreshold:0.7}
      ))
      .then(d=>{ preloadedDetector=d; console.log("✓ Hand model ready"); })
      .catch(e=>console.warn("Preload failed:",e));
  },[]);

  // ── Helpers ─────────────────────────────────────────────────
  function fadeVol(audio,target,ms){
    const start=audio.volume,diff=target-start,t0=Date.now();
    const iv=setInterval(()=>{
      const p=(Date.now()-t0)/ms;
      if(p>=1){audio.volume=target;clearInterval(iv);}
      else audio.volume=start+diff*p;
    },30);
  }

  function speak(text){
    speechSynthesis.cancel();
    const m=bgMusicRef.current;
    if(soundOnRef.current&&m) fadeVol(m,0.1,400);
    const u=new SpeechSynthesisUtterance(text);
    if(voiceLoadedRef.current&&selectedVoiceRef.current) u.voice=selectedVoiceRef.current;
    u.rate=0.75;u.pitch=1.1;u.volume=1;
    u.onend=()=>{if(soundOnRef.current&&m) fadeVol(m,0.4,600);};
    speechSynthesis.speak(u);
  }

  function playSound(ref,vol){
    if(!soundOnRef.current||!ref.current) return;
    ref.current.currentTime=0;ref.current.volume=vol;
    ref.current.play().catch(()=>{});
  }

  function toggleSound(){
    setSoundOn(prev=>{
      const next=!prev;
      if(bgMusicRef.current){ if(next){bgMusicRef.current.volume=0.4;bgMusicRef.current.play().catch(()=>{});}else bgMusicRef.current.pause(); }
      return next;
    });
  }

  // ── Start game ──────────────────────────────────────────────
  function handleStart(){
    const lv=LEVELS[selectedLevel];
    levelRef.current=lv;
    if(bgMusicRef.current){bgMusicRef.current.volume=0.4;bgMusicRef.current.play().catch(()=>{});}
    setCurrentRound(1);
    setSessionScore(0);
    setSessionHistory([]);
    startRound(1, lv);
    initGesture();
  }

  function startRound(roundNum, lv){
    const lvl = lv || levelRef.current;
    const pool = shuffle(ALL_ANIMALS).slice(0, lvl.animals);
    setSequenceOrder(pool);
    sequenceOrderRef.current = pool;
    setAnimalPositions([]);
    setFlipped(Array(lvl.animals).fill(false));
    setCardState(Array(lvl.animals).fill(""));
    setPhase(PHASE.SEQUENCE);
  }

  // ── Sequence animation ──────────────────────────────────────
  // Positions for each animal count — evenly spread, left to right
  // Index = animal index in sequenceOrder → maps to left-to-right visual slot
  // So DOM card index 0 = leftmost, finger 1 = leftmost card ✓
  // Positions left-to-right for each animal count
  // Animals spawn center then slide to their target position
  // DOM order = visual left-to-right = finger 1→leftmost, finger N→rightmost
  const SEQ_POSITIONS = {
    3: ["pos-p1","pos-p3","pos-p5"],   // left, center, right
    4: ["pos-p1","pos-p2","pos-p4","pos-p5"], // 4 spread evenly
    5: ["pos-p1","pos-p2","pos-p3","pos-p4","pos-p5"], // all 5
  };
  const animalCount = levelRef.current.animals;
  const SEQ_TARGETS = SEQ_POSITIONS[animalCount] || SEQ_POSITIONS[3];

  useEffect(()=>{
    if(phase!==PHASE.SEQUENCE||sequenceOrder.length===0) return;
    gameIsActiveRef.current=false;
    let cancelled=false;
    const timers=[];

    function spawn(i){
      if(cancelled) return;
      setAnimalPositions(prev=>{
        const n=[...prev];
        n[i]={visible:true,pos:"pos-spawn"};
        return n;
      });
      speak(sequenceOrder[i]?.name||"");
      timers.push(setTimeout(()=>{
        if(cancelled) return;
        setAnimalPositions(prev=>{
          const n=[...prev];
          n[i]={visible:true,pos:SEQ_TARGETS[i]||"pos-center"};
          return n;
        });
        timers.push(setTimeout(()=>{
          if(cancelled) return;
          if(i<sequenceOrder.length-1) spawn(i+1);
          else timers.push(setTimeout(()=>{ if(!cancelled) beginQuestion(); },1200));
        },1400));
      },80));
    }

    spawn(0);
    return ()=>{ cancelled=true; timers.forEach(clearTimeout); };
  },[phase,sequenceOrder]);

  // ── Question ────────────────────────────────────────────────
  function beginQuestion(){
    gameIsActiveRef.current=true;
    isFlippingRef.current=false;
    chancesRef.current=MAX_CHANCES;
    roundStartTimeRef.current=Date.now();
    const pool=sequenceOrderRef.current;
    let ans;
    do{ ans=pool[Math.floor(Math.random()*pool.length)]; }
    while(randomAnswerRef.current&&ans.name===randomAnswerRef.current.name);
    randomAnswerRef.current=ans;
    setRandomAnswer(ans);
    speak(ans.name);
    setPhase(PHASE.QUESTION);
    startCountdown();
  }

  function startCountdown(){
    clearInterval(countdownRef.current);
    const secs=levelRef.current.timer;
    setTimer(secs);
    let t=secs;
    countdownRef.current=setInterval(()=>{
      t--;
      setTimer(t);
      if(t<=0){ clearInterval(countdownRef.current); endRound(false,true); }
    },1000);
  }

  // ── Flip card ───────────────────────────────────────────────
  const flipCard=useCallback((index)=>{
    if(isFlippingRef.current) return;
    let already=false;
    setFlipped(prev=>{ already=prev[index]; return prev; });
    if(already) return;
    isFlippingRef.current=true;
    clearInterval(countdownRef.current);
    const animal=sequenceOrderRef.current[index];
    const correct=animal.name===randomAnswerRef.current?.name;
    setFlipped(prev=>{ const n=[...prev]; n[index]=true; return n; });

    if(correct){
      setCardState(prev=>{ const n=[...prev]; n[index]="correct"; return n; });
      playSound(successRef,0.6);
      speak("Correct!");
      const ns=Array.from({length:10},(_,i)=>({id:Date.now()+i,left:Math.random()*88+"%"}));
      setStars(ns);
      setTimeout(()=>setStars([]),2500);
      setTimeout(()=>{
        isFlippingRef.current=false;
        gameIsActiveRef.current=false;
        setBigCorrect(animal);
        setTimeout(()=>setBigVisible(true),50);
        setTimeout(()=>{
          playSound(sparkleRef,0.5);
          setBigCorrect(null);setBigVisible(false);
          endRound(true,false);
        },CORRECT_DELAY+400);
      },400);
    } else {
      setCardState(prev=>{ const n=[...prev]; n[index]="wrong"; return n; });
      playSound(wrongRef,0.4);
      chancesRef.current--;
      setTimeout(()=>{
        isFlippingRef.current=false;
        if(chancesRef.current>0){ speak("Try again"); startCountdown(); }
        else endRound(false,false);
      },FLIP_LOCK);
    }
  },[]);

  useEffect(()=>{
    window.__reactFlipCard=flipCard;
    return ()=>{ delete window.__reactFlipCard; };
  },[flipCard]);

  // ── End round ───────────────────────────────────────────────
  function endRound(correct, timedOut){
    gameIsActiveRef.current=false;
    clearInterval(countdownRef.current);
    const elapsed=(Date.now()-(roundStartTimeRef.current||Date.now()))/1000;
    const lv=levelRef.current;
    const stars=calcStars(correct?1:0,1,elapsed,lv.timer);
    const points=correct ? Math.max(10, Math.round(30-(elapsed*2))) : 0;
    setSessionScore(s=>s+points);
    const entry={correct:correct?1:0,wrong:correct?0:1,time:Math.round(elapsed),stars,points,timedOut};
    setSessionHistory(h=>[...h,entry]);
    const messages={
      correct:["Amazing work! 🌟","You remembered perfectly! 🎉","Brilliant! Keep it up! ✨","Fantastic memory! 🧠"],
      wrong:["Great effort! Every try builds your brain 💪","Keep going — you're learning! 🌱","That's okay! Try again and you'll get it 🤗","Your brain is growing stronger! 💙"],
      timedOut:["Take your time — there's no rush 🌸","Almost! Let's try once more 🌼","You're doing great just by trying! 🌟"],
    };
    const msgArr=timedOut?messages.timedOut:correct?messages.correct:messages.wrong;
    const msg=msgArr[Math.floor(Math.random()*msgArr.length)];
    setRoundEndData({correct,timedOut,elapsed:Math.round(elapsed),stars,points,msg,round:currentRound});
    setPhase(PHASE.ROUND_END);
  }

  function handleNextRound(){
    if(currentRound>=ROUNDS_PER_SESSION){
      setPhase(PHASE.DASHBOARD);
      return;
    }
    const next=currentRound+1;
    setCurrentRound(next);
    startRound(next);
  }

  function handleRestart(){
    setCurrentRound(1);
    setSessionScore(0);
    setSessionHistory([]);
    setPhase(PHASE.WELCOME);
    stopGesture();
  }

  // ── Gesture ─────────────────────────────────────────────────
  function initGesture(){
    const video=document.createElement("video");
    video.width=320;video.height=240;
    video.autoplay=true;video.playsInline=true;video.muted=true;
    video.style.cssText=[
      "position:fixed","bottom:10px","right:10px",
      "width:150px","height:112px","border-radius:12px",
      "border:2.5px solid rgba(255,235,59,0.8)","z-index:100",
      "transform:scaleX(-1)","opacity:0.85","background:#000"
    ].join(";");
    document.body.appendChild(video);
    gestureVideoRef.current=video;
    const canvas=document.createElement("canvas");
    canvas.style.cssText=["position:fixed","top:0","left:0","width:100%","height:100%","pointer-events:none","z-index:26"].join(";");
    document.body.appendChild(canvas);
    gestureCanvasRef.current=canvas;

    const det=preloadedDetector
      ?Promise.resolve(preloadedDetector)
      :window.tf.setBackend("webgl").then(()=>window.tf.ready()).then(()=>window.handPoseDetection.createDetector(
          window.handPoseDetection.SupportedModels.MediaPipeHands,
          {runtime:"tfjs",modelType:"full",maxHands:1,scoreThreshold:0.7}
        ));

    det.then(d=>{
      gestureDetector=d;
      return navigator.mediaDevices.getUserMedia({video:{width:320,height:240,facingMode:"user"},audio:false});
    }).then(stream=>{
      video.srcObject=stream;
      return new Promise(r=>{ video.onloadeddata=r; if(video.readyState>=2)r(); });
    }).then(()=>{
      gestureRunning=true;
      setGestureEnabled(true);
      gLoop(canvas,video);
    }).catch(e=>console.warn("Gesture failed:",e));
  }

  function gLoop(canvas,video){
    if(!gestureRunning||!gestureDetector||!video) return;
    gestureDetector.estimateHands(video,{flipHorizontal:false})
      .then(hands=>{
        canvas.width=window.innerWidth;canvas.height=window.innerHeight;
        const ctx=canvas.getContext("2d");
        ctx.clearRect(0,0,canvas.width,canvas.height);
        if(!hands||!hands.length){
          countBuffer=[];stableCount=-1;stableStart=null;
          drawHUD(ctx,0,0);
          requestAnimationFrame(()=>gLoop(canvas,video));return;
        }
        const kpts=hands[0].keypoints;
        const raw=countFn(kpts);
        countBuffer.push(raw);
        if(countBuffer.length>BUFFER_SIZE) countBuffer.shift();
        const stable=stableCount_fn();
        drawSkeleton(ctx,kpts);
        if(stable<1||stable>levelRef.current.animals){
          if(stable===0){stableCount=-1;stableStart=null;}
          drawHUD(ctx,stable>=0?stable:raw,0);
          requestAnimationFrame(()=>gLoop(canvas,video));return;
        }
        if(stable!==stableCount){stableCount=stable;stableStart=Date.now();}
        if(gameIsActiveRef.current){
          const el=Date.now()-stableStart;
          const pr=Math.min(el/HOLD_MS,1);
          drawHUD(ctx,stable,pr);
          highlightCard(stable-1,pr);
          if(el>=HOLD_MS){
            stableCount=-1;stableStart=null;countBuffer=[];
            clearHighlights();
            // stable is 1-based finger count; card DOM index is same order (left to right)
            if(window.__reactFlipCard) window.__reactFlipCard(stable-1);
          }
        } else drawHUD(ctx,stable,0);
        requestAnimationFrame(()=>gLoop(canvas,video));
      })
      .catch(()=>setTimeout(()=>gLoop(canvas,video),200));
  }

  function stopGesture(){
    gestureRunning=false;gestureDetector=null;
    stableCount=-1;stableStart=null;countBuffer=[];
    clearHighlights();
    if(gestureCanvasRef.current){
      gestureCanvasRef.current.getContext("2d").clearRect(0,0,gestureCanvasRef.current.width,gestureCanvasRef.current.height);
      gestureCanvasRef.current.remove();gestureCanvasRef.current=null;
    }
    if(gestureVideoRef.current){
      if(gestureVideoRef.current.srcObject) gestureVideoRef.current.srcObject.getTracks().forEach(t=>t.stop());
      gestureVideoRef.current.remove();gestureVideoRef.current=null;
    }
    setGestureEnabled(false);
  }

  function stableCount_fn(){
    if(countBuffer.length<3) return -1;
    const f={};
    countBuffer.forEach(v=>{f[v]=(f[v]||0)+1;});
    let best=-1,bc=0;
    for(const k in f){if(f[k]>bc){bc=f[k];best=+k;}}
    return(bc/countBuffer.length>=CONFIRM_RATIO)?best:-1;
  }

  function countFn(kps){
    const kp={};kps.forEach(k=>{kp[k.name]=k;});
    const w=kp["wrist"],m=kp["middle_finger_mcp"];
    if(!w||!m) return 0;
    const span=Math.abs(w.y-m.y),th=Math.max(span*0.35,15);
    let c=0;
    ["index","middle","ring","pinky"].forEach(t=>{
      const tip=kp[t+"_finger_tip"],pip=kp[t+"_finger_pip"],mcp=kp[t+"_finger_mcp"];
      if(tip&&pip&&mcp&&tip.y<mcp.y-th&&tip.y<pip.y) c++;
    });
    const tt=kp["thumb_tip"],im=kp["index_finger_mcp"];
    if(tt&&im){const dx=tt.x-im.x,dy=tt.y-im.y;if(Math.sqrt(dx*dx+dy*dy)>span*0.8)c++;}
    return Math.min(c,5);
  }

  function highlightCard(idx,progress){
    document.querySelectorAll(".card").forEach((c,i)=>{
      if(i===idx){
        c.style.boxShadow=`0 0 36px 12px rgba(255,235,59,${0.3+progress*0.7})`;
        c.style.transform=`translateY(calc(-50% - 6px)) scale(${1+progress*0.08})`;
      } else {c.style.boxShadow="";c.style.transform="translateY(-50%)";}
    });
  }
  function clearHighlights(){document.querySelectorAll(".card").forEach(c=>{c.style.boxShadow="";c.style.transform="";});}

  function rr(ctx,x,y,w,h,r){
    ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);
    ctx.arcTo(x+w,y,x+w,y+r,r);ctx.lineTo(x+w,y+h-r);
    ctx.arcTo(x+w,y+h,x+w-r,y+h,r);ctx.lineTo(x+r,y+h);
    ctx.arcTo(x,y+h,x,y+h-r,r);ctx.lineTo(x,y+r);
    ctx.arcTo(x,y,x+r,y,r);ctx.closePath();
  }

  function drawHUD(ctx,count,progress){
    // numCards tells us how many finger slots to show
    const numCards = levelRef.current ? levelRef.current.animals : 3;
    const cx=window.innerWidth/2,cy=window.innerHeight-110;
    const bw=Math.min(320, numCards*72),bh=52;
    ctx.fillStyle="rgba(0,0,0,0.5)";rr(ctx,cx-bw/2,cy-bh/2,bw,bh,26);ctx.fill();
    // evenly space labels
    const step = bw/(numCards+1);
    for(let i=0;i<numCards;i++){
      const px = cx - bw/2 + step*(i+1);
      const a=count===i+1;
      ctx.font=a?"bold 14px Nunito":"12px Nunito";
      ctx.fillStyle=a?"#ffeb3b":"rgba(255,255,255,0.4)";
      ctx.textAlign="center";
      ctx.fillText((i+1)+(numCards<=3?" finger"+(i>0?"s":""):""),px,cy+4);
      if(a){ctx.beginPath();ctx.moveTo(px-26,cy+12);ctx.lineTo(px+26,cy+12);ctx.strokeStyle="#ffeb3b";ctx.lineWidth=2.5;ctx.stroke();}
    }
    if(count>0){
      ctx.font="bold 18px Nunito";ctx.fillStyle="#ffeb3b";ctx.textAlign="center";
      ctx.fillText(count+" finger"+(count>1?"s":""),window.innerWidth-80,window.innerHeight-125);
    }
    if(count>=1&&count<=numCards&&progress>0){
      const bW=220,bH=8,bX=cx-110,bY=cy+bh/2+5;
      ctx.fillStyle="rgba(255,255,255,0.15)";rr(ctx,bX,bY,bW,bH,4);ctx.fill();
      ctx.fillStyle=progress>=1?"#22c55e":"#ffeb3b";rr(ctx,bX,bY,bW*progress,bH,4);ctx.fill();
    }
  }

  function drawSkeleton(ctx,kps){
    const vw=150,vh=112,vx=window.innerWidth-vw-13,vy=window.innerHeight-vh-13;
    const sx=x=>vx+(1-x/320)*vw,sy=y=>vy+(y/240)*vh;
    const kp={};kps.forEach(k=>{kp[k.name]=k;});
    const conn=[
      ["wrist","thumb_cmc"],["thumb_cmc","thumb_mcp"],["thumb_mcp","thumb_ip"],["thumb_ip","thumb_tip"],
      ["wrist","index_finger_mcp"],["index_finger_mcp","index_finger_pip"],["index_finger_pip","index_finger_dip"],["index_finger_dip","index_finger_tip"],
      ["wrist","middle_finger_mcp"],["middle_finger_mcp","middle_finger_pip"],["middle_finger_pip","middle_finger_dip"],["middle_finger_dip","middle_finger_tip"],
      ["wrist","ring_finger_mcp"],["ring_finger_mcp","ring_finger_pip"],["ring_finger_pip","ring_finger_dip"],["ring_finger_dip","ring_finger_tip"],
      ["wrist","pinky_finger_mcp"],["pinky_finger_mcp","pinky_finger_pip"],["pinky_finger_pip","pinky_finger_dip"],["pinky_finger_dip","pinky_finger_tip"],
      ["index_finger_mcp","middle_finger_mcp"],["middle_finger_mcp","ring_finger_mcp"],["ring_finger_mcp","pinky_finger_mcp"]
    ];
    ctx.strokeStyle="rgba(255,235,59,0.75)";ctx.lineWidth=1.8;
    conn.forEach(([a,b])=>{
      if(!kp[a]||!kp[b]) return;
      ctx.beginPath();ctx.moveTo(sx(kp[a].x),sy(kp[a].y));ctx.lineTo(sx(kp[b].x),sy(kp[b].y));ctx.stroke();
    });
    const tips=["thumb_tip","index_finger_tip","middle_finger_tip","ring_finger_tip","pinky_finger_tip"];
    kps.forEach(pt=>{
      const t=tips.includes(pt.name);
      ctx.beginPath();ctx.arc(sx(pt.x),sy(pt.y),t?4.5:2.5,0,2*Math.PI);
      ctx.fillStyle=t?"#f97316":"#ffeb3b";ctx.fill();
    });
  }

  // ══════════════════════════════════════════════════════════════
  // DASHBOARD COMPUTATIONS
  // ══════════════════════════════════════════════════════════════
  const totalCorrect = sessionHistory.filter(r=>r.correct).length;
  const totalStars   = sessionHistory.reduce((s,r)=>s+r.stars,0);
  const accuracy     = sessionHistory.length ? Math.round((totalCorrect/sessionHistory.length)*100) : 0;
  const avgTime      = sessionHistory.length ? Math.round(sessionHistory.reduce((s,r)=>s+r.time,0)/sessionHistory.length) : 0;
  const maxBar       = 120;

  function dashEffortMsg(){
    if(accuracy===100) return "Perfect session! Your memory skills are outstanding. This shows remarkable focus and dedication. 🏆";
    if(accuracy>=80)   return "Excellent work today! You're showing great progress. Your brain is making strong connections! 🌟";
    if(accuracy>=60)   return "Good effort! Every round you tried is building important skills. Keep going — you're doing brilliantly! 💪";
    return "Every single attempt counts and helps your brain grow. You showed up and tried — that's what matters most! 💙";
  }

  const lv = LEVELS[selectedLevel];

  // ══════════════════════════════════════════════════════════════
  // RENDER
  // ══════════════════════════════════════════════════════════════
  return (
    <>
      <audio ref={bgMusicRef} loop src="music.mp3" />
      <audio ref={successRef}  src="success.mp3" />
      <audio ref={wrongRef}    src="wrong.mp3" />
      <audio ref={sparkleRef}  src="sparkle.mp3" />

      {/* ── WELCOME ── */}
      {phase===PHASE.WELCOME && (
        <div className="welcome">
          <video className="welcome-bg-video" autoPlay muted loop playsInline>
            <source src="background.mp4" type="video/mp4"/>
          </video>
          <div className="welcome-overlay">
            <div className="welcome-title">Animal Memory<br/><span>Challenge</span></div>
            <div className="welcome-sub">
              A gesture-powered memory game designed with care for every learner.
              Remember the animals, then find them using your hands or a tap!
            </div>
            <div className="level-cards">
              {LEVELS.map((l,i)=>(
                <div
                  key={i}
                  className={`level-card${selectedLevel===i?" selected":""}`}
                  onClick={()=>setSelectedLevel(i)}
                >
                  <span className="level-card-icon">{l.icon}</span>
                  <div className="level-card-name">{l.label}</div>
                  <div className="level-card-detail">{l.animals} animals · {l.timer}s</div>
                </div>
              ))}
            </div>
            <button
              className="start-btn"
              onClick={handleStart}
            >
              ▶ Start Session
            </button>
          </div>
        </div>
      )}

      {/* ── GAME AREA ── */}
      {(phase===PHASE.SEQUENCE||phase===PHASE.QUESTION||phase===PHASE.ROUND_END) && (
        <div className="game-area">

          {/* TOP BAR */}
          <div className="top-bar">
            <div className="top-bar-left">
              <div className="level-chip">{levelRef.current.icon} {levelRef.current.label}</div>
            </div>
            <div className="top-bar-center">
              <div className="round-label">ROUND PROGRESS</div>
              <div className="round-dots">
                {Array.from({length:ROUNDS_PER_SESSION},(_,i)=>(
                  <div key={i} className={`round-dot${i<currentRound-1?" done":i===currentRound-1?" active":""}`}/>
                ))}
              </div>
            </div>
            <div className="top-bar-right">
              <div className="score-chip">⭐ {sessionScore}</div>
              <div className={`timer-chip${timer<=3?" urgent":""}`}>⏱ {timer}</div>
              <button className="sound-btn" onClick={toggleSound}>{soundOn?"🔊":"🔇"}</button>
            </div>
          </div>

          {/* QUESTION LABEL */}
          {phase===PHASE.QUESTION && randomAnswer && (
            <div className="question-label">Find: {randomAnswer.name}</div>
          )}

          {/* ANIMALS — sequence phase */}
          {phase===PHASE.SEQUENCE && animalPositions.map((ap,i)=>
            ap?.visible?(
              <div key={i} className={`animal ${ap.pos}`}>
                <span className="animal-emoji">{sequenceOrder[i]?.emoji}</span>
                <span className="animal-name">{sequenceOrder[i]?.name}</span>
              </div>
            ):null
          )}

          {/* CARDS — question phase, positioned same as animals */}
          {phase===PHASE.QUESTION && (
            <>
              <>
                {sequenceOrder.map((animal,i)=>{
                  const pos=SEQ_TARGETS[i]||"pos-center";
                  return(
                  <div
                    key={i}
                    className={`card ${pos}${flipped[i]?" flipped":""}${cardState[i]?" "+cardState[i]:""}`}
                    onClick={()=>flipCard(i)}
                  >
                    {flipped[i]?animal.emoji:"?"}
                  </div>
                  );
                })}
              </>
              <div className="gesture-hint">
                {sequenceOrder.map((_,i)=>(
                  <div key={i} className="gesture-hint-item">
                    <div className="gesture-hint-finger">{i+1}</div>
                    <span>Card {i+1}</span>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* STARS */}
          {stars.map(s=>(
            <div key={s.id} className="star" style={{left:s.left,top:"55%"}}>⭐</div>
          ))}

          {/* BIG CORRECT */}
          {bigCorrect && (
            <div className={`big-correct${bigVisible?" visible":""}`}>
              <span className="big-correct-emoji">{bigCorrect.emoji}</span>
              <div className="big-correct-name">{bigCorrect.name}</div>
            </div>
          )}

          {/* ROUND END OVERLAY */}
          {phase===PHASE.ROUND_END && roundEndData && (
            <div className="round-end">
              <div className="round-end-card">
                <span className="round-end-emoji">
                  {roundEndData.correct?"🎉":roundEndData.timedOut?"⏰":"💙"}
                </span>
                <div className="round-end-title">
                  {roundEndData.correct?"Well Done!":roundEndData.timedOut?"Time's Up!":"Keep Going!"}
                </div>
                <div className="round-end-sub">Round {roundEndData.round} of {ROUNDS_PER_SESSION}</div>
                <div className="stars-row">
                  {[1,2,3].map(n=>(
                    <span
                      key={n}
                      className={`star-icon${n<=roundEndData.stars?" earned":" empty"}`}
                      style={{animationDelay:`${(n-1)*0.15}s`}}
                    >⭐</span>
                  ))}
                </div>
                <div className="round-stats">
                  <div className="round-stat">
                    <div className="round-stat-val" style={{color:roundEndData.correct?"#22c55e":"#ef4444"}}>
                      {roundEndData.correct?"✓":"✗"}
                    </div>
                    <div className="round-stat-lbl">Result</div>
                  </div>
                  <div className="round-stat">
                    <div className="round-stat-val">{roundEndData.elapsed}s</div>
                    <div className="round-stat-lbl">Time Taken</div>
                  </div>
                  <div className="round-stat">
                    <div className="round-stat-val" style={{color:"#a855f7"}}>+{roundEndData.points}</div>
                    <div className="round-stat-lbl">Points</div>
                  </div>
                </div>
                <div className="effort-msg">{roundEndData.msg}</div>
                <div className="round-end-btns">
                  <button className="btn-secondary" onClick={handleRestart}>Exit</button>
                  <button className="btn-primary" onClick={handleNextRound}>
                    {currentRound>=ROUNDS_PER_SESSION?"View Results →":"Next Round →"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── DASHBOARD ── */}
      {phase===PHASE.DASHBOARD && (
        <div className="dashboard">
          <div className="dash-header">
            <div className="dash-title">Session Complete! 🎊</div>
            <div className="dash-sub">Performance report · {levelRef.current.label} level</div>
          </div>

          {/* Score ring */}
          <div className="dash-hero" style={{"--accent":lv.accent,"--pct":accuracy}}>
            <div className="dash-score-ring">
              <div className="dash-score-inner">
                <div className="dash-score-num">{accuracy}%</div>
                <div className="dash-score-lbl">Accuracy</div>
              </div>
            </div>
            <div className="dash-stars-total">{"⭐".repeat(Math.round(totalStars/Math.max(sessionHistory.length,1)))}</div>
            <div className="dash-stars-lbl">Average {(totalStars/Math.max(sessionHistory.length,1)).toFixed(1)} stars per round · {sessionScore} total points</div>
          </div>

          {/* Stats grid */}
          <div className="dash-grid">
            <div className="dash-stat-card">
              <div className="dash-stat-icon">✅</div>
              <div className="dash-stat-val" style={{color:"#22c55e"}}>{totalCorrect}/{ROUNDS_PER_SESSION}</div>
              <div className="dash-stat-lbl">Correct Answers</div>
            </div>
            <div className="dash-stat-card">
              <div className="dash-stat-icon">⏱</div>
              <div className="dash-stat-val">{avgTime}s</div>
              <div className="dash-stat-lbl">Avg Response Time</div>
            </div>
            <div className="dash-stat-card">
              <div className="dash-stat-icon">🎯</div>
              <div className="dash-stat-val" style={{color:"#a855f7"}}>{sessionScore}</div>
              <div className="dash-stat-lbl">Total Points</div>
            </div>
            <div className="dash-stat-card">
              <div className="dash-stat-icon">🌟</div>
              <div className="dash-stat-val" style={{color:"#f59e0b"}}>{totalStars}</div>
              <div className="dash-stat-lbl">Stars Earned</div>
            </div>
          </div>

          {/* Bar chart */}
          <div className="dash-chart-card">
            <div className="dash-chart-title">📊 Round-by-Round Performance</div>
            <div className="chart-bars">
              {sessionHistory.map((r,i)=>(
                <div key={i} className="chart-bar-wrap">
                  <div
                    className="chart-bar correct-bar"
                    style={{height:`${(r.correct/1)*maxBar}px`}}
                  />
                  <div className="chart-bar-lbl">R{i+1}</div>
                </div>
              ))}
            </div>
            <div className="chart-legend">
              <div className="chart-legend-item">
                <div className="chart-legend-dot" style={{background:"#22c55e"}}/>Correct
              </div>
              <div className="chart-legend-item">
                <div className="chart-legend-dot" style={{background:"#ef4444"}}/>Incorrect
              </div>
            </div>
          </div>

          {/* Effort message */}
          <div className="dash-effort-card">
            <div className="dash-effort-title">📋 For Parents & Teachers</div>
            <div className="dash-effort-text">{dashEffortMsg()}</div>
          </div>

          {/* Buttons */}
          <div className="dash-btns">
            <button className="btn-secondary" onClick={handleRestart}>Change Level</button>
            <button className="btn-primary" onClick={()=>{ stopGesture(); setPhase(PHASE.WELCOME); setCurrentRound(1); setSessionScore(0); setSessionHistory([]); }}>
              Play Again →
            </button>
          </div>
        </div>
      )}
    </>
  );
}
