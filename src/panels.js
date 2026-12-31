// Các bảng cố định: xác minh, nội quy, bảng giá, tạo ticket, giá từng sản phẩm
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder } = require('discord.js');
const cfg = require('./config');
const { data, save } = require('./store');
const { embed, logoFile, chan, product } = require('./util');

const row = (...c) => new ActionRowBuilder().addComponents(...c);
const quote = lines => lines.map(l => `> ${l}`).join('\n');
const priced = () => cfg.products.filter(p => p.price);

function productMenu(id, placeholder, list) {
  return row(new StringSelectMenuBuilder().setCustomId(id).setPlaceholder(placeholder)
    .addOptions(list.map(p => ({ label: p.label, value: p.key, emoji: p.emoji }))));
}

function priceText(key) {
  const p = data.prices[key];
  if (!p?.items?.length) return 'Đang cập nhật';
  return p.items.map(x => (x.price ? `${x.name} — **${x.price}**` : x.name)).join('\n');
}

function priceEmbed(key) {
  const p = product(key);
  const e = embed().setTitle(`${p.emoji} ${p.label}`).setDescription(quote(priceText(key).split('\n')));
  const saved = data.prices[key];
  if (saved?.note) e.addFields({ name: 'Lưu ý', value: saved.note });
  if (saved?.at) e.setFooter({ text: 'Cập nhật lần cuối' }).setTimestamp(saved.at);
  return e;
}

const buyRow = key => row(new ButtonBuilder().setCustomId(`ticket:open:${key}`).setLabel('Mua ngay').setStyle(ButtonStyle.Danger));

const build = {
  verify: () => ({
    embeds: [embed().setTitle('Xác minh thành viên').setThumbnail('attachment://logo.png').setDescription(
      `Chào mừng bạn đến với **${cfg.brand}**.\n\n` + quote([
        'Bấm nút bên dưới để nhận mã.',
        `Nhập đúng ${cfg.verify.codeLength} ký tự trong hình.`,
        'Toàn bộ kênh mở ngay sau khi xác minh xong.'
      ]))],
    components: [row(new ButtonBuilder().setCustomId('verify:start').setLabel('Xác minh').setStyle(ButtonStyle.Success))]
  }),
  rules: () => ({
    embeds: [embed().setTitle(`Nội quy ${cfg.brand}`).setThumbnail('attachment://logo.png')
      .setDescription((data.rules || cfg.defaultRules).split('\n').filter(l => l.trim()).map((l, n) => `**${n + 1}.** ${l.trim()}`).join('\n\n'))],
    components: []
  }),
  price: () => ({
    embeds: [embed().setTitle(`Bảng giá ${cfg.brand}`).setThumbnail('attachment://logo.png').setDescription(
      'Chọn một mục bên dưới để xem giá chi tiết.\n\n' + quote(priced().map(p => {
        const s = data.prices[p.key];
        return `${p.emoji} **${p.label}** — ${s?.items?.length ? `${s.items.length} gói` : 'Đang cập nhật'}`;
      })))],
    components: [productMenu('price:pick', 'Chọn mục cần xem giá', priced())]
  }),
  ticket: () => ({
    embeds: [embed().setTitle('Tạo ticket').setThumbnail('attachment://logo.png').setDescription(
      'Chọn đúng mục bạn cần, đội Support sẽ vào hỗ trợ.\n\n' + quote([
        'Ghi rõ gói hoặc yêu cầu của bạn.',
        `Mỗi người mở tối đa ${cfg.ticket.maxOpenPerUser} ticket cùng lúc.`,
        'Chỉ giao dịch trong ticket, không giao dịch qua tin nhắn riêng.'
      ]))],
    components: [productMenu('ticket:pick', 'Chọn mục cần hỗ trợ', cfg.products)]
  })
};

// Đăng mới hoặc sửa tin nhắn cũ, không đăng trùng
async function publish(guild, panelKey, channelKey, payload, withLogo) {
  const ch = chan(guild, channelKey);
  if (!ch) return false;
  const body = { ...payload, files: withLogo ? [logoFile()] : [] };
  const old = data.panels[panelKey];
  if (old?.channel === ch.id) {
    const msg = await ch.messages.fetch(old.message).catch(e => { if (e.code === 10008) return null; throw e; });
    if (msg) { await msg.edit({ ...body, attachments: [] }); return true; }
  }
  const msg = await ch.send(body);
  data.panels[panelKey] = { channel: ch.id, message: msg.id };
  save();
  return true;
}

const publishMain = (guild, key) => publish(guild, key, key, build[key](), true);
const publishProduct = (guild, p) => publish(guild, `p-${p.key}`, p.channel, { embeds: [priceEmbed(p.key)], components: [buyRow(p.key)] }, false);

async function publishAll(guild) {
  for (const k of Object.keys(build)) await publishMain(guild, k);
  for (const p of priced()) if (p.channel) await publishProduct(guild, p);
}

module.exports = { build, row, quote, priced, priceEmbed, buyRow, publishMain, publishProduct, publishAll };
