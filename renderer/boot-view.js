const __bootView = new URLSearchParams(location.search).get('view');
if (__bootView === 'settings') {
  document.body.classList.add('settings-window');
} else if (__bootView === 'topbar') {
  document.body.classList.add('topbar-window');
}
