import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getDatabase, ref, push, onChildAdded, set, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { getMessaging, getToken, onMessage, isSupported } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging.js';

// =========================================================
// PASTE YOUR FIREBASE DETAILS HERE
// =========================================================
const firebaseConfig = {
  apiKey: "PASTE_YOUR_API_KEY",
  authDomain: "PASTE_YOUR_AUTH_DOMAIN",
  databaseURL: "PASTE_YOUR_DATABASE_URL",
  projectId: "PASTE_YOUR_PROJECT_ID",
  storageBucket: "PASTE_YOUR_STORAGE_BUCKET",
  messagingSenderId: "PASTE_YOUR_MESSAGING_SENDER_ID",
  appId: "PASTE_YOUR_APP_ID"
};

const VAPID_PUBLIC_KEY = "PASTE_YOUR_VAPID_KEY_PAIR";

// Initialize Firebase & Database
const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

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

// =========================================================
// 1. User Identity (Remembers who is using this device)
// =========================================================
let currentUser = localStorage.getItem('chat_sender_name') || '';

function ensureUserIdentity(forcePrompt = false) {
  if (!currentUser || forcePrompt) {
    const choice = prompt('Who is using this device? Type "Kiran" or "Prachiiiiiiiii":', currentUser || 'Kiran');
    if (choice && choice.trim()) {
      currentUser = choice.trim();
      localStorage.setItem('chat_sender_name', currentUser);
    } else if (!currentUser) {
      currentUser = 'Kiran';
      localStorage.setItem('chat_sender_name', currentUser);
    }
  }
  userBadge.textContent = `You: ${currentUser}`;
}

switchUserBtn.addEventListener('click', () => {
  ensureUserIdentity(true);
  location.reload(); // Reloads bubbles so your messages stay on the right side
});

// =========================================================
// 2. Service Worker & Real-Time Conversation Sync
// =========================================================
const params = new URLSearchParams(window.location.search);
const activeChat = params.get('chat') || 'main';

window.addEventListener('load', async () => {
  ensureUserIdentity(false);

  if ('serviceWorker' in navigator) {
    try {
      swRegistration = await navigator.serviceWorker.register('./sw.js');
    } catch (err) {
      console.error('Service Worker registration failed:', err);
    }
  }

  listenForMessages(activeChat);
});

function listenForMessages(conversationId) {
  const messagesRef = ref(db, `chats/${conversationId}/messages`);

  // Automatically fires for existing messages AND every new message in real time
  onChildAdded(messagesRef, (snapshot) => {
    const msg = snapshot.val();
    if (!msg || !msg.text) return;

    const isMe = msg.sender.toLowerCase() === currentUser.toLowerCase();
    const label = isMe ? msg.text : `${msg.sender}: ${msg.text}`;
    appendMessage(label, isMe ? 'me' : 'them');
  });
}

// =========================================================
// 3. Send Message to Firebase Realtime Database
// =========================================================
chatForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = messageInput.value.trim();
  if (!text) return;

  messageInput.value = '';
  messageInput.focus();

  try {
    const messagesRef = ref(db, `chats/${activeChat}/messages`);
    await push(messagesRef, {
      sender: currentUser,
      text: text,
      timestamp: serverTimestamp()
    });
  } catch (err) {
    console.error('Failed to send message:', err);
    showBanner('Message failed to send. Check your Firebase databaseURL and test mode rules.');
  }
});

function appendMessage(text, side = 'me') {
  const bubble = document.createElement('div');
  bubble.className = `message ${side}`;
  bubble.textContent = text;
  chatMessages.appendChild(bubble);
  scrollToBottom();
}

// =========================================================
// 4. Virtual Keyboard & Viewport Resize Handling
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

// =========================================================
// 5. PWA Install Prompt (Android Chrome + iPadOS)
// =========================================================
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
    showBanner('To install on iPad: tap the Share button (square with arrow) in Safari, then tap "Add to Home Screen".');
  }
});

// =========================================================
// 6. Push Notifications & Saving Device Token to Firebase
// =========================================================
function showBanner(text) {
  notifBannerText.textContent = text;
  notifBanner.classList.remove('hidden');
}

dismissBannerBtn.addEventListener('click', () => {
  notifBanner.classList.add('hidden');
});

enableNotifBtn.addEventListener('click', async () => {
  if (isIosOrIpad && !isStandalone) {
    showBanner('On iPad, push notifications require adding this app to your Home Screen first (Share → Add to Home Screen).');
    return;
  }

  if (!('Notification' in window) || !('PushManager' in window)) {
    showBanner('Push notifications are not supported on this browser version.');
    return;
  }

  if (Notification.permission === 'denied') {
    showBanner('Notifications are blocked. Enable them in your browser/device Site Settings.');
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
  try {
    const supported = await isSupported();
    if (!supported) {
      showBanner('Firebase messaging is unsupported in this browser environment.');
      return;
    }

    const messaging = getMessaging(app);
    const token = await getToken(messaging, {
      vapidKey: VAPID_PUBLIC_KEY,
      serviceWorkerRegistration: swRegistration
    });

    if (token) {
      // Saves this device's push token under the user's name in Firebase
      await set(ref(db, `pushTokens/${currentUser}`), {
        token: token,
        updatedAt: serverTimestamp()
      });
      showBanner(`Notifications enabled for ${currentUser}!`);
    }

    onMessage(messaging, (payload) => {
      const title = payload.notification?.title || 'Prachiiiiiiiii';
      const body = payload.notification?.body || 'New message';
      showBanner(`${title}: ${body}`);
    });
  } catch (err) {
    console.error('Push setup error:', err);
    showBanner('Could not activate notifications. Double-check your VAPID key in app.js.');
  }
      }
  
