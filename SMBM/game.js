
// ======= Game Setup (Div-based) =======
//const userNickname = decument.getElementById("nickaname").value;
const gameArea = document.getElementById('gameArea');
const playerEl = document.getElementById('player');
const healthFill = document.getElementById('healthFill');
const healthPerc = document.getElementById('healthPerc');
const levelNum = document.getElementById('levelNum');
const hasKeyEl = document.getElementById('hasKey');
const weaponSlots = Array.from(document.querySelectorAll('.weapon-slot'));
const doorEl = document.getElementById('door');
const keyEl = document.getElementById('key');

const AREA_W = gameArea.clientWidth;
const AREA_H = gameArea.clientHeight;

// Player state
let player = {
  x: 80, y: 80, w: 28, h: 28,
  speed: 3.6,
  health: 100,
  maxHealth: 100,
  facing: {x:1,y:0}, // direction for shooting
  inventory: [], // weapons owned
  currentWeaponIdx: 0,
  hasKey: false
};

// Weapon definitions
const WEAPONS_DEF = [
  { id:'pistol', name:'Pistol', color:'#2b8cff', bulletSpeed:6, dmg:8, icon:'P' },
  { id:'shotgun', name:'Shotgun', color:'#ff6b6b', bulletSpeed:5, dmg:18, icon:'S' },
  { id:'smg', name:'SMG', color:'#9b59b6', bulletSpeed:9, dmg:6, icon:'M' },
  { id:'laser', name:'Laser', color:'#ffd54d', bulletSpeed:12, dmg:4, icon:'L' },
];

// start with pistol
player.inventory.push(WEAPONS_DEF[0]);

// bullets
let bullets = [];      // player bullets
let eBullets = [];     // enemy bullets

// keyboard & double-tap detection for facing change
let keys = {};
let lastTap = { ArrowUp:0, ArrowDown:0, ArrowLeft:0, ArrowRight:0 };
const DOUBLE_TAP_TIME = 300; // ms

// enemies
let enemies = [];
const TOTAL_ENEMIES = 10;
const ALERT_RADIUS = 160; // px
const ENEMY_FIRE_INTERVAL = 1000; // ms average

// walls (example dungeon) - x,y,w,h
const wallsDef = [
  // outer border (thin)
  {x:0,y:0,w:AREA_W,h:14},
  {x:0,y:AREA_H-14,w:AREA_W,h:14},
  {x:0,y:0,w:14,h:AREA_H},
  {x:AREA_W-14,y:0,w:14,h:AREA_H},

  // inner structures (corridors)
  {x:80,y:60,w:AREA_W-160,h:12},
  {x:80,y:160,w:12,h:260},
  {x:AREA_W-92,y:160,w:12,h:260},
  {x:200,y:AREA_H-180,w:AREA_W-400,h:12},
  {x:360,y:260,w:150,h:12},
  {x:580,y:360,w:12,h:140}
];
/*
function handleStart(){
  if(userNickname.trim() != ""){
    runGame();
  }
  else{
    alert("input Nickname")
  }
}*/
    function createWallEls(){
      wallsDef.forEach(w=>{
        const d = document.createElement('div');
        d.className = 'wall';
        d.style.left = w.x+'px';
        d.style.top = w.y+'px';
        d.style.width = w.w+'px';
        d.style.height = w.h+'px';
        gameArea.appendChild(d);
      });
    }
    createWallEls();

    // place door fixed at right center (already in HTML, but set coordinates)
    doorEl.style.left = (AREA_W - 120) + 'px';
    doorEl.style.top = (AREA_H/2 - 32) + 'px';

    // place key in guarded area
    keyEl.style.left = Math.floor(AREA_W*0.35) + 'px';
    keyEl.style.top = Math.floor(AREA_H*0.22) + 'px';

    // helper rect collision
    function rectsOverlap(a,b){
      return !(a.left >= b.right || a.right <= b.left || a.top >= b.bottom || a.bottom <= b.top);
    }
    function getRectFromState(s){ return {left:s.x, top:s.y, right:s.x+s.w, bottom:s.y+s.h}; }

    // spawn enemies with positions (some near key area)
    function spawnEnemies(){
      enemies = [];
      for(let i=0;i<TOTAL_ENEMIES;i++){
        // choose area: some around key area, others scattered
        let x,y;
        if(i < 6){ // guard key area (first few)
          x = (AREA_W*0.3) + Math.random()*120;
          y = (AREA_H*0.15) + Math.random()*100;
        } else {
          x = 60 + Math.random()*(AREA_W-140);
          y = 60 + Math.random()*(AREA_H-140);
        }
        // avoid walls and player spawn
        x = Math.max(30, Math.min(AREA_W-60, x));
        y = Math.max(30, Math.min(AREA_H-60, y));
        const special = (i % 7 === 0); // every 7th is special (gives +10% max health)
        const el = document.createElement('div');
        el.className = 'enemy' + (special ? ' special' : '');
        el.style.left = x + 'px';
        el.style.top = y + 'px';
        el.textContent = special ? '★' : '';
        gameArea.appendChild(el);

        enemies.push({
          id: i,
          el,
          x, y, w:26, h:26,
          speed: special?1.2:1.0,
          hp: special?70:40,
          special,
          state: 'idle', // idle, alert, pursuing
          lastFire: performance.now() - Math.random()*ENEMY_FIRE_INTERVAL
        });
      }
    }
    spawnEnemies();

    // place a few weapon drops on the map (they turn available when player touches)
    const weaponDrops = [];
    function createWeaponDrops(){
      // drop a couple of weapons on map (not the starting pistol)
      const positions = [
        {x: AREA_W*0.22, y: AREA_H*0.68},
        {x: AREA_W*0.62, y: AREA_H*0.32},
        {x: AREA_W*0.8, y: AREA_H*0.72}
      ];
      positions.forEach((p, idx)=>{
        const el = document.createElement('div');
        el.className = 'weapon-drop';
        el.style.left = p.x + 'px';
        el.style.top = p.y + 'px';
        el.textContent = idx+1;
        gameArea.appendChild(el);
        weaponDrops.push({el, x:p.x, y:p.y, w:20, h:20, weapon: WEAPONS_DEF[(idx+1) % WEAPONS_DEF.length]});
      });
    }
    createWeaponDrops();

    // populate top UI with pistol initially
    function refreshWeaponBar(){
      for(let i=0; i<weaponSlots.length; i++){
        const slot = weaponSlots[i];
        slot.innerHTML = '';
        slot.classList.remove('active');
        if(player.inventory[i]){
          const w = player.inventory[i];
          slot.style.background = w.color;
          slot.textContent = w.icon;
          slot.title = w.name;
        } else {
          slot.style.background = 'var(--slot-bg)';
          slot.textContent = '';
          slot.title = '';
        }
      }
      // mark active
      weaponSlots[player.currentWeaponIdx]?.classList.add('active');
    }
    refreshWeaponBar();

    // clicking weapon slots selects weapon
    weaponSlots.forEach((slot, idx)=>{
      slot.addEventListener('click', ()=>{
        if(player.inventory[idx]){
          player.currentWeaponIdx = idx;
          refreshWeaponBar();
        }
      });
    });

    // G key to cycle weapons
    document.addEventListener('keydown', (e)=>{
      if(e.key === 'g' || e.key === 'G'){
        if(player.inventory.length > 0){
          player.currentWeaponIdx = (player.currentWeaponIdx + 1) % player.inventory.length;
          refreshWeaponBar();
        }
      }
    });

    // keyboard movement + double-tap facing
    document.addEventListener('keydown', e =>{
      if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)){
        const now = performance.now();
        const last = lastTap[e.key] || 0;
        if(now - last < DOUBLE_TAP_TIME){
          // double-tap detected -> set facing direction (normalize)
          if(e.key === 'ArrowUp') player.facing = {x:0,y:-1};
          if(e.key === 'ArrowDown') player.facing = {x:0,y:1};
          if(e.key === 'ArrowLeft') player.facing = {x:-1,y:0};
          if(e.key === 'ArrowRight') player.facing = {x:1,y:0};
          // visual rotate
          rotatePlayerToFacing();
        }
        lastTap[e.key] = now;
      }
      // shooting
      if(e.code === 'Space') {
        e.preventDefault();
        playerShoot();
      }
      keys[e.key] = true;
    });
    document.addEventListener('keyup', e => { keys[e.key] = false });

    // rotate player div to facing for visual hint
    function rotatePlayerToFacing(){
      const ang = Math.atan2(player.facing.y, player.facing.x) * 180 / Math.PI;
      playerEl.style.transform = `rotate(${ang}deg)`;
    }

    // PLAYER movement & collision
    function movePlayer(){
      let dx = 0, dy = 0;
      if(keys['ArrowLeft'] || keys['a'] || keys['A']) dx -= player.speed;
      if(keys['ArrowRight'] || keys['d'] || keys['D']) dx += player.speed;
      if(keys['ArrowUp'] || keys['w'] || keys['W']) dy -= player.speed;
      if(keys['ArrowDown'] || keys['s'] || keys['S']) dy += player.speed;

      // normalize diagonal to avoid faster diagonal movement
      if(dx !== 0 && dy !== 0){
        const f = 1/Math.sqrt(2);
        dx *= f; dy *= f;
      }

      // tentative new pos
      let nx = player.x + dx;
      let ny = player.y + dy;

      // bounds
      nx = Math.max(2, Math.min(AREA_W - player.w - 2, nx));
      ny = Math.max(2, Math.min(AREA_H - player.h - 2, ny));

      // collision with walls
      const pRect = {left:nx,top:ny,right:nx+player.w,bottom:ny+player.h};
      let collided = false;
      for(const w of wallsDef){
        const wRect = {left:w.x,top:w.y,right:w.x+w.w,bottom:w.y+w.h};
        if(rectsOverlap(pRect,wRect)){ collided = true; break; }
      }
      if(!collided){
        player.x = nx; player.y = ny;
        playerEl.style.left = player.x + 'px';
        playerEl.style.top = player.y + 'px';
        if(dx !== 0 || dy !== 0){
          // set facing to movement direction gradually
          player.facing = {x: dx === 0 ? player.facing.x : (dx>0?1:-1), y: dy === 0 ? player.facing.y : (dy>0?1:-1)};
        }
      }
    }

    // PLAYER shooting
    function playerShoot(){
      const weapon = player.inventory[player.currentWeaponIdx];
      if(!weapon) return;
      // spawn bullet centered on player
      const bx = player.x + player.w/2 - 4;
      const by = player.y + player.h/2 - 4;
      const angle = Math.atan2(player.facing.y, player.facing.x);
      const vx = Math.cos(angle) * weapon.bulletSpeed;
      const vy = Math.sin(angle) * weapon.bulletSpeed;

      const el = document.createElement('div');
      el.className = 'bullet';
      el.style.left = bx + 'px';
      el.style.top = by + 'px';
      el.style.background = weapon.color;
      gameArea.appendChild(el);

      bullets.push({el, x:bx, y:by, vx, vy, dmg:weapon.dmg});
    }

    // enemy AI & shooting
    function enemyShootAt(enemy){
      const angle = Math.atan2((player.y + player.h/2) - (enemy.y + enemy.h/2), (player.x + player.w/2) - (enemy.x + enemy.w/2));
      const speed = enemy.special ? 4 : 2;
      const vx = Math.cos(angle) * speed;
      const vy = Math.sin(angle) * speed;
      const el = document.createElement('div');
      el.className = 'ebullet';
      el.style.left = (enemy.x + enemy.w/2 - 4) + 'px';
      el.style.top = (enemy.y + enemy.h/2 - 4) + 'px';
      gameArea.appendChild(el);
      eBullets.push({el, x:enemy.x + enemy.w/2 -4, y:enemy.y + enemy.h/2 -4, vx, vy, dmg: enemy.special ? 12 : 8});
    }

    // enemies update
    function updateEnemies(now){
      enemies.forEach(enemy=>{
        // distance to player
        const dx = (player.x + player.w/2) - (enemy.x + enemy.w/2);
        const dy = (player.y + player.h/2) - (enemy.y + enemy.h/2);
        const dist = Math.sqrt(dx*dx + dy*dy);

        if(dist < ALERT_RADIUS){
          enemy.state = 'pursue';
        } else {
          enemy.state = 'idle';
        }

        if(enemy.state === 'pursue'){
          // move towards player with simple collision-avoidance by walls
          const nx = enemy.x + (dx/dist) * enemy.speed;
          const ny = enemy.y + (dy/dist) * enemy.speed;
          enemyShootAt(enemy)
          // avoid walls (very simple)
          const eRect = {left:nx,top:ny,right:nx+enemy.w,bottom:ny+enemy.h};
          let coll = false;
          for(const w of wallsDef){
            const wRect = {left:w.x,top:w.y,right:w.x+w.w,bottom:w.y+w.h};
            if(rectsOverlap(eRect, wRect)){ coll = true; break; }
          }
          if(!coll){ enemy.x = nx; enemy.y = ny; enemy.el.style.left = enemy.x + 'px'; enemy.el.style.top = enemy.y + 'px'; }
        }

        // handle shooting interval
        if(now - enemy.lastFire > ENEMY_FIRE_INTERVAL + (Math.random()*600 - 300) && enemy.state === 'pursue'){
          // only shoot if player in roughly line-of-sight (not blocked by wall) - simplified
          //enemyShootAt(enemy);
          enemy.lastFire = now;
        }
      });
    }

    // bullets movement & collision
    function updateBullets(){
      // player bullets -> enemies
      for(let i=bullets.length-1;i>=0;i--){
        const b = bullets[i];
        b.x += b.vx; b.y += b.vy;
        b.el.style.left = b.x + 'px'; b.el.style.top = b.y + 'px';
        const bRect = {left:b.x,top:b.y,right:b.x+8,bottom:b.y+8};

        // remove if outside area
        if(b.x < -20 || b.y < -20 || b.x > AREA_W+20 || b.y > AREA_H+20){
          b.el.remove(); bullets.splice(i,1); continue;
        }

        // collision with walls
        let hitWall = false;
        for(const w of wallsDef){
          const wRect = {left:w.x,top:w.y,right:w.x+w.w,bottom:w.y+w.h};
          if(rectsOverlap(bRect,wRect)){ hitWall = true; break;}
        }
        if(hitWall){ b.el.remove(); bullets.splice(i,1); continue; }

        // collision with enemies
        for(let j=enemies.length-1;j>=0;j--){
          const en = enemies[j];
          const enRect = {left:en.x,top:en.y,right:en.x+en.w,bottom:en.y+en.h};
          if(rectsOverlap(bRect,enRect)){
            // damage
            en.hp -= b.dmg;
            // remove bullet
            b.el.remove(); bullets.splice(i,1);
            // if enemy dead
            if(en.hp <= 0){
              // if special -> give player +10% maxHealth and spawn weapon in UI
              if(en.special){
                player.maxHealth = Math.round(player.maxHealth * 1.1);
                player.health = Math.min(player.maxHealth, player.health + Math.round(player.maxHealth*0.05));
                // add a new weapon to inventory (choose next available)
                const newW = WEAPONS_DEF[(Math.floor(Math.random()*WEAPONS_DEF.length))];
                // if not already owned, push
                if(!player.inventory.find(v=>v.id===newW.id)){
                  player.inventory.push(newW);
                  // show notify by briefly highlighting slot
                }
                refreshWeaponUI();
              }

              // remove enemy element and from array
              en.el.remove();
              enemies.splice(j,1);
            }
            break;
          }
        }
      }

      // enemy bullets -> player
      for(let i=eBullets.length-1;i>=0;i--){
        const b = eBullets[i];
        b.x += b.vx; b.y += b.vy;
        b.el.style.left = b.x + 'px'; b.el.style.top = b.y + 'px';
        const bRect = {left:b.x,top:b.y,right:b.x+8,bottom:b.y+8};

        // remove if outside
        if(b.x < -20 || b.y < -20 || b.x > AREA_W+20 || b.y > AREA_H+20){
          b.el.remove(); eBullets.splice(i,1); continue;
        }

        // collision with walls
        let hitWall = false;
        for(const w of wallsDef){
          const wRect = {left:w.x,top:w.y,right:w.x+w.w,bottom:w.y+w.h};
          if(rectsOverlap(bRect,wRect)){ hitWall = true; break;}
        }
        if(hitWall){ b.el.remove(); eBullets.splice(i,1); continue; }

        // collision with player
        const pRect = {left:player.x, top:player.y, right:player.x+player.w, bottom:player.y+player.h};
        if(rectsOverlap(bRect, pRect)){
          player.health -= b.dmg;
          if(player.health < 0) player.health = 0;
          b.el.remove(); eBullets.splice(i,1);
          updateHealthUI();
          // if dead -> game over
          if(player.health <= 0){
            gameOver();
          }
        }
      }
    }

    // weapon drop pickup (touch to add to inventory)
    function checkWeaponDrops(){
      weaponDrops.forEach((wd, idx)=>{
        const wRect = {left:wd.x, top:wd.y, right:wd.x+wd.w, bottom:wd.y+wd.h};
        const pRect = {left:player.x, top:player.y, right:player.x+player.w, bottom:player.y+player.h};
        if(rectsOverlap(wRect,pRect)){
          // add to inventory if not present
          if(!player.inventory.find(v=>v.id === wd.weapon.id)){
            player.inventory.push(wd.weapon);
            refreshWeaponUI();
          }
          // remove drop element
          wd.el.remove();
          weaponDrops.splice(idx,1);
        }
      });
    }

    // picking key
    function checkKeyPickup(){
      if(player.hasKey) return;
      const keyRect = keyEl.getBoundingClientRect();
      const areaRect = gameArea.getBoundingClientRect();
      const keyState = {left: keyEl.offsetLeft, top: keyEl.offsetTop, right: keyEl.offsetLeft+24, bottom: keyEl.offsetTop+24};
      const pRect = {left:player.x, top:player.y, right:player.x+player.w, bottom:player.y+player.h};
      if(rectsOverlap(keyState, pRect)){
        player.hasKey = true;
        keyEl.remove();
        hasKeyEl.textContent = 'Yes';
      }
    }

    // check door open condition
    function checkDoorOpen(){
      if(!player.hasKey) return;
      // if player close enough to door center
      const doorRect = {left: doorEl.offsetLeft, top: doorEl.offsetTop, right: doorEl.offsetLeft + doorEl.offsetWidth, bottom: doorEl.offsetTop + doorEl.offsetHeight};
      const pRect = {left:player.x, top:player.y, right:player.x+player.w, bottom:player.y+player.h};
      // simple distance-based check
      const dx = (player.x + player.w/2) - (doorEl.offsetLeft + doorEl.offsetWidth/2);
      const dy = (player.y + player.h/2) - (doorEl.offsetTop + doorEl.offsetHeight/2);
      const dist = Math.sqrt(dx*dx + dy*dy);
      if(dist < 60){
        // animate door opening
        doorEl.classList.add('opening');
        setTimeout(()=>{
          doorEl.classList.add('open');
          doorEl.classList.remove('opening');
          // level complete
          levelComplete();
        }, 450);
      }
    }

    // refresh UI
    function updateHealthUI(){
      const perc = Math.round((player.health/player.maxHealth)*100);
      healthFill.style.width = perc + '%';
      healthPerc.textContent = perc + '%';
    }

    // refresh weapon UI (slots)
    function refreshWeaponUI(){
      for(let i=0;i<weaponSlots.length;i++){
        const slot = weaponSlots[i];
        const w = player.inventory[i];
        slot.style.background = w ? w.color : '';
        slot.textContent = w ? w.icon : '';
        slot.title = w ? w.name : '';
        slot.classList.toggle('active', player.currentWeaponIdx === i);
      }
    }

    // game over / level complete
    function gameOver(){
      alert('You died. Game Over.');
      window.location.reload();
    }
    function levelComplete(){
      alert('You opened the door and rescued her! Level Complete!');
      // reload or proceed
      window.location.reload();
    }

    // initial UI update
    updateHealthUI();
    refreshWeaponUI();

    // weaponDrops array was created earlier
    // main loop
    function gameLoop(now){
      movePlayer();
      updateEnemies(now || performance.now());
      updateBullets();
      checkWeaponDrops();
      checkKeyPickup();
      checkDoorOpen();
      updateHealthUI();
      requestAnimationFrame(gameLoop);
    }
    requestAnimationFrame(gameLoop);