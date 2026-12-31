const crypto = require('crypto');
const path = require('path');
const { createCanvas, GlobalFonts } = require('@napi-rs/canvas');
const { AttachmentBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle } = require('discord.js');
const cfg = require('./config');
const { data } = require('./store');
const { EPH, UserError, embed, log, reply } = require('./util');
const { row } = require('./panels');
const packages = require('./packages');

if (!GlobalFonts.registerFromPath(path.join(__dirname, '..', 'assets', 'captcha.woff2'), 'Captcha')) {
  throw new Error('Không đọc được assets/captcha.woff2');
}

const CHARS = 'ACDEFHJKLMNPRTUVWXY34679'; // bỏ ký tự dễ nhầm: 0 O 1 I 5 S 8 B 2 Z Q G
const codes = new Map(); // userId -> { code, until, tries }
const blocked = new Map(); // userId -> thời điểm được thử lại
const rnd = (a, b) => a + Math.random() * (b - a);

setInterval(() => {
  const now = Date.now();
  for (const [k, v] of codes) if (v.until < now) codes.delete(k);
  for (const [k, v] of blocked) if (v < now) blocked.delete(k);
}, 60_000).unref();

function draw(code) {
  const W = 420, H = 140, c = createCanvas(W, H), x = c.getContext('2d');
  x.fillStyle = '#0b0b0c'; x.fillRect(0, 0, W, H);
  x.lineWidth = 2;
  for (let n = 0; n < 9; n++) {
    x.strokeStyle = n % 3 ? 'rgba(245,240,232,.22)' : 'rgba(200,16,46,.75)';
    x.beginPath(); x.moveTo(rnd(-20, 60), rnd(0, H));
    x.bezierCurveTo(rnd(80, 180), rnd(-30, H + 30), rnd(220, 320), rnd(-30, H + 30), rnd(W - 60, W + 20), rnd(0, H));
    x.stroke();
  }
  x.textAlign = 'center'; x.textBaseline = 'middle';
  const step = (W - 50) / code.length;
  [...code].forEach((ch, n) => {
    x.save();
    x.translate(25 + step * (n + 0.5) + rnd(-5, 5), H / 2 + rnd(-12, 12));
    x.rotate(rnd(-0.32, 0.32));
    x.font = `${Math.round(rnd(58, 72))}px Captcha`;
    x.fillStyle = Math.random() < 0.25 ? '#ff5169' : '#f5f0e8';
    x.fillText(ch, 0, 0);
    x.restore();
  });
  for (let n = 0; n < 130; n++) { x.fillStyle = 'rgba(245,240,232,.3)'; x.fillRect(rnd(0, W), rnd(0, H), 2, 2); }
  return c.toBuffer('image/png');
}

function checkOpen(member) {
  if (!data.roles.member) throw new UserError('Hệ thống xác minh chưa được cài đặt.');
  if (member.roles.cache.has(data.roles.member)) throw new UserError('Bạn đã xác minh rồi.');
  const until = blocked.get(member.id);
  if (until > Date.now()) throw new UserError(`Bạn nhập sai quá nhiều lần. Thử lại <t:${Math.ceil(until / 1000)}:R>.`);
}

async function start(i) {
  checkOpen(i.member);
  const code = Array.from({ length: cfg.verify.codeLength }, () => CHARS[crypto.randomInt(CHARS.length)]).join('');
  // Giữ số lần sai khi xin mã mới, tránh bấm lại để đoán tiếp
  codes.set(i.user.id, { code, until: Date.now() + cfg.verify.expireMs, tries: codes.get(i.user.id)?.tries || 0 });
  await i.reply({
    embeds: [embed().setTitle('Nhập mã trong hình').setDescription('Mã có hiệu lực 5 phút, không phân biệt chữ hoa hay thường.').setImage('attachment://captcha.png')],
    files: [new AttachmentBuilder(draw(code), { name: 'captcha.png' })],
    components: [row(
      new ButtonBuilder().setCustomId('verify:enter').setLabel('Nhập mã').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId('verify:start').setLabel('Đổi mã khác').setStyle(ButtonStyle.Secondary))],
    flags: EPH
  });
}

async function enter(i) {
  checkOpen(i.member);
  await i.showModal(new ModalBuilder().setCustomId('verify:submit').setTitle('Xác minh thành viên').addComponents(row(
    new TextInputBuilder().setCustomId('code').setLabel('Mã trong hình').setStyle(TextInputStyle.Short)
      .setMinLength(cfg.verify.codeLength).setMaxLength(cfg.verify.codeLength).setRequired(true))));
}

async function submit(i) {
  checkOpen(i.member);
  const s = codes.get(i.user.id);
  if (!s || s.until < Date.now()) { codes.delete(i.user.id); throw new UserError('Mã đã hết hạn. Bấm Xác minh để lấy mã mới.'); }
  if (i.fields.getTextInputValue('code').trim().toUpperCase() !== s.code) {
    s.tries++;
    if (s.tries >= cfg.verify.maxTries) {
      codes.delete(i.user.id);
      blocked.set(i.user.id, Date.now() + cfg.verify.cooldownMs);
      await log(i.guild, 'log-member', { embeds: [embed().setTitle('Xác minh thất bại').setDescription(`${i.user} (${i.user.id}) nhập sai ${s.tries} lần.`)] });
      throw new UserError('Bạn nhập sai quá nhiều lần. Thử lại sau 5 phút.');
    }
    throw new UserError(`Mã chưa đúng. Bạn còn ${cfg.verify.maxTries - s.tries} lần thử.`);
  }
  codes.delete(i.user.id);
  await i.deferReply({ flags: EPH });
  await approve(i.member);
  await reply(i, 'Xác minh thành công. Chào mừng bạn đến với SEVYN STUDIO.');
}

async function approve(member, by) {
  await member.roles.add(data.roles.member, by ? `Xác minh bởi ${by.tag}` : 'Xác minh captcha');
  await packages.restore(member);
  await log(member.guild, 'log-member', { embeds: [embed().setTitle('Đã xác minh').setDescription(
    `${member} (${member.id})\nTạo tài khoản: <t:${Math.floor(member.user.createdTimestamp / 1000)}:R>${by ? `\nDuyệt bởi: ${by}` : ''}`)] });
}

module.exports = { start, enter, submit, approve, draw, _codes: codes };
