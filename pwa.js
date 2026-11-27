'use strict';

const installButton = document.querySelector('#install-app');
let installPrompt;

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  installButton.hidden = false;
});

installButton.addEventListener('click', async () => {
  if (!installPrompt) return;
  const prompt = installPrompt;
  installPrompt = undefined;
  installButton.hidden = true;
  try {
    await prompt.prompt();
  } catch (error) {
    console.warn('Stillpoint could not open the install prompt.', error);
    document.querySelector('#announcement').textContent =
      'You can also install Stillpoint from your browser menu.';
  }
});

window.addEventListener('appinstalled', () => {
  installPrompt = undefined;
  installButton.hidden = true;
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js', {scope: './'}).catch(error => {
    console.warn('Stillpoint offline setup could not finish.', error);
  });
}
