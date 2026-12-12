const { getQueue } = require("../music/engine");

module.exports = {
  name: "resume",
  async execute(message) {
    const q = getQueue(message.guild.id);
    if (!q) return message.reply("No music session found.");
    if (!q.player.unpause()) return message.reply("Music is not paused.");
    return message.reply("▶️ Music resumed.");
  }
};
