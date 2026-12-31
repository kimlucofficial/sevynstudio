const fs = require('fs');
const path = require('path');

const dir = process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || path.join(__dirname, '..', 'data');
const file = path.join(dir, 'sevyn.json');
const empty = { channels: {}, roles: {}, panels: {}, prices: {}, rules: null, tickets: {}, ticketNo: 0, packages: {} };

fs.mkdirSync(dir, { recursive: true });
let data = structuredClone(empty);
if (fs.existsSync(file)) {
  // File hỏng thì dừng hẳn, không ghi đè mất dữ liệu cũ
  data = { ...data, ...JSON.parse(fs.readFileSync(file, 'utf8')) };
}

function save() {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}

module.exports = { data, save, dir };
