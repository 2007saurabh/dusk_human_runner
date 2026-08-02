(function(){
  "use strict";

  // ---------------------------------------------------------------
  // Setup
  // ---------------------------------------------------------------
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const LOGICAL_W = 900, LOGICAL_H = 320;
  const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 2));
  canvas.width = LOGICAL_W * dpr;
  canvas.height = LOGICAL_H * dpr;
  ctx.scale(dpr, dpr);

  const GROUND_Y = LOGICAL_H - 46;

  const COLORS = {
    skyTop:'#160f2e', skyMid:'#6a2c5c', skyLow:'#ff7a4a',
    sun:'#ffd166', ground:'#1b1330', groundLine:'#ff9e5e',
    silhouette:'#100b1f', boost:'#ff5e62', brake:'#7c9fff'
  };

  const ENVIRONMENTS = [
    { name:'DUSK', skyTop:'#160f2e', skyMid:'#6a2c5c', skyLow:'#ff7a4a', sun:'#ffd166', ground:'#1b1330', groundLine:'#ff9e5e', silhouette:'#100b1f', boost:'#ff5e62', brake:'#7c9fff', moon:false, stars:0 },
    { name:'TWILIGHT', skyTop:'#20123d', skyMid:'#4d2c72', skyLow:'#f06a5b', sun:'#ffd48d', ground:'#17132c', groundLine:'#ffb66d', silhouette:'#140d22', boost:'#ff7c6b', brake:'#90caff', moon:false, stars:0 },
    { name:'MIDNIGHT', skyTop:'#060816', skyMid:'#17213d', skyLow:'#3d4f8c', sun:'#dce7ff', ground:'#0b1224', groundLine:'#6d79b3', silhouette:'#0e1324', boost:'#ff7b7b', brake:'#8ff1ff', moon:true, stars:18 },
    { name:'DAWN', skyTop:'#1c1636', skyMid:'#4b3c91', skyLow:'#ff6b8b', sun:'#ffe7a9', ground:'#23184b', groundLine:'#ff9ccf', silhouette:'#1a1230', boost:'#ff6e8d', brake:'#72d7ff', moon:false, stars:0 }
  ];
  let currentEnvironmentIndex = 0;
  let currentEnvironmentName = ENVIRONMENTS[0].name;

  function applyEnvironment(index){
    const safeIndex = Math.max(0, Math.min(index, ENVIRONMENTS.length - 1));
    const env = ENVIRONMENTS[safeIndex];
    COLORS.skyTop = env.skyTop;
    COLORS.skyMid = env.skyMid;
    COLORS.skyLow = env.skyLow;
    COLORS.sun = env.sun;
    COLORS.ground = env.ground;
    COLORS.groundLine = env.groundLine;
    COLORS.silhouette = env.silhouette;
    COLORS.boost = env.boost;
    COLORS.brake = env.brake;
    currentEnvironmentIndex = safeIndex;
    currentEnvironmentName = env.name;
    const envChip = document.getElementById('envChip');
    if(envChip) envChip.textContent = env.name;
  }

  applyEnvironment(0);

  // ---------------------------------------------------------------
  // Audio (simple generated beeps, no external assets)
  // ---------------------------------------------------------------
  let actx = null, muted = false;
  function ensureAudio(){ if(!actx){ try{ actx = new (window.AudioContext||window.webkitAudioContext)(); }catch(e){} } }
  function beep(freq, dur, type, vol, glideTo){
    if(muted || !actx) return;
    const o = actx.createOscillator();
    const g = actx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, actx.currentTime);
    if(glideTo) o.frequency.linearRampToValueAtTime(glideTo, actx.currentTime + dur);
    g.gain.setValueAtTime(vol||0.06, actx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dur);
    o.connect(g); g.connect(actx.destination);
    o.start(); o.stop(actx.currentTime + dur);
  }
  const sfx = {
    jump: ()=>beep(340,0.12,'sine',0.05,620),
    hit: ()=>beep(160,0.28,'square',0.07,60),
    tick: ()=>beep(880,0.08,'sine',0.04)
  };

  document.getElementById('muteBtn').addEventListener('click', ()=>{
    muted = !muted;
    document.getElementById('muteBtn').textContent = muted ? '🔇' : '🔈';
  });

  // ---------------------------------------------------------------
  // Input
  // ---------------------------------------------------------------
  const keys = { up:false, down:false, left:false, right:false };

  function handleKey(code, isDown){
    switch(code){
      case 'ArrowUp': case 'Space': case 'KeyW':
        if(isDown) onUpPressed();
        keys.up = isDown; break;
      case 'ArrowDown': case 'KeyS':
        keys.down = isDown; break;
      case 'ArrowLeft': case 'KeyA':
        keys.left = isDown; break;
      case 'ArrowRight': case 'KeyD':
        keys.right = isDown; break;
      default: return;
    }
  }

  window.addEventListener('keydown', (e)=>{
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
    handleKey(e.code, true);
  }, {passive:false});
  
  window.addEventListener('keyup', (e)=>{
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
    handleKey(e.code, false);
  }, {passive:false});
  window.addEventListener('click', () => {
        handleKey('Space', true);
        setTimeout(() => handleKey('Space', false), 50);
    });

  function bindTouch(id, downFn, upFn){
    const el = document.getElementById(id);
    const start = (e)=>{ e.preventDefault(); downFn(); };
    const end = (e)=>{ e.preventDefault(); upFn && upFn(); };
    el.addEventListener('touchstart', start, {passive:false});
    el.addEventListener('touchend', end, {passive:false});
    el.addEventListener('mousedown', start);
    el.addEventListener('mouseup', end);
    el.addEventListener('mouseleave', end);
  }
  bindTouch('tUp', ()=>{ onUpPressed(); keys.up = true; }, ()=>keys.up=false);
  bindTouch('tDown', ()=>keys.down=true, ()=>keys.down=false);
  bindTouch('tLeft', ()=>keys.left=true, ()=>keys.left=false);
  bindTouch('tRight', ()=>keys.right=true, ()=>keys.right=false);

  function onUpPressed(){
    ensureAudio();
    if(state === 'START' || state === 'GAMEOVER'){ startGame(); return; }
    if(state === 'PLAYING' && player.onGround && !player.jumping){
      player.jumping = true;
      player.vy = -640;
      sfx.jump();
    }
  }

  // ---------------------------------------------------------------
  // Background: clean sunset sky (no moving hills - kept simple/clear)
  // ---------------------------------------------------------------
  let skyGrad = null;
  function buildSkyGradient(){
    const env = ENVIRONMENTS[currentEnvironmentIndex];
    skyGrad = ctx.createLinearGradient(0,0,0,GROUND_Y);
    skyGrad.addColorStop(0, env.skyTop);
    skyGrad.addColorStop(0.55, env.skyMid);
    skyGrad.addColorStop(1, env.skyLow);
  }

  function drawBackground(t){
    buildSkyGradient();
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0,0,LOGICAL_W,GROUND_Y+6);

    const env = ENVIRONMENTS[currentEnvironmentIndex];
    const sunX = LOGICAL_W*0.72;
    const sunY = GROUND_Y - 46;

    if(env.stars > 0){
      ctx.save();
      ctx.fillStyle = 'rgba(247,236,217,0.85)';
      for(let i=0;i<env.stars;i++){
        const sx = (i * 97) % LOGICAL_W;
        const sy = 24 + ((i * 53) % 110);
        const size = (i % 3 === 0) ? 1.2 : 0.8;
        ctx.beginPath(); ctx.arc(sx, sy + Math.sin(t + i)*2, size, 0, Math.PI*2); ctx.fill();
      }
      ctx.restore();
    }

    const pulse = 1 + Math.sin(t*1.4)*0.04;
    const r = 34*pulse;
    if(env.moon){
      const glow = ctx.createRadialGradient(sunX,sunY,0,sunX,sunY,r*3.2);
      glow.addColorStop(0,'rgba(221,235,255,0.55)');
      glow.addColorStop(1,'rgba(221,235,255,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(sunX,sunY,r*3.2,0,Math.PI*2); ctx.fill();
      ctx.fillStyle = '#eef4ff';
      ctx.beginPath(); ctx.arc(sunX,sunY,r,0,Math.PI*2); ctx.fill();
    } else {
      const glow = ctx.createRadialGradient(sunX,sunY,0,sunX,sunY,r*3.2);
      glow.addColorStop(0,'rgba(255,209,102,0.55)');
      glow.addColorStop(1,'rgba(255,209,102,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(sunX,sunY,r*3.2,0,Math.PI*2); ctx.fill();
      ctx.fillStyle = env.sun;
      ctx.beginPath(); ctx.arc(sunX,sunY,r,0,Math.PI*2); ctx.fill();
    }

    ctx.fillStyle = env.ground;
    ctx.fillRect(0,GROUND_Y,LOGICAL_W,LOGICAL_H-GROUND_Y);
    ctx.fillStyle = env.groundLine;
    ctx.fillRect(0,GROUND_Y,LOGICAL_W,3);
  }

  function drawGroundDashes(offset){
    ctx.fillStyle = COLORS.groundLine + '55';
    const gap = 46, w = 20;
    let start = offset % gap;
    for(let x=start; x<LOGICAL_W; x+=gap){
      ctx.fillRect(x, GROUND_Y+14, w, 3);
    }
  }

  // ---------------------------------------------------------------
  // Player (human runner, drawn procedurally)
  // ---------------------------------------------------------------
  const player = {
    x: 86,
    standH: 50, duckH: 28, w: 16,
    y: GROUND_Y - 50,
    vy: 0,
    jumping: false,
    ducking: false,
    onGround: true,
    runPhase: 0
  };

  function playerHeight(){ return player.ducking && player.onGround ? player.duckH : player.standH; }
  function playerFeetY(){ return player.jumping ? player.y + player.standH : GROUND_Y; }
  function playerHitbox(){
    const h = player.jumping ? player.standH-6 : playerHeight();
    const y = player.jumping ? player.y : GROUND_Y - h;
    const inset = 4;
    return { x: player.x+inset, y: y+inset, w: player.w-inset, h: h-inset*1.2 };
  }

  function drawRunner(x, groundBaseY, h, t, ducking, jumping, leanBoost){
    const col = COLORS.silhouette;
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineCap = 'round';
    ctx.lineWidth = 4.5;

    const cx = x + 8;
    const hipY = groundBaseY - h*0.42;
    const headR = 7;
    const lean = ducking ? 0.55 : (0.12 + leanBoost*0.22);

    const neckX = cx + h*0.18*lean;
    const neckY = hipY - h*0.34;
    const headX = neckX + h*0.10*lean;
    const headY = neckY - headR - 2;

    // legs
    ctx.beginPath();
    if(jumping){
      const k1 = Math.sin(t*0.6)*0.3;
      ctx.moveTo(cx, hipY); ctx.lineTo(cx - 5, hipY + h*0.30 + k1*4);
      ctx.lineTo(cx - 9, hipY + h*0.18 + k1*4);
      ctx.moveTo(cx, hipY); ctx.lineTo(cx + 7, hipY + h*0.26 - k1*4);
      ctx.lineTo(cx + 12, hipY + h*0.40 - k1*4);
    } else {
      const swing = Math.sin(t);
      const legLen = h*0.42;
      const footY = hipY + legLen;
      ctx.moveTo(cx, hipY);
      ctx.lineTo(cx + swing*9, hipY + legLen*0.55);
      ctx.lineTo(cx + swing*13, footY);
      ctx.moveTo(cx, hipY);
      ctx.lineTo(cx - swing*9, hipY + legLen*0.55);
      ctx.lineTo(cx - swing*13, footY);
    }
    ctx.stroke();

    // torso
    ctx.beginPath();
    ctx.moveTo(cx, hipY);
    ctx.lineTo(neckX, neckY);
    ctx.stroke();

    // arms
    ctx.beginPath();
    const armSwing = jumping ? 0.6 : -Math.sin(t);
    const shoulderX = neckX, shoulderY = neckY + h*0.06;
    ctx.moveTo(shoulderX, shoulderY);
    ctx.lineTo(shoulderX + armSwing*10, shoulderY + h*0.20);
    ctx.moveTo(shoulderX, shoulderY);
    ctx.lineTo(shoulderX - armSwing*10, shoulderY + h*0.20 - (jumping?6:0));
    ctx.stroke();

    // head
    ctx.beginPath();
    ctx.arc(headX, headY, headR, 0, Math.PI*2);
    ctx.fill();
  }

  // ---------------------------------------------------------------
  // Obstacles (animals)
  // ---------------------------------------------------------------
  function drawContactShadow(cx, halfW, alpha){
    ctx.save();
    ctx.fillStyle = `rgba(0,0,0,${alpha==null?0.32:alpha})`;
    ctx.beginPath();
    ctx.ellipse(cx, GROUND_Y+2, halfW, halfW*0.26, 0, 0, Math.PI*2);
    ctx.fill();
    ctx.restore();
  }
  function shadedFill(x0,y0,x1,y1){
    const g = ctx.createLinearGradient(x0,y0,x1,y1);
    g.addColorStop(0, '#352a4d');
    g.addColorStop(1, COLORS.silhouette);
    return g;
  }

  function drawTurtle(o, t){
    const c = COLORS.silhouette;
    ctx.fillStyle = c; ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.lineCap='round';
    const baseY = GROUND_Y - 4;
    drawContactShadow(o.x+o.w/2, o.w*0.46, 0.3);
    ctx.fillStyle = shadedFill(o.x, baseY-18, o.x, baseY-2);
    ctx.beginPath();
    ctx.ellipse(o.x+o.w/2, baseY-9, o.w/2, 9, 0, 0, Math.PI*2);
    ctx.fill();
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(o.x+o.w-2, baseY-12, 4.5, 0, Math.PI*2);
    ctx.fill();
    const legPh = Math.sin(t*1.5);
    for(let i=0;i<2;i++){
      const lx = o.x + 7 + i*(o.w-16);
      ctx.beginPath();
      ctx.moveTo(lx, baseY-4);
      ctx.lineTo(lx + (i?1:-1)*legPh*2, baseY);
      ctx.stroke();
    }
  }

  function drawDog(o, t){
    const c = COLORS.silhouette;
    ctx.fillStyle = c; ctx.strokeStyle = c; ctx.lineWidth = 3.4; ctx.lineCap='round';
    const baseY = GROUND_Y - 2;
    const bodyTop = baseY - o.h*0.55;
    drawContactShadow(o.x+o.w*0.42, o.w*0.5, 0.3);
    ctx.fillStyle = shadedFill(o.x, bodyTop-o.h*0.1, o.x, bodyTop+o.h*0.35);
    ctx.beginPath();
    ctx.ellipse(o.x+o.w*0.42, bodyTop+ o.h*0.18, o.w*0.42, o.h*0.22, 0, 0, Math.PI*2);
    ctx.fill();
    ctx.fillStyle = c;
    // head
    ctx.beginPath();
    ctx.arc(o.x+o.w*0.86, bodyTop+2, 7, 0, Math.PI*2);
    ctx.fill();
    // ear
    ctx.beginPath();
    ctx.moveTo(o.x+o.w*0.90,bodyTop-3);
    ctx.lineTo(o.x+o.w*0.97,bodyTop-11);
    ctx.lineTo(o.x+o.w*0.83,bodyTop-6);
    ctx.closePath(); ctx.fill();
    // tail
    ctx.beginPath();
    ctx.moveTo(o.x+1, bodyTop+o.h*0.12);
    ctx.quadraticCurveTo(o.x-9, bodyTop-4, o.x-6, bodyTop-12);
    ctx.stroke();
    // legs trot
    const ph = Math.sin(t*1.8);
    [0.18,0.62].forEach((fx,i)=>{
      const lx = o.x + o.w*fx;
      const sw = (i?ph:-ph)*3;
      ctx.beginPath();
      ctx.moveTo(lx, bodyTop+o.h*0.30);
      ctx.lineTo(lx+sw, baseY);
      ctx.stroke();
    });
  }

  function drawDogPack(o,t){
    drawDog({x:o.x, w:o.w*0.55, h:o.h}, t);
    drawDog({x:o.x+o.w*0.45, w:o.w*0.55, h:o.h}, t+1.6);
  }

  function drawGoose(o, t){
    const c = COLORS.silhouette;
    ctx.fillStyle = c; ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.lineCap='round';
    const bob = Math.sin(t*3)*3;
    const cy = o.y + o.h/2 + bob;
    const cx = o.x + o.w/2;
    drawContactShadow(cx, o.w*0.22, 0.16);
    ctx.fillStyle = shadedFill(cx, cy-o.h*0.3, cx, cy+o.h*0.3);
    ctx.beginPath();
    ctx.ellipse(cx, cy, o.w*0.32, o.h*0.30, 0, 0, Math.PI*2);
    ctx.fill();
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(cx+o.w*0.36, cy-4, 4, 0, Math.PI*2);
    ctx.fill();
    const wingFlap = Math.sin(t*9)*8;
    ctx.beginPath();
    ctx.moveTo(cx-2, cy-3);
    ctx.lineTo(cx-o.w*0.4, cy-10-wingFlap);
    ctx.lineTo(cx-o.w*0.1, cy);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx-2, cy+3);
    ctx.lineTo(cx-o.w*0.4, cy+10+wingFlap);
    ctx.lineTo(cx-o.w*0.1, cy+2);
    ctx.closePath(); ctx.fill();
  }

  const OBSTACLE_TYPES = [
    { key:'turtle',  w:30, h:20, floorOffset:0,  minScore:0,   draw:drawTurtle },
    { key:'dog',     w:32, h:34, floorOffset:0,  minScore:0,   draw:drawDog },
    { key:'dogpack', w:56, h:34, floorOffset:0,  minScore:140, draw:drawDogPack },
    { key:'goose',   w:34, h:24, floorOffset:36, minScore:170, draw:drawGoose }
  ];

  // ---------------------------------------------------------------
  // Game state
  // ---------------------------------------------------------------
  const STORAGE_KEY = 'dusk-dash-best-score';

  function loadBestScore(){
    try{
      const saved = localStorage.getItem(STORAGE_KEY);
      if(saved === null) return 0;
      const parsed = Number(saved);
      return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : 0;
    } catch(e){
      return 0;
    }
  }

  function saveBestScore(value){
    try{
      localStorage.setItem(STORAGE_KEY, String(Math.floor(value)));
    } catch(e){}
  }

  let state = 'START'; // START | PLAYING | GAMEOVER
  let score = 0, best = loadBestScore();
  let speed = 0;
  const BASE_SPEED = 200, MAX_SPEED = 560;
  let obstacles = [];
  let distSinceSpawn = 0;
  let nextSpawnGap = 320;
  let dashOffset = 0, bgTime = 0;
  let lastTickScore = 0;
  
  // Auto-speed increase variables
  let gameTime = 0;
  const AUTO_SPEED_INCREASE_RATE = 0.8; // Speed increase per second
  const AUTO_SPEED_CAP = 400; // Maximum auto-speed increase

  const startOverlay = document.getElementById('startOverlay');
  const overOverlay = document.getElementById('overOverlay');
  const scoreVal = document.getElementById('scoreVal');
  const bestVal = document.getElementById('bestVal');
  const speedChip = document.getElementById('speedChip');
  const finalScore = document.getElementById('finalScore');
  const finalBest = document.getElementById('finalBest');

  function resetGame(){
    score = 0; speed = BASE_SPEED;
    obstacles = [];
    distSinceSpawn = 0; nextSpawnGap = 320;
    player.y = GROUND_Y - player.standH;
    player.vy = 0; player.jumping = false; player.ducking = false;
    player.onGround = true; player.runPhase = 0;
    lastTickScore = 0;
    gameTime = 0; // Reset game time
    applyEnvironment(0);
  }

  function startGame(){
    ensureAudio();
    resetGame();
    state = 'PLAYING';
    startOverlay.classList.add('hidden');
    overOverlay.classList.add('hidden');
  }

  function endGame(){
    state = 'GAMEOVER';
    sfx.hit();
    const roundedScore = Math.floor(score);
    if(roundedScore > best){
      best = roundedScore;
      saveBestScore(best);
    }
    finalScore.textContent = roundedScore;
    finalBest.textContent = best;
    overOverlay.classList.remove('hidden');
  }

  function pickObstacleType(){
    const avail = OBSTACLE_TYPES.filter(t => score >= t.minScore);
    return avail[Math.floor(Math.random()*avail.length)];
  }

  function spawnObstacle(){
    const type = pickObstacleType();
    const y = GROUND_Y - type.h - type.floorOffset;
    obstacles.push({
      type, x: LOGICAL_W + 10, y, w: type.w, h: type.h, t: Math.random()*10
    });
  }

  function currentSpeedMultiplier(){
    if(keys.right && !keys.left) return 1.6;
    if(keys.left && !keys.right) return 0.6;
    return 1;
  }
  function currentScoreMultiplier(){
    if(keys.right && !keys.left) return 2.0;
    if(keys.left && !keys.right) return 0.5;
    return 1;
  }

  function updatePlayer(dt){
    if(keys.down && player.onGround && !player.jumping){
      player.ducking = true;
    } else if(!keys.down){
      player.ducking = false;
    }

    if(player.jumping){
      let g = 1750;
      if(keys.down) g = 3400; // fast-fall dive
      player.vy += g*dt;
      player.y += player.vy*dt;
      const standTop = GROUND_Y - player.standH;
      if(player.y >= standTop){
        player.y = standTop;
        player.jumping = false;
        player.vy = 0;
        player.onGround = true;
      } else {
        player.onGround = false;
      }
    } else {
      player.y = GROUND_Y - playerHeight();
    }

    const speedFactor = speed/BASE_SPEED;
    player.runPhase += dt*8*speedFactor;
  }

  function rectsOverlap(a,b){
    return a.x < b.x+b.w && a.x+a.w > b.x && a.y < b.y+b.h && a.y+a.h > b.y;
  }

  function update(dt){
    bgTime += dt;
    gameTime += dt; // Track total game time
    
    // Auto-speed increase - gradually increases base speed over time
    const autoSpeedBonus = Math.min(gameTime * AUTO_SPEED_INCREASE_RATE, AUTO_SPEED_CAP);
    const baseSpeedWithAuto = BASE_SPEED + autoSpeedBonus;
    
    const speedMult = currentSpeedMultiplier();
    const scoreMult = currentScoreMultiplier();
    const targetSpeed = Math.min(baseSpeedWithAuto + Math.min(score,4500)*0.03, MAX_SPEED) * speedMult;
    speed += (targetSpeed - speed)*Math.min(1, dt*4);
    speed = Math.max(110, Math.min(speed, MAX_SPEED));

    score += dt*10*scoreMult;
    if(Math.floor(score/300) > Math.floor(lastTickScore/300)){ sfx.tick(); }
    lastTickScore = score;

    const environmentIndex = Math.min(Math.floor(score / 1800), ENVIRONMENTS.length - 1);
    if(environmentIndex !== currentEnvironmentIndex){ applyEnvironment(environmentIndex); }

    dashOffset -= speed*dt;

    updatePlayer(dt);

    distSinceSpawn += speed*dt;
    if(distSinceSpawn >= nextSpawnGap){
      spawnObstacle();
      distSinceSpawn = 0;
      nextSpawnGap = 260 + Math.random()*260;
    }

    for(let i=obstacles.length-1;i>=0;i--){
      const o = obstacles[i];
      o.x -= speed*dt;
      o.t += dt;
      if(o.x + o.w < -20) obstacles.splice(i,1);
    }

    const pBox = playerHitbox();
    for(const o of obstacles){
      const oBox = { x:o.x+4, y:o.y+3, w:o.w-8, h:o.h-5 };
      if(rectsOverlap(pBox, oBox)){ endGame(); break; }
    }
  }

  // ---------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------
  function render(){
    drawBackground(bgTime);
    drawGroundDashes(dashOffset);

    // obstacles
    obstacles.forEach(o => o.type.draw(o, o.t));

    // boost trail
    const feetY = playerFeetY();
    const drawH = player.jumping ? player.standH : playerHeight();
    if(state==='PLAYING' && keys.right && !keys.left){
      ctx.globalAlpha = 0.18;
      for(let i=1;i<=3;i++){
        drawRunner(player.x - i*9, feetY, drawH, player.runPhase - i*0.5, player.ducking, player.jumping, 1);
      }
      ctx.globalAlpha = 1;
    }

    const leanBoost = keys.right && !keys.left ? 1 : 0;
    drawRunner(player.x, feetY, drawH, player.runPhase, player.ducking, player.jumping, leanBoost);

    // HUD text
    scoreVal.textContent = Math.floor(score);
    bestVal.textContent = 'BEST ' + Math.max(best, Math.floor(score));
    
    // Show auto-speed increase in HUD
    const autoSpeedBonus = Math.min(gameTime * AUTO_SPEED_INCREASE_RATE, AUTO_SPEED_CAP);
    const autoSpeedDisplay = Math.floor(autoSpeedBonus / 10) * 10; // Round to nearest 10
    
    if(keys.right && !keys.left){
      speedChip.textContent = `BOOST ×2 [+${autoSpeedDisplay}]`;
      speedChip.className='speed-chip boost';
    } else if(keys.left && !keys.right){
      speedChip.textContent = `BRAKE ×0.5 [+${autoSpeedDisplay}]`;
      speedChip.className='speed-chip brake';
    } else {
      speedChip.textContent = `×1 [+${autoSpeedDisplay}]`;
      speedChip.className='speed-chip';
    }
  }

  // ---------------------------------------------------------------
  // Loop
  // ---------------------------------------------------------------
  let last = performance.now();
  function loop(now){
    let dt = (now - last)/1000;
    dt = Math.min(dt, 0.04);
    last = now;

    if(state === 'PLAYING'){
      update(dt);
    } else {
      bgTime += dt;
      dashOffset -= 40*dt;
      player.runPhase += dt*4;
    }
    render();
    requestAnimationFrame(loop);
  }

  // initial idle pose
  player.y = GROUND_Y - player.standH;
  requestAnimationFrame(loop);

})();