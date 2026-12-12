const { getQueue } = require("../music/engine");

module.exports = {
  name: "skip",
  async execute(message) {
    const q = getQueue(message.guild.id);
    if (!q || !q.current) return message.reply("Nothing is playing.");
    q.player.stop(true);
    return message.reply("⏭️ Skipped the current song.");
  }
};
