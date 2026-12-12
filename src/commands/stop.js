const { getQueue } = require("../music/engine");

module.exports = {
  name: "stop",
  async execute(message) {
    const q = getQueue(message.guild.id);
    if (!q) return message.reply("No music session found.");

    q.stopping = true;
    q.tracks.length = 0;

    for (const child of q.children || []) {
      if (child && child.exitCode === null && !child.killed) {
        child.kill();
      }
    }

    q.children = [];
    q.player.stop(true);
    q.connection.destroy();

    return message.reply("⏹️ Music stopped. Left the voice channel.");
  }
};
