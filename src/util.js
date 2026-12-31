const path = require('path');
const { EmbedBuilder, MessageFlags, PermissionFlagsBits, AttachmentBuilder } = require('discord.js');
const cfg = require('./config');
const { data } = require('./store');

const LOGO = path.join(__dirname, '..', 'assets', 'logo.png');
const EPH = MessageFlags.Ephemeral;

const logoFile = () => new AttachmentBuilder(LOGO, { name: 'logo.png' });
const embed = () => new EmbedBuilder().setColor(cfg.color);
const slug = name => name.normalize('NFC').split(/[・|┃│]/).pop().trim().toLowerCase();
const clean = name => name.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').trim();
const isAdmin = m => m.permissions.has(PermissionFlagsBits.Administrator);
const isStaff = m => isAdmin(m) || (!!data.roles.support && m.roles.cache.has(data.roles.support));
const product = key => cfg.products.find(p => p.key === key);
const section = key => cfg.sections.find(s => s.key === key);
const chan = (guild, key) => guild.channels.cache.get(data.channels[key]);

// Lỗi hiện cho người dùng, khác với lỗi code
class UserError extends Error {}

function reply(i, content) {
  const body = typeof content === 'string' ? { content } : content;
  if (i.deferred) return i.editReply(body);
  if (i.replied) return i.followUp({ ...body, flags: EPH });
  return i.reply({ ...body, flags: EPH });
}

async function log(guild, key, payload) {
  const ch = chan(guild, key);
  if (!ch) return;
  await ch.send({ allowedMentions: { parse: [] }, ...payload }).catch(e => console.error(`[log ${key}]`, e.message));
}

module.exports = { EPH, UserError, logoFile, embed, slug, clean, isAdmin, isStaff, product, section, chan, reply, log };
