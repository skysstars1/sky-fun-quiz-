// Sky Fun Quiz with Somnia Testnet integration (uses Greeter contract)
const CONTRACT_ADDRESS = "0xA1B4eD2906c48574cd79201C81FD917D9FB66f15";
const CONTRACT_ABI = [
  "function greeting() view returns (string)",
  "function setGreeting(string memory _greeting)"
];
const SOMNIA_CHAIN_ID_HEX = "0xC4D8"; // 50312

// Quiz data (5 sample questions)
const QUESTIONS = [
  {q: "What color is the sky on a clear day?", choices:["Blue","Green","Red","Purple"], a:0},
  {q: "Which animal barks?", choices:["Cat","Dog","Cow","Sheep"], a:1},
  {q: "2 + 3 = ?", choices:["3","4","5","6"], a:2},
  {q: "Which planet do we live on?", choices:["Mars","Venus","Earth","Jupiter"], a:2},
  {q: "What do you call frozen water?", choices:["Steam","Ice","Vapor","Cloud"], a:1}
];

let currentIndex = 0;
let timeLeft = 60;
let timerInterval = null;
let score = 0;
let startTime = null;
const playerNameInput = document.getElementById('player-name');
const startBtn = document.getElementById('start-btn');
const startScreen = document.getElementById('start-screen');
const qScreen = document.getElementById('question-screen');
const resultScreen = document.getElementById('result-screen');
const qTitle = document.getElementById('q-title');
const choicesList = document.getElementById('choices');
const nextBtn = document.getElementById('next-btn');
const timeLeftEl = document.getElementById('time-left');
const playerEl = document.getElementById('player');
const resultText = document.getElementById('result-text');
const saveScoreBtn = document.getElementById('save-score-btn');
const sendOnchainBtn = document.getElementById('send-onchain');
const playAgainBtn = document.getElementById('play-again-btn');
const leaderboardEl = document.getElementById('leaderboard');
const clearLbBtn = document.getElementById('clear-leaderboard');
const exportCsvBtn = document.getElementById('export-csv');
const txStatusEl = document.getElementById('tx-status');

function startTimer(){
  timeLeft = 60;
  timeLeftEl.textContent = timeLeft;
  timerInterval = setInterval(()=> {
    timeLeft--;
    timeLeftEl.textContent = timeLeft;
    if(timeLeft<=0) endQuiz();
  },1000);
}

function showQuestion(){
  const q = QUESTIONS[currentIndex];
  qTitle.textContent = q.q;
  choicesList.innerHTML = '';
  q.choices.forEach((c, i)=>{
    const li = document.createElement('li');
    li.textContent = c;
    li.dataset.index = i;
    li.addEventListener('click', onChoose);
    choicesList.appendChild(li);
  });
}

function onChoose(e){
  const li = e.currentTarget;
  const chosen = Number(li.dataset.index);
  const correct = QUESTIONS[currentIndex].a;
  // disable further clicks
  Array.from(choicesList.children).forEach(ch => ch.removeEventListener('click', onChoose));
  if(chosen === correct){
    li.classList.add('correct');
    score += 10 + Math.max(0, Math.floor(timeLeft/5));
  } else {
    li.classList.add('wrong');
    const correctEl = Array.from(choicesList.children).find(ch => Number(ch.dataset.index) === correct);
    if(correctEl) correctEl.classList.add('correct');
  }
  nextBtn.classList.remove('hidden');
}

function nextQuestion(){
  currentIndex++;
  nextBtn.classList.add('hidden');
  if(currentIndex >= QUESTIONS.length) {
    endQuiz();
  } else {
    showQuestion();
  }
}

function endQuiz(){
  clearInterval(timerInterval);
  qScreen.classList.add('hidden');
  resultScreen.classList.remove('hidden');
  const playerName = (playerNameInput.value || 'Player').trim();
  resultText.textContent = `Nama: ${playerName} — Score: ${score}`;
  txStatusEl.textContent = "";
  // Prepare result string to send onchain if user chooses
  window.__lastQuizResult = `Nama: ${playerName} — Score: ${score}`;
}

function saveScore(){
  const name = (playerNameInput.value || 'Player').trim();
  const entry = {name, score, date: new Date().toISOString()};
  const lb = JSON.parse(localStorage.getItem('sky_leaderboard')||'[]');
  lb.push(entry);
  lb.sort((a,b)=>b.score-a.score);
  localStorage.setItem('sky_leaderboard', JSON.stringify(lb.slice(0,20)));
  renderLeaderboard();
  saveScoreBtn.disabled = true;
}

function renderLeaderboard(){
  const lb = JSON.parse(localStorage.getItem('sky_leaderboard')||'[]');
  leaderboardEl.innerHTML = lb.map(e=>`<li>${e.name} — ${e.score} <span class="muted">(${new Date(e.date).toLocaleString()})</span></li>`).join('');
}

function clearLeaderboard(){
  if(confirm('Clear leaderboard?')) {
    localStorage.removeItem('sky_leaderboard');
    renderLeaderboard();
  }
}

function exportCSV(){
  const lb = JSON.parse(localStorage.getItem('sky_leaderboard')||'[]');
  if(lb.length===0){ alert('No leaderboard data'); return; }
  const rows = [['name','score','date'], ...lb.map(e=>[e.name, String(e.score), e.date])];
  const csv = rows.map(r=>r.map(c=>`"${c.replace(/"/g,'""')}"`).join(',')).join('\n');
  const blob = new Blob([csv],{type:'text/csv'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'sky_leaderboard.csv'; a.click();
  URL.revokeObjectURL(url);
}

// ---------- Somnia Web3 helpers ----------
async function ensureSomniaNetwork() {
  if (!window.ethereum) throw new Error("MetaMask tidak ditemukan.");
  const chainId = await window.ethereum.request({ method: "eth_chainId" });
  if (chainId === SOMNIA_CHAIN_ID_HEX) return; // already on Somnia testnet

  try {
    await window.ethereum.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: SOMNIA_CHAIN_ID_HEX }],
    });
  } catch (switchError) {
    if (switchError.code === 4902 || (switchError.message && switchError.message.includes("Unrecognized chain ID"))) {
      try {
        await window.ethereum.request({
          method: "wallet_addEthereumChain",
          params: [{
            chainId: SOMNIA_CHAIN_ID_HEX,
            chainName: "Somnia Testnet (Shannon)",
            nativeCurrency: { name: "SOMI", symbol: "SOMI", decimals: 18 },
            rpcUrls: ["https://dream-rpc.somnia.network"],
            blockExplorerUrls: ["https://explorer.somnia.network"]
          }]
        });
      } catch (addError) {
        throw new Error("Gagal menambahkan jaringan Somnia: " + addError.message);
      }
    } else {
      throw switchError;
    }
  }
}

async function connectWalletIfNeeded() {
  if (!window.ethereum) throw new Error("MetaMask tidak ditemukan.");
  const accounts = await window.ethereum.request({ method: "eth_accounts" });
  if (accounts.length === 0) {
    await window.ethereum.request({ method: "eth_requestAccounts" });
  }
  return (await window.ethereum.request({ method: "eth_accounts" }))[0];
}

async function sendResultToContractString(resultString, onStatus) {
  if (!window.ethereum) throw new Error("MetaMask tidak ditemukan.");
  onStatus && onStatus("Memeriksa jaringan...");
  await ensureSomniaNetwork();

  onStatus && onStatus("Menghubungkan wallet...");
  await connectWalletIfNeeded();

  const provider = new ethers.providers.Web3Provider(window.ethereum);
  const signer = provider.getSigner();
  const contract = new ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);

  try {
    onStatus && onStatus("Mengirim transaksi ke Somnia (konfirmasi MetaMask)...");
    const tx = await contract.setGreeting(resultString, { gasLimit: 300000 });
    onStatus && onStatus("Transaksi terkirim. Menunggu konfirmasi...");
    await tx.wait();
    onStatus && onStatus("Transaksi terkonfirmasi! Hasil tersimpan di blockchain.");
    return { success: true, txHash: tx.hash };
  } catch (err) {
    console.error("sendResult error:", err);
    onStatus && onStatus("Transaksi gagal: " + (err.message || err));
    return { success: false, error: err };
  }
}

// UI bindings
startBtn.addEventListener('click',()=>{
  const name = (playerNameInput.value || 'Player').trim();
  playerEl.textContent = 'Player: ' + name;
  startScreen.classList.add('hidden');
  qScreen.classList.remove('hidden');
  currentIndex = 0; score = 0;
  startTimer();
  showQuestion();
  saveScoreBtn.disabled = false;
});

nextBtn.addEventListener('click', nextQuestion);
saveScoreBtn.addEventListener('click', saveScore);
playAgainBtn.addEventListener('click', ()=> location.reload());
clearLbBtn.addEventListener('click', clearLeaderboard);
exportCsvBtn.addEventListener('click', exportCSV);
sendOnchainBtn.addEventListener('click', async ()=>{
  const resString = window.__lastQuizResult;
  if (!resString) return alert("Belum ada hasil quiz untuk dikirim.");
  txStatusEl.textContent = "Memulai proses on-chain...";
  try {
    const res = await sendResultToContractString(resString, (msg)=>{ txStatusEl.textContent = msg; });
    if (res.success) {
      txStatusEl.innerHTML = `Tersimpan ✅ (tx: <a href="https://explorer.somnia.network/tx/${res.txHash}" target="_blank">${res.txHash}</a>)`;
      // optionally refresh greeting
      await showGreeting();
    } else {
      txStatusEl.textContent = "Gagal mengirim transaksi.";
    }
  } catch(e) {
    txStatusEl.textContent = "Error: " + (e.message || e);
  }
});

document.addEventListener('DOMContentLoaded', renderLeaderboard);

// showGreeting (read only)
async function showGreeting() {
  if (!window.ethereum) return;
  try {
    await ensureSomniaNetwork();
    const provider = new ethers.providers.Web3Provider(window.ethereum);
    const contract = new ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, provider);
    const message = await contract.greeting();
    // show in result area if visible, otherwise alert
    const el = document.getElementById('greeting-text');
    if (el) el.innerText = message;
  } catch (e) {
    console.error(e);
  }
}
