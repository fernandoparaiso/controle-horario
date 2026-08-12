const MONTH_NAMES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const WEEKDAY_NAMES = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];
const DEFAULT_PASS_HASH = "03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4";

let appSettings = {
  theme: 'dark',
  passwordHash: DEFAULT_PASS_HASH,
  monThuIn: '07:00',
  monThuOut: '17:00',
  friIn: '07:00',
  friOut: '16:00',
  lunchStart: '11:30',
  lunchEnd: '12:30',
  colorWeekend: '#8b5cf6',
  colorVacation: '#10b981',
  colorHoliday: '#f59e0b',
  dontShowWelcome: false,
  vacationStart: '2026-09-21',
  vacationEnd: '2026-09-27',
  emailPublicKey: '',
  emailServiceId: '',
  emailTemplateId: ''
};

let timesheetDB = {};

const MIN_SELECTABLE_YEAR = 2026;
const MAX_SELECTABLE_YEAR = 2030;
const _today = new Date();
const _realYear = _today.getFullYear();
let currentYear = Math.min(Math.max(_realYear, MIN_SELECTABLE_YEAR), MAX_SELECTABLE_YEAR);
let currentMonth = (currentYear === _realYear) ? _today.getMonth() : 0;

let isAuthenticated = false;
let sessionKey = null;

async function sha256(message) {
  const msgBuffer = new TextEncoder().encode(message);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function bufToBase64(buf) {
  return btoa(String.fromCharCode(...new Uint8Array(buf)));
}
function base64ToBuf(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}
function generateSaltBase64() {
  return bufToBase64(crypto.getRandomValues(new Uint8Array(16)));
}

async function deriveEncryptionKey(password, saltBase64) {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw', enc.encode(password), { name: 'PBKDF2' }, false, ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: base64ToBuf(saltBase64), iterations: 150000, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
}

async function encryptString(key, plaintextStr) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ctBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(plaintextStr));
  return { iv: bufToBase64(iv), ct: bufToBase64(ctBuf) };
}

async function decryptString(key, envelope) {
  const iv = new Uint8Array(base64ToBuf(envelope.iv));
  const ptBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, base64ToBuf(envelope.ct));
  return new TextDecoder().decode(ptBuf);
}

async function exportKeyBase64(key) {
  return bufToBase64(await crypto.subtle.exportKey('raw', key));
}
async function importKeyBase64(b64) {
  return crypto.subtle.importKey('raw', base64ToBuf(b64), { name: 'AES-GCM' }, true, ['encrypt', 'decrypt']);
}

function isVacationDay(dateStr) {
  if (!appSettings.vacationStart || !appSettings.vacationEnd) return false;
  return dateStr >= appSettings.vacationStart && dateStr <= appSettings.vacationEnd;
}

document.addEventListener('DOMContentLoaded', () => {
  loadSettings();

  const yrSel = document.getElementById('yearSelect');
  if (yrSel) yrSel.value = currentYear;
  const moSel = document.getElementById('monthSelect');
  if (moSel) moSel.value = currentMonth;

  initTableAutoScroll();
});

let edgeScrollSpeed = 0;
let edgeScrollAnimFrame = null;

function initTableAutoScroll() {
  const container = document.getElementById('viewTable');
  if (!container || container.dataset.scrollInitialized) return;
  container.dataset.scrollInitialized = 'true';

  container.addEventListener('mousemove', (e) => {
    const rect = container.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const width = rect.width;
    const maxScroll = container.scrollWidth - container.clientWidth;

    if (maxScroll <= 0) {
      edgeScrollSpeed = 0;
      return;
    }

    const edgeThreshold = 0.18;
    const leftBoundary = width * edgeThreshold;
    const rightBoundary = width * (1 - edgeThreshold);

    if (mouseX < leftBoundary) {
      const intensity = (leftBoundary - mouseX) / leftBoundary;
      edgeScrollSpeed = -Math.pow(intensity, 1.5) * 22;
    } else if (mouseX > rightBoundary) {
      const intensity = (mouseX - rightBoundary) / (width - rightBoundary);
      edgeScrollSpeed = Math.pow(intensity, 1.5) * 22;
    } else {
      edgeScrollSpeed = 0;
    }

    if (edgeScrollSpeed !== 0 && !edgeScrollAnimFrame) {
      edgeScrollAnimFrame = requestAnimationFrame(stepEdgeScroll);
    }
  });

  container.addEventListener('mouseleave', () => {
    edgeScrollSpeed = 0;
    if (edgeScrollAnimFrame) {
      cancelAnimationFrame(edgeScrollAnimFrame);
      edgeScrollAnimFrame = null;
    }
  });

  container.addEventListener('wheel', (e) => {
    if (e.deltaY !== 0 && e.shiftKey) {
      container.scrollLeft += e.deltaY * 0.8;
    }
  }, { passive: true });
}

function stepEdgeScroll() {
  const container = document.getElementById('viewTable');
  if (!container || edgeScrollSpeed === 0) {
    edgeScrollAnimFrame = null;
    return;
  }
  container.scrollLeft += edgeScrollSpeed;
  edgeScrollAnimFrame = requestAnimationFrame(stepEdgeScroll);
}

function isStrongPassword(pwd) {
  const hasUpperCase = /[A-Z]/.test(pwd);
  const hasSpecialChar = /[!@#$&*.,;]/.test(pwd);
  return hasUpperCase && hasSpecialChar;
}

function showRecoveryScreen() {
  document.getElementById('lockScreen').style.display = 'none';
  document.getElementById('recoveryErrorMsg').style.display = 'none';
  document.getElementById('recoveryEmailInput').value = '';
  document.getElementById('recoveryScreen').style.display = 'flex';
  setTimeout(() => {
    document.getElementById('recoveryScreen').style.opacity = '1';
  }, 10);
}

function sendRecoveryEmail(e) {
  if (e) e.preventDefault();
  const emailInput = document.getElementById('recoveryEmailInput').value;

  if (emailInput === appSettings.email) {
    const token = Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
    const expiry = Date.now() + 15 * 60 * 1000;
    localStorage.setItem('recoveryToken', token);
    localStorage.setItem('recoveryTokenExpiry', expiry.toString());

    const recoveryUrl = window.location.origin + window.location.pathname + "?recoveryToken=" + token;

    if (typeof isEmailRecoveryConfigured === 'function' && isEmailRecoveryConfigured()) {
      const pubKey = appSettings.emailPublicKey || (typeof EMAILJS_PUBLIC_KEY !== 'undefined' ? EMAILJS_PUBLIC_KEY : '');
      const srvId = appSettings.emailServiceId || (typeof EMAILJS_SERVICE_ID !== 'undefined' ? EMAILJS_SERVICE_ID : '');
      const tmpId = appSettings.emailTemplateId || (typeof EMAILJS_TEMPLATE_ID !== 'undefined' ? EMAILJS_TEMPLATE_ID : '');

      if (typeof emailjs !== 'undefined' && pubKey) {
        emailjs.init({ publicKey: pubKey });
      }

      const templateParams = {
        to_email: emailInput,
        user_email: emailInput,
        recovery_link: recoveryUrl,
        link: recoveryUrl
      };

      emailjs.send(srvId, tmpId, templateParams)
        .then(function(response) {
          console.log('E-mail de recuperação enviado com sucesso!', response.status, response.text);
        }, function(error) {
          console.error('Falha ao enviar e-mail via EmailJS:', error);
          alert("⚠️ Erro ao enviar e-mail via EmailJS: " + (error.text || error.message || JSON.stringify(error)));
        });

      alert("📩 Se o e-mail informado estiver cadastrado, você receberá a mensagem com o link de redefinição em instantes!");
    } else {
      console.warn('EmailJS não configurado. Link de recuperação gerado:', recoveryUrl);
      alert(
        "⚠️ O envio automático de e-mail ainda não foi configurado.\n\n" +
        "Aqui está seu link de recuperação (válido por 15 minutos):\n\n" +
        recoveryUrl +
        "\n\nPara ativar o envio por e-mail, insira suas chaves do EmailJS no menu Personalizar & Senha."
      );
    }
  } else {
    alert("Se o e-mail informado estiver cadastrado, você receberá um link de recuperação em instantes.");
  }

  document.getElementById('recoveryScreen').style.display = 'none';
  showLoginScreen();
}

async function resetPassword(e) {
  if (e) e.preventDefault();
  const newPass = document.getElementById('resetPassInput').value;
  const confirmPass = document.getElementById('resetConfirmPassInput').value;
  const errElem = document.getElementById('resetErrorMsg');

  if (newPass !== confirmPass) {
    errElem.textContent = "❌ As senhas não coincidem.";
    errElem.style.display = 'block';
    return;
  }

  if (!isStrongPassword(newPass)) {
    errElem.textContent = "❌ A senha deve conter pelo menos 1 letra maiúscula e 1 caractere especial.";
    errElem.style.display = 'block';
    return;
  }

  appSettings.passwordHash = await sha256(newPass);
  appSettings.encSalt = generateSaltBase64();
  saveSettingsToStorage();

  localStorage.removeItem('recoveryToken');
  localStorage.removeItem('recoveryTokenExpiry');

  alert("Senha redefinida com sucesso!\n\n⚠️ Atenção: por segurança, os registros salvos eram protegidos pela senha anterior e não poderão ser abertos com a nova senha. Se você tiver um backup JSON exportado, importe-o em Configurações depois de entrar.\n\nFaça login com a nova senha para continuar.");
  window.location.href = window.location.pathname;
}

async function registerUser(e) {
  if (e) e.preventDefault();
  const email = document.getElementById('regEmailInput').value;
  const pass = document.getElementById('regPassInput').value;
  const confirmPass = document.getElementById('regConfirmPassInput').value;
  const errElem = document.getElementById('regErrorMsg');

  if (pass !== confirmPass) {
    errElem.textContent = "⚠️ As senhas não coincidem.";
    errElem.style.display = 'block';
    return;
  }
  if (!isStrongPassword(pass)) {
    errElem.textContent = "⚠️ A senha deve conter pelo menos 1 letra maiúscula e 1 caractere especial.";
    errElem.style.display = 'block';
    return;
  }

  appSettings.email = email;
  appSettings.passwordHash = await sha256(pass);
  appSettings.encSalt = generateSaltBase64();
  saveSettingsToStorage();

  document.getElementById('registerScreen').style.opacity = '0';
  setTimeout(() => {
    document.getElementById('registerScreen').style.display = 'none';
    showLoginScreen();
  }, 300);
}

async function unlockApp(e) {
  if (e) e.preventDefault();
  const emailInput = document.getElementById('unlockEmailInput').value;
  const passInput = document.getElementById('unlockPassInput').value;
  const hashedInput = await sha256(passInput);

  const isValidEmail = !appSettings.email || emailInput === appSettings.email;
  const isValidPass = hashedInput === appSettings.passwordHash;

  if (isValidEmail && isValidPass) {
    if (!appSettings.encSalt) {
      appSettings.encSalt = generateSaltBase64();
    }
    sessionKey = await deriveEncryptionKey(passInput, appSettings.encSalt);
    saveSettingsToStorage();

    const rememberMe = document.getElementById('rememberMeCheckbox').checked;
    if (rememberMe) {
      localStorage.setItem('controle_horario_remember', 'true');
      localStorage.setItem('controle_horario_session_key', await exportKeyBase64(sessionKey));
    } else {
      localStorage.setItem('controle_horario_remember', 'false');
      localStorage.removeItem('controle_horario_session_key');
    }
    isAuthenticated = true;
    document.getElementById('lockScreen').style.opacity = '0';
    setTimeout(() => {
      document.getElementById('lockScreen').style.display = 'none';
    }, 300);
    document.getElementById('appContainer').classList.remove('app-locked');

    await loadDatabase();
    renderCurrentMonth();

    if (!appSettings.dontShowWelcome) {
      openWelcomeLetter();
    }
  } else {
    const errElem = document.getElementById('lockErrorMsg');
    errElem.textContent = "⚠️ Credenciais incorretas! Tente novamente.";
    errElem.style.display = 'block';
    const cardElem = document.getElementById('lockCard');
    cardElem.classList.remove('shake');
    void cardElem.offsetWidth;
    cardElem.classList.add('shake');
  }
}

function showLoginScreen() {
  document.getElementById('unlockPassInput').value = '';
  if (appSettings.email) {
    document.getElementById('loginEmailGroup').style.display = 'block';
    document.getElementById('unlockEmailInput').value = appSettings.email;
  } else {
    document.getElementById('loginEmailGroup').style.display = 'block';
  }
  document.getElementById('lockErrorMsg').style.display = 'none';
  document.getElementById('lockScreen').style.display = 'flex';
  setTimeout(() => {
    document.getElementById('lockScreen').style.opacity = '1';
  }, 10);
  document.getElementById('appContainer').classList.add('app-locked');
}

function clearRenderedTimesheetData() {
  timesheetDB = {};
  const tbody = document.getElementById('timesheetBody');
  if (tbody) tbody.innerHTML = '';
  const calBody = document.getElementById('calendarBody');
  if (calBody) calBody.innerHTML = '';
  [
    'kpiExpected', 'kpiWorked', 'kpiBalance', 'kpiWorkedDaysCount', 'kpiWorkdaysCount',
    'kpiTardiness', 'kpiJustifiedStatus', 'kpiSpecialDays',
    'closingWorkedTotal', 'closingExpectedTotal', 'closingBalanceTotal', 'closingDaysWorked'
  ].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = '';
  });
  const anomaliesBottomCard = document.getElementById('anomaliesBottomCard');
  if (anomaliesBottomCard) anomaliesBottomCard.style.display = 'none';
}

function lockAppManual() {
  isAuthenticated = false;
  sessionKey = null;
  localStorage.setItem('controle_horario_remember', 'false');
  localStorage.removeItem('controle_horario_session_key');
  clearRenderedTimesheetData();
  showLoginScreen();
}

function applyTheme(theme) {
  appSettings.theme = theme;
  document.documentElement.setAttribute('data-theme', theme);
  const btn = document.getElementById('themeToggleBtn');
  if (btn) btn.innerHTML = (theme === 'light') ? '🌙 Modo Escuro' : '☀️ Modo Claro';
  const select = document.getElementById('themeSelect');
  if (select) select.value = theme;
  localStorage.setItem('app_theme_v2', theme);
}

function toggleTheme() {
  const nextTheme = (appSettings.theme === 'dark') ? 'light' : 'dark';
  applyTheme(nextTheme);
  saveSettingsToStorage();
}

async function selectInitialTheme(theme) {
  applyTheme(theme);
  saveSettingsToStorage();
  document.getElementById('themeModal').classList.remove('active');

  const urlParams = new URLSearchParams(window.location.search);
  const token = urlParams.get('recoveryToken');
  if (token) {
    const storedToken = localStorage.getItem('recoveryToken');
    const tokenExpiry = localStorage.getItem('recoveryTokenExpiry');

    if (storedToken && storedToken === token && tokenExpiry && Date.now() < parseInt(tokenExpiry)) {
      document.getElementById('lockScreen').style.display = 'none';
      document.getElementById('registerScreen').style.display = 'none';
      document.getElementById('resetPasswordScreen').style.display = 'flex';
      setTimeout(() => {
        document.getElementById('resetPasswordScreen').style.opacity = '1';
      }, 10);
      return;
    } else {
      alert("O link de recuperação é inválido ou expirou.");
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }

  const rememberedStoredKey = localStorage.getItem('controle_horario_session_key');
  if (localStorage.getItem('controle_horario_remember') === 'true' && appSettings.passwordHash !== DEFAULT_PASS_HASH && rememberedStoredKey) {
    try {
      sessionKey = await importKeyBase64(rememberedStoredKey);
      isAuthenticated = true;
      document.getElementById('lockScreen').style.display = 'none';
      document.getElementById('appContainer').classList.remove('app-locked');
      await loadDatabase();
      renderCurrentMonth();
      if (!appSettings.dontShowWelcome) {
        openWelcomeLetter();
      }
    } catch (err) {
      console.error('Não foi possível restaurar a sessão salva, é necessário logar novamente.', err);
      sessionKey = null;
      localStorage.setItem('controle_horario_remember', 'false');
      localStorage.removeItem('controle_horario_session_key');
      showLoginScreen();
    }
  } else if (!appSettings.email && appSettings.passwordHash === DEFAULT_PASS_HASH) {
    document.getElementById('lockScreen').style.display = 'none';
    document.getElementById('registerScreen').style.display = 'flex';
    setTimeout(() => {
      document.getElementById('registerScreen').style.opacity = '1';
    }, 10);
  } else {
    showLoginScreen();
  }
}

function loadSettings() {
  const saved = localStorage.getItem('controle_horario_settings');
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      if (parsed.lunchStart === '12:00' && parsed.lunchEnd === '13:00') {
        parsed.lunchStart = '11:30';
        parsed.lunchEnd = '12:30';
      }
      appSettings = { ...appSettings, ...parsed };
    } catch (e) {}
  }

  const globalTheme = localStorage.getItem('app_theme_v2');
  if (globalTheme) {
    appSettings.theme = globalTheme;
  }

  document.getElementById('themeModal').classList.add('active');

  applySettingsUI();
}

function applySettingsUI() {
  applyTheme(appSettings.theme);
  document.getElementById('settingMonThuIn').value = appSettings.monThuIn;
  document.getElementById('settingMonThuOut').value = appSettings.monThuOut;
  document.getElementById('settingFriIn').value = appSettings.friIn;
  document.getElementById('settingFriOut').value = appSettings.friOut;
  document.getElementById('settingLunchStart').value = appSettings.lunchStart;
  document.getElementById('settingLunchEnd').value = appSettings.lunchEnd;
  document.getElementById('settingVacationStart').value = appSettings.vacationStart || '';
  document.getElementById('settingVacationEnd').value = appSettings.vacationEnd || '';
  document.getElementById('colorWeekend').value = appSettings.colorWeekend;
  document.getElementById('colorVacation').value = appSettings.colorVacation;
  document.getElementById('colorHoliday').value = appSettings.colorHoliday;

  if (document.getElementById('settingEmailPublicKey')) {
    document.getElementById('settingEmailPublicKey').value = appSettings.emailPublicKey || '';
    document.getElementById('settingEmailServiceId').value = appSettings.emailServiceId || '';
    document.getElementById('settingEmailTemplateId').value = appSettings.emailTemplateId || '';
  }

  document.documentElement.style.setProperty('--color-weekend', appSettings.colorWeekend);
  document.documentElement.style.setProperty('--color-vacation', appSettings.colorVacation);
  document.documentElement.style.setProperty('--color-holiday', appSettings.colorHoliday);
  document.getElementById('dontShowWelcomeAgain').checked = !!appSettings.dontShowWelcome;
}

function saveSettingsToStorage() {
  localStorage.setItem('controle_horario_settings', JSON.stringify(appSettings));
}

async function saveSettings() {
  const newPass = document.getElementById('newPasswordInput').value;
  const confirmPass = document.getElementById('confirmPasswordInput').value;

  if (newPass) {
    if (newPass !== confirmPass) {
      alert("As senhas digitadas não coincidem. Tente novamente.");
      return;
    }
    if (!isStrongPassword(newPass)) {
      alert("A senha deve conter pelo menos 1 letra maiúscula e 1 caractere especial.");
      return;
    }
    appSettings.passwordHash = await sha256(newPass);
    appSettings.encSalt = generateSaltBase64();
    sessionKey = await deriveEncryptionKey(newPass, appSettings.encSalt);
    await saveDatabase();
    if (localStorage.getItem('controle_horario_remember') === 'true') {
      localStorage.setItem('controle_horario_session_key', await exportKeyBase64(sessionKey));
    }
    document.getElementById('newPasswordInput').value = '';
    document.getElementById('confirmPasswordInput').value = '';
    alert("Senha de acesso alterada com sucesso! A nova senha já está ativa.");
  }

  appSettings.monThuIn = document.getElementById('settingMonThuIn').value || '07:00';
  appSettings.monThuOut = document.getElementById('settingMonThuOut').value || '17:00';
  appSettings.friIn = document.getElementById('settingFriIn').value || '07:00';
  appSettings.friOut = document.getElementById('settingFriOut').value || '16:00';
  appSettings.lunchStart = document.getElementById('settingLunchStart').value || '11:30';
  appSettings.lunchEnd = document.getElementById('settingLunchEnd').value || '12:30';
  appSettings.vacationStart = document.getElementById('settingVacationStart').value || '';
  appSettings.vacationEnd = document.getElementById('settingVacationEnd').value || '';
  appSettings.colorWeekend = document.getElementById('colorWeekend').value;
  appSettings.colorVacation = document.getElementById('colorVacation').value;
  appSettings.colorHoliday = document.getElementById('colorHoliday').value;

  appSettings.emailPublicKey = document.getElementById('settingEmailPublicKey')?.value.trim() || '';
  appSettings.emailServiceId = document.getElementById('settingEmailServiceId')?.value.trim() || '';
  appSettings.emailTemplateId = document.getElementById('settingEmailTemplateId')?.value.trim() || '';

  saveSettingsToStorage();
  applySettingsUI();
  closeSettingsModal();
  renderCurrentMonth();
}

async function loadDatabase() {
  const savedRaw = localStorage.getItem('controle_horario_db');
  if (!savedRaw) { timesheetDB = {}; return; }

  let parsedRaw;
  try { parsedRaw = JSON.parse(savedRaw); } catch (e) { timesheetDB = {}; return; }

  if (parsedRaw && parsedRaw.v === 1 && parsedRaw.iv && parsedRaw.ct) {
    if (!sessionKey) { timesheetDB = {}; return; }
    try {
      timesheetDB = JSON.parse(await decryptString(sessionKey, parsedRaw));
    } catch (e) {
      console.error('Não foi possível decifrar os registros salvos.', e);
      timesheetDB = {};
      alert('⚠️ Não foi possível abrir os registros salvos com esta senha.\n\nSe você redefiniu a senha recentemente pelo link de recuperação, os registros antigos ficaram protegidos pela senha anterior. Restaure-os por um backup JSON (Configurações → Importar JSON), se tiver um.');
    }
  } else {
    timesheetDB = parsedRaw || {};
    Object.keys(timesheetDB).forEach(key => {
      if (timesheetDB[key].out1 === '12:00' && timesheetDB[key].in2 === '13:00') {
        timesheetDB[key].out1 = '11:30';
        timesheetDB[key].in2 = '12:30';
      }
    });
    await saveDatabase();
  }
}

async function saveDatabase() {
  if (!sessionKey) return;
  const envelope = await encryptString(sessionKey, JSON.stringify(timesheetDB));
  localStorage.setItem('controle_horario_db', JSON.stringify({ v: 1, iv: envelope.iv, ct: envelope.ct }));
}

function formatDateKey(year, month, day) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseTimeMinutes(timeStr) {
  if (!timeStr || !timeStr.includes(':')) return null;
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
}

function formatMinutesToHM(minutes) {
  const isNegative = minutes < 0;
  const absMin = Math.abs(minutes);
  const h = Math.floor(absMin / 60);
  const m = absMin % 60;
  const formatted = `${h}h ${String(m).padStart(2, '0')}m`;
  return isNegative ? `-${formatted}` : `+${formatted}`;
}

function calculateWorkedMinutes(entry) {
  if (!entry || entry.type !== 'workday') return 0;
  const in1 = parseTimeMinutes(entry.in1);
  const out1 = parseTimeMinutes(entry.out1);
  const in2 = parseTimeMinutes(entry.in2);
  const out2 = parseTimeMinutes(entry.out2);

  let total = 0;
  if (in1 !== null && out2 !== null && out1 === null && in2 === null) {
    if (out2 > in1) total += (out2 - in1);
  } else {
    if (in1 !== null && out1 !== null && out1 > in1) total += (out1 - in1);
    if (in2 !== null && out2 !== null && out2 > in2) total += (out2 - in2);
  }
  return total;
}

function calculateExpectedMinutes(dateObj, entry) {
  const entryType = (typeof entry === 'object' && entry !== null) ? entry.type : entry;
  if (entryType && entryType !== 'workday') return 0;

  if (typeof entry === 'object' && entry !== null && entry.justified && entry.allowAbatement) {
    return calculateWorkedMinutes(entry);
  }

  const dayOfWeek = dateObj.getDay();
  if (dayOfWeek === 0 || dayOfWeek === 6) return 0;

  let inTime = (dayOfWeek === 5) ? appSettings.friIn : appSettings.monThuIn;
  let outTime = (dayOfWeek === 5) ? appSettings.friOut : appSettings.monThuOut;
  let lStart = appSettings.lunchStart;
  let lEnd = appSettings.lunchEnd;

  const mIn = parseTimeMinutes(inTime);
  const mOut = parseTimeMinutes(outTime);
  const mLStart = parseTimeMinutes(lStart);
  const mLEnd = parseTimeMinutes(lEnd);

  if (mIn === null || mOut === null) return 0;
  let total = (mOut - mIn);
  if (mLStart !== null && mLEnd !== null && mLEnd > mLStart) {
    total -= (mLEnd - mLStart);
  }
  return Math.max(0, total);
}

function onPeriodChange() {
  currentYear = parseInt(document.getElementById('yearSelect').value, 10);
  currentMonth = parseInt(document.getElementById('monthSelect').value, 10);
  renderCurrentMonth();
}

function switchView(viewName) {
  document.getElementById('btnViewTable').classList.toggle('active', viewName === 'table');
  document.getElementById('btnViewCalendar').classList.toggle('active', viewName === 'calendar');
  document.getElementById('viewTable').style.display = (viewName === 'table') ? 'block' : 'none';
  document.getElementById('viewCalendar').style.display = (viewName === 'calendar') ? 'grid' : 'none';
}

function getDayTypeLabel(type) {
  switch(type) {
    case 'workday': return 'Útil';
    case 'weekend': return 'Fim de Semana';
    case 'vacation': return 'Férias';
    case 'holiday': return 'Feriado';
    case 'absent': return 'Falta / Folga';
    default: return 'Dia';
  }
}

function autoFillCurrentMonth() {
  if (!confirm("Deseja redefinir os registros deste mês para o padrão regular de horários?")) return;
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  for (let day = 1; day <= daysInMonth; day++) {
    const dateKey = formatDateKey(currentYear, currentMonth, day);
    const dateObj = new Date(currentYear, currentMonth, day);
    const dayOfWeek = dateObj.getDay();
    const isWknd = (dayOfWeek === 0 || dayOfWeek === 6);
    const isVacationWeek = isVacationDay(dateKey);

    if (isVacationWeek) {
      timesheetDB[dateKey] = { type: 'vacation', in1: '', out1: '', in2: '', out2: '', notes: 'Férias (Semana de 21/Set)', justified: false };
    } else if (isWknd) {
      timesheetDB[dateKey] = { type: 'weekend', in1: '', out1: '', in2: '', out2: '', notes: '', justified: false };
    } else {
      const isFriday = (dayOfWeek === 5);
      timesheetDB[dateKey] = {
        type: 'workday',
        in1: isFriday ? appSettings.friIn : appSettings.monThuIn,
        out1: appSettings.lunchStart,
        in2: appSettings.lunchEnd,
        out2: isFriday ? appSettings.friOut : appSettings.monThuOut,
        notes: '',
        justified: false,
        justificationReason: '',
        justificationNotes: '',
        allowAbatement: false
      };
    }
  }
  saveDatabase();
  renderCurrentMonth();
}

function inlineTimeChange(dateKey, field, value) {
  if (!timesheetDB[dateKey]) {
    const [y, m, d] = dateKey.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);
    const dayOfWeek = dateObj.getDay();
    const isFriday = (dayOfWeek === 5);
    timesheetDB[dateKey] = {
      type: 'workday',
      in1: isFriday ? appSettings.friIn : appSettings.monThuIn,
      out1: appSettings.lunchStart,
      in2: appSettings.lunchEnd,
      out2: isFriday ? appSettings.friOut : appSettings.monThuOut,
      notes: '',
      justified: false
    };
  }
  timesheetDB[dateKey][field] = value;
  saveDatabase();
  renderCurrentMonth();
}

function openDayEditModal(dateKey) {
  window.editingDateKey = dateKey;
  const [y, m, d] = dateKey.split('-').map(Number);
  const dateObj = new Date(y, m - 1, d);
  const formattedDate = `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;

  document.getElementById('editModalTitle').textContent = `Editar Registro: ${formattedDate} (${WEEKDAY_NAMES[dateObj.getDay()]})`;

  let entry = timesheetDB[dateKey];
  if (!entry) {
    const dayOfWeek = dateObj.getDay();
    const isWknd = (dayOfWeek === 0 || dayOfWeek === 6);
    const isVacationWeek = isVacationDay(dateKey);

    if (isVacationWeek) {
      entry = { type: 'vacation', in1: '', out1: '', in2: '', out2: '', notes: 'Férias', justified: false };
    } else if (isWknd) {
      entry = { type: 'weekend', in1: '', out1: '', in2: '', out2: '', notes: '', justified: false };
    } else {
      const isFriday = (dayOfWeek === 5);
      entry = {
        type: 'workday',
        in1: isFriday ? appSettings.friIn : appSettings.monThuIn,
        out1: appSettings.lunchStart,
        in2: appSettings.lunchEnd,
        out2: isFriday ? appSettings.friOut : appSettings.monThuOut,
        notes: '',
        justified: false
      };
    }
  }

  document.getElementById('editDayType').value = entry.type || 'workday';
  document.getElementById('editIn1').value = entry.in1 || '';
  document.getElementById('editOut1').value = entry.out1 || '';
  document.getElementById('editIn2').value = entry.in2 || '';
  document.getElementById('editOut2').value = entry.out2 || '';
  document.getElementById('editNotes').value = entry.notes || '';

  document.getElementById('editJustifiedCheckbox').checked = !!entry.justified;
  document.getElementById('editJustificationReason').value = entry.justificationReason || 'Saída Antecipada / Meio Período';
  document.getElementById('editJustificationNotes').value = entry.justificationNotes || '';
  document.getElementById('editAllowAbatement').checked = !!entry.allowAbatement;

  toggleJustifySectionUI(!!entry.justified);

  document.getElementById('dayEditModal').style.display = 'flex';
  setTimeout(() => {
    document.getElementById('dayEditModal').style.opacity = '1';
  }, 10);
}

function toggleJustifySectionUI(show) {
  const container = document.getElementById('justificationDetailsContainer');
  if (container) container.style.display = show ? 'block' : 'none';
}

function closeDayEditModal() {
  document.getElementById('dayEditModal').style.opacity = '0';
  setTimeout(() => {
    document.getElementById('dayEditModal').style.display = 'none';
  }, 300);
}

function saveDayEdit() {
  const dateKey = window.editingDateKey;
  if (!dateKey) return;

  timesheetDB[dateKey] = {
    type: document.getElementById('editDayType').value,
    in1: document.getElementById('editIn1').value,
    out1: document.getElementById('editOut1').value,
    in2: document.getElementById('editIn2').value,
    out2: document.getElementById('editOut2').value,
    notes: document.getElementById('editNotes').value,
    justified: document.getElementById('editJustifiedCheckbox').checked,
    justificationReason: document.getElementById('editJustificationReason').value,
    justificationNotes: document.getElementById('editJustificationNotes').value,
    allowAbatement: document.getElementById('editAllowAbatement').checked
  };

  saveDatabase();
  closeDayEditModal();
  renderCurrentMonth();
}

function renderCurrentMonth() {
  const monthTitleStr = `${MONTH_NAMES[currentMonth]} ${currentYear}`;
  document.getElementById('monthTitleDisplay').textContent = monthTitleStr;
  document.getElementById('closingMonthName').textContent = monthTitleStr;

  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  let totalWorkedMinutes = 0;
  let totalExpectedMinutes = 0;
  let totalWorkdaysInMonth = 0;
  let workedDaysCount = 0;
  let specialDaysCount = 0;
  let tardinessCount = 0;
  let absenceCount = 0;
  let justifiedCount = 0;

  window.currentMonthAnomalies = [];
  const tbody = document.getElementById('timesheetBody');
  tbody.innerHTML = '';
  let currentWeekNum = 1;

  for (let day = 1; day <= daysInMonth; day++) {
    const dateKey = formatDateKey(currentYear, currentMonth, day);
    const dateObj = new Date(currentYear, currentMonth, day);
    const dayOfWeek = dateObj.getDay();
    const isWknd = (dayOfWeek === 0 || dayOfWeek === 6);
    const isVacationWeek = isVacationDay(dateKey);

    if (dayOfWeek === 1 && day > 1) {
      currentWeekNum++;
      const dividerTr = document.createElement('tr');
      dividerTr.className = 'week-divider-row';
      dividerTr.innerHTML = `<td colspan="13">📌 Início da Semana ${currentWeekNum} do Mês</td>`;
      tbody.appendChild(dividerTr);
    }

    let entry = timesheetDB[dateKey];
    if (!entry) {
      if (isVacationWeek) {
        entry = { type: 'vacation', in1: '', out1: '', in2: '', out2: '', notes: 'Férias (Semana de 21/Set)', justified: false };
      } else if (isWknd) {
        entry = { type: 'weekend', in1: '', out1: '', in2: '', out2: '', notes: '', justified: false };
      } else {
        const isFriday = (dayOfWeek === 5);
        const inTime = isFriday ? appSettings.friIn : appSettings.monThuIn;
        const outTime = isFriday ? appSettings.friOut : appSettings.monThuOut;

        entry = {
          type: 'workday',
          in1: inTime,
          out1: appSettings.lunchStart,
          in2: appSettings.lunchEnd,
          out2: outTime,
          notes: '',
          justified: false,
          justificationReason: '',
          justificationNotes: '',
          allowAbatement: false
        };
      }
    }

    const expectedMin = calculateExpectedMinutes(dateObj, entry);
    const workedMin = calculateWorkedMinutes(entry);
    const diffMin = workedMin - expectedMin;

    const isFriday = (dayOfWeek === 5);
    const expectedInStr = isFriday ? appSettings.friIn : appSettings.monThuIn;
    const expectedOut1Str = appSettings.lunchStart;
    const expectedIn2Str = appSettings.lunchEnd;
    const expectedOut2Str = isFriday ? appSettings.friOut : appSettings.monThuOut;

    const mIn1 = parseTimeMinutes(entry.in1);
    const mExpIn1 = parseTimeMinutes(expectedInStr);
    const mOut1 = parseTimeMinutes(entry.out1);
    const mExpOut1 = parseTimeMinutes(expectedOut1Str);

    const mIn2 = parseTimeMinutes(entry.in2);
    const mExpIn2 = parseTimeMinutes(expectedIn2Str);
    const mOut2 = parseTimeMinutes(entry.out2);
    const mExpOut2 = parseTimeMinutes(expectedOut2Str);

    const isLateIn1 = (entry.type === 'workday' && mIn1 !== null && mExpIn1 !== null && mIn1 > mExpIn1);
    const isLateIn2 = (entry.type === 'workday' && mIn2 !== null && mExpIn2 !== null && mIn2 > mExpIn2);
    const isLate = isLateIn1 || isLateIn2;

    const isEarlyOut1 = (entry.type === 'workday' && mOut1 !== null && mExpOut1 !== null && mOut1 < mExpOut1);
    const isEarlyOut2 = (entry.type === 'workday' && mOut2 !== null && mExpOut2 !== null && mOut2 < mExpOut2);
    const isEarlyExit = isEarlyOut1 || isEarlyOut2;

    const isIncompleteShift = (entry.type === 'workday' && (workedMin > 0 && diffMin < -30));

    if (entry.type === 'workday') {
      totalWorkdaysInMonth++;
      if (workedMin > 0 || entry.in1 !== '') workedDaysCount++;
      if (isLate || isEarlyExit || isIncompleteShift) tardinessCount++;
      if (entry.justified) justifiedCount++;
      if (entry.type === 'absent' || (workedMin === 0 && expectedMin > 0)) absenceCount++;
    } else {
      specialDaysCount++;
      if (entry.type === 'absent') {
        absenceCount++;
        if (entry.justified) justifiedCount++;
      }
    }

    totalWorkedMinutes += workedMin;
    totalExpectedMinutes += expectedMin;

    const tr = document.createElement('tr');
    tr.className = `row-${entry.type}`;

    const formattedDate = `${String(day).padStart(2, '0')}/${String(currentMonth + 1).padStart(2, '0')}/${currentYear}`;
    let tagHtml = `<span class="tag-day tag-${entry.type}">${getDayTypeLabel(entry.type)}</span>`;

    let justifyHtml = '';
    if (entry.justified) {
      const notesText = entry.justificationNotes || entry.notes || '';
      const notesHtml = notesText ? `<div style="font-size: 0.75rem; color: var(--text-muted); margin-top: 4px; max-width: 200px; white-space: normal;">📝 ${escapeHtml(notesText)}</div>` : '';
      justifyHtml = `<span class="tag-justified" title="${escapeHtml(notesText)}">✅ ${escapeHtml(entry.justificationReason || 'Justificado')} ${entry.allowAbatement ? '(Abonado)' : ''}</span>${notesHtml}`;
    } else {
      if (isEarlyExit || isIncompleteShift) {
        const earlyDesc = isEarlyOut1 ? `Saída antecipada de manhã (${entry.out1} < ${expectedOut1Str})` : (isEarlyOut2 ? `Saída antecipada à tarde (${entry.out2} < ${expectedOut2Str})` : `Jornada incompleta: trabalhado ${formatMinutesToHM(workedMin)} de ${formatMinutesToHM(expectedMin)} previstos`);
        justifyHtml = `
          <div style="display: flex; align-items: center; gap: 6px;">
            <span class="tag-late" title="${earlyDesc}">⚠️ Saída Antecipada</span>
            <button class="btn-justificar" onclick="openDayEditModal('${dateKey}')">✍️ Justificar</button>
          </div>`;
        window.currentMonthAnomalies.push(`Dia ${String(day).padStart(2, '0')}: Jornada Incompleta / Saída Antecipada`);
      } else if (isLate) {
        const lateDesc = isLateIn1 && isLateIn2 ? 'Entrada e Almoço atrasados' : (isLateIn1 ? `Entrada atrasada (${entry.in1} > ${expectedInStr})` : `Retorno do almoço atrasado (${entry.in2} > ${expectedIn2Str})`);
        justifyHtml = `
          <div style="display: flex; align-items: center; gap: 6px;">
            <span class="tag-late" title="${lateDesc}">⚠️ Atrasado</span>
            <button class="btn-justificar" onclick="openDayEditModal('${dateKey}')">✍️ Justificar</button>
          </div>`;
        window.currentMonthAnomalies.push(`Dia ${String(day).padStart(2, '0')}: Atraso`);
      } else if (entry.type === 'absent' || (entry.type === 'workday' && workedMin === 0 && expectedMin > 0)) {
        justifyHtml = `
          <div style="display: flex; align-items: center; gap: 6px;">
            <span class="tag-late" title="Falta ou ausência de horas">❌ ${entry.type === 'absent' ? 'Falta / Folga' : 'Falta de Registro'}</span>
            <button class="btn-justificar" onclick="openDayEditModal('${dateKey}')">✍️ Justificar</button>
          </div>`;
        window.currentMonthAnomalies.push(`Dia ${String(day).padStart(2, '0')}: Falta Não Justificada`);
      } else if (entry.notes) {
        justifyHtml = `<span style="font-size: 0.82rem; color: var(--text-muted);">${escapeHtml(entry.notes)}</span>`;
      } else {
        justifyHtml = `<span style="color: var(--text-muted); font-size: 0.8rem;">-</span>`;
      }
    }

    const isDeficit = diffMin < 0 && !entry.justified;

    tr.innerHTML = `
      <td style="font-weight: 700; font-family: 'Outfit';">${day}</td>
      <td>${formattedDate}</td>
      <td><strong>${WEEKDAY_NAMES[dayOfWeek]}</strong></td>
      <td>${tagHtml}</td>
      <td><input type="time" class="${isLateIn1 ? 'input-late' : ''}" title="${isLateIn1 ? '⚠️ Atraso na Entrada! Horário esperado: ' + expectedInStr : ''}" value="${entry.in1 || ''}" onchange="inlineTimeChange('${dateKey}', 'in1', this.value)"></td>
      <td><input type="time" class="${isEarlyOut1 ? 'input-late' : ''}" title="${isEarlyOut1 ? '⚠️ Saída Antecipada (Almoço)! Horário esperado: ' + expectedOut1Str : ''}" value="${entry.out1 || ''}" onchange="inlineTimeChange('${dateKey}', 'out1', this.value)"></td>
      <td><input type="time" class="${isLateIn2 ? 'input-late' : ''}" title="${isLateIn2 ? '⚠️ Atraso no Almoço! Horário esperado: ' + expectedIn2Str : ''}" value="${entry.in2 || ''}" onchange="inlineTimeChange('${dateKey}', 'in2', this.value)"></td>
      <td><input type="time" class="${isEarlyOut2 ? 'input-late' : ''}" title="${isEarlyOut2 ? '⚠️ Saída Antecipada (Final)! Horário previsto: ' + expectedOut2Str : ''}" value="${entry.out2 || ''}" onchange="inlineTimeChange('${dateKey}', 'out2', this.value)"></td>
      <td style="font-weight: 700;" class="${isDeficit ? 'input-late' : ''}">${workedMin > 0 ? formatMinutesToHM(workedMin).replace('+', '') : '-'}</td>
      <td style="color: var(--text-muted);">${expectedMin > 0 ? formatMinutesToHM(expectedMin).replace('+', '') : '-'}</td>
      <td style="font-weight: 800;" class="${diffMin > 0 ? 'status-positive' : (isDeficit ? 'input-late' : 'status-neutral')}">
        ${expectedMin > 0 || workedMin > 0 ? formatMinutesToHM(diffMin) : '-'}
      </td>
      <td>${justifyHtml}</td>
      <td>
        <button class="btn btn-outline" style="padding: 4px 8px; font-size: 0.78rem;" onclick="openDayEditModal('${dateKey}')">✏️ Editar</button>
      </td>
    `;
    tbody.appendChild(tr);
  }

  renderCalendarGrid(daysInMonth);
  initTableAutoScroll();

  document.getElementById('kpiWeeklyTarget').textContent = "44h 00m";
  document.getElementById('kpiExpected').textContent = formatMinutesToHM(totalExpectedMinutes).replace('+', '');
  document.getElementById('kpiWorkdaysCount').textContent = `${totalWorkdaysInMonth} dias úteis no mês`;

  document.getElementById('kpiWorked').textContent = formatMinutesToHM(totalWorkedMinutes).replace('+', '');
  document.getElementById('kpiWorkedDaysCount').textContent = `${workedDaysCount} dias preenchidos`;

  const balanceMin = totalWorkedMinutes - totalExpectedMinutes;
  const kpiBalElem = document.getElementById('kpiBalance');
  const kpiBalStatusElem = document.getElementById('kpiBalanceStatus');

  kpiBalElem.textContent = formatMinutesToHM(balanceMin);
  if (balanceMin > 0) {
    kpiBalElem.className = "kpi-value status-positive";
    kpiBalStatusElem.textContent = "Horas extras acumuladas!";
  } else if (balanceMin < 0) {
    kpiBalElem.className = "kpi-value status-negative";
    kpiBalStatusElem.textContent = "Déficit de horas no mês";
  } else {
    kpiBalElem.className = "kpi-value status-neutral";
    kpiBalStatusElem.textContent = "Carga horária exata";
  }

  const kpiTardElem = document.getElementById('kpiTardiness');
  const kpiJustElem = document.getElementById('kpiJustifiedStatus');
  if (kpiTardElem) kpiTardElem.textContent = `${tardinessCount + absenceCount}`;
  if (kpiJustElem) kpiJustElem.textContent = `${justifiedCount} Justificado(s)`;

  document.getElementById('kpiSpecialDays').textContent = `${specialDaysCount} Dias`;

  document.getElementById('closingWorkedTotal').textContent = formatMinutesToHM(totalWorkedMinutes).replace('+', '');
  document.getElementById('closingExpectedTotal').textContent = formatMinutesToHM(totalExpectedMinutes).replace('+', '');

  const closingBalElem = document.getElementById('closingBalanceTotal');
  closingBalElem.textContent = formatMinutesToHM(balanceMin);
  if (balanceMin > 0) closingBalElem.className = "closing-stat-number status-positive";
  else if (balanceMin < 0) closingBalElem.className = "closing-stat-number status-negative";
  else closingBalElem.className = "closing-stat-number status-neutral";

  document.getElementById('closingDaysWorked').textContent = `${workedDaysCount} de ${totalWorkdaysInMonth} Dias Úteis`;

  const anomaliesBottomCard = document.getElementById('anomaliesBottomCard');
  const anomaliesBottomList = document.getElementById('anomaliesBottomList');
  if (anomaliesBottomCard && anomaliesBottomList) {
    if (window.currentMonthAnomalies && window.currentMonthAnomalies.length > 0) {
      anomaliesBottomList.innerHTML = window.currentMonthAnomalies.map(a => `<li style="background: rgba(239, 68, 68, 0.15); padding: 12px 16px; border-radius: 8px; border-left: 4px solid var(--accent-red); font-size: 0.9rem; font-weight: 600; color: var(--text-main); display: flex; align-items: center; gap: 8px;">⚠️ ${a}</li>`).join('');
      anomaliesBottomCard.style.display = 'block';
    } else {
      anomaliesBottomCard.style.display = 'none';
    }
  }

  renderAnnualSummary(currentYear);
  filterTimesheetTable();
}

function renderAnnualSummary(targetYear) {
  let annualWorkedMin = 0;
  let annualExpectedMin = 0;
  let annualAnomaliesCount = 0;

  for (let m = 0; m < 12; m++) {
    const daysInM = new Date(targetYear, m + 1, 0).getDate();
    for (let d = 1; d <= daysInM; d++) {
      const dateKey = formatDateKey(targetYear, m, d);
      const dateObj = new Date(targetYear, m, d);
      const dayOfWeek = dateObj.getDay();
      const isWknd = (dayOfWeek === 0 || dayOfWeek === 6);
      const isVacationWeek = isVacationDay(dateKey);

      let entry = timesheetDB[dateKey];
      if (!entry) {
        if (isVacationWeek) {
          entry = { type: 'vacation', in1: '', out1: '', in2: '', out2: '', notes: '', justified: false };
        } else if (isWknd) {
          entry = { type: 'weekend', in1: '', out1: '', in2: '', out2: '', notes: '', justified: false };
        } else {
          const isFriday = (dayOfWeek === 5);
          entry = {
            type: 'workday',
            in1: isFriday ? appSettings.friIn : appSettings.monThuIn,
            out1: appSettings.lunchStart,
            in2: appSettings.lunchEnd,
            out2: isFriday ? appSettings.friOut : appSettings.monThuOut,
            notes: '',
            justified: false
          };
        }
      }

      const expMin = calculateExpectedMinutes(dateObj, entry);
      const wrkMin = calculateWorkedMinutes(entry);
      const diff = wrkMin - expMin;

      annualWorkedMin += wrkMin;
      annualExpectedMin += expMin;

      if (entry.type === 'workday' && !entry.justified) {
        const isFriday = (dayOfWeek === 5);
        const expIn = isFriday ? appSettings.friIn : appSettings.monThuIn;
        const expOut2 = isFriday ? appSettings.friOut : appSettings.monThuOut;
        const mIn1 = parseTimeMinutes(entry.in1);
        const mExpIn1 = parseTimeMinutes(expIn);
        const mOut2 = parseTimeMinutes(entry.out2);
        const mExpOut2 = parseTimeMinutes(expOut2);

        const isLate = (mIn1 !== null && mExpIn1 !== null && mIn1 > mExpIn1);
        const isEarlyOut = (mOut2 !== null && mExpOut2 !== null && mOut2 < mExpOut2);
        const isIncomplete = (wrkMin > 0 && diff < -30);
        const isAbsence = (wrkMin === 0 && expMin > 0);

        if (isLate || isEarlyOut || isIncomplete || isAbsence) {
          annualAnomaliesCount++;
        }
      }
    }
  }

  const annualBalMin = annualWorkedMin - annualExpectedMin;

  const yearDispEl = document.getElementById('annualYearDisplay');
  if (yearDispEl) yearDispEl.textContent = `Ano ${targetYear}`;

  const workedEl = document.getElementById('annualWorkedTotal');
  if (workedEl) workedEl.textContent = formatMinutesToHM(annualWorkedMin).replace('+', '');

  const expectedEl = document.getElementById('annualExpectedTotal');
  if (expectedEl) expectedEl.textContent = formatMinutesToHM(annualExpectedMin).replace('+', '');

  const balEl = document.getElementById('annualBalanceTotal');
  if (balEl) {
    balEl.textContent = formatMinutesToHM(annualBalMin);
    if (annualBalMin > 0) {
      balEl.className = "closing-stat-number status-positive";
    } else if (annualBalMin < 0) {
      balEl.className = "closing-stat-number status-negative";
    } else {
      balEl.className = "closing-stat-number status-neutral";
    }
  }

  const anomaliesEl = document.getElementById('annualAnomaliesTotal');
  if (anomaliesEl) anomaliesEl.textContent = `${annualAnomaliesCount} Pendência(s)`;
}

function filterTimesheetTable() {
  const input = document.getElementById('searchInput');
  if (!input) return;
  const query = input.value.toLowerCase().trim();
  const rows = document.querySelectorAll('#timesheetBody tr');
  rows.forEach(row => {
    if (row.classList.contains('week-divider-row')) return;
    const text = row.textContent.toLowerCase();
    if (!query || text.includes(query)) {
      row.style.display = '';
    } else {
      row.style.display = 'none';
    }
  });
}

function renderCalendarGrid(daysInMonth) {
  const calBody = document.getElementById('calendarBody');
  calBody.innerHTML = '';
  const firstDayIndex = new Date(currentYear, currentMonth, 1).getDay();

  for (let i = 0; i < firstDayIndex; i++) {
    const emptyDiv = document.createElement('div');
    emptyDiv.className = 'cal-card empty';
    calBody.appendChild(emptyDiv);
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const dateKey = formatDateKey(currentYear, currentMonth, day);
    const dateObj = new Date(currentYear, currentMonth, day);
    const dayOfWeek = dateObj.getDay();
    const isWknd = (dayOfWeek === 0 || dayOfWeek === 6);
    const isVacationWeek = isVacationDay(dateKey);

    let entry = timesheetDB[dateKey];
    if (!entry) {
      if (isVacationWeek) {
        entry = { type: 'vacation', in1: '', out1: '', in2: '', out2: '', notes: 'Férias (Semana de 21/Set)', justified: false };
      } else if (isWknd) {
        entry = { type: 'weekend', in1: '', out1: '', in2: '', out2: '', notes: '', justified: false };
      } else {
        const isFriday = (dayOfWeek === 5);
        const inTime = isFriday ? appSettings.friIn : appSettings.monThuIn;
        const outTime = isFriday ? appSettings.friOut : appSettings.monThuOut;

        entry = {
          type: 'workday',
          in1: inTime,
          out1: appSettings.lunchStart,
          in2: appSettings.lunchEnd,
          out2: outTime,
          notes: '',
          justified: false,
          justificationReason: '',
          justificationNotes: '',
          allowAbatement: false
        };
      }
    }

    const workedMin = calculateWorkedMinutes(entry);
    const isFriday = (dayOfWeek === 5);
    const expectedInStr = isFriday ? appSettings.friIn : appSettings.monThuIn;
    const expectedOut1Str = appSettings.lunchStart;
    const expectedIn2Str = appSettings.lunchEnd;
    const expectedOut2Str = isFriday ? appSettings.friOut : appSettings.monThuOut;

    const mIn1 = parseTimeMinutes(entry.in1);
    const mExpIn1 = parseTimeMinutes(expectedInStr);
    const mOut1 = parseTimeMinutes(entry.out1);
    const mExpOut1 = parseTimeMinutes(expectedOut1Str);

    const mIn2 = parseTimeMinutes(entry.in2);
    const mExpIn2 = parseTimeMinutes(expectedIn2Str);
    const mOut2 = parseTimeMinutes(entry.out2);
    const mExpOut2 = parseTimeMinutes(expectedOut2Str);

    const isLateIn1 = (entry.type === 'workday' && mIn1 !== null && mExpIn1 !== null && mIn1 > mExpIn1);
    const isLateIn2 = (entry.type === 'workday' && mIn2 !== null && mExpIn2 !== null && mIn2 > mExpIn2);
    const isLate = isLateIn1 || isLateIn2;

    const isEarlyOut1 = (entry.type === 'workday' && mOut1 !== null && mExpOut1 !== null && mOut1 < mExpOut1);
    const isEarlyOut2 = (entry.type === 'workday' && mOut2 !== null && mExpOut2 !== null && mOut2 < mExpOut2);
    const isEarlyExit = isEarlyOut1 || isEarlyOut2;

    const calCard = document.createElement('div');
    calCard.className = `cal-card cal-${entry.type}`;

    let statusDot = '';
    if (entry.justified) {
      statusDot = '<span style="color: var(--accent-green);" title="Justificado">✅</span>';
    } else if (isLate || isEarlyExit) {
      statusDot = '<span style="color: var(--accent-red);" title="Pendência/Atraso">⚠️</span>';
    }

    calCard.innerHTML = `
      <div class="cal-day-num">${day} ${statusDot}</div>
      <div class="cal-hours">${workedMin > 0 ? formatMinutesToHM(workedMin).replace('+', '') : getDayTypeLabel(entry.type)}</div>
      <div style="font-size: 0.7rem; color: var(--text-muted); margin-top: 4px;">${entry.in1 ? entry.in1 + ' - ' + (entry.out2 || '') : ''}</div>
    `;
    calCard.onclick = () => openDayEditModal(dateKey);
    calBody.appendChild(calCard);
  }
}

function exportCSV() {
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  let csvContent = "Data;Dia da Semana;Tipo de Dia;Entrada 1;Saída 1;Entrada 2;Saída 2;Horas Trabalhadas;Horas Previstas;Saldo;Status / Justificativa;Observações\n";

  for (let day = 1; day <= daysInMonth; day++) {
    const dateKey = formatDateKey(currentYear, currentMonth, day);
    const dateObj = new Date(currentYear, currentMonth, day);
    const dayOfWeek = dateObj.getDay();
    const isWknd = (dayOfWeek === 0 || dayOfWeek === 6);
    const isVacationWeek = isVacationDay(dateKey);

    let entry = timesheetDB[dateKey];
    if (!entry) {
      if (isVacationWeek) entry = { type: 'vacation', in1: '', out1: '', in2: '', out2: '', notes: 'Férias', justified: false };
      else if (isWknd) entry = { type: 'weekend', in1: '', out1: '', in2: '', out2: '', notes: '', justified: false };
      else {
        const isFriday = (dayOfWeek === 5);
        entry = {
          type: 'workday',
          in1: isFriday ? appSettings.friIn : appSettings.monThuIn,
          out1: appSettings.lunchStart,
          in2: appSettings.lunchEnd,
          out2: isFriday ? appSettings.friOut : appSettings.monThuOut,
          notes: '',
          justified: false
        };
      }
    }

    const expectedMin = calculateExpectedMinutes(dateObj, entry);
    const workedMin = calculateWorkedMinutes(entry);
    const diffMin = workedMin - expectedMin;

    const formattedDate = `${String(day).padStart(2, '0')}/${String(currentMonth + 1).padStart(2, '0')}/${currentYear}`;
    const weekdayStr = WEEKDAY_NAMES[dayOfWeek];
    const dayTypeStr = getDayTypeLabel(entry.type);

    let statusStr = entry.justified ? `Justificado (${entry.justificationReason || ''})` : '-';
    let notesStr = (entry.justificationNotes || entry.notes || '').replace(/;/g, ',');

    csvContent += `${formattedDate};${weekdayStr};${dayTypeStr};${entry.in1 || ''};${entry.out1 || ''};${entry.in2 || ''};${entry.out2 || ''};${formatMinutesToHM(workedMin).replace('+', '')};${formatMinutesToHM(expectedMin).replace('+', '')};${formatMinutesToHM(diffMin)};${statusStr};${notesStr}\n`;
  }

  const blob = new Blob(["\ufeff" + csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `Controle_Horario_${MONTH_NAMES[currentMonth]}_${currentYear}.csv`;
  link.click();
}

function exportBackupJSON() {
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify({
    version: 2,
    exportDate: new Date().toISOString(),
    settings: appSettings,
    timesheetDB: timesheetDB
  }, null, 2));

  const downloadAnchor = document.createElement('a');
  downloadAnchor.setAttribute("href", dataStr);
  downloadAnchor.setAttribute("download", `controle_horario_backup_${currentYear}_${String(currentMonth+1).padStart(2,'0')}.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
}

function importBackupJSON(e) {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = async function(evt) {
    try {
      const parsed = JSON.parse(evt.target.result);
      if (parsed.timesheetDB) {
        timesheetDB = parsed.timesheetDB;
        if (parsed.settings) {
          appSettings = { ...appSettings, ...parsed.settings };
          saveSettingsToStorage();
          applySettingsUI();
        }
        await saveDatabase();
        renderCurrentMonth();
        alert("✅ Backup importado com sucesso!");
      } else {
        alert("❌ Formato de arquivo de backup inválido.");
      }
    } catch (err) {
      alert("❌ Erro ao ler o arquivo de backup. Certifique-se de que é um JSON válido.");
    }
  };
  reader.readAsText(file);
}

function openWelcomeLetter() {
  document.getElementById('welcomeLetterModal').style.display = 'flex';
  setTimeout(() => {
    document.getElementById('welcomeLetterModal').style.opacity = '1';
  }, 10);
}

function closeWelcomeLetter() {
  document.getElementById('welcomeLetterModal').style.opacity = '0';
  setTimeout(() => {
    document.getElementById('welcomeLetterModal').style.display = 'none';
  }, 300);
}

function toggleWelcomePersistence(checked) {
  appSettings.dontShowWelcome = checked;
  saveSettingsToStorage();
}

function confirmExit() {
  const monthTitleStr = `${MONTH_NAMES[currentMonth]} ${currentYear}`;
  document.getElementById('farewellMonth').textContent = monthTitleStr;
  document.getElementById('farewellWorked').textContent = document.getElementById('kpiWorked').textContent;
  document.getElementById('farewellBalance').textContent = document.getElementById('kpiBalance').textContent;

  const box = document.getElementById('farewellAnomaliesBox');
  const list = document.getElementById('farewellAnomaliesList');
  if (box && list) {
    if (window.currentMonthAnomalies && window.currentMonthAnomalies.length > 0) {
      list.innerHTML = window.currentMonthAnomalies.map(a => `<li>${a}</li>`).join('');
      box.style.display = 'block';
    } else {
      box.style.display = 'none';
    }
  }

  document.getElementById('farewellLetterModal').style.display = 'flex';
  setTimeout(() => {
    document.getElementById('farewellLetterModal').style.opacity = '1';
  }, 10);
}

function closeFarewellLetter() {
  document.getElementById('farewellLetterModal').style.opacity = '0';
  setTimeout(() => {
    document.getElementById('farewellLetterModal').style.display = 'none';
    lockAppManual();
  }, 300);
}

function openSettingsModal() {
  applySettingsUI();
  document.getElementById('settingsModal').style.display = 'flex';
  setTimeout(() => {
    document.getElementById('settingsModal').style.opacity = '1';
  }, 10);
}

function closeSettingsModal() {
  document.getElementById('settingsModal').style.opacity = '0';
  setTimeout(() => {
    document.getElementById('settingsModal').style.display = 'none';
  }, 300);
}

async function resetAllData() {
  if (confirm("⚠️ TEM CERTEZA? Todos os seus registros do banco de horas serão limpos permanentemente.")) {
    timesheetDB = {};
    await saveDatabase();
    renderCurrentMonth();
    closeSettingsModal();
    alert("Todos os dados foram redefinidos.");
  }
}
