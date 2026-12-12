const { getQueue } = require("../music/engine");

module.exports = {
  name: "pause",
  async execute(message) {
    const q = getQueue(message.guild.id);
    if (!q || !q.current) return message.reply("Nothing is playing.");
    if (!q.player.pause()) return message.reply("Already paused.");
    return message.reply("⏸️ Music paused.");
  }
};
