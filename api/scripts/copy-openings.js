const fs = require('node:fs');
const path = require('node:path');

const source = path.join(__dirname, '..', 'src', 'games', 'opening-positions.json');
const destination = path.join(__dirname, '..', 'dist', 'games', 'opening-positions.json');
fs.mkdirSync(path.dirname(destination), { recursive: true });
fs.copyFileSync(source, destination);
