require("dotenv").config();
const { Client, GatewayIntentBits, ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, PermissionsBitField } = require("discord.js");
const { pool, initDb, setting } = require("./db");
const client = new Client({ intents: [GatewayIntentBits.Guilds] });
const ids = { start:"sm_start", pause:"sm_pause", resume:"sm_resume", stop:"sm_stop", stats:"sm_stats", adminStatus:"sm_admin_status", adminRank:"sm_admin_rank" };
const fmt = seconds => {
  seconds = Math.max(0, Math.floor(Number(seconds) || 0));
  const h=Math.floor(seconds/3600), m=Math.floor(seconds%3600/60), s=seconds%60;
  return [h+"u",m+"m",s+"s"].join(" ");
};
const isOwner = i => Boolean(i.guild && i.guild.ownerId === i.user.id);
async function logAction(guild, text) {
  const cfg=await setting(guild.id);
  if (!cfg.log_channel_id) return;
  const ch=await guild.channels.fetch(cfg.log_channel_id).catch(()=>null);
  if (ch?.isTextBased()) await ch.send({embeds:[new EmbedBuilder().setColor(0x5865F2).setDescription(text).setTimestamp()]});
}
async function activeShift(guildId,userId) {
  const r=await pool.query("SELECT * FROM shifts WHERE guild_id=$1 AND user_id=$2 AND ended_at IS NULL ORDER BY started_at DESC LIMIT 1",[guildId,userId]);
  return r.rows[0];
}
function adminPanelRows() {
  return [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(ids.adminStatus).setLabel("Live shiftstatus").setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId(ids.adminRank).setLabel("Ranglijst").setStyle(ButtonStyle.Secondary)
  )];
}
function panelRows() {
  return [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(ids.start).setLabel("Start shift").setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(ids.pause).setLabel("Pauze starten").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(ids.resume).setLabel("Pauze beëindigen").setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId(ids.stop).setLabel("Stop shift").setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId(ids.stats).setLabel("Mijn statistieken").setStyle(ButtonStyle.Secondary)
  )];
}
async function statsText(guildId,userId) {
  const r=await pool.query(`
    SELECT COALESCE(SUM(EXTRACT(EPOCH FROM (COALESCE(ended_at,NOW())-started_at))-pause_seconds-
      CASE WHEN pause_started_at IS NOT NULL THEN EXTRACT(EPOCH FROM (NOW()-pause_started_at)) ELSE 0 END),0) AS seconds,
      COUNT(*) FILTER (WHERE ended_at IS NOT NULL) AS shifts,
      COALESCE(SUM(pauses_count),0) AS pauses
    FROM shifts WHERE guild_id=$1 AND user_id=$2
  `,[guildId,userId]);
  return {seconds:Number(r.rows[0].seconds),shifts:Number(r.rows[0].shifts),pauses:Number(r.rows[0].pauses)};
}
async function handleShift(i, action) {
  const guildId=i.guildId,user=i.user;
  let s=await activeShift(guildId,user.id);
  if (action==="start") {
    if(s) return i.reply({content:"Je hebt al een actieve shift.",ephemeral:true});
    await pool.query("INSERT INTO shifts(guild_id,user_id,username) VALUES($1,$2,$3)",[guildId,user.id,user.username]);
    await logAction(i.guild, `🟢 **${user.username}** is gestart met een shift.`);
    return i.reply({content:"Je shift is gestart. Succes!",ephemeral:true});
  }
  if(!s) return i.reply({content:"Je hebt momenteel geen actieve shift.",ephemeral:true});
  if(action==="pause") {
    if(s.pause_started_at) return i.reply({content:"Je bent al op pauze.",ephemeral:true});
    const cfg=await setting(guildId);
    if(cfg.max_pauses>0 && s.pauses_count>=cfg.max_pauses) return i.reply({content:`Je hebt het maximum van ${cfg.max_pauses} pauzes bereikt.`,ephemeral:true});
    await pool.query("UPDATE shifts SET pause_started_at=NOW(), pauses_count=pauses_count+1 WHERE id=$1",[s.id]);
    await logAction(i.guild,`⏸️ **${user.username}** is pauze gestart (pauze ${s.pauses_count+1}).`);
    return i.reply({content:"Je pauze is gestart.",ephemeral:true});
  }
  if(action==="resume") {
    if(!s.pause_started_at) return i.reply({content:"Je bent momenteel niet op pauze.",ephemeral:true});
    const r=await pool.query("UPDATE shifts SET pause_seconds=pause_seconds+EXTRACT(EPOCH FROM (NOW()-pause_started_at))::bigint, pause_started_at=NULL WHERE id=$1 RETURNING pause_seconds",[s.id]);
    await logAction(i.guild,`▶️ **${user.username}** heeft de pauze beëindigd. Totale pauzetijd: ${fmt(r.rows[0].pause_seconds)}.`);
    return i.reply({content:"Je pauze is beëindigd. Je werktijd loopt weer.",ephemeral:true});
  }
  if(action==="stop") {
    if(s.pause_started_at) await pool.query("UPDATE shifts SET pause_seconds=pause_seconds+EXTRACT(EPOCH FROM (NOW()-pause_started_at))::bigint, pause_started_at=NULL WHERE id=$1",[s.id]);
    const r=await pool.query("UPDATE shifts SET ended_at=NOW() WHERE id=$1 RETURNING EXTRACT(EPOCH FROM (ended_at-started_at))-pause_seconds AS seconds, pause_seconds",[s.id]);
    const worked=Number(r.rows[0].seconds);
    await logAction(i.guild,`🔴 **${user.username}** heeft de shift beëindigd. Gewerkt: ${fmt(worked)}; pauze: ${fmt(r.rows[0].pause_seconds)}.`);
    return i.reply({content:`Je shift is beëindigd. Gewerkte tijd: **${fmt(worked)}**.`,ephemeral:true});
  }
}
client.once("ready",async()=>{
  client.user.setPresence({ status:"online", activities:[{ name:"Belgie RP Official | Roblox EH", type:0 }] });
  for (const guild of client.guilds.cache.values()) {
    await guild.members.me?.setNickname("Belgie RP Official").catch(()=>{});
  }
  console.log(`Belgie RP Official actief als ${client.user.tag}`);
});
client.on("interactionCreate",async i=>{
  try {
    if(i.isChatInputCommand()) {
      if(i.commandName==="adminpaneel") {
        if(!isOwner(i)) return i.reply({content:"⛔ Alleen de eigenaar van deze Discord-server mag het adminpaneel openen.",ephemeral:true});
        return i.reply({embeds:[new EmbedBuilder().setColor(0xD4A017).setTitle("Belgie RP Official — Adminpaneel").setDescription("Alleen jij als servereigenaar kunt deze beheerknoppen gebruiken. Voor instellingen gebruik je ook /shiftkanalen en /pauzelimiet.")],components:adminPanelRows(),ephemeral:true});
      }
      if(i.commandName==="shiftpaneel") {
        if(!isOwner(i)) return i.reply({content:"⛔ Alleen de eigenaar van deze Discord-server mag dit instellen.",ephemeral:true});
        const cfg=await setting(i.guildId);
        const msg=await i.channel.send({embeds:[new EmbedBuilder().setColor(0x5865F2).setTitle("ShiftMaster").setDescription("Gebruik de knoppen hieronder om je shift en pauzes te beheren. Je statistieken zijn alleen voor jou zichtbaar.")],components:panelRows()});
        await pool.query("UPDATE guild_settings SET panel_channel_id=$1,panel_message_id=$2 WHERE guild_id=$3",[i.channelId,msg.id,i.guildId]);
        return i.reply({content:"Het ShiftMaster-paneel is geplaatst!",ephemeral:true});
      }
      if(i.commandName==="shiftkanalen") {
        if(!isAdmin(i)) return i.reply({content:"Alleen beheerders met Server beheren mogen dit doen.",ephemeral:true});
        const ch=i.options.getChannel("meldingen");
        await pool.query("INSERT INTO guild_settings(guild_id,log_channel_id) VALUES($1,$2) ON CONFLICT(guild_id) DO UPDATE SET log_channel_id=EXCLUDED.log_channel_id",[i.guildId,ch.id]);
        return i.reply({content:`Shiftmeldingen worden vanaf nu geplaatst in ${ch}.`,ephemeral:true});
      }
      if(i.commandName==="pauzelimiet") {
        if(!isAdmin(i)) return i.reply({content:"Alleen beheerders met Server beheren mogen dit doen.",ephemeral:true});
        const n=i.options.getInteger("aantal");
        await pool.query("INSERT INTO guild_settings(guild_id,max_pauses) VALUES($1,$2) ON CONFLICT(guild_id) DO UPDATE SET max_pauses=EXCLUDED.max_pauses",[i.guildId,n]);
        return i.reply({content:n===0?"Pauzes zijn onbeperkt.":`Maximum ingesteld op ${n} pauzes per shift.`,ephemeral:true});
      }
      if(i.commandName==="ranglijst") {
        const r=await pool.query(`
          SELECT user_id,MAX(username) username,
          SUM(EXTRACT(EPOCH FROM (COALESCE(ended_at,NOW())-started_at))-pause_seconds-
          CASE WHEN pause_started_at IS NOT NULL THEN EXTRACT(EPOCH FROM (NOW()-pause_started_at)) ELSE 0 END) seconds
          FROM shifts WHERE guild_id=$1 GROUP BY user_id ORDER BY seconds DESC LIMIT 10
        `,[i.guildId]);
        const lines=r.rows.map((x,n)=>`**${n+1}.** <@${x.user_id}> — ${fmt(x.seconds)}`);
        return i.reply({embeds:[new EmbedBuilder().setTitle("Levenslange ranglijst").setDescription(lines.join("\n")||"Nog geen shifts geregistreerd.").setColor(0x5865F2)]});
      }
      if(i.commandName==="shiftstatus") {
        const r=await pool.query("SELECT * FROM shifts WHERE guild_id=$1 AND ended_at IS NULL ORDER BY started_at",[i.guildId]);
        const lines=r.rows.map(x=>`• <@${x.user_id}> — ${x.pause_started_at?"⏸️ Pauze":"🟢 Aan het werk"}`);
        return i.reply({embeds:[new EmbedBuilder().setTitle("Actieve shifts").setDescription(lines.join("\n")||"Niemand is momenteel aan het werken.").setColor(0x5865F2)]});
      }
    }
    if(i.isButton() && [ids.adminStatus,ids.adminRank].includes(i.customId)) {
      if(!isOwner(i)) return i.reply({content:"⛔ Alleen de eigenaar van deze Discord-server mag deze beheerknop gebruiken.",ephemeral:true});
      if(i.customId===ids.adminStatus) {
        const r=await pool.query("SELECT * FROM shifts WHERE guild_id=$1 AND ended_at IS NULL ORDER BY started_at",[i.guildId]);
        const lines=r.rows.map(x=>`• <@${x.user_id}> — ${x.pause_started_at?"⏸️ Pauze":"🟢 Aan het werk"}`);
        return i.update({embeds:[new EmbedBuilder().setTitle("Admin — Actieve shifts").setDescription(lines.join("\\n")||"Niemand is momenteel aan het werken.").setColor(0xD4A017)]});
      }
      const r=await pool.query(`
        SELECT user_id,MAX(username) username,
        SUM(EXTRACT(EPOCH FROM (COALESCE(ended_at,NOW())-started_at))-pause_seconds-
        CASE WHEN pause_started_at IS NOT NULL THEN EXTRACT(EPOCH FROM (NOW()-pause_started_at)) ELSE 0 END) seconds
        FROM shifts WHERE guild_id=$1 GROUP BY user_id ORDER BY seconds DESC LIMIT 10
      `,[i.guildId]);
      const lines=r.rows.map((x,n)=>`**${n+1}.** <@${x.user_id}> — ${fmt(x.seconds)}`);
      return i.update({embeds:[new EmbedBuilder().setTitle("Admin — Levenslange ranglijst").setDescription(lines.join("\\n")||"Nog geen shifts geregistreerd.").setColor(0xD4A017)]});
    }
    if(i.isButton() && Object.values(ids).includes(i.customId)) {
      if(i.customId===ids.stats) {
        const st=await statsText(i.guildId,i.user.id);
        const active=await activeShift(i.guildId,i.user.id);
        return i.reply({content:`**Jouw levenslange statistieken**\nGewerkte tijd: **${fmt(st.seconds)}**\nAfgeronde shifts: **${st.shifts}**\nGestarte pauzes: **${st.pauses}**\nActieve shift: **${active?(active.pause_started_at?"Op pauze":"Ja"):"Nee"}**`,ephemeral:true});
      }
      const action=Object.keys(ids).find(k=>ids[k]===i.customId);
      return handleShift(i,action);
    }
  } catch(err) {
    console.error(err);
    const msg="Er ging iets mis. Probeer opnieuw of contacteer een beheerder.";
    if(i.deferred||i.replied) await i.followUp({content:msg,ephemeral:true}).catch(()=>{});
    else await i.reply({content:msg,ephemeral:true}).catch(()=>{});
  }
});
(async()=>{ await initDb(); await client.login(process.env.DISCORD_TOKEN); })().catch(e=>{console.error(e);process.exit(1);});
