'use strict';
(() => {
  const install = document.querySelector('#install-app');
  const bar = document.querySelector('#pwa-bar');
  const status = document.querySelector('#pwa-status');
  const update = document.querySelector('#pwa-update');
  let installPrompt, registration, readiness='Checking offline files…', reloadNeeded=false, activating=false, checking=false;
  let hadController=!!navigator.serviceWorker?.controller;
  let updateTimeout, lastCheck=0;
  function refresh(){
    const offline=navigator.onLine===false;
    const available=!!registration?.waiting;
    let message=offline?'Offline · '+readiness:readiness;
    if(activating)message='Applying update…';
    else if(reloadNeeded)message='Update installed. Reload when ready.';
    else if(available)message='A new version is available.'+(offline?' Reconnect if needed.':'');
    status.textContent=message;
    bar.hidden=!(offline||available||reloadNeeded||activating||readiness!=='Ready for offline use');
    update.hidden=!(available||reloadNeeded||activating);
    update.disabled=activating;
    update.textContent=reloadNeeded?'Reload app':'Update app';
    const settings=document.querySelector('#settings-pwa-status');
    if(settings)settings.textContent=message;
  }
  async function checkCache(){
    if(!registration?.active||!navigator.serviceWorker.controller){readiness='Offline setup pending · open again online.';refresh();return;}
    const worker=registration.active;
    const ready=await new Promise(resolve=>{
      const channel=new MessageChannel();let finished=false;
      const done=value=>{if(finished)return;finished=true;clearTimeout(timeout);channel.port1.close();resolve(value);};
      const timeout=setTimeout(()=>done(false),3000);
      channel.port1.onmessage=e=>done(e.data?.type==='SHELL_STATUS'&&e.data.ready===true);
      try{worker.postMessage({type:'CHECK_SHELL'},[channel.port2]);}catch{done(false);}
    });
    readiness=ready?'Ready for offline use':'Offline files not verified · reconnect and check for updates.';
    refresh();
  }
  function watch(worker){if(!worker)return;worker.addEventListener('statechange',()=>{refresh();if(worker.state==='activated')checkCache();if(worker.state==='redundant'&&!registration?.waiting){readiness='App update did not finish · try again online.';refresh();}});}
  async function checkUpdates(manual=false){
    if(checking)return;
    if(!registration){if(manual)announce('Offline setup is unavailable. Open the HTTPS website and try again.');return;}
    if(navigator.onLine===false){if(manual)announce('Reconnect to check for updates.');return;}
    if(!manual&&Date.now()-lastCheck<60000)return;
    checking=true;lastCheck=Date.now();
    try{await registration.update();await checkCache();if(manual)announce(registration.waiting?'Update available.':'Update check complete.');}
    catch{if(manual)announce('Could not check for updates. Try again when connected.');}
    finally{checking=false;refresh();}
  }
  update.addEventListener('click',()=>{
    if(typeof stillpointCanReload==='function'&&!stillpointCanReload()){announce('Finish or exit the exercise, save your changes, and close any backup preview before updating.');return;}
    if(reloadNeeded){location.reload();return;}
    if(!registration?.waiting)return;
    activating=true;refresh();
    try{registration.waiting.postMessage({type:'ACTIVATE_UPDATE'});clearTimeout(updateTimeout);updateTimeout=setTimeout(()=>{activating=false;refresh();announce('Update activation has not finished. Try again.');},12000);}
    catch{activating=false;refresh();announce('Could not apply update. Try again.');}
  });
  document.addEventListener('stillpoint-render',refresh);
  document.addEventListener('click',e=>{if(e.target.closest('[data-pwa-check]'))checkUpdates(true);if(e.target.closest('#skip-main')){e.preventDefault();document.querySelector('#main').focus();}});
  window.addEventListener('online',()=>{refresh();checkUpdates();});window.addEventListener('offline',refresh);
  window.addEventListener('focus',()=>checkUpdates());
  window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;install.hidden=false;});
  install.addEventListener('click',async()=>{if(!installPrompt)return;const prompt=installPrompt;installPrompt=undefined;install.hidden=true;try{await prompt.prompt();}catch{announce('You can also install Stillpoint from your browser menu.');}});
  window.addEventListener('appinstalled',()=>{installPrompt=undefined;install.hidden=true;});
  if(!('serviceWorker' in navigator)){readiness='Offline installation is not supported in this browser.';refresh();return;}
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    clearTimeout(updateTimeout);activating=false;
    if(hadController)reloadNeeded=true;
    hadController=true;refresh();checkCache();
  });
  navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).then(reg=>{
    registration=reg;watch(reg.installing);reg.addEventListener('updatefound',()=>watch(reg.installing));refresh();checkCache();
  }).catch(()=>{readiness='Offline setup could not finish · open the HTTPS site online.';refresh();});
  refresh();
})();
