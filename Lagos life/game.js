(() => {
  "use strict";

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const $ = (id) => document.getElementById(id);

  const SAVE_KEY = "lagos-life-simulator-save-v1";
  const AUTH_KEY = "lagos-life-simulator-registration-v1";
  const API_TOKEN_KEY = "lagos-life-simulator-api-token-v1";
  const API_BASE = location.protocol === "http:" || location.protocol === "https:" ? "/api" : null;
  const WORLD = { w: 2400, h: 1800 };
  const TILE_W = 64, TILE_H = 32;
  const player = { x: 1040, y: 560, speed: 185, energy: 100, direction: 0 };
  const state = {
    cash: 100000, energy: 100, mission: "intro", deliveryStage: 0,
    hasApartment: true, jobCount: 0, level: 1, profileName: "New Ikeja Resident", lastSave: 0,
    inventory: {}
  };
  let audioContext = null, musicTimer = null, musicStep = 0;
  const musicNotes = [261.63, 329.63, 392, 493.88, 392, 329.63, 293.66, 392];

  async function apiRequest(path, options={}) {
    if(!API_BASE) throw new Error("Backend unavailable");
    const headers={"Content-Type":"application/json",...(options.headers||{})};
    const token=localStorage.getItem(API_TOKEN_KEY);
    if(token)headers.Authorization=`Bearer ${token}`;
    const response=await fetch(`${API_BASE}${path}`,{...options,headers});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||"Backend request failed");
    return data;
  }

  function playMusicNote() {
    if(!audioContext) return;
    const now=audioContext.currentTime, oscillator=audioContext.createOscillator(), gain=audioContext.createGain();
    oscillator.type="sine";
    oscillator.frequency.value=musicNotes[musicStep%musicNotes.length];
    gain.gain.setValueAtTime(0.0001,now);
    gain.gain.exponentialRampToValueAtTime(0.045,now+0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001,now+0.7);
    oscillator.connect(gain);gain.connect(audioContext.destination);oscillator.start(now);oscillator.stop(now+0.75);
    musicStep++;
  }
  async function toggleMusic(force=null) {
    const button=$("music-button"), shouldPlay=force===null?!button.getAttribute("aria-pressed")==="true":force;
    if(shouldPlay) {
      const AudioContext=window.AudioContext||window.webkitAudioContext;
      if(!AudioContext){showToast("Music is not supported in this browser.");return;}
      audioContext=audioContext||new AudioContext();
      await audioContext.resume();
      if(!musicTimer){playMusicNote();musicTimer=setInterval(playMusicNote,800);}
    } else if(audioContext) {
      clearInterval(musicTimer);musicTimer=null;await audioContext.suspend();
    }
    button.setAttribute("aria-pressed",String(shouldPlay));
    button.setAttribute("aria-label",shouldPlay?"Turn music off":"Turn music on");
    button.classList.toggle("active",shouldPlay);
  }

  const registrationScreen = $("registration-screen");
  const registrationForm = $("registration-form");
  const registrationError = $("registration-error");
  const loginForm = $("login-form");
  const loginError = $("login-error");
  const resetForm = $("reset-form");
  const resetError = $("reset-error");
  const dateOfBirth = $("resident-dob");
  dateOfBirth.max = new Date().toISOString().slice(0,10);

  function calculateAge(value) {
    const birthDate = new Date(`${value}T00:00:00`);
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const birthdayPassed = today.getMonth() > birthDate.getMonth() || (today.getMonth() === birthDate.getMonth() && today.getDate() >= birthDate.getDate());
    if(!birthdayPassed)age--;
    return Number.isNaN(age) ? -1 : age;
  }

  function makeSalt() {
    const bytes=new Uint8Array(16);crypto.getRandomValues(bytes);
    return Array.from(bytes,value=>value.toString(16).padStart(2,"0")).join("");
  }
  async function hashPassword(password,salt) {
    const data=new TextEncoder().encode(`${salt}:${password}`);
    const digest=await crypto.subtle.digest("SHA-256",data);
    return Array.from(new Uint8Array(digest),value=>value.toString(16).padStart(2,"0")).join("");
  }
  function showAuthMode(mode) {
    const login=mode==="login";
    const reset=mode==="reset";
    registrationForm.classList.toggle("hidden",login||reset);
    loginForm.classList.toggle("hidden",!login||reset);
    resetForm.classList.toggle("hidden",!reset);
    $("register-tab").classList.toggle("active",!login&&!reset);
    $("login-tab").classList.toggle("active",login||reset);
    $("register-tab").setAttribute("aria-selected",String(!login));
    $("login-tab").setAttribute("aria-selected",String(login||reset));
    $("registration-title").textContent=reset?"Reset your password":login?"Welcome back":"Create your resident profile";
    $("login-error").textContent="";
    $("registration-error").textContent="";
    resetError.textContent="";
  }
  $("register-tab").onclick=()=>showAuthMode("register");
  $("login-tab").onclick=()=>showAuthMode("login");
  $("forgot-password").onclick=()=>showAuthMode("reset");
  $("back-to-login").onclick=()=>showAuthMode("login");

  function loadRegistration() {
    try {
      const registration=JSON.parse(localStorage.getItem(AUTH_KEY));
      if(registration && registration.ageVerified && registration.name) {
        state.profileName=registration.name;
        registrationScreen.classList.add("hidden");
      }
    } catch(e) { console.warn("Registration could not be loaded",e); }
  }

  registrationForm.addEventListener("submit",async event=>{
    event.preventDefault();
    registrationError.textContent="";
    const name=$("resident-name").value.trim();
    const email=$("resident-email").value.trim();
    const password=$("resident-password").value;
    const age=calculateAge(dateOfBirth.value);
    if(!name||!email||!password||!dateOfBirth.value||!$("age-confirmation").checked) {
      registrationError.textContent="Complete every field and confirm that you are 18 or older.";
      return;
    }
    if(!$("resident-email").checkValidity()) {
      registrationError.textContent="Enter a valid email address.";
      return;
    }
    if(password.length<6) {
      registrationError.textContent="Your password must be at least 6 characters.";
      return;
    }
    if(age<18) {
      registrationError.textContent="You must be 18 or older to enter Lagos Life.";
      return;
    }
    state.profileName=name;
    try {
      const salt=makeSalt(),passwordHash=await hashPassword(password,salt);
      localStorage.setItem(AUTH_KEY,JSON.stringify({name,email:email.toLowerCase(),passwordHash,salt,ageVerified:true,ageVerifiedAt:Date.now()}));
      apiRequest("/register",{method:"POST",body:JSON.stringify({name,email:email.toLowerCase(),passwordHash,salt,ageVerified:true})}).then(()=>apiRequest("/login",{method:"POST",body:JSON.stringify({email:email.toLowerCase(),passwordHash})})).then(data=>localStorage.setItem(API_TOKEN_KEY,data.token)).catch(()=>{});
      registrationScreen.classList.add("hidden");
      saveGame();
    } catch(e) {
      registrationError.textContent="Registration could not be saved on this browser.";
    }
  });
  loginForm.addEventListener("submit",async event=>{
    event.preventDefault();loginError.textContent="";
    const email=$("login-email").value.trim().toLowerCase(),password=$("login-password").value;
    try {
      const account=JSON.parse(localStorage.getItem(AUTH_KEY)||"null");
      if(!account||!account.passwordHash||account.email!==email) throw new Error("invalid");
      const passwordHash=await hashPassword(password,account.salt);
      if(passwordHash!==account.passwordHash) throw new Error("invalid");
      apiRequest("/login",{method:"POST",body:JSON.stringify({email,passwordHash})}).then(data=>localStorage.setItem(API_TOKEN_KEY,data.token)).catch(()=>{});
      state.profileName=account.name;registrationScreen.classList.add("hidden");loadGame();updateUI();
    } catch(e) {
      loginError.textContent="Email or password is incorrect.";
    }
  });
  resetForm.addEventListener("submit",async event=>{
    event.preventDefault();resetError.textContent="";
    const email=$("reset-email").value.trim().toLowerCase(),password=$("reset-password").value,confirmation=$("reset-confirm").value;
    if(password.length<6){resetError.textContent="Your password must be at least 6 characters.";return;}
    if(password!==confirmation){resetError.textContent="The passwords do not match.";return;}
    try {
      const account=JSON.parse(localStorage.getItem(AUTH_KEY)||"null");
      if(!account||account.email!==email) throw new Error("invalid");
      const salt=makeSalt(),passwordHash=await hashPassword(password,salt);
      localStorage.setItem(AUTH_KEY,JSON.stringify({...account,passwordHash,salt}));
      showAuthMode("login");$("login-email").value=email;showToast("Password reset. You can now log in.");
    } catch(e) {
      resetError.textContent="We could not find an account with that email on this device.";
    }
  });

  const places = [
    { id:"apartment", name:"YOUR APARTMENT", x:1040, y:560, w:150, h:104, color:"#c77d4a", roof:"#e7a66e", type:"home", label:"HOME" },
    { id:"shop", name:"MAMA TITI'S STORE", x:1200, y:520, w:145, h:94, color:"#c69a48", roof:"#edc76e", type:"shop", label:"STORE" },
    { id:"job", name:"IKEJA JOB CENTRE", x:580, y:520, w:160, h:100, color:"#577f78", roof:"#85aaa0", type:"job", label:"JOBS" },
    { id:"busstop", name:"ALLEN BUS STOP", x:1230, y:820, w:150, h:72, color:"#8a7655", roof:"#b6a17b", type:"bus", label:"BUS STOP" },
    { id:"clinic", name:"COMMUNITY CLINIC", x:450, y:900, w:145, h:92, color:"#7796a2", roof:"#b4d0d7", type:"clinic", label:"CLINIC" }
  ];
  const transportRoutes = [
    {name:"Ikeja to Yaba", fare:500, destination:"Yaba Tech Hub", x:250, y:900},
    {name:"Ikeja to Lagos Island", fare:700, destination:"Marina Towers", x:520, y:260},
    {name:"Ikeja to Lekki", fare:1000, destination:"Lekki Startup Campus", x:1620, y:560},
    {name:"Ikeja to Ajah", fare:1200, destination:"Ajah Trade Centre", x:2200, y:700}
  ];
  const districts = [
    {name:"APAPA", subtitle:"PORT & LOGISTICS", x:180, y:360, color:"#bd805e"},
    {name:"LAGOS ISLAND", subtitle:"MARINA BUSINESS DISTRICT", x:520, y:250, color:"#d5a74d"},
    {name:"VICTORIA ISLAND", subtitle:"FINANCE & COMMERCE", x:820, y:180, color:"#6f9e96"},
    {name:"IKOYI", subtitle:"RESIDENTIAL & EMBASSIES", x:1120, y:260, color:"#809c76"},
    {name:"YABA", subtitle:"TECH & INNOVATION", x:250, y:890, color:"#758db0"},
    {name:"SURULERE", subtitle:"SPORTS & CULTURE", x:520, y:1120, color:"#bb806f"},
    {name:"IKEJA", subtitle:"AIRPORT & BUSINESS HUB", x:900, y:700, color:"#d19e50"},
    {name:"MARYLAND", subtitle:"MIXED BUSINESS DISTRICT", x:1340, y:780, color:"#7ba08c"},
    {name:"GBAGADA", subtitle:"RESIDENTIAL & RETAIL", x:1660, y:980, color:"#a67e9b"},
    {name:"LEKKI PHASE 1", subtitle:"STARTUPS & LIFESTYLE", x:1620, y:350, color:"#6f9aa8"},
    {name:"AJAH", subtitle:"COASTAL GROWTH CORRIDOR", x:2070, y:570, color:"#bd9561"},
    {name:"FESTAC", subtitle:"COMMUNITY & TRADE", x:170, y:1450, color:"#858f70"}
  ];
  places.push(
    {id:"balogun-market",name:"BALOGUN MARKET",x:520,y:520,w:175,h:108,color:"#a96552",roof:"#e2a04e",type:"market",label:"MARKET",goods:[{name:"Ankara fabric",price:18000},{name:"Leather sandals",price:8500},{name:"Beaded bag",price:12000}]},
    {id:"mile12-market",name:"MILE 12 MARKET",x:1450,y:1040,w:180,h:110,color:"#688652",roof:"#d7ad4d",type:"market",label:"MARKET",goods:[{name:"Rice bag",price:12000},{name:"Fresh tomatoes",price:4500},{name:"Plantain bunch",price:3500}]},
    {id:"computer-village",name:"COMPUTER VILLAGE",x:1620,y:760,w:180,h:115,color:"#536f87",roof:"#88b3bd",type:"market",label:"TECH MARKET",goods:[{name:"Android phone",price:85000},{name:"Power bank",price:12000},{name:"Wireless earbuds",price:7000}]},
    {id:"quilox",name:"QUILOX",x:1250,y:330,w:155,h:105,color:"#6a3e68",roof:"#e05b8f",type:"club",label:"QUILOX",area:"VI",entry:8000},
    {id:"rhapsodys",name:"RHAPSODY'S",x:1080,y:430,w:160,h:108,color:"#684d36",roof:"#e0a84a",type:"club",label:"RHAPSODY'S",area:"VI",entry:5000},
    {id:"deuces",name:"DEUCES LOUNGE",x:700,y:780,w:165,h:108,color:"#3e5d6e",roof:"#d25f58",type:"club",label:"DEUCES",area:"IKEJA",entry:4000},
    {id:"marina-office",name:"MARINA TOWERS",x:520,y:260,w:150,h:115,color:"#607d8b",roof:"#a7c0c6",type:"office",label:"OFFICE"},
    {id:"vi-office",name:"VI BUSINESS CENTRE",x:1030,y:260,w:160,h:120,color:"#557f78",roof:"#8bb9ad",type:"office",label:"OFFICE"},
    {id:"alausa-office",name:"ALAUSA SECRETARIAT",x:1080,y:860,w:175,h:125,color:"#687b86",roof:"#a9b9bd",type:"office",label:"OFFICE"},
    {id:"yaba-office",name:"YABA TECH HUB",x:250,y:900,w:150,h:105,color:"#4e7892",roof:"#8db4c4",type:"office",label:"TECH"},
    {id:"lekki-office",name:"LEKKI STARTUP CAMPUS",x:1620,y:560,w:165,h:112,color:"#5d887b",roof:"#98c0a3",type:"office",label:"OFFICE"},
    {id:"ajah-office",name:"AJAH TRADE CENTRE",x:2200,y:700,w:160,h:110,color:"#8b765d",roof:"#c4a278",type:"office",label:"TRADE"}
  );
  const trees = [];
  for (let i=0;i<75;i++) {
    const x = 100 + ((i*197) % 1580);
    const y = 90 + ((i*113) % 1220);
    if (Math.abs(x-890)>170 || Math.abs(y-710)>130) trees.push({x,y,r:10+(i%4)*2});
  }
  const roads = [
    {x:0,y:650,w:1800,h:112},
    {x:800,y:0,w:115,h:1400},
    {x:250,y:360,w:1150,h:70},
    {x:330,y:1040,w:1180,h:70},
    {x:80,y:410,w:2050,h:82},
    {x:260,y:1450,w:1850,h:78},
    {x:1500,y:90,w:92,h:1420},
    {x:2050,y:180,w:82,h:1250}
  ];
  for(let i=trees.length-1;i>=0;i--) {
    const tree=trees[i];
    if(roads.some(road=>tree.x>=road.x-24&&tree.x<=road.x+road.w+24&&tree.y>=road.y-24&&tree.y<=road.y+road.h+24)) trees.splice(i,1);
  }
  const traffic = [
    {x:180,y:704,speed:115,dir:1,color:"#d7b13d",axis:"x",kind:"car",min:0,max:1800},
    {x:1510,y:720,speed:92,dir:-1,color:"#c85c45",axis:"x",kind:"car",min:0,max:1800},
    {x:850,y:180,speed:105,dir:1,color:"#e1e1d6",axis:"y",kind:"car",min:0,max:1400},
    {x:875,y:1240,speed:78,dir:-1,color:"#4c8a91",axis:"y",min:0,max:1400},
    {x:400,y:395,speed:68,dir:1,color:"#b86a9c",axis:"x",min:250,max:1400}
  ];
  const pedestrians = [
    {x:780,y:800,color:"#b8d4c5",skin:"#8f5a3c",speed:18,dir:1,phase:0},
    {x:1100,y:870,color:"#a76c54",skin:"#6f432f",speed:14,dir:-1,phase:1.4},
    {x:530,y:600,color:"#e5d5a1",skin:"#a86d48",speed:21,dir:1,phase:2.6},
    {x:1300,y:540,color:"#d98d70",skin:"#7f4e38",speed:16,dir:-1,phase:3.7}
  ];

  let camera = {x:0,y:0}, dpr=1, width=0, height=0;
  let joystick = {x:0,y:0,active:false,pointer:null};
  const keys = new Set();
  let nearby = null, lastTime = 0, toastTimer = null;
  let modalOpen = false;
  let chatTimer=null;
  const chatMessageIds=new Set();

  function formatChatTime(timestamp) {
    return new Date(timestamp).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"});
  }
  function renderChat(messages) {
    const box=$("chat-messages");
    let hasNew=false;
    messages.forEach(message=>{
      if(chatMessageIds.has(message.id))return;
      chatMessageIds.add(message.id);hasNew=true;
      if(box.querySelector(".chat-empty"))box.replaceChildren();
      const row=document.createElement("div");
      row.className=`chat-message${message.name===state.profileName?" chat-message-own":""}`;
      const meta=document.createElement("div");meta.className="chat-message-meta";
      const name=document.createElement("strong");name.textContent=message.name||"Resident";
      const time=document.createElement("span");time.textContent=formatChatTime(message.createdAt);
      meta.append(name,time);
      const bubble=document.createElement("div");bubble.className="chat-message-bubble";bubble.textContent=message.text;
      row.append(meta,bubble);box.appendChild(row);
    });
    if(!chatMessageIds.size&&messages.length===0){const empty=document.createElement("div");empty.className="chat-empty";empty.textContent="No messages yet. Say hello to Lagos!";box.appendChild(empty);}
    if(hasNew)box.scrollTop=box.scrollHeight;
  }
  async function loadChat() {
    try {
      const data=await apiRequest("/chat");
      renderChat(data.messages||[]);
      $("chat-status").textContent="Connected · Lagos residents";
    } catch(error) {
      $("chat-status").textContent="Login required · reconnecting";
    }
  }
  function openChat() {
    $("chat-panel").classList.remove("hidden");
    $("chat-button").setAttribute("aria-expanded","true");
    $("menu-panel").classList.add("hidden");
    $("chat-input").focus();
    loadChat();
    if(!chatTimer)chatTimer=setInterval(loadChat,2500);
  }
  function closeChat() {
    $("chat-panel").classList.add("hidden");
    $("chat-button").setAttribute("aria-expanded","false");
  }
  $("chat-button").onclick=()=>$("chat-panel").classList.contains("hidden")?openChat():closeChat();
  $("close-chat").onclick=closeChat;
  $("chat-form").addEventListener("submit",async event=>{
    event.preventDefault();
    const input=$("chat-input"),text=input.value.trim();
    if(!text)return;
    const submit=event.currentTarget.querySelector("button");submit.disabled=true;
    try {
      const data=await apiRequest("/chat",{method:"POST",body:JSON.stringify({text})});
      input.value="";
      renderChat([data.message]);
    } catch(error) {showToast(error.message||"Could not send message.");}
    finally {submit.disabled=false;input.focus();}
  });

  const places = [
    { id:"apartment", name:"YOUR APARTMENT", x:1040, y:560, w:150, h:104, color:"#c77d4a", roof:"#e7a66e", type:"home", label:"HOME" },
    { id:"shop", name:"MAMA TITI'S STORE", x:1200, y:520, w:145, h:94, color:"#c69a48", roof:"#edc76e", type:"shop", label:"STORE" },
    { id:"job", name:"IKEJA JOB CENTRE", x:580, y:520, w:160, h:100, color:"#577f78", roof:"#85aaa0", type:"job", label:"JOBS" },
    { id:"busstop", name:"ALLEN BUS STOP", x:1230, y:820, w:150, h:72, color:"#8a7655", roof:"#b6a17b", type:"bus", label:"BUS STOP" },
    { id:"clinic", name:"COMMUNITY CLINIC", x:450, y:900, w:145, h:92, color:"#7796a2", roof:"#b4d0d7", type:"clinic", label:"CLINIC" }
  ];
  const transportRoutes = [
    {name:"Ikeja to Yaba", fare:500, destination:"Yaba Tech Hub", x:250, y:900},
    {name:"Ikeja to Lagos Island", fare:700, destination:"Marina Towers", x:520, y:260},
    {name:"Ikeja to Lekki", fare:1000, destination:"Lekki Startup Campus", x:1620, y:560},
    {name:"Ikeja to Ajah", fare:1200, destination:"Ajah Trade Centre", x:2200, y:700}
  ];
  const districts = [
    {name:"APAPA", subtitle:"PORT & LOGISTICS", x:180, y:360, color:"#bd805e"},
    {name:"LAGOS ISLAND", subtitle:"MARINA BUSINESS DISTRICT", x:520, y:250, color:"#d5a74d"},
    {name:"VICTORIA ISLAND", subtitle:"FINANCE & COMMERCE", x:820, y:180, color:"#6f9e96"},
    {name:"IKOYI", subtitle:"RESIDENTIAL & EMBASSIES", x:1120, y:260, color:"#809c76"},
    {name:"YABA", subtitle:"TECH & INNOVATION", x:250, y:890, color:"#758db0"},
    {name:"SURULERE", subtitle:"SPORTS & CULTURE", x:520, y:1120, color:"#bb806f"},
    {name:"IKEJA", subtitle:"AIRPORT & BUSINESS HUB", x:900, y:700, color:"#d19e50"},
    {name:"MARYLAND", subtitle:"MIXED BUSINESS DISTRICT", x:1340, y:780, color:"#7ba08c"},
    {name:"GBAGADA", subtitle:"RESIDENTIAL & RETAIL", x:1660, y:980, color:"#a67e9b"},
    {name:"LEKKI PHASE 1", subtitle:"STARTUPS & LIFESTYLE", x:1620, y:350, color:"#6f9aa8"},
    {name:"AJAH", subtitle:"COASTAL GROWTH CORRIDOR", x:2070, y:570, color:"#bd9561"},
    {name:"FESTAC", subtitle:"COMMUNITY & TRADE", x:170, y:1450, color:"#858f70"}
  ];
  places.push(
    {id:"balogun-market",name:"BALOGUN MARKET",x:520,y:520,w:175,h:108,color:"#a96552",roof:"#e2a04e",type:"market",label:"MARKET",goods:[{name:"Ankara fabric",price:18000},{name:"Leather sandals",price:8500},{name:"Beaded bag",price:12000}]},
    {id:"mile12-market",name:"MILE 12 MARKET",x:1450,y:1040,w:180,h:110,color:"#688652",roof:"#d7ad4d",type:"market",label:"MARKET",goods:[{name:"Rice bag",price:12000},{name:"Fresh tomatoes",price:4500},{name:"Plantain bunch",price:3500}]},
    {id:"computer-village",name:"COMPUTER VILLAGE",x:1620,y:760,w:180,h:115,color:"#536f87",roof:"#88b3bd",type:"market",label:"TECH MARKET",goods:[{name:"Android phone",price:85000},{name:"Power bank",price:12000},{name:"Wireless earbuds",price:7000}]},
    {id:"quilox",name:"QUILOX",x:1250,y:330,w:155,h:105,color:"#6a3e68",roof:"#e05b8f",type:"club",label:"QUILOX",area:"VI",entry:8000},
    {id:"rhapsodys",name:"RHAPSODY'S",x:1080,y:430,w:160,h:108,color:"#684d36",roof:"#e0a84a",type:"club",label:"RHAPSODY'S",area:"VI",entry:5000},
    {id:"deuces",name:"DEUCES LOUNGE",x:700,y:780,w:165,h:108,color:"#3e5d6e",roof:"#d25f58",type:"club",label:"DEUCES",area:"IKEJA",entry:4000},
    {id:"marina-office",name:"MARINA TOWERS",x:520,y:260,w:150,h:115,color:"#607d8b",roof:"#a7c0c6",type:"office",label:"OFFICE"},
    {id:"vi-office",name:"VI BUSINESS CENTRE",x:1030,y:260,w:160,h:120,color:"#557f78",roof:"#8bb9ad",type:"office",label:"OFFICE"},
    {id:"alausa-office",name:"ALAUSA SECRETARIAT",x:1080,y:860,w:175,h:125,color:"#687b86",roof:"#a9b9bd",type:"office",label:"OFFICE"},
    {id:"yaba-office",name:"YABA TECH HUB",x:250,y:900,w:150,h:105,color:"#4e7892",roof:"#8db4c4",type:"office",label:"TECH"},
    {id:"lekki-office",name:"LEKKI STARTUP CAMPUS",x:1620,y:560,w:165,h:112,color:"#5d887b",roof:"#98c0a3",type:"office",label:"OFFICE"},
    {id:"ajah-office",name:"AJAH TRADE CENTRE",x:2200,y:700,w:160,h:110,color:"#8b765d",roof:"#c4a278",type:"office",label:"TRADE"}
  );
  const trees = [];
  for (let i=0;i<75;i++) {
    const x = 100 + ((i*197) % 1580);
    const y = 90 + ((i*113) % 1220);
    if (Math.abs(x-890)>170 || Math.abs(y-710)>130) trees.push({x,y,r:10+(i%4)*2});
  }
  const roads = [
    {x:0,y:650,w:1800,h:112},
    {x:800,y:0,w:115,h:1400},
    {x:250,y:360,w:1150,h:70},
    {x:330,y:1040,w:1180,h:70},
    {x:80,y:410,w:2050,h:82},
    {x:260,y:1450,w:1850,h:78},
    {x:1500,y:90,w:92,h:1420},
    {x:2050,y:180,w:82,h:1250}
  ];
  for(let i=trees.length-1;i>=0;i--) {
    const tree=trees[i];
    if(roads.some(road=>tree.x>=road.x-24&&tree.x<=road.x+road.w+24&&tree.y>=road.y-24&&tree.y<=road.y+road.h+24)) trees.splice(i,1);
  }
  const traffic = [
    {x:180,y:704,speed:115,dir:1,color:"#d7b13d",axis:"x",kind:"car",min:0,max:1800},
    {x:1510,y:720,speed:92,dir:-1,color:"#c85c45",axis:"x",kind:"car",min:0,max:1800},
    {x:850,y:180,speed:105,dir:1,color:"#e1e1d6",axis:"y",kind:"car",min:0,max:1400},
    {x:875,y:1240,speed:78,dir:-1,color:"#4c8a91",axis:"y",min:0,max:1400},
    {x:400,y:395,speed:68,dir:1,color:"#b86a9c",axis:"x",min:250,max:1400}
  ];
  const pedestrians = [
    {x:780,y:800,color:"#b8d4c5",skin:"#8f5a3c",speed:18,dir:1,phase:0},
    {x:1100,y:870,color:"#a76c54",skin:"#6f432f",speed:14,dir:-1,phase:1.4},
    {x:530,y:600,color:"#e5d5a1",skin:"#a86d48",speed:21,dir:1,phase:2.6},
    {x:1300,y:540,color:"#d98d70",skin:"#7f4e38",speed:16,dir:-1,phase:3.7}
  ];

  let camera = {x:0,y:0}, dpr=1, width=0, height=0;
  let joystick = {x:0,y:0,active:false,pointer:null};
  const keys = new Set();
  let nearby = null, lastTime = 0, toastTimer = null;
  let modalOpen = false;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth; height = canvas.clientHeight;
    canvas.width = Math.round(width*dpr); canvas.height = Math.round(height*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
  }
  window.addEventListener("resize", resize);
  resize();

  function iso(x,y) { return {x:(x-y)*0.72, y:(x+y)*0.36}; }
  function worldToScreen(x,y) {
    const p=iso(x,y), c=iso(camera.x,camera.y);
    return {x:width/2+p.x-c.x, y:height/2+p.y-c.y};
  }
  function screenToWorld(sx,sy) {
    const c=iso(camera.x,camera.y);
    const ix=sx-width/2+c.x, iy=sy-height/2+c.y;
    const a=ix/0.72, b=iy/0.36;
    return {x:(a+b)/2,y:(b-a)/2};
  }
  function polygon(points, fill, stroke=null) {
    ctx.beginPath(); points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));
    ctx.closePath(); ctx.fillStyle=fill; ctx.fill();
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}
  }
  function drawGround() {
    ctx.fillStyle="#54765e"; ctx.fillRect(0,0,width,height);
    const minX=Math.floor((camera.x-850)/TILE_W)*TILE_W;
    const maxX=camera.x+850, minY=camera.y-700, maxY=camera.y+700;
    for(let y=minY;y<maxY;y+=TILE_H*2) for(let x=minX;x<maxX;x+=TILE_W*2) {
      const p=worldToScreen(x,y);
      polygon([{x:p.x,y:p.y},{x:p.x+TILE_W*1.44,y:p.y+TILE_H*.72},{x:p.x,y:p.y+TILE_H*1.44},{x:p.x-TILE_W*1.44,y:p.y+TILE_H*.72}], ((Math.floor(x/128)+Math.floor(y/64))%2===0)?"#5a7e62":"#52745b");
    }
    // Roads are drawn as broad isometric ribbons.
    roads.forEach((r,idx)=>{
      const a=worldToScreen(r.x,r.y), b=worldToScreen(r.x+r.w,r.y), c=worldToScreen(r.x+r.w,r.y+r.h), d=worldToScreen(r.x,r.y+r.h);
      polygon([a,b,c,d], "#454b4a");
      // road edge markings
      ctx.strokeStyle="#d8c58c";ctx.lineWidth=2;ctx.setLineDash([14,13]);
      ctx.beginPath();ctx.moveTo((a.x+d.x)/2,(a.y+d.y)/2);ctx.lineTo((b.x+c.x)/2,(b.y+c.y)/2);ctx.stroke();ctx.setLineDash([]);
    });
    // Sidewalk strips
    roads.forEach(r=>{
      const a=worldToScreen(r.x,r.y-13),b=worldToScreen(r.x+r.w,r.y-13);
      ctx.strokeStyle="#9b9a7b";ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
    });
    districts.forEach(d=>{
      const p=worldToScreen(d.x,d.y);
      ctx.fillStyle="rgba(8,20,20,.62)";ctx.fillRect(p.x-64,p.y-22,128,34);
      ctx.fillStyle=d.color;ctx.font="900 10px system-ui";ctx.textAlign="center";ctx.fillText(d.name,p.x,p.y-7);
      ctx.fillStyle="rgba(235,242,224,.78)";ctx.font="700 7px system-ui";ctx.fillText(d.subtitle,p.x,p.y+6);
    });
  }
  function drawTree(t) {
    const p=worldToScreen(t.x,t.y);
    ctx.fillStyle="rgba(15,30,18,.22)";ctx.beginPath();ctx.ellipse(p.x+5,p.y+8,t.r*1.2,t.r*.55,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#654b32";ctx.fillRect(p.x-3,p.y-13,6,18);
    ctx.fillStyle="#2f6847";ctx.beginPath();ctx.arc(p.x,p.y-17,t.r,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#4f8a58";ctx.beginPath();ctx.arc(p.x-5,p.y-21,t.r*.55,0,Math.PI*2);ctx.fill();
  }
  function drawBuilding(b) {
    const p=worldToScreen(b.x,b.y), w=b.w*.72, h=b.h*.72, depth=22;
    // shadow
    polygon([{x:p.x-w/2+9,y:p.y+depth},{x:p.x+w/2+12,y:p.y+depth},{x:p.x+w/2+25,y:p.y+h+depth+10},{x:p.x-w/2+25,y:p.y+h+depth+10}],"rgba(0,0,0,.18)");
    // walls
    polygon([{x:p.x-w/2,y:p.y},{x:p.x,y:p.y+h/2},{x:p.x,y:p.y+h/2+depth},{x:p.x-w/2,y:p.y+depth}],b.color);
    polygon([{x:p.x,y:p.y+h/2},{x:p.x+w/2,y:p.y},{x:p.x+w/2,y:p.y+depth},{x:p.x,y:p.y+h/2+depth}],"#795c49");
    // roof
    polygon([{x:p.x-w/2,y:p.y},{x:p.x,y:p.y-h/2},{x:p.x+w/2,y:p.y},{x:p.x,y:p.y+h/2}],b.roof,"rgba(30,30,30,.25)");
    const office=b.type==="office", floors=office?3:2, columns=office?3:2;
    for(let row=0;row<floors;row++) for(let column=0;column<columns;column++) {
      const leftX=p.x-w/2+(column+1)*w/(columns+1), leftY=p.y+depth+(row+1)*(h/2-depth)/(floors+1);
      polygon([{x:leftX-9,y:leftY-8},{x:leftX+2,y:leftY-3},{x:leftX+2,y:leftY+7},{x:leftX-9,y:leftY+2}],office?"#a8d0cf":"#f1d59d","rgba(30,45,43,.35)");
      const rightX=p.x+(column+1)*w/(columns+1)/2, rightY=p.y+h/2+(row+1)*(h/2-depth)/(floors+1);
      polygon([{x:rightX+2,y:rightY-8},{x:rightX+13,y:rightY-3},{x:rightX+13,y:rightY+7},{x:rightX+2,y:rightY+2}],office?"#92bfc2":"#e8c889","rgba(30,45,43,.35)");
    }
    // Main entrance and a small sign make each building read as a place, not a block.
    polygon([{x:p.x-8,y:p.y+depth-19},{x:p.x+5,y:p.y+depth-13},{x:p.x+5,y:p.y+depth+4},{x:p.x-8,y:p.y+depth-2}],"#48352b","rgba(20,25,24,.5)");
    ctx.fillStyle="#e6b75f";ctx.beginPath();ctx.arc(p.x+1,p.y+depth-5,1.5,0,Math.PI*2);ctx.fill();
    if(b.type==="shop") {
      polygon([{x:p.x-w/2+3,y:p.y+depth-25},{x:p.x-2,y:p.y+h/2+depth-13},{x:p.x-2,y:p.y+h/2+depth-5},{x:p.x-w/2+3,y:p.y+depth-17}],"#e6b34b");
      ctx.fillStyle="#fff2bd";ctx.font="900 6px system-ui";ctx.textAlign="center";ctx.fillText("SHOP",p.x-w/4,p.y+depth-25);
    }
    if(b.type==="market") {
      ctx.fillStyle="#e94f3d";ctx.fillRect(p.x-w/2+5,p.y+depth-25,w-10,6);
      ctx.fillStyle="#f5d477";ctx.font="900 6px system-ui";ctx.textAlign="center";ctx.fillText("OPEN MARKET",p.x,p.y+depth-27);
    }
    if(b.type==="club") {
      ctx.fillStyle="#ef5fbd";ctx.fillRect(p.x-w/2+4,p.y+depth-25,w-8,6);
      ctx.fillStyle="#ffe39a";ctx.font="900 6px system-ui";ctx.textAlign="center";ctx.fillText("NIGHTLIFE",p.x,p.y+depth-27);
      ctx.fillStyle="#f7b9f1";ctx.beginPath();ctx.arc(p.x-w/2+15,p.y+depth-31,2,0,Math.PI*2);ctx.arc(p.x+w/2-15,p.y+depth-31,2,0,Math.PI*2);ctx.fill();
    }
    if(office) {
      ctx.strokeStyle="#d5e6d3";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(p.x,p.y-h/2-2);ctx.lineTo(p.x,p.y-h/2-19);ctx.stroke();
      ctx.fillStyle="#e6b75f";ctx.beginPath();ctx.arc(p.x,p.y-h/2-21,3,0,Math.PI*2);ctx.fill();
    }
    ctx.fillStyle="#f5e7bd";ctx.font="bold 9px system-ui";ctx.textAlign="center";ctx.fillText(b.label,p.x,p.y-h/2-8);
  }
  function drawCar(x,y,color,angle=0) {
    const p=worldToScreen(x,y);ctx.save();ctx.translate(p.x,p.y);ctx.rotate(angle);
    ctx.fillStyle="rgba(0,0,0,.28)";ctx.beginPath();ctx.ellipse(0,9,27,6,0,0,Math.PI*2);ctx.fill();
    polygon([{x:-25,y:-5},{x:-18,y:-13},{x:11,y:-14},{x:23,y:-5},{x:25,y:6},{x:17,y:11},{x:-19,y:11},{x:-26,y:5}],color,"#202b2b");
    polygon([{x:-13,y:-11},{x:7,y:-12},{x:15,y:-5},{x:-17,y:-5}],"#9fc2c2","#314b50");
    ctx.fillStyle="#dbe8df";ctx.fillRect(-17,-3,32,3);
    ctx.fillStyle="#f7d36b";ctx.fillRect(18,-2,4,4);
    ctx.fillStyle="#e86a51";ctx.fillRect(-24,-2,4,4);
    ctx.fillStyle="#20272a";ctx.fillRect(-17,7,8,6);ctx.fillRect(11,7,8,6);
    ctx.fillStyle="#8b9b9b";ctx.fillRect(-15,8,4,2);ctx.fillRect(13,8,4,2);
    ctx.restore();
  }
  function drawPerson(x,y,color,scale=1,skin="#8f5a3c") {
    const p=worldToScreen(x,y);
    ctx.fillStyle="rgba(0,0,0,.22)";ctx.beginPath();ctx.ellipse(p.x,p.y+5,7*scale,3*scale,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#32231f";ctx.beginPath();ctx.arc(p.x,p.y-14*scale,5.6*scale,Math.PI,Math.PI*2);ctx.fill();
    ctx.fillStyle=skin;ctx.beginPath();ctx.arc(p.x,p.y-11.5*scale,5*scale,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#32231f";ctx.beginPath();ctx.arc(p.x,p.y-15*scale,5*scale,Math.PI*1.08,Math.PI*1.92);ctx.fill();
    ctx.fillStyle="#211916";ctx.beginPath();ctx.arc(p.x-1.8*scale,p.y-12*scale,.55*scale,0,Math.PI*2);ctx.arc(p.x+1.8*scale,p.y-12*scale,.55*scale,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(p.x-5.5*scale,p.y-6*scale,11*scale,11*scale,2*scale);ctx.fill();
    ctx.fillStyle=skin;ctx.fillRect(p.x-7*scale,p.y-4*scale,2.4*scale,8*scale);ctx.fillRect(p.x+4.6*scale,p.y-4*scale,2.4*scale,8*scale);
    ctx.fillStyle="#263039";ctx.fillRect(p.x-4.5*scale,p.y+5*scale,3.8*scale,9*scale);ctx.fillRect(p.x+.7*scale,p.y+5*scale,3.8*scale,9*scale);
    ctx.fillStyle="#1e2022";ctx.fillRect(p.x-5*scale,p.y+13*scale,4.5*scale,2*scale);ctx.fillRect(p.x+.5*scale,p.y+13*scale,4.5*scale,2*scale);
  }
  function drawPlayer() {
    const p=worldToScreen(player.x,player.y);
    ctx.fillStyle="rgba(0,0,0,.28)";ctx.beginPath();ctx.ellipse(p.x,p.y+7,11,5,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#3b241d";ctx.beginPath();ctx.arc(p.x,p.y-17,8,Math.PI,Math.PI*2);ctx.fill();
    ctx.fillStyle="#8f5a3c";ctx.beginPath();ctx.arc(p.x,p.y-14,6.5,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#3b241d";ctx.beginPath();ctx.arc(p.x,p.y-18,6.8,Math.PI*1.08,Math.PI*1.92);ctx.fill();
    ctx.fillStyle="#2a1e1a";ctx.beginPath();ctx.arc(p.x-2.4,p.y-14.5,.8,0,Math.PI*2);ctx.arc(p.x+2.4,p.y-14.5,.8,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle="#5c3029";ctx.lineWidth=1;ctx.beginPath();ctx.arc(p.x,p.y-12.5,2.1,.15,Math.PI-.15);ctx.stroke();
    ctx.fillStyle="#e0a93f";ctx.fillRect(p.x-8,p.y-6,16,16);
    ctx.fillStyle="#23515a";ctx.beginPath();ctx.roundRect(p.x-8,p.y-6,16,16,3);ctx.fill();
    ctx.fillStyle="#8f5a3c";ctx.fillRect(p.x-11,p.y-4,4,11);ctx.fillRect(p.x+7,p.y-4,4,11);
    ctx.fillStyle="#1e3037";ctx.fillRect(p.x-7,p.y+8,6,9);ctx.fillRect(p.x+1,p.y+8,6,9);
    ctx.fillStyle="#202326";ctx.fillRect(p.x-8,p.y+16,7,3);ctx.fillRect(p.x+1,p.y+16,7,3);
  }
  function drawTraffic() {
    traffic.forEach(car=>{
      const angle=car.axis=== "x" ? (car.dir>0 ? 0 : Math.PI) : (car.dir>0 ? Math.PI/2 : -Math.PI/2);
      drawCar(car.x,car.y,car.color,angle);
    });
  }
  function drawPedestrians() {
    const now=performance.now();
    pedestrians.forEach(person=>drawPerson(person.x,person.y,person.color,1,person.skin));
    pedestrians.forEach(person=>{
      if(person.meetingUntil>now&&person.meetingText) {
        const p=worldToScreen(person.x,person.y-30);
        ctx.fillStyle="rgba(9,18,22,.92)";ctx.fillRect(p.x-30,p.y-12,60,17);
        ctx.fillStyle="#f5e7bd";ctx.font="700 7px system-ui";ctx.textAlign="center";ctx.fillText(person.meetingText,p.x,p.y-1);
      }
    });
  }
  function objectivePlace() {
    if(state.mission=== "intro") return places.find(place=>place.type=== "job");
    if(state.mission=== "delivery") return places.find(place=>place.type=== (state.deliveryStage===1?"shop":"bus"));
    if(state.mission=== "clinic") return places.find(place=>place.type=== "clinic");
    return null;
  }
  function drawObjectiveMarker() {
    const target=objectivePlace();
    if(!target)return;
    const p=worldToScreen(target.x,target.y),pulse=1+Math.sin(performance.now()/260)*.12;
    ctx.save();ctx.strokeStyle="#f5c762";ctx.lineWidth=2;ctx.globalAlpha=.88;
    ctx.beginPath();ctx.arc(p.x,p.y-18,20*pulse,0,Math.PI*2);ctx.stroke();
    ctx.fillStyle="#f5c762";ctx.beginPath();ctx.moveTo(p.x,p.y-48);ctx.lineTo(p.x-7,p.y-36);ctx.lineTo(p.x+7,p.y-36);ctx.closePath();ctx.fill();
    ctx.fillStyle="#fff2bd";ctx.font="900 8px system-ui";ctx.textAlign="center";ctx.fillText("NEXT",p.x,p.y-53);
    ctx.restore();
  }
  function drawWorld() {
    drawGround();
    const items=[...places.map(b=>({y:b.y+b.h/2,fn:()=>drawBuilding(b})),
      ...trees.map(t=>({y:t.y,fn:()=>drawTree(t})),
      {y:player.y,fn:drawPlayer}].sort((a,b)=>a.y-b.y);
    items.forEach(i=>i.fn());
    drawTraffic();drawPedestrians();drawObjectiveMarker();
  }
  function nearestPlace() {
    let best=null,dist=Infinity;
    for(const p of places) {
      const d=Math.hypot(player.x-p.x,player.y-p.y);
      if(d<Math.max(p.w,p.h)*.75+42&&d<dist){best=p;dist=d;}
    }
    return best;
  }
  function updateUI() {
    $("cash").textContent="₦"+Math.floor(state.cash).toLocaleString("en-NG");
    $("energy").textContent=Math.round(state.energy)+"%";
    nearby=nearestPlace();
    $("action-button").disabled=!nearby;
    $("action-button").textContent=nearby?actionLabel(nearby):"LOOK AROUND";
    const district=districtFor(player.x,player.y);
    $("location").textContent=`${district.name} · ${district.subtitle}`;
    if(state.mission=== "intro") {
      $("mission-title").textContent=`Level ${state.level}: Get familiar with your neighbourhood`;
      $("mission-text").textContent="Find Mama Titi's Store or the Ikeja Job Centre to start earning.";
    } else if(state.mission=== "delivery") {
      $("mission-title").textContent=`Level ${state.level}: ${state.deliveryStage===1?"Pick up the customer parcel":"Deliver the parcel"}`;
      $("mission-text").textContent=state.deliveryStage===1?"Visit Mama Titi's Store to collect the parcel.":"Take the parcel to Allen Bus Stop to complete the job.";
    } else if(state.mission=== "clinic") {
      $("mission-title").textContent=`Level ${state.level}: Check in at the clinic`;
      $("mission-text").textContent="Visit the Community Clinic and complete a check-up to unlock free play.";
    } else {
      $("mission-title").textContent=`Level ${state.level}: Build your Lagos story`;
      $("mission-text").textContent="Explore Ikeja, earn money and improve your lifestyle.";
    }
  }
  function actionLabel(p) {
    if(p.type=== "home")return "ENTER APARTMENT";
    if(p.type=== "shop")return state.mission=== "delivery"&&state.deliveryStage===1?"COLLECT PARCEL":"VISIT STORE";
    if(p.type=== "job")return "FIND WORK";
    if(p.type=== "bus")return state.mission=== "delivery"&&state.deliveryStage===2?"DELIVER PARCEL":"BUS STOP";
    if(p.type=== "clinic")return "VISIT CLINIC";
    if(p.type=== "market")return "VISIT MARKET";
    if(p.type=== "club")return "ENTER CLUB";
    if(p.type=== "office")return "ENTER OFFICE";
    return "INTERACT";
  }
  function showToast(message) {
    const el=$("toast");el.textContent=message;el.classList.add("show");
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),2400);
  }
  function updateSaveStatus() {
    const status=$("save-status");
    if(status&&state.lastSave)status.textContent=`Saved ${new Date(state.lastSave).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}`;
  }
  function openModal(title,body,actions=[]) {
    modalOpen=true;$("modal-title").textContent=title;$("modal-body").innerHTML=body;
    const box=$("modal-actions");box.innerHTML="";
    actions.forEach(a=>{const b=document.createElement("button");b.textContent=a.label;if(a.secondary)b.className="secondary";b.onclick=()=>{if(a.run)a.run();};box.appendChild(b);});
    $("modal").classList.remove("hidden");
  }
  function closeModal(){modalOpen=false;$("modal").classList.add("hidden");}
  function visitMarket(market) {
    const goods=market.goods.map(good=>{const owned=state.inventory[good.name]||0;return `<div class="market-good"><div><b>${good.name}</b><small>Owned: ${owned}</small></div><strong>₦${good.price.toLocaleString("en-NG")}</strong></div>`;}).join("");
    const actions=market.goods.map(good=>({label:`Buy ${good.name}`,run:()=>{if(state.cash<good.price){showToast("You don't have enough cash for that item.");return;}state.cash-=good.price;state.inventory[good.name]=(state.inventory[good.name]||0)+1;closeModal();showToast(`${good.name} added to your inventory.`);updateUI();saveGame();}}));
    actions.push({label:"Leave market",secondary:true,run:closeModal});
    openModal(market.name,`<p>Lagos market goods</p><div class="market-list">${goods}</div>`,actions);
  }
  $("close-modal").onclick=closeModal;
  function interact(p) {
    if(p.type=== "home") {
      openModal("Inside your apartment","<p>This is your furnished apartment in Ikeja.</p>",[ 
        {label:"Rest (+ energy)",run:()=>{state.energy=100;player.energy=100;closeModal();showToast("You rested. Energy restored to 100%.");updateUI();saveGame();}},
        {label:"Step outside",secondary:true,run:closeModal}
      ]);
    } else if(p.type=== "job") {
      if(state.mission=== "delivery") {openModal("Ikeja Job Centre","<p>You already have an active delivery job.</p>",[{label:"Okay",run:closeModal}]);return;}
      openModal("Work available","<p><b>Same-day parcel delivery</b></p><p>Pick up a parcel from Mama Titi's Store and deliver it to Allen Bus Stop.</p><p><b>Payment:</b> ₦15,000</p",[{label:"Accept job",run:()=>{state.mission="delivery";state.level=2;state.deliveryStage=1;closeModal();showToast("Level 2 unlocked. Go to Mama Titi's Store.");updateUI();saveGame();}},{label:"Not now",secondary:true,run:closeModal}]);
    } else if(p.type=== "shop") {
      if(state.mission=== "delivery"&&state.deliveryStage===1) {
        openModal("Mama Titi's Store","<p>Mama Titi hands you a sealed parcel. Take it to Allen Bus Stop.</p>",[{label:"Collect parcel",run:()=>{state.deliveryStage=2;closeModal();showToast("Parcel collected. Deliver it to Allen Bus Stop.");updateUI();saveGame();}}]);
      } else openModal("Mama Titi's Store","<p>A small neighbourhood shop selling groceries and essentials.</p>",[{label:"Leave store",run:closeModal}]);
    } else if(p.type=== "bus") {
      if(state.mission=== "delivery"&&state.deliveryStage===2) {
        openModal("Delivery completed","<p>You delivered the parcel safely.</p><p class=\"reward\">+₦15,000</p>",[{label:"Collect payment",run:()=>{state.cash+=15000;state.jobCount++;state.mission="clinic";state.level=3;state.deliveryStage=0;closeModal();showToast("Level 3 unlocked. Visit the Community Clinic.");updateUI();saveGame();}}]);
      } else {
        const routes=transportRoutes.map(route=>`<div class="route-row"><b>${route.name}</b><span>₦${route.fare.toLocaleString("en-NG")}</span><small>${route.destination}</small></div>`).join("");
        const actions=transportRoutes.map(route=>({label:`Take ${route.destination}`,run:()=>{if(state.cash<route.fare){showToast("You don't have enough cash for this fare.");return;}state.cash-=route.fare;player.x=route.x;player.y=route.y;state.energy=Math.max(0,state.energy-3);player.energy=state.energy;closeModal();showToast(`Arrived at ${route.destination}.`);updateUI();saveGame();}}));
        actions.push({label:"Leave",secondary:true,run:closeModal});
        openModal("Allen Bus Stop",`<p>Choose a road route.</p><div class="route-list">${routes}</div>`,actions);
      }
    } else if(p.type=== "clinic") {
      const clinicMission=state.mission=== "clinic";
      openModal("Community Clinic",`<p><b>Basic check-up:</b> ₦2,000</p>${clinicMission?"<p><b>Level objective:</b> Complete this check-up.</p>":""}`,[ 
        {label:"Pay ₦2,000",run:()=>{if(state.cash<2000){showToast("You don't have enough cash.");return;}state.cash-=2000;state.energy=100;player.energy=100;if(clinicMission){state.mission="free";state.level=4;}closeModal();showToast(clinicMission?"Level 4 unlocked. Ikeja is yours to explore.":"You feel better. Energy restored.");updateUI();saveGame();}},
        {label:"Leave",secondary:true,run:closeModal}
      ]);
    } else if(p.type=== "market") visitMarket(p);
    else if(p.type=== "club") {
      const clubEnergy=Math.min(100,state.energy+18);
      openModal(p.name,`<p>Enjoy Lagos nightlife at this ${p.area} hotspot.</p><p><b>Entry:</b> ₦${p.entry.toLocaleString("en-NG")}</p>`,[ 
        {label:`Pay ₦${p.entry.toLocaleString("en-NG")}`,run:()=>{if(state.cash<p.entry){showToast("You don't have enough cash for entry.");return;}state.cash-=p.entry;state.energy=clubEnergy;player.energy=state.energy;closeModal();showToast(`Good vibes at ${p.name}.`);updateUI();saveGame();}},
        {label:"Leave",secondary:true,run:closeModal}
      ]);
    } else if(p.type=== "office") {
      openModal(p.name,"<p>This is one of Lagos' active business landmarks.</p>",[ 
        {label:"Check opportunities",run:()=>{closeModal();showToast("No new office jobs yet. Keep exploring Lagos.");}},
        {label:"Leave",secondary:true,run:closeModal}
      ]);
    }
  }
  $("action-button").onclick=()=>{if(nearby)interact(nearby);};
  $("music-button").onclick=()=>toggleMusic();
  function saveGame(notify=true) {
    state.lastSave=Date.now();
    const payload={...state,player:{x:player.x,y:player.y},savedAt:Date.now()};
    try {
      localStorage.setItem(SAVE_KEY,JSON.stringify(payload));
      apiRequest("/save",{method:"PUT",body:JSON.stringify({state:payload})}).catch(()=>{});
      updateSaveStatus();if(notify)showToast("Game saved on this device.");
    }catch(e){showToast("Could not save on this browser.");}
  }
  function loadGame() {
    try {
      const raw=localStorage.getItem(SAVE_KEY);if(!raw)return;
      const s=JSON.parse(raw);Object.assign(state,s);
      if(!state.inventory||typeof state.inventory!== "object")state.inventory={};
      if(!Number.isFinite(state.level))state.level=state.mission=== "delivery"?2:state.mission=== "clinic"?3:1;
      if(s.player){player.x=s.player.x;player.y=s.player.y;}state.lastSave=s.savedAt||0;player.energy=state.energy;
      updateSaveStatus();
      apiRequest("/save").then(result=>{if(result.save&&result.save.state){const cloud=result.save.state;Object.assign(state,cloud);if(cloud.player){player.x=cloud.player.x;player.y=cloud.player.y;}state.lastSave=result.save.savedAt||state.lastSave;player.energy=state.energy;updateSaveStatus();updateUI();}}).catch(()=>{});
    }catch(e){console.warn("Save could not be loaded",e);}
  }
  function resetGame() {if(confirm("Start a new life? Your saved progress on this device will be replaced.")){localStorage.removeItem(SAVE_KEY);location.reload();}}
  function signOut(){
    $("menu-panel").classList.add("hidden");
    closeModal();
    showAuthMode("login");
    registrationScreen.classList.remove("hidden");
    $("login-email").value="";
    $("login-password").value="";
    // Clear chat and session state
    chatMessageIds.clear();
    $("chat-messages").innerHTML = '<div class="chat-empty">No messages yet. Say hello to Lagos!</div>';
    $("chat-status").textContent="Login required · reconnecting";
  }
  $("menu-button").onclick=()=>$("menu-panel").classList.toggle("hidden");
  $("close-menu").onclick=()=>$("menu-panel").classList.add("hidden");
  $("save-button").onclick=()=>{saveGame();$("menu-panel").classList.add("hidden");};
  $("signout-button").onclick=signOut;
  $("reset-button").onclick=resetGame;
  $("profile-button").onclick=()=>{$("menu-panel").classList.add("hidden");openModal("Your profile",`<p><b>Resident:</b> ${state.profileName}<br><b>Home:</b> Small apartment, Ikeja<br><b>Cash:</b> ₦${state.cash.toLocaleString("en-NG")}<br><b>Jobs completed:</b> ${state.jobCount}<br><b>Energy:</b> ${Math.round(state.energy)}%</p>`,[{label:"Close",run:closeModal}]);};
  $("help-button").onclick=()=>{$("menu-panel").classList.add("hidden");openModal("How to play","<p><b>Move:</b> Drag the joystick or use WASD/arrow keys.</p><p><b>Interact:</b> Walk close to a building and tap the gold action button.</p><p><b>Earn:</b> Complete the parcel delivery at the Job Centre.</p><p><b>Rest:</b> Return to your apartment to restore energy.</p>",[ {label:"Got it",run:closeModal}]);};

  const stick=$("joystick"),knob=$("joystick-knob");
  const keyDirections={ArrowUp:[0,-1],w:[0,-1],ArrowDown:[0,1],s:[0,1],ArrowLeft:[-1,0],a:[-1,0],ArrowRight:[1,0],d:[1,0]};
  window.addEventListener("keydown",event=>{const key=event.key.length===1?event.key.toLowerCase():event.key;if(keyDirections[key]){keys.add(key);event.preventDefault();}if(event.key=== "Escape"){if(modalOpen)closeModal();else $("menu-panel").classList.add("hidden");}});
  window.addEventListener("keyup",event=>{const key=event.key.length===1?event.key.toLowerCase():event.key;keys.delete(key);});
  function setStick(e){const r=stick.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;let dx=e.clientX-cx,dy=e.clientY-cy,mag=Math.hypot(dx,dy),max=34;if(mag>max){dx=dx/mag*max;dy=dy/mag*max;}joystick.x=dx/max;joystick.y=dy/max;knob.style.transform=`translate(${dx}px,${dy}px)`;}
  function endStick(){joystick.x=0;joystick.y=0;joystick.active=false;joystick.pointer=null;knob.style.transform="translate(0,0)";}
  stick.addEventListener("pointerdown",e=>{e.preventDefault();joystick.active=true;joystick.pointer=e.pointerId;stick.setPointerCapture(e.pointerId);setStick(e);});
  stick.addEventListener("pointermove",e=>{if(joystick.active&&e.pointerId===joystick.pointer)setStick(e);});
  stick.addEventListener("pointerup",endStick);stick.addEventListener("pointercancel",endStick);
  function districtFor(x,y){let nearest=districts[0],distance=Infinity;districts.forEach(d=>{const next=Math.hypot(x-d.x,y-d.y);if(next<distance){nearest=d;distance=next;}});return nearest;}
  function update(dt){
    if(modalOpen||!$("menu-panel").classList.contains("hidden"))return;
    let keyboardX=0,keyboardY=0;
    keys.forEach(key=>{keyboardX+=keyDirections[key][0];keyboardY+=keyDirections[key][1];});
    const inputX=joystick.active?joystick.x:keyboardX,inputY=joystick.active?joystick.y:keyboardY,len=Math.hypot(inputX,inputY);
    if(len>.08){const nx=inputX/Math.max(1,len),ny=inputY/Math.max(1,len),speed=player.speed*(state.energy<15?.65:1);player.x+=nx*speed*dt;player.y+=ny*speed*dt;player.x=Math.max(45,Math.min(WORLD.w-45,player.x));player.y=Math.max(45,Math.min(WORLD.h-45,player.y));player.direction=Math.atan2(ny,nx);state.energy=Math.max(0,state.energy-dt*.22);player.energy=state.energy;}
    traffic.forEach(car=>{if(car.axis=== "x"){car.x+=car.speed*car.dir*dt;if(car.dir>0&&car.x>car.max+60)car.x=car.min-60;if(car.dir<0&&car.x<car.min-60)car.x=car.max+60;}else{car.y+=car.speed*car.dir*dt;if(car.dir>0&&car.y>car.max+60)car.y=car.min-60;if(car.dir<0&&car.y<car.min-60)car.y=car.max+60;}});
    const pedestrianTime=performance.now();
    pedestrians.forEach(person=>{if(!person.meetingUntil||person.meetingUntil<=pedestrianTime){person.x+=Math.cos(person.phase+pedestrianTime/1800)*person.speed*person.dir*dt;person.y+=Math.sin(person.phase+pedestrianTime/1800)*person.speed*.35*dt;}person.x=Math.max(80,Math.min(WORLD.w-80,person.x));person.y=Math.max(80,Math.min(WORLD.h-80,person.y));});
    for(let first=0;first<pedestrians.length;first++)for(let second=first+1;second<pedestrians.length;second++){const a=pedestrians[first],b=pedestrians[second];if(Math.hypot(a.x-b.x,a.y-b.y)<34&&(!a.meetingUntil||a.meetingUntil<=pedestrianTime)&&(!b.meetingUntil||b.meetingUntil<=pedestrianTime)){const until=pedestrianTime+1800;a.meetingUntil=until;b.meetingUntil=until;a.meetingText="How far?";b.meetingText="I dey fine!";}}
    if(Date.now()-state.lastSave>30000)saveGame(false);
    camera.x+=(player.x-camera.x)*Math.min(1,dt*5);camera.y+=(player.y-camera.y)*Math.min(1,dt*5);
  }
  function loop(ts){const dt=Math.min((ts-lastTime)/1000||0,.04);lastTime=ts;update(dt);ctx.clearRect(0,0,width,height);drawWorld();updateUI();requestAnimationFrame(loop);}
  loadGame();loadRegistration();updateUI();requestAnimationFrame(loop);
  window.addEventListener("beforeunload",()=>{try{localStorage.setItem(SAVE_KEY,JSON.stringify({...state,player:{x:player.x,y:player.y}}));}catch(e){}});
})();