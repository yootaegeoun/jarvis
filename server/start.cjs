// PM2 launcher for Jarvis-Data server
// shell: true (tsx 실행 필요) + windowsHide: true (CMD 창 숨김)
const path = require('path');
require('child_process').spawn(
    'npx', ['tsx', path.resolve(__dirname, 'index.ts')],
    { cwd: path.resolve(__dirname, '..'), stdio: 'inherit', shell: true, windowsHide: true }
);
