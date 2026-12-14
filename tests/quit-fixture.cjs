const {app,BrowserWindow}=require('electron');
const fs=require('node:fs'),path=require('node:path');
const {spawn}=require('node:child_process');
const helpers=require('../helper-processes');
app.setPath('userData',process.env.LUME_QUIT_USER_DATA);
require('../main');
app.whenReady().then(async()=>{
  const dock=BrowserWindow.getAllWindows()[0];
  if(dock.webContents.isLoading())await new Promise(resolve=>dock.webContents.once('did-finish-load',resolve));
  await dock.webContents.executeJavaScript('window.dockReady');
  await dock.webContents.executeJavaScript('settings.autoHide=true;save();window.dockAPI.setAutoHide(true);window.dockAPI.openSettings()');
  const helperScript='process.stdout.write("ready");setInterval(()=>{},1000)';
  const helper=helpers.spawn(process.execPath,['-e',helperScript],{env:{...process.env,ELECTRON_RUN_AS_NODE:'1'},stdio:['ignore','pipe','pipe']});
  const readyFile=path.join(process.env.LUME_QUIT_USER_DATA,'user-ready.txt');
  const userScript=`require('fs').writeFileSync(${JSON.stringify(readyFile)},'1');setInterval(()=>{},1000)`;
  const user=spawn(process.execPath,['-e',userScript],{env:{...process.env,ELECTRON_RUN_AS_NODE:'1'},detached:true,stdio:'ignore',windowsHide:true});
  user.unref();
  await Promise.all([
    new Promise((resolve,reject)=>{helper.stdout.once('data',resolve);helper.once('error',reject);}),
    new Promise((resolve,reject)=>{
      user.once('error',reject);
      const deadline=Date.now()+8000;
      const poll=()=>{if(fs.existsSync(readyFile))return resolve();if(Date.now()>deadline)return reject(new Error('user program did not start'));setTimeout(poll,30);};
      poll();
    }),
  ]);
  fs.writeFileSync(process.env.LUME_QUIT_REPORT,JSON.stringify({helperPid:helper.pid,userPid:user.pid,windows:BrowserWindow.getAllWindows().length}));
  if(process.argv.includes('ipc'))void dock.webContents.executeJavaScript('window.dockAPI.quit()').catch(()=>{});
  else app.quit();
}).catch(error=>{console.error(error);app.exit(1);});
