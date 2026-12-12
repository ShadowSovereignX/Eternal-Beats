const { PermissionFlagsBits } = require("discord.js");

const {
  AudioPlayerStatus
} = require("@discordjs/voice");

const {
  searchTrack,
  getOrCreateQueue,
  playNext
} = require("../music/engine");

module.exports = {
  name: "play",

  async execute(message, args) {
    const query = args.join(" ").trim();

    // Check song name.
    if (!query) {
      return message.reply(
        "🎵 Usage: `;play song name`"
      );
    }

    if (query.length > 200) {
      return message.reply(
        "❌ Your search query is too long."
      );
    }

    // Check voice channel.
    const voiceChannel = message.member?.voice?.channel;

    if (!voiceChannel) {
      return message.reply(
        "❌ Join a voice channel first!"
      );
    }

    // Check bot permissions.
    const permissions = voiceChannel.permissionsFor(
      message.client.user
    );

    if (
      !permissions?.has(PermissionFlagsBits.Connect) ||
      !permissions?.has(PermissionFlagsBits.Speak)
    ) {
      return message.reply(
        "❌ I need Connect and Speak permissions!"
      );
    }

    // Show loading message.
    const status = await message.reply(
      "🔎 Searching YouTube and connecting to voice..."
    );

    try {
      // Search and connect simultaneously for faster startup.
      const [track, queue] = await Promise.all([
        searchTrack(query),
        getOrCreateQueue(message, voiceChannel)
      ]);

      // Add song to queue.
      queue.tracks.push(track);

      // Calculate queue position.
      const position =
        queue.tracks.length +
        (queue.current ? 1 : 0);

      // Display search result.
      await status.edit(
        `✅ Added to queue (#${position}): **${track.title}**`
      );

      // Start playback when the player is idle.
      if (
        !queue.current &&
        !queue.starting &&
        !queue.stopping &&
        queue.player.state.status === AudioPlayerStatus.Idle
      ) {
        await playNext(queue);
      }

    } catch (error) {
      console.error("[SXXMusic Play]", error);

      await status.edit(
        `❌ **Unable to play this song.**\n${String(error.message || error).slice(0, 1500)}`
      ).catch(console.error);
    }
  }
};