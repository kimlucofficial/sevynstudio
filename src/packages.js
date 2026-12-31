const { data, save } = require('./store');
const { UserError, embed, log } = require('./util');

const LABEL = { customer: 'Customer', gold: 'Gold', diamond: 'Diamond' };

// Khách đã mua mà rời server rồi vào lại: xác minh xong được trả role
async function restore(member) {
  const list = data.packages[member.id] || [];
  const ids = [...new Set(list.map(x => data.roles[x.level]).concat(list.length ? data.roles.customer : []))]
    .filter(id => id && !member.roles.cache.has(id));
  if (ids.length) await member.roles.add(ids, 'Trả lại gói đã mua');
}

async function grant(member, level, note, by) {
  if (!data.roles[level]) throw new UserError('Chưa có role này. Chạy /setup trước.');
  const list = data.packages[member.id] || [];
  if (list.some(x => x.level === level)) throw new UserError(`${member} đã có gói ${LABEL[level]}.`);
  await member.roles.add([...new Set([data.roles.customer, data.roles[level]])].filter(Boolean), `Cấp bởi ${by.tag}`);
  data.packages[member.id] = [...list, { level, note: note || '', by: by.id, at: Date.now() }];
  save();
  await log(member.guild, 'log-package', { embeds: [embed().setTitle('Cấp gói').setDescription(
    `Khách: ${member} (${member.id})\nGói: **${LABEL[level]}**\nNgười cấp: ${by}${note ? `\nGhi chú: ${note}` : ''}`).setTimestamp()] });
}

async function revoke(member, level, note, by) {
  const list = data.packages[member.id] || [];
  const has = list.some(x => x.level === level);
  if (!has && !member.roles.cache.has(data.roles[level])) throw new UserError(`${member} không có gói ${LABEL[level]}.`);
  if (level === 'customer' && list.some(x => x.level !== 'customer')) throw new UserError('Khách còn gói Gold hoặc Diamond. Thu hồi gói đó trước.');
  await member.roles.remove(data.roles[level], `Thu hồi bởi ${by.tag}`);
  data.packages[member.id] = list.filter(x => x.level !== level);
  if (!data.packages[member.id].length) delete data.packages[member.id];
  save();
  await log(member.guild, 'log-package', { embeds: [embed().setTitle('Thu hồi gói').setDescription(
    `Khách: ${member} (${member.id})\nGói: **${LABEL[level]}**\nNgười thu hồi: ${by}${note ? `\nLý do: ${note}` : ''}`).setTimestamp()] });
}

function view(user, member) {
  const list = data.packages[user.id] || [];
  const roles = ['customer', 'gold', 'diamond'].filter(l => member?.roles.cache.has(data.roles[l])).map(l => LABEL[l]);
  const lines = list.map(x => `> **${LABEL[x.level]}** — <t:${Math.floor(x.at / 1000)}:d> bởi <@${x.by}>${x.note ? ` — ${x.note}` : ''}`);
  return embed().setTitle(`Gói của ${user.username}`)
    .setDescription(lines.join('\n') || 'Chưa có lịch sử cấp gói trong bot này.')
    .addFields({ name: 'Role đang có', value: roles.join(', ') || 'Không có' });
}

module.exports = { restore, grant, revoke, view, LABEL };
