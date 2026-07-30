import { api, saveAuth, getToken } from './api.js';

// If already logged in, skip straight to the dashboard
if (getToken()) location.href = 'dashboard.html';

const tabLogin = document.getElementById('tab-login');
const tabSignup = document.getElementById('tab-signup');
const loginForm = document.getElementById('login-form');
const signupForm = document.getElementById('signup-form');

tabLogin.onclick = () => {
  tabLogin.classList.add('active'); tabSignup.classList.remove('active');
  loginForm.classList.remove('hidden'); signupForm.classList.add('hidden');
};
tabSignup.onclick = () => {
  tabSignup.classList.add('active'); tabLogin.classList.remove('active');
  signupForm.classList.remove('hidden'); loginForm.classList.add('hidden');
};

function show(id, text, ok) {
  const el = document.getElementById(id);
  el.textContent = text;
  el.className = 'msg ' + (ok ? 'ok' : 'error');
}

loginForm.onsubmit = async (e) => {
  e.preventDefault();
  try {
    const data = await api('POST', '/auth/login', {
      email: document.getElementById('login-email').value,
      password: document.getElementById('login-password').value
    });
    saveAuth(data);
    location.href = 'dashboard.html';
  } catch (err) {
    show('login-msg', err.message, false);
  }
};

signupForm.onsubmit = async (e) => {
  e.preventDefault();
  try {
    const data = await api('POST', '/auth/signup', {
      name: document.getElementById('signup-name').value,
      email: document.getElementById('signup-email').value,
      password: document.getElementById('signup-password').value
    });
    saveAuth(data);
    location.href = 'dashboard.html';
  } catch (err) {
    show('signup-msg', err.message, false);
  }
};