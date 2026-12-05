import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getDatabase, ref, push, onChildAdded, set, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { getMessaging, getToken, onMessage, isSupported } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging.js';

// =========================================================
// 1. YOUR FIREBASE CONFIGURATION & VAPID KEY
// =========================================================
const firebaseConfig = {
  apiKey: "AIzaSyCz_KLleB2Xna3nLoMoWP4Nn1vKgEzN25w",
  authDomain: "prachiiiiiiiiiiii-e83f4.firebaseapp.com",
  databaseURL: "https://prachiiiiiiiiiiii-e83f4-default-rtdb.firebaseio.com",
  projectId: "prachiiiiiiiiiiii-e83f4",
  storageBucket: "prachiiiiiiiiiiii-e83f4.firebasestorage.app",
  messagingSenderId: "650647385509",
  appId: "1:650647385509:web:d21889edb22c0b5fcca44c"
};

const VAPID_PUBLIC_KEY = "BOArsD2iKL3z0mzoWP3mm2jL_iQA4wjrw2_ZTmpms9EZNVAZlNl0O2HGUoDUjv8PwaNMl4e66BjqjeolKMdkr74";

// DOM Elements
const chatMessages = document.getElementById('chat-messages');
const chatForm = document.getElementById('chat-form');
const messageInput = document.getElementById('message-input');
const enableNotifBtn = document.getElementById('enable-notif-btn');
const installPwaBtn = document.getElementById('install-pwa-btn');
const switchUserBtn = document.getElementById('switch-user-btn');
const userBadge = document.getElementById('user-badge');
const notifBanner = document.getElementById('notif-banner');
const notifBannerText = document.getElementById('notif-banner-text');
const dismissBannerBtn = document.getElementById('dismiss-banner-btn');

let deferredInstallPrompt = null;
let swRegistration = null;
let db = null;
let firebaseApp = null;
let dbReady = false;

const params = new URLSearchParams(window.location.search);
const activeChat = params.get('chat') || 'main';

function showBanner(text) {
  if (!notifBanner || !notifBannerText) return;
  notifBannerText.textContent = text;
  notifBanner.classList.remove('hidden');
}

if (dismissBannerBtn && notifBanner) {
  dismissBannerBtn.addEventListener('click', () => {
    notifBanner.classList.add('hidden');
  });
}

// =========================================================
// 2. User Identity (Tap 👤 icon OR "You: ..." text)
// =========================================================
let currentUser = localStorage.getItem('chat_sender_name') || '';

function updateUserBadge() {
  if (!userBadge) return;
  userBadge.textContent = currentUser ? `You: ${currentUser} (Tap to change)` : 'You: Guest (Tap to set)';
}

function promptForUserName() {
  const entered = window.prompt('Enter your name (for example: Kiran or Prachiiiiiiiii):', currentUser || 'Kiran');
  if (entered && entered.trim()) {
    currentUser = entered.trim();
    localStorage.setItem('chat_sender_name', currentUser);
    updateUserBadge();
    chatMessages.innerHTML = '';
    startRealtimeListener(activeChat);
  }
}

if (switchUserBtn) {
  switchUserBtn.addEventListener('click', promptForUserName);
}
if (userBadge) {
  userBadge.style.cursor = 'pointer';
  userBadge.addEventListener('click', promptForUserName);
}

// =========================================================
// 3. Safe Firebase Initialization
// =========================================================
function hasRealFirebaseConfig() {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.databaseURL);
}

function initFirebaseSafe() {
  if (!hasRealFirebaseConfig()) {
    showBanner('Firebase configuration is incomplete in app.js.');
    return false;
  }

  try {
    firebaseApp = initializeApp(firebaseConfig);
    db = getDatabase(firebaseApp);
    dbReady = true;
    return true;
  } catch (err) {
    console.error('Firebase init error:', err);
    showBanner(`Firebase error: ${err.message}`);
    return false;
  }
}

function startRealtimeListener(conversationId) {
  if (!dbReady || !db) return;
  const messagesRef = ref(db, `chats/${conversationId}/messages`);

  onChildAdded(messagesRef, (snapshot) => {
    const msg = snapshot.val();
    if (!msg || !msg.text) return;

    const senderName = msg.sender || 'Someone';
    const isMe = currentUser && senderName.toLowerCase() === currentUser.toLowerCase();
    const displayText = isMe ? msg.text : `${senderName}: ${msg.text}`;
    appendMessage(displayText, isMe ? 'me' : 'them');
  });
}

// =========================================================
// 4. Send Message Handler
// =========================================================
function appendMessage(text, side = 'me') {
  const bubble = document.createElement('div');
  bubble.className = `message ${side}`;
  bubble.textContent = text;
  chatMessages.appendChild(bubble);
  scrollToBottom();
}

chatForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = messageInput.value.trim();
  if (!text) return;

  if (!currentUser) {
    currentUser = 'Guest';
  }

  messageInput.value = '';
  messageInput.focus();

  if (!dbReady || !db) {
    appendMessage(text, 'me');
    showBanner('Shown locally only—check your Firebase databaseURL in app.js.');
    return;
  }

  try {
    const messagesRef = ref(db, `chats/${activeChat}/messages`);
    await push(messagesRef, {
      sender: currentUser,
      text: text,
      timestamp: serverTimestamp()
    });
  } catch (err) {
    console.error('Send error:', err);
    appendMessage(text, 'me');
    showBanner(`Could not save to Firebase: ${err.message}`);
  }
});

// =========================================================
// 5. Startup, Virtual Keyboard, PWA Install & Push
// =========================================================
function scrollToBottom() {
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', () => {
    document.querySelector('.app-shell').style.height = `${window.visualViewport.height}px`;
    scrollToBottom();
  });
}

messageInput.addEventListener('focus', () => {
  setTimeout(scrollToBottom, 250);
});

window.addEventListener('load', async () => {
  updateUserBadge();

  if ('serviceWorker' in navigator) {
    try {
      swRegistration = await navigator.serviceWorker.register('./sw.js');
    } catch (err) {
      console.error('SW registration failed:', err);
    }
  }

  if (initFirebaseSafe()) {
    startRealtimeListener(activeChat);
  }
});

const isIosOrIpad = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  installPwaBtn.classList.remove('hidden');
});

if (isIosOrIpad && !isStandalone) {
  installPwaBtn.classList.remove('hidden');
}

installPwaBtn.addEventListener('click', async () => {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    installPwaBtn.classList.add('hidden');
  } else if (isIosOrIpad && !isStandalone) {
    showBanner('On iPad: tap Share (square with arrow) in Safari, then tap "Add to Home Screen".');
  }
});

enableNotifBtn.addEventListener('click', async () => {
  if (isIosOrIpad && !isStandalone) {
    showBanner('On iPad, open the app from your Home Screen first before enabling push notifications.');
    return;
  }

  if (!('Notification' in window) || !('PushManager' in window)) {
    showBanner('Push notifications are not supported in this browser.');
    return;
  }

  if (Notification.permission === 'denied') {
    showBanner('Notifications are blocked. Allow them in your browser Site Settings.');
    return;
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    showBanner('Notification permission was not granted.');
    return;
  }

  await setupFirebasePush();
});

async function setupFirebasePush() {
  if (!firebaseApp) {
    showBanner('Firebase is not initialized yet.');
    return;
  }

  if (!VAPID_PUBLIC_KEY || VAPID_PUBLIC_KEY.startsWith('PASTE_')) {
    showBanner('Add your VAPID_PUBLIC_KEY in app.js first to register push notifications.');
    return;
  }

  try {
    const supported = await isSupported();
    if (!supported) {
      showBanner('Firebase Messaging is not supported in this browser.');
      return;
    }

    const messaging = getMessaging(firebaseApp);
    const token = await getToken(messaging, {
      vapidKey: VAPID_PUBLIC_KEY,
      serviceWorkerRegistration: swRegistration
    });

    if (token && dbReady && db && currentUser) {
      await set(ref(db, `pushTokens/${currentUser}`), {
        token,
        updatedAt: serverTimestamp()
      });
    }

    showBanner('Notifications enabled!');

    onMessage(messaging, (payload) => {
      const title = payload.notification?.title || 'Prachiiiiiiiii';
      const body = payload.notification?.body || 'New message';
      showBanner(`${title}: ${body}`);
    });
  } catch (err) {
    console.error('Push error:', err);
    showBanner(`Push setup issue: ${err.message}`);
  }
                       }
