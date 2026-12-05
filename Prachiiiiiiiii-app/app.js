import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getMessaging, getToken, onMessage, isSupported } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging.js';

const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID"
};

const VAPID_PUBLIC_KEY = "YOUR_FIREBASE_WEB_PUSH_VAPID_KEY";

const chatMessages = document.getElementById('chat-messages');
const chatForm = document.getElementById('chat-form');
const messageInput = document.getElementById('message-input');
const enableNotifBtn = document.getElementById('enable-notif-btn');
const installPwaBtn = document.getElementById('install-pwa-btn');
const notifBanner = document.getElementById('notif-banner');
const notifBannerText = document.getElementById('notif-banner-text');
const dismissBannerBtn = document.getElementById('dismiss-banner-btn');

let deferredInstallPrompt = null;
let swRegistration = null;

window.addEventListener('load', async () => {
  if ('serviceWorker' in navigator) {
    try {
      swRegistration = await navigator.serviceWorker.register('./sw.js');
    } catch (err) {
      console.error('Service Worker registration failed:', err);
    }
  }

  const params = new URLSearchParams(window.location.search);
  const activeChat = params.get('chat') || 'main';
  loadConversation(activeChat);
});

function loadConversation(conversationId) {
  appendMessage(`Loaded conversation: ${conversationId}`, 'them');
}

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

    const app = initializeApp(firebaseConfig);
    const messaging = getMessaging(app);

    const token = await getToken(messaging, {
      vapidKey: VAPID_PUBLIC_KEY,
      serviceWorkerRegistration: swRegistration
    });

    if (token) {
      console.log('FCM Push Token:', token);
      showBanner('Notifications enabled! You will receive alerts for new messages.');
    }

    onMessage(messaging, (payload) => {
      const title = payload.notification?.title || 'Prachiiiiiiiii';
      const body = payload.notification?.body || 'New message';
      appendMessage(`${title}: ${body}`, 'them');
    });
  } catch (err) {
    console.error('Push setup error:', err);
    showBanner('Could not activate notifications. Ensure the site is loaded over HTTPS.');
  }
}

function appendMessage(text, sender = 'me') {
  const bubble = document.createElement('div');
  bubble.className = `message ${sender}`;
  bubble.textContent = text;
  chatMessages.appendChild(bubble);
  scrollToBottom();
}

chatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = messageInput.value.trim();
  if (!text) return;

  appendMessage(text, 'me');
  messageInput.value = '';
  messageInput.focus();
});
                               
